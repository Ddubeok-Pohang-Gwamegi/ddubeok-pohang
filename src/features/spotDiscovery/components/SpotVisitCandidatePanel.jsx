import { CheckCircle2, MapPin, Radio, Sparkles, X } from 'lucide-react';
import { useSpotDiscovery } from '../../../state/spotDiscoveryContext';
import './SpotVisitCandidatePanel.css';

const RESULT_LABELS = {
  AWARDED: '첫 방문 인증 완료',
  ALREADY_VISITED: '이미 인증한 스팟',
  INSUFFICIENT_EVIDENCE: '위치 증거 부족',
  SPOT_INACTIVE: '현재 운영 중지',
  SPOT_NOT_ELIGIBLE: '인증 제외 스팟',
  INVALID_SESSION: '세션 만료',
};

export default function SpotVisitCandidatePanel({ open, onClose }) {
  const {
    candidates,
    selectedIds,
    selectedCount,
    expectedXp,
    isSyncing,
    isConfirming,
    lastConfirmation,
    toggleCandidate,
    selectAllCandidates,
    confirmSelected,
  } = useSpotDiscovery();

  if (!open) return null;
  const allSelected = candidates.length > 0 && candidates.every((candidate) => selectedIds.has(candidate.spotId));

  return (
    <div className="visit-candidate-overlay" role="presentation" onClick={onClose}>
      <section
        className="visit-candidate-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="visit-candidate-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="visit-candidate-header">
          <div>
            <span className="visit-candidate-eyebrow"><Sparkles size={14} /> 스팟 발견</span>
            <h2 id="visit-candidate-title">인증 가능한 장소</h2>
            <p>가까이 머물렀거나 이동 중 지나간 장소를 한 번에 인증합니다.</p>
          </div>
          <button type="button" className="visit-candidate-close" onClick={onClose} aria-label="닫기">
            <X size={20} />
          </button>
        </header>

        {candidates.length > 0 ? (
          <>
            <div className="visit-candidate-select-all">
              <label>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(event) => selectAllCandidates(event.target.checked)}
                />
                전체 선택
              </label>
              <span>{selectedCount}곳 · 예상 +{expectedXp} XP</span>
            </div>

            <div className="visit-candidate-list">
              {candidates.map((candidate) => (
                <label key={candidate.spotId} className="visit-candidate-item">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(candidate.spotId)}
                    onChange={() => toggleCandidate(candidate.spotId)}
                  />
                  <span className="visit-candidate-icon"><MapPin size={18} /></span>
                  <span className="visit-candidate-copy">
                    <strong>{candidate.spot?.name ?? '이름을 불러오는 중'}</strong>
                    <small>
                      약 {Math.max(0, Math.round(candidate.nearestDistanceM))}m 근접
                      {' · '}
                      {candidate.detectionType === 'PATH_PROXIMITY' ? '이동 중 발견' : '현재 위치 발견'}
                    </small>
                  </span>
                  <span className={`visit-candidate-sync ${candidate.serverVerified ? 'verified' : ''}`}>
                    {candidate.serverVerified ? <CheckCircle2 size={14} /> : <Radio size={14} />}
                    {candidate.serverVerified ? '확인됨' : '동기화 중'}
                  </span>
                </label>
              ))}
            </div>

            <footer className="visit-candidate-actions">
              <p>처음 인증하는 스팟만 장소당 20 XP가 지급됩니다.</p>
              <button
                type="button"
                onClick={confirmSelected}
                disabled={selectedCount === 0 || isConfirming}
              >
                {isConfirming ? '서버에서 확인 중…' : `${selectedCount}곳 일괄 인증`}
              </button>
              {isSyncing && <span className="visit-candidate-uploading">위치 기록을 안전하게 전송 중입니다.</span>}
            </footer>
          </>
        ) : (
          <div className="visit-candidate-empty">
            <MapPin size={34} />
            <strong>현재 인증할 장소가 없습니다.</strong>
            <p>지도를 켜고 포항의 스팟 가까이 이동해 보세요.</p>
          </div>
        )}

        {lastConfirmation?.results?.length > 0 && (
          <div className="visit-confirmation-result" role="status">
            <strong>이번 인증 결과 · +{lastConfirmation.awardedXp} XP</strong>
            <ul>
              {lastConfirmation.results.map((result) => (
                <li key={result.spotId}>
                  <span>{result.spotName}</span>
                  <em>{RESULT_LABELS[result.status] ?? result.status}</em>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
