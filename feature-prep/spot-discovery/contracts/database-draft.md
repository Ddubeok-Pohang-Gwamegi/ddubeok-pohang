# Database draft — not an executable migration

This draft must be reconciled with the team's final schema before a new migration is written. Existing migrations must not be edited.

## Existing tables to retain

### profiles

Continue using:

- `experience_point`
- `level`
- `onboarding_completed`

`experience_point` and `level` remain server-controlled. Level is a cached result derived from total XP.

### user_spot_visits

The existing unique constraint on `(user_id, spot_id)` is the primary first-visit guard. Consider adding:

- `verification_method`
- `nearest_distance_m`
- `gps_accuracy_m`
- `earned_xp`
- `confirmation_request_id`
- `exploration_session_id`

Do not hard-delete a spot after it has awarded XP. Prefer `spots.is_active = false` so history and unique visit counts remain stable.

### user_xp_history

Continue associating first-spot XP with `spot_id`. Add or enforce:

- constrained event code such as `FIRST_SPOT_VISIT`
- `event_key`, for example `FIRST_SPOT_VISIT:<spot_uuid>`
- `request_id`
- optional metadata containing rule version and verification method
- unique `(user_id, event_key)`

## spots additions

```text
visit_eligible boolean not null default false
visit_radius_m integer
verification_latitude double precision
verification_longitude double precision
```

Constraints:

- `visit_radius_m > 0` when `visit_eligible = true`
- verification latitude and longitude must be valid coordinates
- display coordinates are used when verification coordinates are null

Newly imported spots should default to ineligible until coordinate and accessibility checks finish.

## exploration_sessions

```text
id uuid primary key
user_id uuid not null
course_id uuid null
status text not null
started_at timestamptz not null
stopped_at timestamptz null
expires_at timestamptz not null
tracking_consent_at timestamptz not null
created_request_id uuid not null
```

Suggested statuses:

```text
tracking
paused
stopped
expired
```

Only the owner and trusted server code should access a session.

## exploration_location_samples

```text
id bigint generated always as identity primary key
session_id uuid not null
latitude double precision not null
longitude double precision not null
accuracy_m numeric not null
speed_mps numeric null
heading_degrees numeric null
observed_at timestamptz not null
received_at timestamptz not null default now()
expires_at timestamptz not null
batch_request_id uuid not null
sample_index integer not null
```

Recommended unique key:

```text
(session_id, batch_request_id, sample_index)
```

Raw samples are temporary verification evidence. They should not become permanent travel history.

## spot_visit_candidates

```text
id uuid primary key
session_id uuid not null
spot_id uuid not null
detection_type text not null
nearest_distance_m numeric not null
best_accuracy_m numeric not null
worst_accuracy_m numeric not null
observed_from timestamptz not null
observed_to timestamptz not null
confidence text not null
status text not null
created_at timestamptz not null
confirmed_at timestamptz null
```

Recommended unique key:

```text
(session_id, spot_id)
```

Suggested statuses:

```text
pending
awarded
already_visited
rejected
expired
```

## request idempotency

Use a durable request ledger or unique request columns for:

- session creation
- location sample batches
- batch confirmation
- session stop

Returning a cached successful response for a retried request is preferable to returning a generic conflict.

## cleanup

A scheduled server process should:

- expire stopped sessions after the selected policy period
- reject unconfirmed candidates after expiry
- delete raw samples after confirmation or expiry
- retain confirmed visits and XP history
- record cleanup failures for operations monitoring

The initial recommendation is immediate raw-sample deletion after all selected candidates are resolved and a maximum 24-hour lifetime for unfinished sessions.
