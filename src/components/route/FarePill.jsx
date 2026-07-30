import { formatKrw } from '../../lib/routeFormat';
import './route.css';

function FarePill({ krw }) {
  const isFree = !(krw > 0);
  return (
    <span className={`fare-pill ${isFree ? 'free' : ''}`}>
      {formatKrw(krw)}
    </span>
  );
}

export default FarePill;
