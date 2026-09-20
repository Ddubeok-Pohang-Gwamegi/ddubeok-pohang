export const XP_PER_FIRST_SPOT = 20;

export const LEVEL_THRESHOLDS = Object.freeze([
  Object.freeze({ level: 1, name: '방구석 탈출러', requiredXp: 0, requiredSpots: 0 }),
  Object.freeze({ level: 2, name: '집 앞 산책러', requiredXp: 60, requiredSpots: 3 }),
  Object.freeze({ level: 3, name: '동네 한바퀴', requiredXp: 200, requiredSpots: 10 }),
  Object.freeze({ level: 4, name: '골목 탐험가', requiredXp: 500, requiredSpots: 25 }),
  Object.freeze({ level: 5, name: '뚜벅이 여행자', requiredXp: 1_000, requiredSpots: 50 }),
  Object.freeze({ level: 6, name: '바닷바람을 즐기는 자', requiredXp: 1_800, requiredSpots: 90 }),
  Object.freeze({ level: 7, name: '포항 탐험대장', requiredXp: 3_000, requiredSpots: 150 }),
  Object.freeze({ level: 8, name: '뚜벅 포항 마스터', requiredXp: 5_000, requiredSpots: 250 }),
]);

function requireNonNegativeInteger(value, fieldName) {
  if (!Number.isInteger(value) || value < 0) {
    throw new TypeError(`${fieldName} must be a non-negative integer`);
  }
}

export function xpForNewSpotCount(newSpotCount) {
  requireNonNegativeInteger(newSpotCount, 'newSpotCount');
  return newSpotCount * XP_PER_FIRST_SPOT;
}

export function levelForTotalXp(totalXp) {
  requireNonNegativeInteger(totalXp, 'totalXp');

  for (let index = LEVEL_THRESHOLDS.length - 1; index >= 0; index -= 1) {
    const threshold = LEVEL_THRESHOLDS[index];
    if (totalXp >= threshold.requiredXp) return threshold;
  }

  return LEVEL_THRESHOLDS[0];
}

export function levelSummary(totalXp) {
  const current = levelForTotalXp(totalXp);
  const next = LEVEL_THRESHOLDS.find((entry) => entry.level === current.level + 1) ?? null;

  if (!next) {
    return {
      totalXp,
      level: current.level,
      levelName: current.name,
      currentLevelXp: current.requiredXp,
      nextLevelXp: null,
      xpIntoLevel: totalXp - current.requiredXp,
      xpToNextLevel: null,
      progress: 1,
      isMaxLevel: true,
    };
  }

  const levelSpan = next.requiredXp - current.requiredXp;
  const xpIntoLevel = totalXp - current.requiredXp;

  return {
    totalXp,
    level: current.level,
    levelName: current.name,
    currentLevelXp: current.requiredXp,
    nextLevelXp: next.requiredXp,
    xpIntoLevel,
    xpToNextLevel: next.requiredXp - totalXp,
    progress: levelSpan === 0 ? 1 : xpIntoLevel / levelSpan,
    isMaxLevel: false,
  };
}

export function applyFirstSpotAwards(totalXp, newSpotCount) {
  requireNonNegativeInteger(totalXp, 'totalXp');
  const awardedXp = xpForNewSpotCount(newSpotCount);
  const nextTotalXp = totalXp + awardedXp;

  return {
    previous: levelSummary(totalXp),
    awardedXp,
    newSpotCount,
    next: levelSummary(nextTotalXp),
  };
}

export function applyConfirmationResults(totalXp, results) {
  requireNonNegativeInteger(totalXp, 'totalXp');
  const awardedSpotIds = new Set();
  const countsByStatus = {};

  for (const result of results ?? []) {
    const status = String(result?.status ?? 'UNKNOWN');
    countsByStatus[status] = (countsByStatus[status] ?? 0) + 1;
    if (status === 'AWARDED' && result?.spotId != null) {
      awardedSpotIds.add(String(result.spotId));
    }
  }

  return {
    ...applyFirstSpotAwards(totalXp, awardedSpotIds.size),
    awardedSpotIds: [...awardedSpotIds],
    countsByStatus,
  };
}
