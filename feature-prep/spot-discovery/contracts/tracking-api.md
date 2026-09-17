# Tracking API draft

This document fixes behavior, not final URL or RPC names. Authentication is required for every operation. The user identity always comes from the verified access token, never from a request-body `userId`.

## Start exploration

```text
startExplorationSession(optionalCourseId, requestId)
```

Response:

```json
{
  "sessionId": "uuid",
  "status": "tracking",
  "startedAt": "ISO-8601",
  "samplePolicy": {
    "maximumAccuracyM": 60,
    "maximumInterpolationGapMs": 30000,
    "staleWatchThresholdMs": 15000
  }
}
```

`optionalCourseId` only provides UI context. It does not limit which nearby spots are eligible.

## Append location samples

```text
appendLocationSamples(sessionId, samples, requestId)
```

Rules:

- Accept a bounded batch, recommended maximum 50 samples.
- Reject samples outside the owning active session.
- Store device observation time and server receipt time separately.
- Deduplicate retried sample batches by `requestId`.
- Recalculate candidates on the server.
- Never accept client-computed distance or confidence as authoritative.

Response:

```json
{
  "acceptedSamples": 8,
  "rejectedSamples": 1,
  "newCandidates": [
    {
      "spotId": "uuid",
      "detectionType": "PATH_PROXIMITY",
      "nearestDistanceM": 12.4,
      "confidence": "HIGH"
    }
  ]
}
```

## Get candidates

```text
getVisitCandidates(sessionId)
```

Returns pending candidates belonging to the authenticated user. Already visited spots may be returned as informational results but must not be selectable for XP.

## Confirm candidates in a batch

```text
confirmSpotVisits(sessionId, selectedSpotIds, requestId)
```

The server must process this operation in one transaction:

1. Lock or otherwise serialize the user's XP update.
2. Verify the session and stored location evidence.
3. Insert only new `(user_id, spot_id)` visits.
4. Insert one XP event for each new visit.
5. Add `new visit count × 20` to total XP.
6. Recalculate the final level from total XP.
7. Return a result for every selected spot.

Response:

```json
{
  "requestId": "uuid",
  "results": [
    { "spotId": "uuid-1", "status": "AWARDED", "awardedXp": 20 },
    { "spotId": "uuid-2", "status": "ALREADY_VISITED", "awardedXp": 0 }
  ],
  "awardedSpotCount": 1,
  "awardedXp": 20,
  "totalXp": 1020,
  "previousLevel": 4,
  "level": 5
}
```

The same `requestId` must return the original result without awarding XP again.

## Stop exploration

```text
stopExplorationSession(sessionId, requestId)
```

Stopping prevents new samples but leaves pending candidates confirmable until expiry. Recommended expiry is 24 hours after the session stops.

## Exploration summary

```text
getExplorationSummary()
```

Response fields:

```text
totalXp
level
levelName
nextLevelXp nullable
uniqueVisitedSpotCount
totalEligibleSpotCount
pendingCandidateCount
```

## Idempotency and concurrency

- Session start, sample batch, confirmation, and stop requests each carry a UUID request ID.
- A unique constraint must back idempotency; an in-memory check is insufficient.
- `(user_id, spot_id)` must be unique.
- XP history must independently prevent duplicate first-spot events.
- Level is derived from the final total XP rather than incremented one level at a time.
