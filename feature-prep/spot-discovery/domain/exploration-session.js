import { upsertVisitCandidates } from './candidate-deduplicator.js';

export const EXPLORATION_STATUS = Object.freeze({
  IDLE: 'idle',
  REQUESTING_PERMISSION: 'requesting_permission',
  TRACKING: 'tracking',
  PAUSED: 'paused',
  STOPPED: 'stopped',
  AWAITING_CONFIRMATION: 'awaiting_confirmation',
  COMPLETED: 'completed',
});

export function createExplorationState() {
  return {
    status: EXPLORATION_STATUS.IDLE,
    sessionId: null,
    permission: 'prompt',
    network: 'online',
    lastSample: null,
    bufferedSamples: [],
    candidatesBySpotId: {},
    confirmationResults: [],
    error: null,
  };
}

function requireStatus(state, allowedStatuses, eventType) {
  if (!allowedStatuses.includes(state.status)) {
    throw new Error(`${eventType} is not allowed while session status is ${state.status}`);
  }
}

function pendingCandidates(state) {
  return Object.values(state.candidatesBySpotId).filter(
    (candidate) => candidate.status == null || candidate.status === 'PENDING',
  );
}

export function explorationSessionReducer(state, event) {
  switch (event?.type) {
    case 'REQUEST_PERMISSION':
      requireStatus(
        state,
        [EXPLORATION_STATUS.IDLE, EXPLORATION_STATUS.STOPPED, EXPLORATION_STATUS.COMPLETED],
        event.type,
      );
      return {
        ...createExplorationState(),
        status: EXPLORATION_STATUS.REQUESTING_PERMISSION,
      };

    case 'PERMISSION_GRANTED':
      requireStatus(state, [EXPLORATION_STATUS.REQUESTING_PERMISSION], event.type);
      if (!event.sessionId) throw new TypeError('PERMISSION_GRANTED requires sessionId');
      return {
        ...state,
        status: EXPLORATION_STATUS.TRACKING,
        sessionId: String(event.sessionId),
        permission: 'granted',
        error: null,
      };

    case 'PERMISSION_DENIED':
      requireStatus(state, [EXPLORATION_STATUS.REQUESTING_PERMISSION], event.type);
      return {
        ...state,
        status: EXPLORATION_STATUS.IDLE,
        permission: 'denied',
        error: event.error ?? 'LOCATION_PERMISSION_DENIED',
      };

    case 'NETWORK_CHANGED':
      return {
        ...state,
        network: event.online ? 'online' : 'offline',
      };

    case 'SAMPLE_RECEIVED': {
      requireStatus(state, [EXPLORATION_STATUS.TRACKING], event.type);
      if (!event.sample) throw new TypeError('SAMPLE_RECEIVED requires sample');
      return {
        ...state,
        lastSample: event.sample,
        bufferedSamples: state.network === 'offline'
          ? [...state.bufferedSamples, event.sample]
          : state.bufferedSamples,
      };
    }

    case 'BUFFER_FLUSHED':
      return { ...state, bufferedSamples: [] };

    case 'CANDIDATES_DETECTED':
      requireStatus(
        state,
        [EXPLORATION_STATUS.TRACKING, EXPLORATION_STATUS.PAUSED],
        event.type,
      );
      return {
        ...state,
        candidatesBySpotId: upsertVisitCandidates(
          state.candidatesBySpotId,
          (event.candidates ?? []).map((candidate) => ({ ...candidate, status: 'PENDING' })),
        ),
      };

    case 'PAUSE':
      requireStatus(state, [EXPLORATION_STATUS.TRACKING], event.type);
      return { ...state, status: EXPLORATION_STATUS.PAUSED };

    case 'RESUME':
      requireStatus(state, [EXPLORATION_STATUS.PAUSED], event.type);
      return { ...state, status: EXPLORATION_STATUS.TRACKING };

    case 'STOP':
      requireStatus(
        state,
        [EXPLORATION_STATUS.TRACKING, EXPLORATION_STATUS.PAUSED],
        event.type,
      );
      return {
        ...state,
        status: pendingCandidates(state).length > 0
          ? EXPLORATION_STATUS.AWAITING_CONFIRMATION
          : EXPLORATION_STATUS.COMPLETED,
      };

    case 'CONFIRMATION_COMPLETED': {
      requireStatus(
        state,
        [
          EXPLORATION_STATUS.TRACKING,
          EXPLORATION_STATUS.PAUSED,
          EXPLORATION_STATUS.AWAITING_CONFIRMATION,
        ],
        event.type,
      );
      const candidatesBySpotId = { ...state.candidatesBySpotId };
      for (const result of event.results ?? []) {
        const spotId = String(result.spotId);
        if (!candidatesBySpotId[spotId]) continue;
        candidatesBySpotId[spotId] = {
          ...candidatesBySpotId[spotId],
          status: result.status,
        };
      }
      const wasAwaiting = state.status === EXPLORATION_STATUS.AWAITING_CONFIRMATION;
      const hasPending = Object.values(candidatesBySpotId).some(
        (candidate) => candidate.status === 'PENDING',
      );
      return {
        ...state,
        candidatesBySpotId,
        confirmationResults: [...state.confirmationResults, ...(event.results ?? [])],
        status: wasAwaiting && !hasPending
          ? EXPLORATION_STATUS.COMPLETED
          : state.status,
      };
    }

    case 'FAIL':
      return { ...state, error: event.error ?? 'UNKNOWN_ERROR' };

    default:
      throw new TypeError(`unknown exploration event: ${event?.type ?? '(missing)'}`);
  }
}
