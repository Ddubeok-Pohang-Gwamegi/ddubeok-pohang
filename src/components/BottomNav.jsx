import { Link, useLocation } from 'react-router-dom';
import { Home, Map as MapIcon, Compass, UserCircle } from 'lucide-react';
import './BottomNav.css';

function BottomNav() {
  const location = useLocation();

  const isActive = (path) => {
    if (path === '/' && location.pathname !== '/') return false;
    return location.pathname.startsWith(path) && path !== '/' || location.pathname === path;
  };

  return (
    <nav className="bottom-nav">
      <Link to="/" className={`nav-item ${isActive('/') ? 'active' : ''}`}>
        <Home size={24} />
        <span>홈</span>
      </Link>
      <Link to="/courses" className={`nav-item ${isActive('/courses') ? 'active' : ''}`}>
        <Compass size={24} />
        <span>추천코스</span>
      </Link>
      <Link to="/map" className={`nav-item ${isActive('/map') ? 'active' : ''}`}>
        <MapIcon size={24} />
        <span>지도</span>
      </Link>
      <Link to="/profile" className={`nav-item ${isActive('/profile') ? 'active' : ''}`}>
        <UserCircle size={24} />
        <span>마이</span>
      </Link>
    </nav>
  );
}

export default BottomNav;
