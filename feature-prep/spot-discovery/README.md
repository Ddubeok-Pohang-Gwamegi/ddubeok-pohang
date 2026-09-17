# Spot discovery XP prototype

This directory is an isolated preparation area for the spot-discovery XP feature. Nothing under this directory is imported by the current application, and it has no Supabase, React, or map-component dependency.

The product rules and integration sequence are documented in [`../../doc/spot-discovery-xp-plan.md`](../../doc/spot-discovery-xp-plan.md).

## Implemented

- Fixed first-visit XP and eight-level policy
- Multi-level jump and post-level-8 accumulation
- Haversine point distance
- Minimum distance from a spot to the path between two GPS samples
- Location sample validation and interpolation safeguards
- Direct and pass-by candidate detection independent of course and transport mode
- Candidate deduplication
- Stateful sample-stream discovery engine
- Bounded offline sample buffer with failed-batch restoration
- Exploration-session state reducer
- Browser geolocation adapter with stale-watch recovery
- Batch confirmation result summarization
- API, type, and database contract drafts
- Read-only 344-spot catalog audit and radius recommendation tool
- Non-destructive spot policy overlay and review coverage validation
- Grid spatial index with full-scan equivalence tests
- GPS track replay and sampling-interval miss comparison
- Deterministic fixtures and Node tests

## Explicitly not implemented here

- Imports into the current application
- Supabase migrations or RPC deployment
- Authentication or RLS integration
- Persistent GPS storage
- React UI
- Changes to `MapView`, `KakaoMap`, `useGeolocation`, `Profile`, or `SpotBottomSheet`
- Changes to the existing 344-spot data

## Run tests

From the repository root:

```powershell
node --test feature-prep/spot-discovery/tests/*.test.js
```

The tests use only Node built-ins. No package installation or `package.json` change is required.

To run a small vehicle pass-by simulation:

```powershell
node feature-prep/spot-discovery/examples/simulate-track.js
```

To audit the current 344-spot catalog without modifying it:

```powershell
node feature-prep/spot-discovery/tools/audit-current-catalog.js
```

Add `--json` to print the complete machine-readable audit, including per-spot flags.

To replay the curved-path fixture at different sampling intervals:

```powershell
node feature-prep/spot-discovery/tools/replay-track.js curvedPass
```

To compare 10,000 full-catalog proximity queries with the spatial index:

```powershell
node feature-prep/spot-discovery/tools/benchmark-spatial-index.js 10000
```

To validate review-policy coverage for the current catalog:

```powershell
node feature-prep/spot-discovery/tools/check-policy-overlay.js
```

## Integration rule

The client-side detector exists to provide responsive feedback. It is not an XP authority. The server must recalculate evidence, enforce one award per `(user_id, spot_id)`, and update visits, XP history, total XP, and the final level in one transaction.

## Known platform boundary

The browser adapter tracks only while the web application is able to run. Mobile browsers do not guarantee GPS callbacks after screen lock or background suspension. Full background tracking is outside this prototype and may require a native application or wrapper.
