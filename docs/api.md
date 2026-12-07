# API Reference

Base URL: `http://localhost:8080/api` (through Nginx). All responses are JSON.

Success envelope: `{"success":true,"data":...}`. Error envelope: `{"success":false,"error":{"code":"...","message":"..."}}`.

## Endpoints

| Method | Path | Request | Response data | Mock behavior |
|---|---|---|---|---|
| GET | `/health` | — | `{status,checks:{database,redis}}` | Checks live PostgreSQL and Redis connections; 503 if either fails. |
| POST | `/games` | `{ "playerName":"小明", "major":"政治系" }` | Game record, HTTP 201 | Creates an in-memory game with starter state/actions. `playerName` required. |
| GET | `/games` | — | Array of game summaries | Lists games in this backend process. |
| GET | `/games/:gameId` | — | Game, player, state, current event, actions | 404 if missing. |
| DELETE | `/games/:gameId` | — | `{deleted:true}` | Deletes in-memory game; 404 if missing. |
| GET | `/games/:gameId/actions` | — | Action array `{id,label,description}` | Four starter action choices. |
| POST | `/games/:gameId/actions` | `{ "actionId":"study" }` | `{event,game}` | Adds a demonstration event; does not change stats or time. Invalid action is 400. |
| GET | `/games/:gameId/events` | — | Event history array | Newest first. |
| GET | `/games/:gameId/events/current` | — | Current event | Includes welcome event before the first action. |
| POST | `/games/:gameId/events/:eventId/choices` | `{ "choiceId":"..." }` | New event | Records a demonstration choice; no event-choice engine yet. |

Valid starter action IDs: `attend-class`, `study`, `eat`, `socialize`. Game IDs are UUIDs created by POST `/games`. Games are ephemeral and are lost when the backend restarts. There is no authentication or persistent game CRUD in Phase 1.
