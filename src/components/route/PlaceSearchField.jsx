import { useEffect, useId, useMemo, useRef, useState } from 'react';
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
  const [activeResultIndex, setActiveResultIndex] = useState(-1);
  const debounceRef = useRef(null);
  const preserveTypedQueryRef = useRef(false);
  const listboxId = useId();

  useEffect(() => {
    if (preserveTypedQueryRef.current && !value) {
      preserveTypedQueryRef.current = false;
      return;
    }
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
      searchAdditionalPlaces(trimmed, { size: 12 })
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

  const filteredRemoteResults = useMemo(() => {
    const localNames = new Set(localResults.map((spot) => String(spot.name ?? '').trim().toLocaleLowerCase('ko-KR')));
    return remoteResults.filter((place) => !localNames.has(String(place.name ?? '').trim().toLocaleLowerCase('ko-KR')));
  }, [localResults, remoteResults]);

  const resultOptions = useMemo(() => [
    ...localResults.map((spot) => ({ lat: spot.lat, lng: spot.lng, name: spot.name, spotId: spot.id })),
    ...filteredRemoteResults.map((place) => ({ lat: place.lat, lng: place.lng, name: place.name })),
  ], [filteredRemoteResults, localResults]);

  const handlePick = (point) => {
    onSelect(point);
    setQuery(point.name);
    setIsFocused(false);
    setActiveResultIndex(-1);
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
          onChange={(event) => {
            const nextQuery = event.target.value;
            setQuery(nextQuery);
            setActiveResultIndex(-1);
            if (value) {
              preserveTypedQueryRef.current = true;
              onSelect(null);
            }
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => window.setTimeout(() => setIsFocused(false), 120)}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? listboxId : undefined}
          aria-activedescendant={showDropdown && activeResultIndex >= 0 ? `${listboxId}-option-${activeResultIndex}` : undefined}
          onKeyDown={(event) => {
            if (!showDropdown || resultOptions.length === 0) return;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActiveResultIndex((index) => (index + 1) % resultOptions.length);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveResultIndex((index) => (index <= 0 ? resultOptions.length - 1 : index - 1));
            } else if (event.key === 'Enter' && activeResultIndex >= 0) {
              event.preventDefault();
              handlePick(resultOptions[activeResultIndex]);
            } else if (event.key === 'Escape') {
              setIsFocused(false);
              setActiveResultIndex(-1);
            }
          }}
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
        <div id={listboxId} className="place-search-dropdown" role="listbox" aria-label={`${label} 검색 결과`}>
          {localResults.length > 0 && (
            <section>
              <p className="place-search-section-title">관광스팟</p>
              {localResults.map((spot, index) => (
                <button
                  key={spot.id}
                  id={`${listboxId}-option-${index}`}
                  type="button"
                  role="option"
                  aria-selected={activeResultIndex === index}
                  tabIndex={-1}
                  className={`place-search-result ${activeResultIndex === index ? 'active' : ''}`}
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
          {filteredRemoteResults.length > 0 && (
            <section>
              <p className="place-search-section-title">포항의 다른 장소</p>
              {filteredRemoteResults.map((place, index) => {
                const optionIndex = localResults.length + index;
                return (
                <button
                  key={place.placeId ?? place.name}
                  id={`${listboxId}-option-${optionIndex}`}
                  type="button"
                  role="option"
                  aria-selected={activeResultIndex === optionIndex}
                  tabIndex={-1}
                  className={`place-search-result ${activeResultIndex === optionIndex ? 'active' : ''}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handlePick({ lat: place.lat, lng: place.lng, name: place.name })}
                >
                  <MapPin size={14} aria-hidden="true" />
                  <span>
                    <strong>{place.name}</strong>
                    <small>{[place.category, place.address].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
                );
              })}
            </section>
          )}
          {remoteStatus === 'loading' && <p className="place-search-status">검색 중…</p>}
          {remoteStatus === 'error' && localResults.length === 0 && (
            <p className="place-search-status is-error">장소 검색을 불러오지 못했어요. 잠시 후 다시 입력해 주세요.</p>
          )}
          {localResults.length === 0 && filteredRemoteResults.length === 0 && remoteStatus === 'ready' && (
            <p className="place-search-status">일치하는 장소가 없어요.</p>
          )}
        </div>
      )}
    </div>
  );
}

export default PlaceSearchField;
