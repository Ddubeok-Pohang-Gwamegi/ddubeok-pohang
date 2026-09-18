import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SharedCoursesProvider } from './state/SharedCoursesProvider';
import BottomNav from './components/BottomNav';
import ErrorBoundary from './components/ErrorBoundary';
import { PreferencesProvider } from './state/PreferencesProvider';
import { AuthProvider } from './state/AuthProvider';
import { SavedCoursesProvider } from './state/SavedCoursesProvider';
import { CourseDraftProvider } from './state/CourseDraftProvider';
import { SpotDiscoveryProvider } from './state/SpotDiscoveryProvider';

const Home = lazy(() => import('./pages/Home'));
const Conditions = lazy(() => import('./pages/Conditions'));
const Courses = lazy(() => import('./pages/Courses'));
const CourseDetail = lazy(() => import('./pages/CourseDetail'));
const MapView = lazy(() => import('./pages/MapView'));
const POIDetail = lazy(() => import('./pages/POIDetail'));
const RoutePlanner = lazy(() => import('./pages/RoutePlanner'));
const RouteDetail = lazy(() => import('./pages/RouteDetail'));
const Profile = lazy(() => import('./pages/Profile'));
const ProfileEdit = lazy(() => import('./pages/ProfileEdit'));
const MyCourses = lazy(() => import('./pages/MyCourses'));
const MyCourseDetail = lazy(() => import('./pages/MyCourseDetail'));
const TravelStyle = lazy(() => import('./pages/TravelStyle'));
const AccountSettings = lazy(() => import('./pages/AccountSettings'));
const Terms = lazy(() => import('./pages/Terms'));
const Help = lazy(() => import('./pages/Help'));

function PageLoading() {
  return <div className="page-loading" role="status">화면을 불러오는 중이에요…</div>;
}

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
  const isRouteDetail = location.pathname.startsWith('/route/plan/');

  return (
    <div className="app-container">
      <ScrollToTop />
      <main className={`main-content ${isRouteDetail ? 'without-bottom-nav' : ''}`}>
        <ErrorBoundary resetKey={routeKey}>
          <Suspense fallback={<PageLoading />}>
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
            <Route path="/profile/my-courses/:id" element={<MyCourseDetail />} />
            <Route path="/profile/travel-style" element={<TravelStyle />} />
            <Route path="/profile/notifications" element={<Navigate to="/profile" replace />} />
            <Route path="/profile/account" element={<AccountSettings />} />
            <Route path="/profile/terms" element={<Terms />} />
            <Route path="/profile/help" element={<Help />} />
          </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      {!isRouteDetail && <BottomNav />}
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
