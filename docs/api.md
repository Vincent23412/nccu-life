# 後端 REST API

本文件依據 `backend/src/controllers`、`services`、`game` 與 `repositories` 的實際實作編寫。機器可讀規格請見 [OpenAPI 3.1](./openapi.yaml)。主線採事件驅動回合制：建立角色後處理事件，不必執行一般 Action。

## 連線方式與回應格式

| 項目 | 說明 |
|---|---|
| 本機 API 網址 | `http://localhost:8080/api` |
| Content-Type | `application/json; charset=utf-8` |
| 遊戲 ID | `POST /games` 回傳的 UUID |
| 身分驗證 | 尚未實作 |

成功回應：

```json
{ "success": true, "data": {} }
```

一般錯誤回應：

```json
{ "success": false, "error": { "code": "GAME_NOT_FOUND", "message": "Game not found" } }
```

## Session 風格遊戲流程

如果前端偏好使用單一 `session_id` 串接流程，可使用以下四個 POST API：

1. `POST /generate-background` 建立遊戲 session 與角色初始資料。
2. `POST /generate-story` 以 `session_id` 取得目前已保存的事件。
3. `POST /resolve-event` 提交選擇，更新數值並取得這題結果。
4. 重複第 2、3 步；完成遊戲後呼叫 `POST /generate-result` 取得畢業結局。

這是現有 `/games` API 的 session 風格介面。遊戲資料仍保存在 PostgreSQL，事件來自建檔時抽選的固定排程；重複呼叫 `/generate-story` 不會重新抽題。原有 `/games` 路由保持可用。
目前測試前端建立遊戲、載入目前事件、提交固定／自訂選擇及畢業時都會呼叫這組 session API；存檔列表與刪除仍使用 `/games` 路由。所有選項都由 AI 產生實際結果與六項屬性變化，固定選項只描述玩家採取的行動。

## 遊戲資料

`GET /games/:gameId` 會回傳完整遊戲物件。建立與列表端點在適用時會使用相同欄位名稱。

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
    "money": 100,
    "energy": 100,
    "stress": 25,
    "happiness": 70,
    "academic": 50,
    "skills": 35,
    "social": 30,
    "experience": 0,
    "credits": 0,
    "mainEventsCompleted": 0,
    "mainEventsTotal": 20,
    "advancedEventsCompleted": 0,
    "randomEventsCompleted": 0,
    "gameStatus": "in_progress",
    "graduationResult": null,
    "semester": "大一上",
    "week": 1,
    "day": 1,
    "period": "Morning",
    "location": "指南宮校門"
  },
  "currentEvent": {
    "id": "940193fd-45fd-413f-9f06-c021c580d638",
    "eventKey": "rainy-morning",
    "type": "MAIN",
    "title": "依排程抽選的主線事件",
    "description": "事件敘述依每局保存的排程而定。",
    "category": "transport",
    "status": "pending",
    "choices": [],
    "choiceId": null,
    "effects": {},
    "createdAt": "2026-12-11T00:00:00.000Z",
    "semesterNumber": 1,
    "eventIndex": 1
  },
  "pendingEvent": { "id": "940193fd-45fd-413f-9f06-c021c580d638", "eventKey": "rainy-morning", "type": "MAIN", "title": "依排程抽選的主線事件", "description": "事件敘述依每局保存的排程而定。", "category": "transport", "status": "pending", "choices": [], "choiceId": null, "effects": {}, "createdAt": "2026-12-11T00:00:00.000Z", "semesterNumber": 1, "eventIndex": 1 },
  "events": [],
  "actionHistory": [],
  "availableActions": [],
  "createdAt": "2026-12-07T13:53:11.640Z"
}
```

六項核心屬性為 `academic`、`skills`、`social`、`stress`、`money`、`experience`，範圍為 0–200；`money` 是抽象資源點數。`energy`、`happiness`、`credits` 及日曆欄位保留作舊版或敘事輔助資料，不參與畢業評級或主線進度。

每個 `Event` 含有 `type`（`MAIN`、`ADVANCED`、`RANDOM`）、`status`、`semesterNumber`、`eventIndex`、選項、選擇結果、`outcome`、`statsBefore`、`statsAfter`、`unlockedAt` 與 `triggeredAt`。進階事件 `locked` 代表尚未解鎖；事件歷史不會列出 locked 或 scheduled 事件。

每局固定 20 個 `MAIN` 事件，依八學期 3、2、3、2、3、2、3、2 的配額於建檔時抽選並持久化。`ADVANCED` 與 `RANDOM` 事件另計，每次主線結算最多排入一個額外事件，額外事件不遞迴觸發。完成第 20 個主線事件且沒有額外事件待處理後自動畢業。`gameStatus` 為 `in_progress` 或 `graduated`。

## 端點一覽

| 方法 | 路徑 | 成功狀態 | 用途 |
|---|---|---:|---|
| GET | `/health` | 200 | 檢查後端、PostgreSQL 與 Redis |
| POST | `/games` | 201 | 建立並保存遊戲 |
| GET | `/games` | 200 | 列出已保存的遊戲 |
| GET | `/games/{gameId}` | 200 | 讀取完整遊戲狀態與紀錄 |
| GET | `/games/{gameId}/graduation` | 200 / 409 | 讀取畢業結算；尚未畢業回傳 `GRADUATION_PENDING` |
| DELETE | `/games/{gameId}` | 200 | 刪除遊戲及其關聯資料 |
| GET | `/games/{gameId}/actions` | 200 | 舊版相容端點，回傳空陣列 |
| POST | `/games/{gameId}/actions` | 409 | 舊版相容端點，回傳 `ACTION_SYSTEM_RETIRED` |
| POST | `/games/{gameId}/narrative` | 200 | 為目前存檔生成 AI 校園故事 |
| GET | `/games/{gameId}/events` | 200 | 依建立時間由新到舊取得事件紀錄 |
| GET | `/games/{gameId}/events/current` | 200 | 取得目前事件；沒有事件時回傳 `null` |
| POST | `/games/{gameId}/events/{eventId}/choices` | 200 | 選擇固定事件選項或提交自訂決定 |
| POST | `/generate-background` | 201 | 建立 session，回傳 `session_id` 與角色背景 |
| POST | `/generate-story` | 200 | 依 session 讀取目前待處理事件 |
| POST | `/resolve-event` | 200 | 將固定選項或自訂決策交由 AI 結算，回傳結果及狀態變化 |
| POST | `/generate-result` | 200 / 409 | 取得畢業結局；未畢業時回傳 `GRADUATION_PENDING` |

路徑參數 `gameId` 必須是 UUID。格式錯誤會回傳 `400 INVALID_GAME_ID`；格式正確但存檔不存在則回傳 `404 GAME_NOT_FOUND`。

## 端點詳細說明

### Session 風格 API

成功回應沿用本專案通用格式 `{ "success": true, "data": ... }`。`session_id` 就是既有的 `gameId` UUID。`knowledge_base_id` 不需要由 client 傳入，RAG 使用後端設定；圖片生成尚未實作，因此 `image` 固定為 `null`。

#### `POST /generate-background`

建立遊戲，並回傳 session ID、政大校園背景、玩家身分與初始進度。完整 20 個主線事件會在建立時抽選並保存。

```json
{ "player_name": "小明", "department": "政治系", "academic_year": 1 }
```

`player_name` 必填；`department` 預設為 `未選擇`；`academic_year` 預設為 1，範圍為 1–4。也接受既有前端欄位 `playerName`、`academicYear`。

#### `POST /generate-story`

請求：`{ "session_id": "<UUID>" }`。回應含 `event_id`、`event_type`、`title`、`event_description`、`options` 和 `game_progress`。`options[].option_id` 可直接傳給 `/resolve-event`。重複呼叫會回傳同一待處理事件。沒有待處理事件時回傳 `event: null`；若已畢業則 `should_generate_result` 為 `true`。

#### `POST /resolve-event`

```json
{
  "session_id": "<UUID>",
  "event": { "event_id": "<目前事件 UUID>" },
  "selected_option": "wait-for-shuttle"
}
```

`selected_option` 可填回傳的 option ID 或選項標籤；自訂文字長度為 3–280 字。固定選項與自訂文字都會交給 AI，依事件、目前數值、歷史選擇及可取得的 RAG Context 產生結果與效果，因此此 API 必須啟用 AI。可帶 `Idempotency-Key`。回應包含 `event_outcome`、`updated_player_state`、`stat_changes`、`current_summary` 和更新後的 `game_progress`。客戶端先呈現結果，再呼叫 `/generate-story` 取得下一題。

#### `POST /generate-result`

請求：`{ "session_id": "<UUID>" }`。遊戲畢業後回傳 `summary`、`final_scores`、`achievements`、`key_decisions`、`ending_type` 及 `ending_title`，內容取自已保存的結算，不會重新呼叫 AI。尚未畢業時回傳 `409 GRADUATION_PENDING`。

curl 範例：

```sh
curl -sS -X POST http://localhost:8080/api/generate-background \
  -H 'Content-Type: application/json' \
  -d '{"player_name":"小明","department":"政治系","academic_year":1}'

SESSION_ID='貼上 session_id'
curl -sS -X POST http://localhost:8080/api/generate-story \
  -H 'Content-Type: application/json' -d "{\"session_id\":\"${SESSION_ID}\"}"

# 使用上一步回傳的 event_id 與 option_id
curl -sS -X POST http://localhost:8080/api/resolve-event \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: turn-1' \
  -d "{\"session_id\":\"${SESSION_ID}\",\"event\":{\"event_id\":\"<EVENT_ID>\"},\"selected_option\":\"<OPTION_ID>\"}"

# 完成所有主線與額外事件後
curl -sS -X POST http://localhost:8080/api/generate-result \
  -H 'Content-Type: application/json' -d "{\"session_id\":\"${SESSION_ID}\"}"
```

### `GET /health`

以 PostgreSQL `SELECT 1` 與 Redis `PING` 檢查依賴服務。

- `200`：後端與資料庫、Redis 均正常。
- `503`：至少一項依賴服務無法使用。

依賴檢查結果會放在 `data.checks`，服務異常時仍會回傳該欄位。

### `POST /games`

在單一資料庫交易中建立角色與初始遊戲狀態。

請求：

```json
{ "playerName": "小明", "department": "政治系", "academicYear": 1 }
```

| 欄位 | 類型 | 必填 | 說明 |
|---|---|---:|---|
| `playerName` | string | 是 | 會去除前後空白，不可為空 |
| `department` | string | 否 | 預設為 `未選擇`；也接受相容舊版用的 `major` |
| `academicYear` | integer | 否 | 必須大於等於 1，預設為 1 |

成功時回傳 `201` 與完整遊戲物件，並附上第一個已抽選的主線事件。初始數值定義在 `backend/src/config/gameRules.js`。欄位驗證失敗時回傳 `400 VALIDATION_ERROR`。

### `GET /games`

依建立時間由新到舊回傳存檔摘要，欄位包括 `gameId`、`player`、`state`、`version` 與 `createdAt`。沒有存檔時回傳 `data: []`。

### `GET /games/{gameId}`

回傳完整遊戲狀態、目前／待處理事件、事件紀錄與畢業結果。舊存檔首次讀取時，後端會在交易與遊戲列鎖內建立並保存 20 題排程，不會在重新整理時重新抽選。`currentEvent` 與 `pendingEvent` 指向目前待處理事件；畢業後兩者為 `null`。

### `GET /games/{gameId}/graduation`

畢業後回傳評級、分數、六項最終數值、稱號及已完成進階事件。尚未完成 20 個主線事件或仍有額外事件待處理時回傳 `409 GRADUATION_PENDING`。結算結果保存在遊戲狀態，不會在重新啟動後端時重算。

### `DELETE /games/{gameId}`

刪除遊戲。PostgreSQL 外鍵級聯會一併刪除角色、狀態、事件紀錄與行動紀錄。

成功回應：`{ "success": true, "data": { "deleted": true } }`。

### 舊版行動端點相容方式

`GET /games/{gameId}/actions` 保留路徑並固定回傳空陣列。`POST /games/{gameId}/actions` 回傳 `409 ACTION_SYSTEM_RETIRED`，不會改數值或進度。前端請移除 Action 選單，改用 `pendingEvent.choices` 或自訂決策推進遊戲。

### `POST /games/{gameId}/actions`

此端點已退役，請改用事件選擇端點。呼叫時會收到 `409 ACTION_SYSTEM_RETIRED`，不會改變遊戲狀態。

### `POST /games/{gameId}/narrative`

根據目前遊戲狀態生成約 250–450 字的繁體中文校園短篇，包含開場、事件轉折與收尾。不會列出或改動遊戲數值。後端會呼叫設定好的 AI 服務之 OpenAI 相容 `POST /responses`，使用 Responses API 的 `instructions`、`input`、`reasoning` 和 `max_output_tokens` 欄位，並從 `output_text` 或 `output` 訊息內容擷取文字。

成功回應會包含 `provider`、`model`、`usage`、`ragChunks` 與 `mock: false`。若知識庫已有向量，最多會加入五筆相似資料；否則仍可在沒有 RAG 內容的情況下生成旁白。必須啟用並設定 AI 服務；API 金鑰只放在後端環境。呼叫可能使用 MyAI 額度。

請求本文可為 `{}`。遊戲頁面的「AI 校園旁白」按鈕會呼叫此端點：

```sh
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/narrative" \
  -H 'Content-Type: application/json' -d '{}'
```

### `GET /games/{gameId}/events`

依建立時間由新到舊回傳遊戲事件。事件含有公開的選項說明與目前是否可選；內部效果及資源門檻不會公開。

### `GET /games/{gameId}/events/current`

回傳目前待處理事件；沒有待處理事件時以 `200` 回傳 `data: null`。

### `POST /games/{gameId}/events/{eventId}/choices`

以固定選項或自訂文字解決待處理事件。**兩種決策都會呼叫 AI**；事件選項只提供玩家行動方向，AI 依事件、六項核心數值、歷史選擇與可取得的 RAG Context 生成實際 `outcome`、進階事件成功狀態及六項數值變化，不套用選項檔案中的預設數值效果。Backend 會驗證並將每項效果限制在 ±10，再套用 0–200 邊界；金錢不得低於 0。AI 呼叫在交易外執行，回應後後端鎖定遊戲並重新驗證版本與事件狀態，再以單一交易儲存結果。解決事件不推進日曆。固定與自訂選擇都可提供 `Idempotency-Key`，重試時回放原結果。AI 未啟用或未設定金鑰時，事件選擇會回傳 AI 設定錯誤，不會退回固定結果。

固定選項請求：

```json
{ "choiceId": "wait-for-shuttle" }
```

自訂決定請求（3–280 字）：

```json
{ "customDecision": "我先陪同學去服務台問清楚，再一起找另一條上山的路。" }
```

兩種欄位必須擇一提供。自訂輸入與 AI 結果會保存於已解決事件中，重載存檔後仍可查看。

成功回應的 `data` 包含更新後的 `game`、選擇的 `choice`、實際 `changes`、已解決的 `event` 與 `eventResolved: true`。自訂決定另外包含 `customDecision: true`；`choice.label` 是玩家輸入，`choice.description` 是 AI 產生的結果。

錯誤：

- `400 INVALID_EVENT_ID`：事件 ID 不是合法 UUID。
- `400 VALIDATION_ERROR`：沒有恰好提供一種選項，或自訂文字不在 3–280 字範圍內。
- `400 INVALID_CHOICE`：選項 ID 不屬於此事件。
- `400 INSUFFICIENT_MONEY` / `INSUFFICIENT_ENERGY`：不符合選項的資源條件。
- `404 EVENT_NOT_FOUND`：此事件不屬於該遊戲。
- `404 GAME_NOT_FOUND`：遊戲不存在。
- `409 EVENT_ALREADY_RESOLVED`：事件已解決，不能再次選擇。
- `503 AI_DISABLED` / `AI_NOT_CONFIGURED`：事件選擇需要已啟用且完成設定的 AI 服務。
- `502 AI_INVALID_RESPONSE`：AI 回傳的自訂決定結果無法使用。

## 錯誤代碼

| 狀態碼 | 代碼 | 說明 |
|---:|---|---|
| 400 | `VALIDATION_ERROR` | 請求本文格式錯誤或缺少必要欄位 |
| 400 | `INVALID_GAME_ID` / `INVALID_EVENT_ID` | 路徑參數 UUID 格式錯誤 |
| 400 | `INVALID_ACTION` / `INVALID_CHOICE` | 行動或選項 ID 不存在 |
| 400 | `ACTION_UNAVAILABLE` | 目前時段無法執行此行動 |
| 400 | `INSUFFICIENT_ENERGY` / `INSUFFICIENT_MONEY` | 行動或選項所需資源不足 |
| 404 | `GAME_NOT_FOUND` | UUID 格式正確，但找不到遊戲存檔 |
| 404 | `EVENT_NOT_FOUND` | 該遊戲中找不到指定事件 |
| 404 | `ROUTE_NOT_FOUND` | API 路徑不存在 |
| 409 | `EVENT_PENDING` | 必須先解決待處理事件 |
| 409 | `EVENT_ALREADY_RESOLVED` | 事件已解決，不能重複選擇 |
| 409 | `GAME_STATE_CHANGED` | AI 評估期間存檔版本改變，請重新讀取事件再提交 |
| 409 | `ACTION_SYSTEM_RETIRED` | Action 已退役，改用事件選擇推進主線 |
| 409 | `GRADUATION_PENDING` | 尚未完成畢業條件 |
| 401 | `AI_PROVIDER_ERROR` | AI 服務拒絕請求；請檢查 API 金鑰與模型設定 |
| 502 | `AI_INVALID_RESPONSE` | AI 回傳的自訂決定結果無效 |
| 503 | `AI_DISABLED` / `AI_NOT_CONFIGURED` | AI 未啟用或尚未設定服務金鑰 |
| 500 | `INTERNAL_ERROR` | 未預期的伺服器錯誤；不會回傳內部細節 |

## curl 範例

```sh
# 建立遊戲存檔
curl -sS -X POST http://localhost:8080/api/games \
  -H 'Content-Type: application/json' \
  -d '{"playerName":"小明","department":"政治系","academicYear":1}'

GAME_ID='貼上建立遊戲時回傳的 ID'

# 讀取遊戲與目前待處理事件
curl -sS "http://localhost:8080/api/games/${GAME_ID}"
curl -sS "http://localhost:8080/api/games/${GAME_ID}/events/current"

# 使用回應中的事件 ID 與其中一個選項 ID 解決事件
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/events/<EVENT_ID>/choices" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 9deed36d-2205-4013-a7eb-f38ba04298e4' \
  -d '{"choiceId":"wait-for-shuttle"}'

# 或輸入自訂決定，由 AI 判斷結果並由後端保存
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/events/<EVENT_ID>/choices" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 3186ebad-6d7f-40d1-92bf-a15531d7a5d8' \
  -d '{"customDecision":"我先陪同學一起找安全可行的解決方式。"}'

# 完成二十個主線事件後讀取畢業結果
curl -sS "http://localhost:8080/api/games/${GAME_ID}/graduation"
```

## 資料保存與功能界線

- PostgreSQL 是遊戲狀態的唯一資料來源。建檔排程、事件選擇與畢業結算會使用資料庫交易。
- 同一遊戲的選項由資料列鎖依序處理。重試選擇可使用 `Idempotency-Key` 回放結果。
- 待處理事件是唯一主線推進方式；已解決事件不能再次選擇。
- Redis 目前只用於健康檢查與快取支援，不負責保存遊戲狀態。
- 遊戲數值與行動規則由後端套用；事件機率可注入隨機來源，以利重現測試情境。
- 尚未實作：真實課表與選課、正式學分累積、登入與多人遊戲。RAG 僅提供 AI 決策和旁白可檢索的知識內容，不會自動轉成遊戲效果。
