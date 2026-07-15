import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Conditions from './pages/Conditions';
import Courses from './pages/Courses';
import MapView from './pages/MapView';
import POIDetail from './pages/POIDetail';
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
            <Route path="/map" element={<MapView />} />
            <Route path="/poi/:id" element={<POIDetail />} />
          </Routes>
        </main>
        <BottomNav />
      </div>
    </Router>
  );
}

export default App;
