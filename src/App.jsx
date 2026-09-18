import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SharedCoursesProvider } from './state/SharedCoursesProvider';
import Home from './pages/Home';
import Conditions from './pages/Conditions';
import Courses from './pages/Courses';
import CourseDetail from './pages/CourseDetail';
import MapView from './pages/MapView';
import POIDetail from './pages/POIDetail';
import RoutePlanner from './pages/RoutePlanner';
import RouteDetail from './pages/RouteDetail';
import Profile from './pages/Profile';
import ProfileEdit from './pages/ProfileEdit';
import MyCourses from './pages/MyCourses';
import TravelStyle from './pages/TravelStyle';
import Notifications from './pages/Notifications';
import AccountSettings from './pages/AccountSettings';
import Terms from './pages/Terms';
import Help from './pages/Help';
import BottomNav from './components/BottomNav';
import ErrorBoundary from './components/ErrorBoundary';
import { PreferencesProvider } from './state/PreferencesProvider';
import { AuthProvider } from './state/AuthProvider';
import { SavedCoursesProvider } from './state/SavedCoursesProvider';
import { CourseDraftProvider } from './state/CourseDraftProvider';
import { SpotDiscoveryProvider } from './state/SpotDiscoveryProvider';

function ScrollToTop() {
  const { pathname, search } = useLocation();

  useLayoutEffect(() => {
    const resetScroll = () => {
      const mainContent = document.querySelector('.main-content');
      mainContent?.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    resetScroll();
    const frameId = window.requestAnimationFrame(resetScroll);
    const timeoutId = window.setTimeout(resetScroll, 80);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
    };
  }, [pathname, search]);

  return null;
}

function AppShell() {
  const location = useLocation();
  const routeKey = `${location.pathname}${location.search}`;

  return (
    <div className="app-container">
      <ScrollToTop />
      <main className="main-content">
        <ErrorBoundary resetKey={routeKey}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/conditions" element={<Conditions />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/course/:id" element={<CourseDetail />} />
            <Route path="/map" element={<MapView />} />
            <Route path="/poi/:id" element={<POIDetail />} />
            <Route path="/route" element={<RoutePlanner />} />
            <Route path="/route/plan/:index" element={<RouteDetail />} />

            {/* 마이페이지 & 설정 */}
            <Route path="/profile" element={<Profile />} />
            <Route path="/profile/edit" element={<ProfileEdit />} />
            <Route path="/profile/my-courses" element={<MyCourses />} />
            <Route path="/profile/travel-style" element={<TravelStyle />} />
            <Route path="/profile/notifications" element={<Notifications />} />
            <Route path="/profile/account" element={<AccountSettings />} />
            <Route path="/profile/terms" element={<Terms />} />
            <Route path="/profile/help" element={<Help />} />
          </Routes>
        </ErrorBoundary>
      </main>
      <BottomNav />
    </div>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <SpotDiscoveryProvider>
          <SavedCoursesProvider>
            <CourseDraftProvider>
              <PreferencesProvider>
                <SharedCoursesProvider><AppShell /></SharedCoursesProvider>
              </PreferencesProvider>
            </CourseDraftProvider>
          </SavedCoursesProvider>
        </SpotDiscoveryProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
