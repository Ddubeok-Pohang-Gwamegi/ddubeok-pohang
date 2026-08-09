import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, LocateFixed, X } from 'lucide-react';
import { loadTourSpots } from '../../services/tourSpots';
import { searchAdditionalPlaces } from '../../services/supplementaryApis';
import './route.css';

const DEBOUNCE_MS = 300;

/**
 * 출발지·도착지 검색 입력.
 *
 * 로컬 `loadTourSpots()` 즉시검색 + `searchAdditionalPlaces()` 300ms 디바운스 검색을
 * 함께 보여준다. "현재 위치"는 allowCurrentLocation일 때만 노출한다.
 */
function PlaceSearchField({
  label,
  placeholder,
  value,
  onSelect,
  allowCurrentLocation = false,
  currentLocationStatus,
  onRequestCurrentLocation,
}) {
  const [query, setQuery] = useState(value ?? '');
  const [isFocused, setIsFocused] = useState(false);
  const [tourSpots, setTourSpots] = useState([]);
  const [remoteResults, setRemoteResults] = useState([]);
  const [remoteStatus, setRemoteStatus] = useState('idle');
  const debounceRef = useRef(null);

  useEffect(() => {
    setQuery(value ?? '');
  }, [value]);

  useEffect(() => {
    let cancelled = false;
    loadTourSpots()
      .then((payload) => {
        if (!cancelled) setTourSpots(payload.spots ?? []);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    window.clearTimeout(debounceRef.current);
    const trimmed = query.trim();
    if (!trimmed) {
      setRemoteResults([]);
      setRemoteStatus('idle');
      return undefined;
    }
    setRemoteStatus('loading');
    debounceRef.current = window.setTimeout(() => {
      searchAdditionalPlaces(trimmed, { size: 6 })
        .then((payload) => {
          setRemoteResults(payload.places ?? []);
          setRemoteStatus('ready');
        })
        .catch(() => setRemoteStatus('error'));
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(debounceRef.current);
  }, [query]);

  const localResults = useMemo(() => {
    const trimmed = query.trim().toLocaleLowerCase('ko-KR');
    if (!trimmed) return [];
    return tourSpots
      .filter((spot) => spot.name.toLowerCase().includes(trimmed))
      .slice(0, 6);
  }, [query, tourSpots]);

  const handlePick = (point) => {
    onSelect(point);
    setQuery(point.name);
    setIsFocused(false);
  };

  const showDropdown = isFocused && query.trim().length > 0;

  return (
    <div className="place-search-field">
      <label className="place-search-label">{label}</label>
      <div className="place-search-input-wrap">
        <MapPin size={16} aria-hidden="true" />
        <input
          type="search"
          value={query}
          placeholder={placeholder}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => window.setTimeout(() => setIsFocused(false), 120)}
        />
        {query && (
          <button type="button" className="place-search-clear" onClick={() => { setQuery(''); onSelect(null); }} aria-label="지우기">
            <X size={14} />
          </button>
        )}
      </div>

      {allowCurrentLocation && (
        <button
          type="button"
          className="place-search-current-location"
          onClick={onRequestCurrentLocation}
          disabled={currentLocationStatus === 'loading'}
        >
          <LocateFixed size={14} />
          {currentLocationStatus === 'loading' ? '위치 확인 중…' : '현재 위치 사용'}
        </button>
      )}

      {showDropdown && (
        <div className="place-search-dropdown">
          {localResults.length > 0 && (
            <section>
              <p className="place-search-section-title">관광스팟</p>
              {localResults.map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  className="place-search-result"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handlePick({ lat: spot.lat, lng: spot.lng, name: spot.name, spotId: spot.id })}
                >
                  <MapPin size={14} aria-hidden="true" />
                  <span>
                    <strong>{spot.name}</strong>
                    <small>{[spot.categoryLabel, spot.address].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
              ))}
            </section>
          )}
          {remoteResults.length > 0 && (
            <section>
              <p className="place-search-section-title">포항의 다른 장소</p>
              {remoteResults.map((place) => (
                <button
                  key={place.placeId ?? place.name}
                  type="button"
                  className="place-search-result"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handlePick({ lat: place.lat, lng: place.lng, name: place.name })}
                >
                  <MapPin size={14} aria-hidden="true" />
                  <span>
                    <strong>{place.name}</strong>
                    <small>{[place.category, place.address].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
              ))}
            </section>
          )}
          {remoteStatus === 'loading' && <p className="place-search-status">검색 중…</p>}
          {localResults.length === 0 && remoteResults.length === 0 && remoteStatus !== 'loading' && (
            <p className="place-search-status">일치하는 장소가 없어요.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default PlaceSearchField;
