import { isCoordinate } from './geo-distance.js';
import { recommendedVisitRadiusM } from './catalog-audit.js';

export const SPOT_REVIEW_STATUSES = Object.freeze([
  'approved',
  'pending',
  'excluded',
]);

export const DEFAULT_SPOT_POLICY = Object.freeze({
  reviewStatus: 'pending',
  visitEligible: false,
});

function spotId(value) {
  return value?.id == null ? '' : String(value.id);
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function policyCoordinate(policy) {
  const hasLatitude = hasOwn(policy, 'verificationLatitude');
  const hasLongitude = hasOwn(policy, 'verificationLongitude');
  if (!hasLatitude && !hasLongitude) return { provided: false, valid: true };
  if (!hasLatitude || !hasLongitude) return { provided: true, valid: false };
  return {
    provided: true,
    valid: isCoordinate({
      latitude: policy.verificationLatitude,
      longitude: policy.verificationLongitude,
    }),
  };
}

export function validateSpotPolicyOverlay(spots, overlay) {
  const catalogIds = new Set((spots ?? []).map(spotId).filter(Boolean));
  const policies = overlay && typeof overlay === 'object' && !Array.isArray(overlay)
    ? overlay
    : {};
  const errors = [];
  const warnings = [];
  const statusCounts = { approved: 0, pending: 0, excluded: 0 };
  let eligibleCount = 0;

  for (const [id, policy] of Object.entries(policies)) {
    if (!catalogIds.has(id)) {
      warnings.push({ code: 'UNKNOWN_SPOT_ID', spotId: id });
    }
    if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
      errors.push({ code: 'INVALID_POLICY_OBJECT', spotId: id });
      continue;
    }

    const reviewStatus = policy.reviewStatus ?? 'pending';
    if (!SPOT_REVIEW_STATUSES.includes(reviewStatus)) {
      errors.push({ code: 'INVALID_REVIEW_STATUS', spotId: id, value: reviewStatus });
    } else {
      statusCounts[reviewStatus] += 1;
    }

    if (hasOwn(policy, 'visitEligible') && typeof policy.visitEligible !== 'boolean') {
      errors.push({ code: 'INVALID_VISIT_ELIGIBLE', spotId: id });
    }

    if (policy.visitEligible === true) {
      eligibleCount += 1;
      if (reviewStatus !== 'approved') {
        errors.push({ code: 'ELIGIBLE_NOT_APPROVED', spotId: id });
      }
    }
    if (reviewStatus === 'excluded' && policy.visitEligible !== false) {
      errors.push({ code: 'EXCLUDED_MUST_BE_INELIGIBLE', spotId: id });
    }

    if (
      hasOwn(policy, 'visitRadiusM')
      && (!Number.isFinite(policy.visitRadiusM) || policy.visitRadiusM <= 0)
    ) {
      errors.push({ code: 'INVALID_VISIT_RADIUS', spotId: id });
    }

    const coordinate = policyCoordinate(policy);
    if (!coordinate.valid) {
      errors.push({ code: 'INVALID_VERIFICATION_COORDINATE', spotId: id });
    }
  }

  const configuredIds = new Set(Object.keys(policies).filter((id) => catalogIds.has(id)));
  const missingPolicySpotIds = [...catalogIds].filter((id) => !configuredIds.has(id));

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    totalCatalogSpots: catalogIds.size,
    configuredSpotCount: configuredIds.size,
    missingPolicySpotIds,
    unknownPolicySpotIds: warnings
      .filter((warning) => warning.code === 'UNKNOWN_SPOT_ID')
      .map((warning) => warning.spotId),
    statusCounts,
    eligibleCount,
  };
}

export function applySpotPolicyOverlay(
  spots,
  overlay,
  { defaultPolicy = DEFAULT_SPOT_POLICY } = {},
) {
  const policies = overlay && typeof overlay === 'object' && !Array.isArray(overlay)
    ? overlay
    : {};

  return (spots ?? []).map((spot) => {
    const id = spotId(spot);
    const explicitPolicy = policies[id] ?? {};
    const mergedPolicy = {
      ...defaultPolicy,
      ...explicitPolicy,
    };
    const visitRadiusM = mergedPolicy.visitRadiusM ?? recommendedVisitRadiusM(spot);

    return {
      ...spot,
      visitEligible: mergedPolicy.visitEligible === true,
      visitRadiusM,
      verificationLatitude: mergedPolicy.verificationLatitude,
      verificationLongitude: mergedPolicy.verificationLongitude,
      reviewStatus: mergedPolicy.reviewStatus ?? 'pending',
      reviewNote: mergedPolicy.reviewNote ?? '',
    };
  });
}

export function spotPolicyCoverageSummary(spotsWithPolicy) {
  const summary = {
    total: 0,
    eligible: 0,
    approved: 0,
    pending: 0,
    excluded: 0,
    byRadiusM: {},
  };

  for (const spot of spotsWithPolicy ?? []) {
    summary.total += 1;
    if (spot.visitEligible) summary.eligible += 1;
    if (hasOwn(summary, spot.reviewStatus)) summary[spot.reviewStatus] += 1;
    const radiusKey = String(spot.visitRadiusM);
    summary.byRadiusM[radiusKey] = (summary.byRadiusM[radiusKey] ?? 0) + 1;
  }

  return summary;
}
