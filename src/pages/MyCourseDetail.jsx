import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle, Clock3, Globe, Map, Pencil, Save, Trash2, Upload, X } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../state/AuthProvider';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import { useSharedCourses } from '../state/SharedCoursesProvider';
import { buildPublicationSnapshot, hasPublicationSnapshotChanged } from '../lib/sharedCoursePayload';
import { goBackOr } from '../lib/navigation';
import './ProfileSubPage.css';
import './MyCourseDetail.css';

const DEFAULT_DESCRIPTION = '직접 담은 장소로 만든 포항 여행 코스입니다.';

function MyCourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn, user } = useAuth();
  const { savedCourses, updateCourse, removeCourse, syncing, error: storageError, retry } = useSavedCourses();
  const { courses, publish, updatePublication, unpublish } = useSharedCourses();
  const course = savedCourses.find((item) => item.kind === 'custom' && String(item.id) === String(id));
  const publication = useMemo(() => courses.find((item) => (
    item.creatorId === user?.id && item.sourceKey === course?.id
  )) ?? null, [courses, course?.id, user?.id]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', duration: '' });
  const [modal, setModal] = useState({ isOpen: false, title: '', desc: '', confirmText: '', isDanger: false, onConfirm: () => {} });
  const goBack = () => goBackOr(navigate, '/profile/my-courses');

  useEffect(() => {
    if (!course || editing) return;
    setForm({
      title: course.title || '',
      description: course.description || '',
      duration: course.duration || '',
    });
  }, [course, editing]);

  // 공개된 코스는 모든 사용자가 보는 기존 공개 상세에서 관리한다.
  useEffect(() => {
    if (publication) navigate(`/course/${publication.id}`, { replace: true });
  }, [navigate, publication]);

  if (!course) {
    return (
      <div className="sub-page">
        <div className="sub-header">
          <button className="sub-back-btn" onClick={goBack} aria-label="내가 담은 코스로 돌아가기"><ArrowLeft size={22} /></button>
          <h1>내 코스 상세</h1><div />
        </div>
        <div className="my-course-empty">
          <p role={storageError ? 'alert' : 'status'}>{syncing ? '저장한 코스를 불러오는 중이에요…' : storageError ? '저장한 코스를 불러오지 못했어요.' : '코스를 찾을 수 없어요.'}</p>
          {storageError && <button onClick={retry}>다시 불러오기</button>}
          <button onClick={() => navigate('/profile/my-courses', { replace: true })}>내가 담은 코스로 돌아가기</button>
        </div>
      </div>
    );
  }

  const hasPublicationChanges = hasPublicationSnapshotChanged(course);
  const goToMapEditor = () => navigate(`/map?savedCourseId=${encodeURIComponent(course.id)}&edit=1&returnTo=saved-detail`);
  const saveMetadata = async () => {
    const title = form.title.trim();
    if (!title) { alert('코스 이름을 입력해 주세요.'); return; }
    setBusy(true);
    try {
      await updateCourse(course.id, { title, description: form.description.trim(), duration: form.duration.trim() });
      setEditing(false);
    } catch (error) {
      alert(`코스 내용을 저장하지 못했습니다.\n${error.message}`);
    } finally { setBusy(false); }
  };
  const runPublish = async () => {
    if (!isLoggedIn) { navigate('/profile/account'); return; }
    setBusy(true);
    try {
      const published = await publish(course);
      await updateCourse(course.id, { publicationSnapshot: buildPublicationSnapshot(course) });
      navigate(`/course/${published.id}`, { replace: true });
    } catch (error) { alert(`코스를 공개하지 못했습니다.\n${error.message}`); } finally { setBusy(false); }
  };
  const runPublicationUpdate = async () => {
    setBusy(true);
    try { await updatePublication(course); } catch (error) { alert(`공개 내용을 업데이트하지 못했습니다.\n${error.message}`); } finally { setBusy(false); }
  };
  const requestUnpublish = () => setModal({
    isOpen: true,
    title: '커뮤니티에서 내리기',
    desc: '커뮤니티 목록에서 이 코스를 내릴까요? 내 개인 코스는 그대로 보관됩니다.',
    confirmText: '내리기', isDanger: false,
    onConfirm: async () => {
      setBusy(true);
      try { await unpublish(course.id); } catch (error) { alert(`공개를 내리지 못했습니다.\n${error.message}`); } finally { setBusy(false); }
    },
  });
  const requestDelete = () => setModal({
    isOpen: true,
    title: '코스 삭제',
    desc: publication
      ? '이 코스를 삭제하면 커뮤니티에 공개한 코스도 함께 삭제됩니다.\n받은 좋아요와 공개 정보도 함께 삭제되며 복구할 수 없습니다.'
      : '이 코스를 삭제할까요? 삭제한 코스는 복구할 수 없습니다.',
    confirmText: '삭제하기', isDanger: true,
    onConfirm: async () => {
      setBusy(true);
      try { await removeCourse(course.id); navigate('/profile/my-courses', { replace: true }); } catch (error) { alert(`코스를 삭제하지 못했습니다.\n${error.message}`); } finally { setBusy(false); }
    },
  });

  return (
    <div className="sub-page my-course-detail-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={goBack} aria-label="내가 담은 코스로 돌아가기"><ArrowLeft size={22} /></button>
        <h1>내 코스 상세</h1><div />
      </div>
      <div className="sub-content my-course-detail-content">
        <section className="my-course-overview">
          <div className="my-course-overview-top">
            <span className="my-course-type">직접 만든 코스</span>
            {publication && <span className="my-course-public"><CheckCircle size={14} /> 커뮤니티 공개 중</span>}
          </div>
          {editing ? (
            <div className="my-course-form">
              <label>코스 이름<input className="form-input" maxLength={40} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} /></label>
              <label>코스 설명<textarea className="form-textarea" rows={3} maxLength={240} placeholder={DEFAULT_DESCRIPTION} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
              <label>추천 체류시간<input className="form-input" maxLength={20} placeholder="예) 3시간" value={form.duration} onChange={(event) => setForm((current) => ({ ...current, duration: event.target.value }))} /></label>
              <div className="my-course-inline-actions"><button className="my-course-primary" disabled={busy} onClick={saveMetadata}><Save size={16} /> 저장</button><button className="my-course-secondary" disabled={busy} onClick={() => { setEditing(false); }}>취소</button></div>
            </div>
          ) : (
            <>
              <h2>{course.title}</h2>
              <p className="my-course-description">{course.description || DEFAULT_DESCRIPTION}</p>
              <p className="my-course-duration"><Clock3 size={16} /> 추천 체류시간 {course.duration || '미등록'}</p>
              <button className="my-course-text-button" onClick={() => setEditing(true)}><Pencil size={15} /> 내용 편집</button>
            </>
          )}
        </section>

        {publication && hasPublicationChanges && (
          <section className={`my-course-sync-notice ${hasPublicationChanges ? 'changed' : ''}`}>
            <Globe size={18} />
            <div>
              <strong>{hasPublicationChanges ? '개인 코스가 공개본과 달라졌어요.' : '공개본이 현재 개인 코스와 같아요.'}</strong>
              <p>{hasPublicationChanges ? '자동으로 공개되지 않습니다. 아래 버튼을 눌러야 커뮤니티 게시물이 바뀝니다.' : '개인 코스를 수정하면 이곳에 업데이트 안내가 표시됩니다.'}</p>
            </div>
          </section>
        )}

        <section className="my-course-spots">
          <div className="my-course-section-heading"><h2>코스 장소</h2><span>{course.steps?.length || 0}개</span></div>
          <ol>{(course.steps || []).map((step) => <li key={`${step.order}-${step.spotId || step.spot?.id}`}><span>{step.order}</span><div><strong>{step.spot?.name || '장소 정보 없음'}</strong><small>{step.duration || '체류시간 미등록'}</small></div></li>)}</ol>
        </section>

        <section className="my-course-management">
          <button className="my-course-map-button" onClick={goToMapEditor}><Map size={18} /> 지도에서 편집</button>
          {!publication ? (
            <button className="my-course-primary" disabled={busy} onClick={runPublish}><Upload size={17} /> 커뮤니티에 공개하기</button>
          ) : (
            <>
              {hasPublicationChanges && <button className="my-course-primary" disabled={busy} onClick={runPublicationUpdate}><Upload size={17} /> 커뮤니티 공개 내용 업데이트</button>}
              <button className="my-course-secondary" disabled={busy} onClick={requestUnpublish}><X size={17} /> 커뮤니티에서 내리기</button>
            </>
          )}
          <button className="my-course-danger" disabled={busy} onClick={requestDelete}><Trash2 size={17} /> 코스 삭제</button>
        </section>
      </div>
      <ConfirmModal {...modal} onClose={() => setModal((current) => ({ ...current, isOpen: false }))} />
    </div>
  );
}

export default MyCourseDetail;
