import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getEditorialCourses } from '../lib/editorialCourses';
import { useAuth } from './AuthProvider';
import { buildSharedCoursePayload, cleanSharedCoursePayload } from '../lib/sharedCoursePayload';
import { OPERATIONAL_EVENTS, reportOperationalEvent } from '../lib/operationalTelemetry';

const Context = createContext(null);

export function SharedCoursesProvider({ children }) {
  const { user, displayName } = useAuth();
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
        ...cleanSharedCoursePayload(row.payload, row.creator_id), id: row.id, title: row.name, description: row.description,
        creatorId: row.creator_id, sourceKey: row.source_key, isShared: true,
        author: row.creator_id ? row.profiles?.nickname || '뚜벅이 여행자' : '뚜벅포항',
        authorAvatar: null,
        createdAt: new Date(row.published_at).toLocaleDateString('ko-KR'),
        likes: totals.get(row.id) || 0, isLiked: liked.has(row.id),
      })));
      setStatus('ready');
    } catch (reason) {
      if (version !== generation.current) return;
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SHARED_COURSES_FAILED);
      setCourses([]);
      setError(reason.message);
      setStatus('error');
    }
  }, [userId]);

  useEffect(() => {
    refresh();
    const requestGeneration = generation;
    return () => { requestGeneration.current += 1; };
  }, [refresh, displayName]);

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
      if (result.error) {
        reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SHARED_COURSES_FAILED);
        throw result.error;
      }
      await refresh();
    } finally {
      locks.current.delete(id);
      setBusyIds(new Set(locks.current));
    }
  };

  const publish = async (course) => {
    if (!userId) throw new Error('코스를 공개하려면 먼저 로그인해 주세요.');
    const payload = buildSharedCoursePayload(course);
    const { data, error: publishError } = await supabase.from('courses').upsert({
      creator_id: userId, source_key: course.id, name: course.title,
      description: course.description || '직접 담은 장소로 만든 포항 여행 코스입니다.',
      payload, spot_count: payload.steps.length, status: 'published', visibility: 'public',
      published_at: new Date().toISOString(),
    }, { onConflict: 'creator_id,source_key' }).select('id').single();
    if (publishError) {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SHARED_COURSES_FAILED);
      throw publishError;
    }
    await refresh();
    return data;
  };

  const updatePublication = async (course) => {
    if (!userId) throw new Error('로그인 후 공개 내용을 수정할 수 있어요.');
    const payload = buildSharedCoursePayload(course);
    const { data, error: updateError } = await supabase.from('courses')
      .update({
        name: course.title,
        description: course.description || '직접 담은 장소로 만든 포항 여행 코스입니다.',
        payload,
        spot_count: payload.steps.length,
      })
      .eq('creator_id', userId)
      .eq('source_key', course.id)
      .eq('status', 'published')
      .eq('visibility', 'public')
      .select('id');
    if (updateError) {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SHARED_COURSES_FAILED);
      throw updateError;
    }
    if (!data?.length) throw new Error('공개된 코스를 찾을 수 없습니다.');
    await refresh();
    return data[0];
  };

  const unpublish = async (sourceKey) => {
    if (!userId) throw new Error('로그인 후 공개를 내릴 수 있어요.');
    const { data, error: updateError } = await supabase.from('courses')
      .update({ status: 'hidden', visibility: 'private' })
      .eq('creator_id', userId)
      .eq('source_key', sourceKey)
      .eq('status', 'published')
      .eq('visibility', 'public')
      .select('id');
    if (updateError) {
      reportOperationalEvent(OPERATIONAL_EVENTS.SUPABASE_SHARED_COURSES_FAILED);
      throw updateError;
    }
    if (!data?.length) throw new Error('공개된 코스를 찾을 수 없습니다.');
    await refresh();
  };

  return <Context.Provider value={{ courses, editorialCourses, status, error, refresh, toggleLike, busyIds, publish, updatePublication, unpublish }}>{children}</Context.Provider>;
}

export function useSharedCourses() { return useContext(Context); }
