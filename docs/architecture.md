# Architecture

A modular monolith runs one Express process. Vite runs on the host; its `/api` proxy reaches Nginx on port 8080, and Nginx forwards API traffic to the backend on the Compose network. PostgreSQL and Redis have no published host ports. PostgreSQL is the source of truth for future persistence; Redis is a cache only. Current game endpoints use an in-memory repository to keep the API usable before game persistence is implemented.

```mermaid
flowchart LR
  Browser --> Vite[Frontend / Vite :5173]
  Vite -->|/api proxy| Nginx[Nginx :8080]
  Nginx --> Backend[Express modular monolith :3000]
  Backend --> PostgreSQL[(PostgreSQL + pgvector)]
  Backend --> Redis[(Redis AOF)]
  Backend -. optional, AI_ENABLED .-> LLM[External LLM / Embedding API]
  Seed[Knowledge seed scripts] --> PostgreSQL
```

Backend modules separate routes, controllers, services, repositories, config, and middleware. The AI service returns mock story text unless explicitly enabled and configured. It never writes game state. RAG retrieval only searches chunks with non-null embeddings. The database vector column and HNSW index are fixed at 1536 dimensions; changing the embedding dimension requires a coordinated schema/index migration.

## Controller responsibilities

- `gameController` handles game creation, listing, lookup, deletion, action listing, and action submission. It validates HTTP input, selects status codes, and shapes the common JSON response envelope.
- `eventController` handles event history, current-event lookup, and choice submission. It checks that a game exists and validates the choice payload before calling `eventService`.
- `healthController` checks PostgreSQL and Redis directly, returning `200` when both checks pass and `503` otherwise.
- Controllers pass game or event operations to services. The game/event services use an in-memory repository in Phase 1; controllers do not perform SQL, Redis, AI, or game-stat calculations.
- `eventRoutes` is mounted under `/games/:gameId/events` with Express `mergeParams`, so event handlers receive the parent `gameId` and route-specific `eventId`.

`database/init/001_schema.sql` runs on first PostgreSQL volume initialization. To rerun it on an existing volume, apply the SQL manually; do not remove a volume if its contents matter.
