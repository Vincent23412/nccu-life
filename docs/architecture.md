# Architecture

The application is a modular monolith. Vite runs on the host; its `/api` proxy reaches Nginx on port 8080, and Nginx forwards API requests to the Express backend on the Compose network. PostgreSQL stores game state, event history, and action history. Redis remains available for cache and health checks but is not part of game correctness.

```mermaid
flowchart LR
  Browser --> Vite[Frontend / Vite :5173]
  Vite -->|/api proxy| Nginx[Nginx :8080]
  Nginx --> Backend[Express :3000]
  Backend --> PostgreSQL[(PostgreSQL + pgvector)]
  Backend --> Redis[(Redis AOF / health)]
  Backend -. optional, AI_ENABLED .-> LLM[External LLM / Embedding API]
  Seed[Knowledge seed scripts] --> PostgreSQL
```

## Game action flow

`gameRoutes` and nested `eventRoutes` validate route identifiers and delegate to controllers. Controllers validate the HTTP payload and shape response envelopes. `gameService` owns gameplay orchestration; pure rule functions in `gameEngine` validate action requirements, calculate effects, advance the calendar, and select eligible events. `gameRepository` owns SQL and transaction boundaries.

An action runs in one PostgreSQL transaction:

1. Lock the game row with `SELECT ... FOR UPDATE`, serializing mutations for that game.
2. Check the optional `Idempotency-Key`; return the saved result if this request already committed.
3. Load the current state, validate the action against resources, location, and period, then apply effects and advance time.
4. Persist the state, academic year, and game version; insert action history and any triggered event.
5. Save the response snapshot on the action-history row and commit.

Event choices follow the same game lock, then lock the event row. A choice must belong to that game, remain pending, and meet its current resource requirements. Applying the choice changes state without consuming another period; resolving the event and updating state happen in the same transaction. A second attempt to resolve the same event returns a conflict.

## Event selection

The catalog contains exactly 20 main event questions, plus separate supplementary-random and special-condition pools. The engine evaluates exceptional special conditions first, such as a combined low-energy/high-stress state or nearly depleted funds. If no special event triggers, it evaluates the 20-question main pool; if no main event triggers, it can evaluate the supplementary random pool. These additional random and special events are not counted among the 20 main questions. If multiple events in a pool qualify, one is selected proportionally to its configured trigger probability, avoiding array-order bias. A single action opens at most one event, which keeps the existing pending-event/choice flow intact. Event IDs are recorded and once-per-game rules prevent repeat triggers.

## Persistence and migrations

`database/init/001_schema.sql` initializes a fresh PostgreSQL volume with extensions and the base game and knowledge tables. On startup, `backend/src/config/migrate.js` applies sorted files from `database/migrations/` once, recording completed names in `schema_migrations`. Migration `002_core_game_engine.sql` extends existing tables and adds durable action history and idempotency support. It preserves the knowledge corpus.

The game state is PostgreSQL's source of truth. The game repository loads the state, pending/latest event, and recent action history for API responses. Database constraints enforce numeric bounds in addition to service-level validation. Redis caching and distributed locks are not currently used for game state.

## Controller responsibilities

- `gameController` handles game CRUD, available actions, and action submissions. It validates request data, reads `Idempotency-Key`, and maps service results to HTTP responses.
- `eventController` handles event history, current event, and choice submissions.
- `healthController` checks PostgreSQL and Redis and returns `503` if a dependency check fails.
- Controllers do not issue SQL or calculate gameplay effects; those responsibilities belong to repository and engine/service layers.
- `eventRoutes` is mounted under `/games/:gameId/events` with Express `mergeParams`, so handlers receive parent `gameId` and route `eventId`.

The AI service remains optional and does not mutate game state. RAG retrieval searches chunks with non-null embeddings. The database vector column and HNSW index use 1536 dimensions; changing that requires a coordinated migration.
