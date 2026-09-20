import { Link, useLocation } from 'react-router-dom';
import { useRef } from 'react';
import { Home, Map as MapIcon, Compass, UserCircle } from 'lucide-react';
import './BottomNav.css';

function BottomNav() {
  const location = useLocation();
  const navigationLockRef = useRef(false);

  const isCurrentPath = (path) => {
    if (path === '/' && location.pathname !== '/') return false;
    return location.pathname.startsWith(path) && path !== '/' || location.pathname === path;
  };

  const isActive = (path) => (
    (path === '/map' && location.pathname === '/route') || isCurrentPath(path)
  );

  const handleNavClick = (path) => (event) => {
    if (isCurrentPath(path) || navigationLockRef.current) {
      event.preventDefault();
      return;
    }

    navigationLockRef.current = true;
    window.setTimeout(() => {
      navigationLockRef.current = false;
    }, 450);
  };

  return (
    <nav className="bottom-nav" aria-label="주요 메뉴">
      <Link to="/" className={`nav-item ${isActive('/') ? 'active' : ''}`} onClick={handleNavClick('/')}>
        <Home size={24} />
        <span>홈</span>
      </Link>
      <Link to="/courses" className={`nav-item ${isActive('/courses') ? 'active' : ''}`} onClick={handleNavClick('/courses')}>
        <Compass size={24} />
        <span>추천코스</span>
      </Link>
      <Link to="/map" className={`nav-item ${isActive('/map') ? 'active' : ''}`} onClick={handleNavClick('/map')}>
        <MapIcon size={24} />
        <span>지도</span>
      </Link>
      <Link to="/profile" className={`nav-item ${isActive('/profile') ? 'active' : ''}`} onClick={handleNavClick('/profile')}>
        <UserCircle size={24} />
        <span>마이</span>
      </Link>
    </nav>
  );
}

export default BottomNav;
