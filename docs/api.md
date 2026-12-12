# 政大生活模擬器 API

所有遊戲操作都使用 session ID 串接。遊戲狀態、事件排程、選擇結果和畢業結算保存在 PostgreSQL。

## 共通規格

- 本機 API：`http://localhost:8080/api`
- Request/Response：JSON，`Content-Type: application/json`
- 成功回應：`{ "success": true, "data": ... }`
- 錯誤回應：`{ "success": false, "error": { "code": "...", "message": "..." } }`
- `session_id` 是建立遊戲時回傳的 UUID。
- 身分驗證尚未實作。

## 遊戲流程

1. `POST /generate-background` 建立 session 與玩家角色。
2. `POST /generate-story` 取得目前題目與選項。
3. 玩家選擇預設選項或輸入自訂行動；`POST /resolve-event` 呼叫 AI 結算並回傳結果。
4. 前端先顯示本題結果，再次呼叫 `/generate-story` 取得下一題。
5. 完成 20 個主線事件及待處理額外事件後，`POST /generate-result` 取得畢業結算。

前端存檔列表使用 `POST /list-sessions`，刪除存檔使用 `POST /delete-session`。所有遊戲端點均採 session 風格，不再提供舊版 `/games/...` 路由或 Action API。

## 端點一覽

| 方法 | 路徑 | 成功狀態 | 用途 |
|---|---|---:|---|
| GET | `/health` | 200 / 503 | 檢查 Backend、PostgreSQL、Redis |
| POST | `/generate-background` | 201 | 建立角色、背景與 session |
| POST | `/generate-story` | 200 | 讀取目前待處理事件及 session 狀態 |
| POST | `/resolve-event` | 200 | 使用 AI 結算固定選項或自訂行動 |
| POST | `/generate-result` | 200 / 409 | 讀取畢業結算 |
| POST | `/list-sessions` | 200 | 列出存檔 |
| POST | `/delete-session` | 200 | 刪除存檔 |
| POST | `/generate-narrative` | 200 | 產生 AI 校園旁白 |

## API 詳細規格

### `POST /generate-background`

建立 session。後端會同步抽選並持久化完整的 20 題主線事件計畫；此 API 不會每次呼叫都重新抽題。

Request：

```json
{
  "player_name": "小明",
  "department": "政治系",
  "academic_year": 1
}
```

`player_name` 必填；`department` 預設為 `未選擇`；`academic_year` 範圍為 1–4，預設為 1。也接受既有表單欄位 `playerName` 和 `academicYear`。

Response `data` 包含 `session_id`、政大校園 `background`、`player_identity`、`life_goal`、`game_progress` 和 `image`。目前背景文字由後端提供，未使用 AI 生成；圖片功能尚未實作，`image` 為 `null`。RAG Knowledge Base 由後端環境設定，不需傳 `knowledge_base_id`。

### `POST /generate-story`

Request：

```json
{ "session_id": "<UUID>" }
```

Response `data` 包含玩家身分、`player_state`、事件歷史、`game_progress` 和目前題目。題目包含 `event_id`、`event_type`、`title`、`event_description` 及 `options`。每個 option 有 `option_id`、`label`、`description`、`available`。重複呼叫會讀取同一個待處理事件，不會改變狀態或抽取新題。

遊戲結束時 `event` 為 `null`，`should_generate_result` 為 `true`。事件排程固定 20 個 MAIN 題目，八學期分配為 3、2、3、2、3、2、3、2；ADVANCED 與 RANDOM 額外事件另計。

### `POST /resolve-event`

結算目前事件。固定選項與自訂行動**都會呼叫 AI**：選項只描述玩家的行動方向，AI 依事件、目前數值、歷史選擇與可取得的 RAG Context 產生本次結果及數值變化。沒有固定效果 fallback。

Request：

```json
{
  "session_id": "<UUID>",
  "event": { "event_id": "<目前事件 UUID>" },
  "selected_option": "wait-for-shuttle"
}
```

`selected_option` 可填 option ID 或標籤；自訂文字長度為 3–280 字。可加 `Idempotency-Key`，相同金鑰重試會回放已保存結果。

Response `data` 包含 `event_outcome`、`updated_player_state`、`stat_changes`、`current_summary`、`game_progress` 及 `should_generate_result`。Backend 只接受六項核心屬性的合法變化，絕對值每項最多 ±10，之後再套用 0–200 上下限；AI 不能改學期、事件進度、畢業評級、稱號或其他存檔欄位。AI 請求在資料庫交易外執行，結果回來後會鎖定存檔並重新驗證版本。

AI 關閉或未設定 API Key 時回傳 `503 AI_DISABLED` 或 `503 AI_NOT_CONFIGURED`；不會套用預設效果。若有帶向量的知識片段，RAG 最多提供 5 段 context。

### `POST /generate-result`

Request：`{ "session_id": "<UUID>" }`。

遊戲畢業後回傳已保存的 `summary`、`final_scores`、`achievements`、`key_decisions`、`ending_type`、`ending_title` 和 `graduation`。結局直接讀取已保存評級，不重新呼叫 AI。尚未完成所有主線與額外事件時回傳 `409 GRADUATION_PENDING`。

### `POST /list-sessions`

Request：`{}`。回傳 `{ "sessions": [...] }`，每筆包含 `session_id`、`player_identity`、`player_state`、`game_progress`、`game_status`、`created_at`。

### `POST /delete-session`

Request：`{ "session_id": "<UUID>" }`。成功回傳 `{ "deleted": true }`，PostgreSQL 會一併刪除存檔的關聯資料。未知 UUID 回傳 `404 SESSION_NOT_FOUND`。

### `POST /generate-narrative`

Request：`{ "session_id": "<UUID>" }`。生成繁體中文 AI 校園旁白，回應包含 `text`、`provider`、`model` 及 `ragChunks`。RAG 沒有可用知識片段時仍會生成旁白，但不會據此捏造校園事實。

### `GET /health`

`200` 表示 Backend、PostgreSQL 和 Redis 正常；`503` 表示至少一項依賴服務無法使用。

## cURL 範例

```sh
curl -sS -X POST http://localhost:8080/api/generate-background \
  -H 'Content-Type: application/json' \
  -d '{"player_name":"小明","department":"政治系","academic_year":1}'

SESSION_ID='貼上回應中的 session_id'

curl -sS -X POST http://localhost:8080/api/generate-story \
  -H 'Content-Type: application/json' \
  -d "{\"session_id\":\"${SESSION_ID}\"}"

# 以 generate-story 回應中的 event_id、option_id 結算一題
curl -sS -X POST http://localhost:8080/api/resolve-event \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: turn-1' \
  -d "{\"session_id\":\"${SESSION_ID}\",\"event\":{\"event_id\":\"<EVENT_ID>\"},\"selected_option\":\"<OPTION_ID>\"}"

# 完成所有事件後讀取畢業結局
curl -sS -X POST http://localhost:8080/api/generate-result \
  -H 'Content-Type: application/json' \
  -d "{\"session_id\":\"${SESSION_ID}\"}"
```
