import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Conditions from './pages/Conditions';
import Courses from './pages/Courses';
import CourseDetail from './pages/CourseDetail';
import MapView from './pages/MapView';
import POIDetail from './pages/POIDetail';
import Profile from './pages/Profile';
import ProfileEdit from './pages/ProfileEdit';
import MyCourses from './pages/MyCourses';
import TravelStyle from './pages/TravelStyle';
import Notifications from './pages/Notifications';
import AccountSettings from './pages/AccountSettings';
import Terms from './pages/Terms';
import Help from './pages/Help';
import BottomNav from './components/BottomNav';

function App() {
  return (
    <Router>
      <div className="app-container">
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/conditions" element={<Conditions />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/course/:id" element={<CourseDetail />} />
            <Route path="/map" element={<MapView />} />
            <Route path="/poi/:id" element={<POIDetail />} />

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
        </main>
        <BottomNav />
      </div>
    </Router>
  );
}

export default App;
