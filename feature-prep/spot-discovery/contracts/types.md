# Domain contracts

These names describe the isolated prototype. Final Supabase and UI names may change during integration, but their meanings should remain stable.

## SpotForDetection

```ts
type SpotForDetection = {
  id: string;
  latitude: number;
  longitude: number;
  verificationLatitude?: number;
  verificationLongitude?: number;
  visitRadiusM: number;
  visitEligible: boolean;
  isActive: boolean;
};
```

Verification coordinates take precedence over display coordinates. This allows a park label to remain at its visual center while its visit point is placed at a public entrance or accessible road.

## LocationSample

```ts
type LocationSample = {
  latitude: number;
  longitude: number;
  accuracyM: number;
  observedAtMs: number;
  speedMps?: number | null;
  headingDegrees?: number | null;
  altitudeM?: number | null;
  altitudeAccuracyM?: number | null;
};
```

`observedAtMs` is the device observation time. A server must also add its own receipt time and reject timestamps that are implausibly old or in the future.

## VisitCandidate

```ts
type VisitCandidate = {
  spotId: string;
  detectionType: 'DIRECT_PROXIMITY' | 'PATH_PROXIMITY';
  nearestDistanceM: number;
  bestAccuracyM: number;
  worstAccuracyM: number;
  observedFromMs: number;
  observedToMs: number;
  segmentFraction?: number;
  confidence: 'HIGH' | 'STANDARD';
  status?: 'PENDING' | ConfirmationStatus;
};
```

`PATH_PROXIMITY` means the trusted segment between two samples passed within the spot radius. It does not imply walking; normal bus and taxi movement is eligible.

## ConfirmationStatus

```ts
type ConfirmationStatus =
  | 'AWARDED'
  | 'ALREADY_VISITED'
  | 'INSUFFICIENT_EVIDENCE'
  | 'SPOT_INACTIVE'
  | 'SPOT_NOT_ELIGIBLE'
  | 'INVALID_SESSION';
```

Only `AWARDED` contributes 20 XP. A repeated `spotId` in a response must still count once at most.

## LevelSummary

```ts
type LevelSummary = {
  totalXp: number;
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  levelName: string;
  currentLevelXp: number;
  nextLevelXp: number | null;
  xpIntoLevel: number;
  xpToNextLevel: number | null;
  progress: number;
  isMaxLevel: boolean;
};
```

At level 8, `nextLevelXp` and `xpToNextLevel` are `null`, `progress` is `1`, and `totalXp` remains uncapped.
