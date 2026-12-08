# Backend REST API — Phase 2

API based on the implementation in `backend/src/controllers`, `services`, `game`, and `repositories`. Machine-readable spec: [OpenAPI 3.1](./openapi.yaml).

## Connection and Response Format

| Property | Value |
|---|---|
| Local Base URL | `http://localhost:8080/api` |
| Content type | `application/json; charset=utf-8` |
| Game ID | UUID returned by `POST /games` |
| Authentication | Not implemented |

Success response:

```json
{ "success": true, "data": {} }
```

Standard error response:

```json
{ "success": false, "error": { "code": "GAME_NOT_FOUND", "message": "Game not found" } }
```

## Game Data

`GET /games/:gameId` returns the full game object. List and create endpoints use the same field names where applicable.

```json
{
  "gameId": "6bd2ee1b-8427-4e68-beb1-62175a6068e3",
  "version": 0,
  "player": {
    "name": "小明",
    "department": "政治系",
    "major": "政治系",
    "academicYear": 1
  },
  "state": {
    "money": 10000,
    "energy": 100,
    "stress": 20,
    "happiness": 70,
    "academic": 50,
    "social": 30,
    "credits": 0,
    "semester": "第一學期",
    "week": 1,
    "day": 1,
    "period": "Morning",
    "location": "指南宮校門"
  },
  "currentEvent": null,
  "pendingEvent": null,
  "events": [],
  "actionHistory": [],
  "availableActions": [],
  "createdAt": "2026-12-07T13:53:11.640Z"
}
```

`day` is 1–7 (Monday–Sunday). `period` is `Morning`, `Afternoon`, `Evening`, or `Night`. `semester` is `第一學期` or `第二學期`. After the second semester's 18th week, `academicYear` increases by one. Bounded stats (`energy`, `stress`, `happiness`, `academic`, `social`) stay within 0–100. `money` and `credits` are not capped; expenses cannot take money below zero.

Each `Event` has `id`, `eventKey`, `title`, `description`, `category`, `status` (`pending` or `resolved`), `choices`, `choiceId`, `effects`, and `createdAt`. Event choices expose `id`, `label`, `description`, and `available`; rule effects and resource requirements stay on the backend.

The rule catalog has exactly 20 main event questions. Supplementary random events and special-condition events are separate pools and do not count toward those 20. Special events are checked first when exceptional state conditions match (for example, very low energy combined with high stress, or nearly depleted funds). If no special event triggers, the engine checks the 20-question main pool; if no main event triggers, it can check the supplementary random pool. At most one event is opened per action; after a pending event is resolved, later actions can trigger another. When several events in a pool qualify, selection is weighted by configured trigger probability rather than array order.

Each available `Action` has `id`, `name`, `label`, `description`, `periods`, `availablePeriods`, `requirements`, and `timeCost`. Actions are filtered against the current period and resources. The server applies all costs and effects.

## Endpoint Summary

| Method | Path | Success | Purpose |
|---|---|---:|---|
| GET | `/health` | 200 | Check Backend, PostgreSQL, Redis |
| POST | `/games` | 201 | Create a persisted game |
| GET | `/games` | 200 | List persisted games |
| GET | `/games/{gameId}` | 200 | Load full game and histories |
| DELETE | `/games/{gameId}` | 200 | Delete a game and its cascaded data |
| GET | `/games/{gameId}/actions` | 200 | Get actions currently legal for the state |
| POST | `/games/{gameId}/actions` | 200 | Apply one action in a database transaction |
| POST | `/games/{gameId}/narrative` | 200 | Generate an on-demand AI campus narration for the current save |
| GET | `/games/{gameId}/events` | 200 | Get event history, newest first |
| GET | `/games/{gameId}/events/current` | 200 | Get current event or `null` |
| POST | `/games/{gameId}/events/{eventId}/choices` | 200 | Resolve a pending event choice |

All `gameId` path parameters must be UUIDs. A malformed ID returns `400 INVALID_GAME_ID`; a valid UUID with no saved game returns `404 GAME_NOT_FOUND`.

## Endpoint Details

### `GET /health`

Checks PostgreSQL with `SELECT 1` and Redis with `PING`.

- `200`: `{ "success": true, "data": { "status": "ok", "checks": { "database": true, "redis": true } } }`
- `503`: `{ "success": false, "data": { "status": "degraded", "checks": { "database": false, "redis": true } } }`

The health response keeps its dependency details under `data` even when degraded.

### `POST /games`

Create a new character and initial game state in a single database transaction.

Request:

```json
{ "playerName": "小明", "department": "政治系", "academicYear": 1 }
```

| Field | Type | Required | Behavior |
|---|---|---:|---|
| `playerName` | string | Yes | Trimmed; cannot be empty |
| `department` | string | No | Defaults to `未選擇`; `major` is accepted as a backwards-compatible alias |
| `academicYear` | integer | No | Must be at least 1; defaults to 1 |

Returns `201` and the complete Game object. Initial values are set in `backend/src/config/gameRules.js`. No welcome event is created; `currentEvent` and `pendingEvent` are initially null.

Validation errors return `400 VALIDATION_ERROR`.

### `GET /games`

Return saved game summaries ordered by most recently created first. Summaries include `gameId`, `player`, `state`, `version`, and `createdAt`. Returns `data: []` when there are no saved games.

### `GET /games/{gameId}`

Return the full persisted game state, available actions, current/pending event, action history, and event history. The latest pending event is `currentEvent`; if no event is pending, the most recently triggered event is returned, or null when no event has occurred.

### `DELETE /games/{gameId}`

Delete the game. PostgreSQL foreign-key cascades remove its character, state, event history, and action history.

Success response: `{ "success": true, "data": { "deleted": true } }`.

### `GET /games/{gameId}/actions`

Return only actions currently available for this game. An action is excluded when its time period or resource requirements are not met. An unresolved event blocks all ordinary actions, so the endpoint returns an empty array until the event is resolved.

Action IDs:

| ID | Action |
|---|---|
| `attend-class` | Attend Class |
| `study` | Study |
| `eat` | Eat |
| `join-club-activity` | Join Club Activity |
| `work-part-time` | Work Part-time |
| `exercise` | Exercise |
| `sleep` | Sleep |
| `hang-out` | Hang Out with Friends |

### `POST /games/{gameId}/actions`

Apply an action, its stat/location effects, time progression, possible rule event, and action-history row in one transaction. A game row lock serializes concurrent operations for the same save.

Request:

```json
{ "actionId": "study" }
```

Optional header:

```http
Idempotency-Key: 31c54a16-4f73-415e-ae0f-22942774a341
```

Reusing the same key for the same game returns the original action result and does not apply the action twice. The key is scoped to a game. Clients should generate a new key for a new action.

Success `data`:

```json
{
  "game": { "gameId": "6bd2ee1b-8427-4e68-beb1-62175a6068e3", "state": {}, "pendingEvent": null },
  "action": { "id": "study", "name": "Study", "label": "找地方讀書", "description": "安排一段專注讀書時間。" },
  "changes": {
    "energy": -12,
    "stress": 4,
    "academic": 7,
    "happiness": -1,
    "location": { "from": "指南宮校門", "to": "中正圖書館" },
    "time": {
      "from": { "semester": "第一學期", "week": 1, "day": 1, "period": "Morning" },
      "to": { "semester": "第一學期", "week": 1, "day": 1, "period": "Afternoon" }
    }
  },
  "triggeredEvent": null
}
```

`game` is the complete updated Game object; above it is abbreviated. `changes` contains effective deltas after stat clamping. `triggeredEvent` is either a pending Event or null.

Errors:

- `400 INVALID_ACTION`: unknown action ID.
- `400 ACTION_UNAVAILABLE`: action is not available during the current period.
- `400 INSUFFICIENT_ENERGY` / `INSUFFICIENT_MONEY`: requirements are not met.
- `409 EVENT_PENDING`: resolve the pending event first.
- `404 GAME_NOT_FOUND`: no saved game has that UUID.

### `POST /games/{gameId}/narrative`

Generate a short Traditional Chinese campus narration from the current game state. Unlike rule events, this endpoint calls the configured AI provider and does not modify game state. It returns `provider`, `model`, `usage`, `ragChunks`, and `mock: false` on a real model response. If the knowledge base has embeddings, up to five matching chunks are included; otherwise the narration still works without RAG context. AI must be enabled and configured; provider errors (such as invalid credentials or unsupported model IDs) are returned to the caller.

Request body may be `{}`. The in-game “AI 校園旁白” button calls this endpoint. Provider usage may consume MyAI credits or other configured provider quota.

```sh
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/narrative" \
  -H 'Content-Type: application/json' -d '{}'
```

### `GET /games/{gameId}/events`

Return all events for the game, newest first. Events include their public choice descriptions and whether each choice is currently available. Internal choice effects and resource thresholds are not exposed.

### `GET /games/{gameId}/events/current`

Return the pending event, otherwise the most recent event. When no event has occurred, returns `200` with `data: null`.

### `POST /games/{gameId}/events/{eventId}/choices`

Resolve a pending event. Choice application, state update, event resolution, and result persistence happen in one transaction. Event resolution does not advance time. After resolution, ordinary actions become available again.

Request:

```json
{ "choiceId": "wait-for-shuttle" }
```

Success `data` contains the updated `game`, selected `choice`, effective `changes`, resolved `event`, and `eventResolved: true`.

Errors:

- `400 INVALID_EVENT_ID`: malformed event UUID.
- `400 VALIDATION_ERROR`: missing or blank `choiceId`.
- `400 INVALID_CHOICE`: this choice ID is not part of the event.
- `400 INSUFFICIENT_MONEY` / `INSUFFICIENT_ENERGY`: choice requirements are not met.
- `404 EVENT_NOT_FOUND`: event does not belong to this game.
- `409 EVENT_ALREADY_RESOLVED`: event has already been selected; choices cannot be submitted twice.
- `404 GAME_NOT_FOUND`: game does not exist.

## Error Codes

| Status | Code | Meaning |
|---:|---|---|
| 400 | `VALIDATION_ERROR` | Invalid request body or missing required field |
| 400 | `INVALID_GAME_ID` / `INVALID_EVENT_ID` | Malformed UUID path parameter |
| 400 | `INVALID_ACTION` / `INVALID_CHOICE` | Unknown rule ID |
| 400 | `ACTION_UNAVAILABLE` | Action cannot be taken in the current period |
| 400 | `INSUFFICIENT_ENERGY` / `INSUFFICIENT_MONEY` | Action or choice resource requirement not met |
| 404 | `GAME_NOT_FOUND` | Game UUID is valid but no game exists |
| 404 | `EVENT_NOT_FOUND` | Event does not exist for the requested game |
| 404 | `ROUTE_NOT_FOUND` | API path does not exist |
| 409 | `EVENT_PENDING` | Resolve event before another action |
| 409 | `EVENT_ALREADY_RESOLVED` | A resolved event cannot be selected again |
| 401 | `AI_PROVIDER_ERROR` | The configured AI provider rejected the request; check developer key and model |
| 503 | `AI_DISABLED` / `AI_NOT_CONFIGURED` | AI is disabled or no provider key is configured |
| 500 | `INTERNAL_ERROR` | Unexpected server error; internal details are not returned |

## curl Examples

```sh
# Create a persisted game
curl -sS -X POST http://localhost:8080/api/games \
  -H 'Content-Type: application/json' \
  -d '{"playerName":"小明","department":"政治系","academicYear":1}'

GAME_ID='paste-game-id-here'

# Load game and currently available actions
curl -sS "http://localhost:8080/api/games/${GAME_ID}"
curl -sS "http://localhost:8080/api/games/${GAME_ID}/actions"

# Execute an action; use a fresh key for each user action
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/actions" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 31c54a16-4f73-415e-ae0f-22942774a341' \
  -d '{"actionId":"attend-class"}'

# Resolve an event using its returned ID and one of the returned choice IDs
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/events/<EVENT_ID>/choices" \
  -H 'Content-Type: application/json' \
  -d '{"choiceId":"wait-for-shuttle"}'
```

## Persistence and Phase 2 Boundaries

- PostgreSQL is the source of truth. Game creation, action effects/time/event/history, and event-choice updates use transactions.
- Per-game row locks serialize concurrent actions and choices. `Idempotency-Key` also prevents duplicate action application when a client retries.
- A pending event blocks actions. A resolved event cannot be selected again.
- Redis remains for health/cache only; it does not own game state.
- Game values and actions are deterministic. Event probabilities use an injectable random generator for repeatable tests.
- LLM/RAG story generation, class schedules, true course selection, credit acquisition, semester progression beyond the calendar, graduation, authentication, and multiplayer are not implemented.
