# 後端 REST API

本文件依據 `backend/src/controllers`、`services`、`game` 與 `repositories` 的實際實作編寫。機器可讀規格請見 [OpenAPI 3.1](./openapi.yaml)。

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

`day` 為 1–7，分別代表星期一至星期日。`period` 可為 `Morning`、`Afternoon`、`Evening` 或 `Night`。`semester` 可為 `第一學期` 或 `第二學期`。第二學期第 18 週結束後，`academicYear` 會增加 1。`energy`、`stress`、`happiness`、`academic`、`social` 的範圍為 0–100。`money` 和 `credits` 沒有上限，但金錢支出不會讓餘額低於 0。

每個 `Event` 含有 `id`、`eventKey`、`title`、`description`、`category`、`status`（`pending` 或 `resolved`）、`choices`、`choiceId`、`effects` 與 `createdAt`。事件選項會公開 `id`、`label`、`description` 和 `available`；實際效果與資源門檻不會公開。

事件目錄有 20 個主要事件題目，另設額外隨機事件池與特殊條件事件池，不計入這 20 題。引擎會優先檢查特殊事件；若無事件觸發，再依序檢查主要事件與額外隨機事件。每次行動最多開啟一個事件。待處理事件解決後，後續行動仍可能觸發其他事件。同一事件池有多個符合條件時，會依設定的觸發機率加權挑選。

每個可用 `Action` 含有 `id`、`name`、`label`、`description`、`periods`、`availablePeriods`、`requirements` 和 `timeCost`。後端會依目前時段與資源篩選行動，並負責套用花費與效果。

## 端點一覽

| 方法 | 路徑 | 成功狀態 | 用途 |
|---|---|---:|---|
| GET | `/health` | 200 | 檢查後端、PostgreSQL 與 Redis |
| POST | `/games` | 201 | 建立並保存遊戲 |
| GET | `/games` | 200 | 列出已保存的遊戲 |
| GET | `/games/{gameId}` | 200 | 讀取完整遊戲狀態與紀錄 |
| DELETE | `/games/{gameId}` | 200 | 刪除遊戲及其關聯資料 |
| GET | `/games/{gameId}/actions` | 200 | 取得目前可執行的行動 |
| POST | `/games/{gameId}/actions` | 200 | 在資料庫交易中執行一個行動 |
| POST | `/games/{gameId}/narrative` | 200 | 為目前存檔生成 AI 校園故事 |
| GET | `/games/{gameId}/events` | 200 | 依建立時間由新到舊取得事件紀錄 |
| GET | `/games/{gameId}/events/current` | 200 | 取得目前事件；沒有事件時回傳 `null` |
| POST | `/games/{gameId}/events/{eventId}/choices` | 200 | 選擇固定事件選項或提交自訂決定 |

路徑參數 `gameId` 必須是 UUID。格式錯誤會回傳 `400 INVALID_GAME_ID`；格式正確但存檔不存在則回傳 `404 GAME_NOT_FOUND`。

## 端點詳細說明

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

成功時回傳 `201` 與完整遊戲物件。初始數值定義在 `backend/src/config/gameRules.js`。建立存檔時不會建立歡迎事件，`currentEvent` 與 `pendingEvent` 起始值皆為 `null`。欄位驗證失敗時回傳 `400 VALIDATION_ERROR`。

### `GET /games`

依建立時間由新到舊回傳存檔摘要，欄位包括 `gameId`、`player`、`state`、`version` 與 `createdAt`。沒有存檔時回傳 `data: []`。

### `GET /games/{gameId}`

回傳完整遊戲狀態、可用行動、目前／待處理事件、行動紀錄與事件紀錄。有待處理事件時，該事件也是 `currentEvent`；若沒有待處理事件，`currentEvent` 為最近觸發的事件，從未觸發時則為 `null`。

### `DELETE /games/{gameId}`

刪除遊戲。PostgreSQL 外鍵級聯會一併刪除角色、狀態、事件紀錄與行動紀錄。

成功回應：`{ "success": true, "data": { "deleted": true } }`。

### `GET /games/{gameId}/actions`

只回傳此存檔目前可執行的行動。若時段不符或資源不足，行動不會出現在清單內。尚有待處理事件時，所有一般行動都會被阻擋，因此回傳空陣列。

目前的行動 ID：

| ID | 行動 |
|---|---|
| `attend-class` | 前往上課 |
| `study` | 找地方讀書 |
| `eat` | 吃點東西 |
| `join-club-activity` | 參加社團活動 |
| `work-part-time` | 打工 |
| `exercise` | 運動一下 |
| `sleep` | 回宿舍休息 |
| `hang-out` | 和朋友聚一聚 |

### `POST /games/{gameId}/actions`

在同一個交易中套用行動的屬性與地點效果、推進時間、可能建立規則事件，並新增行動紀錄。同一遊戲的並行請求會由遊戲資料列鎖依序處理。

請求：

```json
{ "actionId": "study" }
```

可選標頭：

```http
Idempotency-Key: 31c54a16-4f73-415e-ae0f-22942774a341
```

同一遊戲重複使用相同金鑰時，伺服器會回傳原本的行動結果，不會重複套用效果。金鑰只在同一遊戲範圍內生效；每次新行動都應產生新金鑰。

成功的 `data` 會包含更新後的 `game`、執行的 `action`、實際 `changes` 及 `triggeredEvent`。數值變化會反映屬性上下限套用後的實際差異；`triggeredEvent` 為待處理事件或 `null`。

錯誤：

- `400 INVALID_ACTION`：未知的行動 ID。
- `400 ACTION_UNAVAILABLE`：目前時段無法執行此行動。
- `400 INSUFFICIENT_ENERGY` / `INSUFFICIENT_MONEY`：資源不足。
- `409 EVENT_PENDING`：請先處理待處理事件。
- `404 GAME_NOT_FOUND`：找不到該 UUID 的存檔。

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

回傳待處理事件，若沒有待處理事件則回傳最近事件。從未發生事件時，以 `200` 回傳 `data: null`。

### `POST /games/{gameId}/events/{eventId}/choices`

以固定選項或自訂文字解決待處理事件。自訂決定會由 AI 產生結果敘述與金錢、體力、壓力、快樂、課業、社交等數值效果。後端會將金錢變化限制在最多增減 500，其他數值最多增減 10；屬性仍受 0–100 的一般範圍限制。AI 呼叫完成後，後端會鎖定遊戲並再次確認事件仍待處理，再以單一交易保存效果與玩家輸入。解決事件不會推進時間；完成後一般行動會重新開放。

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
- `503 AI_DISABLED` / `AI_NOT_CONFIGURED`：自訂決定需要已啟用且完成設定的 AI 服務。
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

# 讀取遊戲與目前可執行的行動
curl -sS "http://localhost:8080/api/games/${GAME_ID}"
curl -sS "http://localhost:8080/api/games/${GAME_ID}/actions"

# 執行行動；每個新行動請產生不同的 Idempotency-Key
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/actions" \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 31c54a16-4f73-415e-ae0f-22942774a341' \
  -d '{"actionId":"attend-class"}'

# 使用回應中的事件 ID 與其中一個選項 ID 解決事件
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/events/<EVENT_ID>/choices" \
  -H 'Content-Type: application/json' \
  -d '{"choiceId":"wait-for-shuttle"}'

# 或輸入自訂決定，由 AI 判斷結果並由後端保存
curl -sS -X POST "http://localhost:8080/api/games/${GAME_ID}/events/<EVENT_ID>/choices" \
  -H 'Content-Type: application/json' \
  -d '{"customDecision":"我先陪同學一起找安全可行的解決方式。"}'
```

## 資料保存與功能界線

- PostgreSQL 是遊戲狀態的唯一資料來源。建立遊戲、行動效果與時間推進、事件紀錄及事件選擇會使用資料庫交易。
- 同一遊戲的行動與選項會透過資料列鎖依序處理。用戶端重試行動時，可使用 `Idempotency-Key` 避免重複套用效果。
- 待處理事件會阻擋一般行動；已解決事件不能再次選擇。
- Redis 目前只用於健康檢查與快取支援，不負責保存遊戲狀態。
- 遊戲數值與行動規則由後端套用；事件機率可注入隨機來源，以利重現測試情境。
- 尚未實作：自動將所有 RAG 知識套用到遊戲流程、課表與真實選課、取得學分、完整學期規則、畢業、登入與多人遊戲。
