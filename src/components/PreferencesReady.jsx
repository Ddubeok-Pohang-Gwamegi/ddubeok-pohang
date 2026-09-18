import { usePreferences } from '../state/PreferencesProvider';
import { Link } from 'react-router-dom';

export default function PreferencesReady({ children }) {
  const { status, error, retry } = usePreferences();
  if (status === 'loading') return <div className="sub-page"><p role="status">여행 스타일을 불러오는 중이에요…</p></div>;
  if (status === 'error') return (
    <div className="sub-page">
      <p role="alert">{error}</p>
      <button type="button" className="btn btn-outline" onClick={retry}>다시 시도</button>
      <Link to="/profile" className="btn btn-outline">마이페이지로 돌아가기</Link>
    </div>
  );
  return children;
}
