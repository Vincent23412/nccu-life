# University Student Simulator — Phase 1

以國立政治大學校園生活為背景的單體式大學生模擬器基礎架構。此階段提供可啟動的前後端、資料庫與快取服務、Mock 遊戲 API、知識匯入和可選的 OpenAI 敘事／Embedding 連接。遊戲存檔目前存在記憶體中，重新啟動 Backend 後會清除；完整遊戲規則尚未實作。

## Technology Stack

- Frontend: HTML, CSS, Vanilla JavaScript, Vite
- Backend: Node.js 22, Express, modular monolith
- Data: PostgreSQL 16 + pgvector, Redis 7
- Proxy and local services: Nginx, Docker Compose
- AI: optional OpenAI client; disabled by default
- Package manager: npm workspaces

## Architecture

```mermaid
flowchart LR
  Browser --> Vite[Frontend :5173]
  Vite -->|/api| Nginx[Nginx :8080]
  Nginx --> Backend[Express :3000]
  Backend --> PG[(PostgreSQL + pgvector)]
  Backend --> Redis[(Redis)]
  Backend -. optional .-> LLM[External LLM API]
```

See [docs/architecture.md](docs/architecture.md), [docs/api.md](docs/api.md), [OpenAPI 3.1 spec](docs/openapi.yaml), and [docs/nccu-rag-knowledge.md](docs/nccu-rag-knowledge.md).

## Repository Structure

```text
frontend/                 Vite app and API client
backend/src/               Express routes, controllers, services, repository, config, middleware
backend/scripts/           Knowledge and embedding seed scripts
database/init/             PostgreSQL initialization schema
database/seeds/knowledge/  18 JSON files (108 records, including 57 campus culture entries)
nginx/                     API reverse proxy
docs/                      Architecture and API reference
docker-compose.yml         Nginx, backend, PostgreSQL, Redis
.env.example               Environment template
```

## Requirements and startup

Install Docker Desktop (with Compose) and Node.js 22 or newer with npm. From the repository root:

```sh
cp .env.example .env   # if .env does not exist; edit local values if needed
npm install
# Start backend and infrastructure
docker compose up --build -d
# Run Vite in a second terminal
npm run dev:frontend
```

Open <http://localhost:5173>. Nginx API entry point is <http://localhost:8080/api/health>. Frontend-to-API requests go through Vite proxy `/api` → Nginx → Backend. Backend, PostgreSQL, and Redis do not publish host ports. Compose waits for database/cache health before backend startup; Nginx waits for backend health.

`docker compose down` stops services while preserving named volumes. SQL initialization runs only when PostgreSQL creates a fresh data directory. `docker compose down -v` removes database and Redis data and should be used only when intentionally resetting local data.

## Environment Variables

`.env` is local and ignored by Git. `.env.example` is safe to commit. Backend receives the OpenAI key only as a container environment variable; frontend code never reads it.

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Runtime environment |
| `PORT` | `3000` | Internal backend port |
| `NGINX_PORT` | `8080` | Host published Nginx port |
| `POSTGRES_DB` | `university_simulator` | Database name |
| `POSTGRES_USER` | `simulator` | Database user |
| `POSTGRES_PASSWORD` | `change_me` | Local database password; change outside disposable local use |
| `DATABASE_URL` | `postgresql://simulator:change_me@postgres:5432/university_simulator` | Backend connection string |
| `REDIS_URL` | `redis://redis:6379` | Backend Redis connection string |
| `LLM_PROVIDER` | `openai` | Provider selection |
| `OPENAI_API_KEY` | empty | Backend-only key |
| `LLM_MODEL` | `gpt-4o-mini` | Configurable chat model |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Configurable embedding model |
| `EMBEDDING_DIMENSIONS` | `1536` | Must match the database vector schema and index |
| `AI_ENABLED` | `false` | Prevents paid API calls by default |

Without an API key the app still starts, game API uses mock data, and original knowledge can be imported. Embedding generation requires `AI_ENABLED=true` and a valid key. It is an explicit command, never a Compose startup action.

## Database Initialization

The `pgvector/pgvector:pg16` image runs `database/init/001_schema.sql` on first initialization. It creates `vector`, game tables, knowledge tables, indexes, and a cosine-similarity HNSW index. Health checks query PostgreSQL and Redis. Schema is intentionally a starting point; game APIs do not yet persist into these tables.

## Knowledge Seeding and Embeddings

The knowledge files contain 108 entries. In addition to the original campus, academic, and life seeds, 57 campus history, buildings, urban legends, rumors, student language, dormitory, food, transportation, academic culture, events, animal, and anecdote entries are grouped into 12 topic files. Source URLs and credibility metadata are retained. Unverified folklore is marked for story use and must not be stated as confirmed fact. See [the knowledge base notes](docs/nccu-rag-knowledge.md). No embedding vectors are fabricated.

```sh
docker compose exec backend npm run seed:knowledge
```

To generate real embeddings, set `AI_ENABLED=true` and `OPENAI_API_KEY` in `.env`, recreate the backend so it receives updated settings, then run:

```sh
docker compose exec backend npm run seed:embeddings
```

The knowledge import is idempotent by document ID and separately upserts chunks. Re-run the import after changing a seed. Vector search is implemented in `ragService` and only includes non-null embeddings. Without an OpenAI key, documents and chunks are available in PostgreSQL but vector search will skip them until real embeddings are generated.

## API

See [docs/api.md](docs/api.md) for endpoint payloads, response shapes, error format, and mock limitations. Health checks actual database and Redis connections. Game creation, actions, and events use a process-local mock store; no authentication is implemented.

## Redis Plan

Redis uses AOF persistence (`appendonly yes`, `appendfsync everysec`) and a named volume. `cacheService` supports JSON `get`, TTL-aware `set`, `delete`, and health. Reserved key patterns: `game:{gameId}:state`, `game:{gameId}:actions`, `game:{gameId}:event`, and `lock:game:{gameId}`. PostgreSQL remains the planned source of truth; cache invalidation and distributed locking are not implemented.

## Troubleshooting

- **Vite cannot reach API:** check that `docker compose ps` shows Nginx/backend healthy and that port 8080 is free.
- **Backend unhealthy:** inspect `docker compose logs backend postgres redis`; database/Redis readiness is required before backend startup.
- **Schema changes do not appear:** initialization SQL only runs on an empty database volume. Apply migrations manually or deliberately reset disposable data.
- **Port conflict:** change `NGINX_PORT` in `.env`, then restart Compose.
- **No AI response:** expected while `AI_ENABLED=false`; configure the backend key and set true only when you want API usage.
- **Embedding dimension mismatch:** schema is `vector(1536)`. Change the SQL vector dimension and HNSW index in a coordinated migration before changing the environment variable.

## Current Scope and Next Phase

Not implemented: login, persistent game CRUD, complete event/choice engine, time or stat transitions, full Cache-Aside invalidation, automated RAG-to-AI gameplay orchestration, and production deployment. Suggested next step: persist games and events to PostgreSQL with migrations and repository integration, then add API-level integration coverage for the game flow.
