import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getEditorialCourses } from '../lib/editorialCourses';
import { useAuth } from './AuthProvider';

const Context = createContext(null);

export function SharedCoursesProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [courses, setCourses] = useState([]);
  const editorialCourses = useMemo(() => getEditorialCourses(courses), [courses]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [busyIds, setBusyIds] = useState(new Set());
  const locks = useRef(new Set());
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const version = ++generation.current;
    setStatus('loading');
    setError('');
    try {
      if (!supabase) throw new Error('서버 연결 설정을 확인해 주세요.');
      const { data, error: queryError } = await supabase.from('courses')
        .select('id, creator_id, name, description, payload, source_key, published_at, profiles!courses_creator_id_fkey(nickname)')
        .eq('status', 'published').eq('visibility', 'public')
        .order('published_at', { ascending: false });
      if (queryError) throw queryError;
      const ids = data.map((row) => row.id);
      const counts = ids.length ? await supabase.rpc('course_like_counts', { course_ids: ids }) : { data: [] };
      if (counts.error) throw counts.error;
      const mine = userId && ids.length
        ? await supabase.from('course_likes').select('course_id').eq('user_id', userId).in('course_id', ids)
        : { data: [] };
      if (mine.error) throw mine.error;
      if (version !== generation.current) return;
      const liked = new Set(mine.data.map((row) => row.course_id));
      const totals = new Map(counts.data.map((row) => [row.course_id, Number(row.like_count)]));
      setCourses(data.map((row) => ({
        ...row.payload, id: row.id, title: row.name, description: row.description,
        creatorId: row.creator_id, sourceKey: row.source_key, isShared: true,
        author: row.creator_id ? row.profiles?.nickname || '뚜벅이 여행자' : '뚜벅포항',
        authorAvatar: null,
        createdAt: new Date(row.published_at).toLocaleDateString('ko-KR'),
        likes: totals.get(row.id) || 0, isLiked: liked.has(row.id),
      })));
      setStatus('ready');
    } catch (reason) {
      if (version !== generation.current) return;
      setCourses([]);
      setError(reason.message);
      setStatus('error');
    }
  }, [userId]);

  useEffect(() => { refresh(); return () => { generation.current++; }; }, [refresh]);

  const toggleLike = async (id) => {
    if (!userId) throw new Error('좋아요를 누르려면 먼저 로그인해 주세요.');
    if (locks.current.has(id)) return;
    const course = courses.find((item) => item.id === id);
    if (!course) return;
    locks.current.add(id);
    setBusyIds(new Set(locks.current));
    try {
      const result = course.isLiked
        ? await supabase.from('course_likes').delete().eq('course_id', id).eq('user_id', userId)
        : await supabase.from('course_likes').upsert({ course_id: id, user_id: userId }, { onConflict: 'course_id,user_id', ignoreDuplicates: true });
      if (result.error) throw result.error;
      await refresh();
    } finally {
      locks.current.delete(id);
      setBusyIds(new Set(locks.current));
    }
  };

  const publish = async (course) => {
    if (!userId) throw new Error('코스를 공개하려면 먼저 로그인해 주세요.');
    if (!course.steps?.length) throw new Error('장소가 있는 코스만 공개할 수 있어요.');
    const steps = course.steps.map((step, index) => ({
      ...step, spotId: step.spotId || step.spot?.id, order: index + 1,
    }));
    const first = steps[0].spot;
    const payload = {
      title: course.title, steps, tags: ['유저코스'], spotsCount: steps.length,
      duration: course.duration || '정보 없음', cost: '정보 없음',
      walking: '정보 없음', difficulty: '보통', coverImage: first?.image || '',
      mapCenter: first ? [first.lat, first.lng] : [36.035, 129.36], mapZoom: 13,
    };
    const { error: publishError } = await supabase.from('courses').upsert({
      creator_id: userId, source_key: course.id, name: course.title,
      description: '직접 담은 장소로 만든 포항 여행 코스입니다.',
      payload, spot_count: steps.length, status: 'published', visibility: 'public',
      published_at: new Date().toISOString(),
    }, { onConflict: 'creator_id,source_key', ignoreDuplicates: true });
    if (publishError) throw publishError;
    await refresh();
  };

  return <Context.Provider value={{ courses, editorialCourses, status, error, refresh, toggleLike, busyIds, publish }}>{children}</Context.Provider>;
}

export function useSharedCourses() { return useContext(Context); }
