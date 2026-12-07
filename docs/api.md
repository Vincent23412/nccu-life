# Backend REST API

本文件描述目前 Express Backend 實際提供的 API。正式規格另以 [OpenAPI 3.1](./openapi.yaml) 維護，可匯入 Swagger Editor、Postman 或其他 OpenAPI 工具。

## 連線資訊

| 項目 | 值 |
|---|---|
| 本機 Base URL | `http://localhost:8080/api` |
| 傳輸 | HTTP + JSON (`application/json`) |
| 字元編碼 | UTF-8 |
| 遊戲識別 | `POST /games` 回傳的 UUID `gameId` |
| 認證 | Phase 1 尚未實作 |

本機瀏覽器開發時，Vite 會把 `/api` 轉送至 Nginx；直接呼叫 API 時使用 `localhost:8080`。Backend 的 `3000` port 僅在 Docker internal network 開放。

所有成功回應採以下 envelope：

```json
{
  "success": true,
  "data": {}
}
```

錯誤回應採以下 envelope：

```json
{
  "success": false,
  "error": {
    "code": "GAME_NOT_FOUND",
    "message": "Game not found"
  }
}
```

## 共通資料格式

### Game

```json
{
  "gameId": "15a204c3-45eb-4386-adb0-19d47e95d49f",
  "player": {
    "name": "小明",
    "major": "政治系"
  },
  "state": {
    "money": 5000,
    "energy": 80,
    "stress": 20,
    "happiness": 65,
    "academic": 50,
    "social": 40,
    "credits": 0,
    "semester": "大一上",
    "week": 1,
    "day": 1,
    "period": "早晨",
    "location": "指南宮校門"
  },
  "currentEvent": {
    "id": "welcome",
    "title": "政大生活第一天",
    "description": "新學期開始了，山城裡有許多新鮮事等著你探索。"
  },
  "events": [],
  "actions": [
    { "id": "attend-class", "label": "前往上課", "description": "依照課表前往教室" },
    { "id": "study", "label": "找地方讀書", "description": "安排一段專注讀書時間" },
    { "id": "eat", "label": "吃點東西", "description": "補充體力並喘口氣" },
    { "id": "socialize", "label": "聯絡朋友", "description": "維持與同學的互動" }
  ],
  "createdAt": "2026-12-07T13:53:11.640Z"
}
```

遊戲時間及角色數值目前是預設 Mock Data。數值範圍、時間推進與行動影響尚未實作。

### Event

```json
{
  "id": "637168f3-95dd-4ab5-8bb7-15aef6f3b63f",
  "title": "找地方讀書",
  "description": "你選擇「找地方讀書」。安排一段專注讀書時間。這是 Phase 1 的示範事件，角色數值尚未套用完整變化規則。",
  "createdAt": "2026-12-07T13:54:06.253Z"
}
```

開局的 `welcome` 事件只存在 `currentEvent`，不會列在 `events` 歷史陣列中。玩家執行行動或選擇劇情後，新事件會放在歷史陣列最前面。

## Endpoint 一覽

| Method | Path | 成功狀態 | 用途 |
|---|---|---:|---|
| `GET` | `/health` | 200 | 檢查 Backend、PostgreSQL、Redis |
| `POST` | `/games` | 201 | 建立新遊戲 |
| `GET` | `/games` | 200 | 列出此 Backend process 的存檔 |
| `GET` | `/games/{gameId}` | 200 | 取得單一遊戲完整狀態 |
| `DELETE` | `/games/{gameId}` | 200 | 刪除遊戲 |
| `GET` | `/games/{gameId}/actions` | 200 | 取得可執行行動 |
| `POST` | `/games/{gameId}/actions` | 200 | 執行行動並新增示範事件 |
| `GET` | `/games/{gameId}/events` | 200 | 取得事件歷史 |
| `GET` | `/games/{gameId}/events/current` | 200 | 取得目前事件 |
| `POST` | `/games/{gameId}/events/{eventId}/choices` | 200 | 記錄劇情選項並新增示範事件 |

## API 詳細說明

### `GET /health`

檢查 Backend 對 PostgreSQL 和 Redis 的即時連線。這個 Endpoint 不使用遊戲資料，也不需要認證。

**成功 — `200 OK`**

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "checks": { "database": true, "redis": true }
  }
}
```

**依賴服務未就緒 — `503 Service Unavailable`**

```json
{
  "success": false,
  "data": {
    "status": "degraded",
    "checks": { "database": false, "redis": true }
  }
}
```

`checks` 會分別反映兩項檢查，因此可以用來判斷哪個服務未連線。失敗回應目前仍使用 `data` 欄位，不是通用的 `error` 欄位。

### `POST /games`

建立新的遊戲存檔並回傳初始角色、狀態、開場事件與可用行動。`playerName` 不能是空字串；名稱會去除前後空白。`major` 為選填，未提供或空白時使用「未選擇」。

**Request body**

```json
{
  "playerName": "小明",
  "major": "政治系"
}
```

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---:|---|
| `playerName` | string | 是 | 玩家角色名稱；目前不限制科系選項 |
| `major` | string | 否 | 科系文字；未提供時為 `未選擇`。提供非字串會回傳驗證錯誤 |

**成功 — `201 Created`**

`data` 為完整 Game 物件，格式見 [Game](#game)。`gameId` 是新產生的 UUID。

**驗證失敗 — `400 Bad Request`**

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "playerName is required" }
}
```

### `GET /games`

列出目前 Backend process 中所有遊戲。每個項目是精簡摘要，不含 `currentEvent`、`events` 或 `actions`。

**成功 — `200 OK`**

```json
{
  "success": true,
  "data": [
    {
      "gameId": "15a204c3-45eb-4386-adb0-19d47e95d49f",
      "player": { "name": "小明", "major": "政治系" },
      "state": {
        "money": 5000,
        "energy": 80,
        "stress": 20,
        "happiness": 65,
        "academic": 50,
        "social": 40,
        "credits": 0,
        "semester": "大一上",
        "week": 1,
        "day": 1,
        "period": "早晨",
        "location": "指南宮校門"
      },
      "createdAt": "2026-12-07T13:53:11.640Z"
    }
  ]
}
```

尚無存檔時回傳空陣列 `data: []`。

### `GET /games/{gameId}`

取得單一遊戲完整狀態。`gameId` 必須是先前 `POST /games` 建立的 ID。

**Path parameter**

| 名稱 | 型別 | 說明 |
|---|---|---|
| `gameId` | UUID string | 遊戲存檔 ID |

**成功 — `200 OK`**：回傳完整 Game 物件。

**找不到遊戲 — `404 Not Found`**

```json
{
  "success": false,
  "error": { "code": "GAME_NOT_FOUND", "message": "Game not found" }
}
```

### `DELETE /games/{gameId}`

從目前 Backend 的記憶體 Mock Store 刪除遊戲。這項操作會一併移除與該遊戲關聯的事件（目前皆為記憶體資料）。

**成功 — `200 OK`**

```json
{ "success": true, "data": { "deleted": true } }
```

找不到 ID 時回傳共通的 `404 GAME_NOT_FOUND`。

### `GET /games/{gameId}/actions`

取得此遊戲目前可用的行動。Phase 1 所有存檔會回傳同一組預設行動。

**成功 — `200 OK`**

```json
{
  "success": true,
  "data": [
    { "id": "attend-class", "label": "前往上課", "description": "依照課表前往教室" },
    { "id": "study", "label": "找地方讀書", "description": "安排一段專注讀書時間" },
    { "id": "eat", "label": "吃點東西", "description": "補充體力並喘口氣" },
    { "id": "socialize", "label": "聯絡朋友", "description": "維持與同學的互動" }
  ]
}
```

遊戲不存在時回傳 `404 GAME_NOT_FOUND`。

### `POST /games/{gameId}/actions`

執行一個可用行動，新增一筆示範事件，並更新 `currentEvent`。此階段**不會**扣除體力、改變金錢、推進時間或觸發完整劇情規則。

**Request body**

```json
{ "actionId": "study" }
```

可用 `actionId`：

| ID | 顯示名稱 | 描述 |
|---|---|---|
| `attend-class` | 前往上課 | 依照課表前往教室 |
| `study` | 找地方讀書 | 安排一段專注讀書時間 |
| `eat` | 吃點東西 | 補充體力並喘口氣 |
| `socialize` | 聯絡朋友 | 維持與同學的互動 |

**成功 — `200 OK`**

`data.event` 是新事件；`data.game` 是更新後的完整 Game 物件。

```json
{
  "success": true,
  "data": {
    "event": {
      "id": "637168f3-95dd-4ab5-8bb7-15aef6f3b63f",
      "title": "找地方讀書",
      "description": "你選擇「找地方讀書」。安排一段專注讀書時間。這是 Phase 1 的示範事件，角色數值尚未套用完整變化規則。",
      "createdAt": "2026-12-07T13:54:06.253Z"
    },
    "game": { "gameId": "15a204c3-45eb-4386-adb0-19d47e95d49f", "player": {}, "state": {}, "currentEvent": {}, "events": [], "actions": [], "createdAt": "2026-12-07T13:53:11.640Z" }
  }
}
```

上例為縮寫示意；實際 `data.game` 含完整 Game 欄位。

**錯誤**

- `400 VALIDATION_ERROR`：缺少 `actionId`、內容為空，或不是字串。
- `400 INVALID_ACTION`：`actionId` 不在目前可用行動中。
- `404 GAME_NOT_FOUND`：`gameId` 不存在。

Controller 會先確認遊戲存在，再驗證 `actionId`，因此不存在的遊戲會先回傳 404。

```json
{
  "success": false,
  "error": { "code": "INVALID_ACTION", "message": "Unknown actionId" }
}
```

### `GET /games/{gameId}/events`

取得遊戲事件歷史，依最新建立時間優先排列。剛建立遊戲且尚未行動時，回傳空陣列；開場 `welcome` 事件只由 `/events/current` 提供。

**成功 — `200 OK`**

```json
{
  "success": true,
  "data": [
    {
      "id": "637168f3-95dd-4ab5-8bb7-15aef6f3b63f",
      "title": "找地方讀書",
      "description": "你選擇「找地方讀書」。安排一段專注讀書時間。這是 Phase 1 的示範事件，角色數值尚未套用完整變化規則。",
      "createdAt": "2026-12-07T13:54:06.253Z"
    }
  ]
}
```

遊戲不存在時回傳 `404 GAME_NOT_FOUND`。

### `GET /games/{gameId}/events/current`

取得目前事件。新遊戲在尚未採取行動時回傳 `welcome` 開場事件；行動或選擇劇情後，回傳最新事件。

**成功 — `200 OK`**：回傳一個 Event 物件。

遊戲不存在時回傳 `404 GAME_NOT_FOUND`。

### `POST /games/{gameId}/events/{eventId}/choices`

記錄玩家對某事件的選擇，新增一筆示範事件，並將其設為目前事件。現階段不會驗證 `eventId` 是否為該遊戲的真實事件，也沒有預先定義的選項清單或遊戲狀態變更。

**Path parameters**

| 名稱 | 型別 | 說明 |
|---|---|---|
| `gameId` | UUID string | 遊戲存檔 ID |
| `eventId` | string | 玩家正在回應的事件 ID；目前只會記錄在描述中 |

**Request body**

```json
{ "choiceId": "ask-friend-for-notes" }
```

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---:|---|
| `choiceId` | string | 是 | 玩家所選選項 ID；目前接受任意非空值 |

**成功 — `200 OK`**：回傳新建立的 Event。

**錯誤**

- `400 VALIDATION_ERROR`：`choiceId` 缺少、空白或不是字串。
- `404 GAME_NOT_FOUND`：遊戲不存在；Controller 會先檢查遊戲，再驗證 `choiceId`。

## 錯誤代碼

| HTTP 狀態 | Code | 情況 |
|---:|---|---|
| 400 | `VALIDATION_ERROR` | 建立遊戲欄位錯誤，或行動／劇情選擇缺少有效 ID |
| 400 | `INVALID_ACTION` | 行動 ID 不存在 |
| 404 | `GAME_NOT_FOUND` | `gameId` 不存在 |
| 404 | `ROUTE_NOT_FOUND` | API 路徑不存在 |
| 500 | `INTERNAL_ERROR` | 未預期的 Backend 錯誤；回應不會揭露內部錯誤細節 |
| 503 | — | `/health` 的 PostgreSQL 或 Redis 檢查未通過 |

一般錯誤格式：

```json
{
  "success": false,
  "error": { "code": "ROUTE_NOT_FOUND", "message": "API route not found" }
}
```

## curl 範例

```sh
# Health check
curl -i http://localhost:8080/api/health

# 建立遊戲
curl -i -X POST http://localhost:8080/api/games \
  -H 'Content-Type: application/json' \
  -d '{"playerName":"小明","major":"政治系"}'

# 將上一步回傳的 gameId 填入
GAME_ID='15a204c3-45eb-4386-adb0-19d47e95d49f'

# 讀取遊戲、行動與歷史事件
curl -i "http://localhost:8080/api/games/${GAME_ID}"
curl -i "http://localhost:8080/api/games/${GAME_ID}/actions"
curl -i "http://localhost:8080/api/games/${GAME_ID}/events"

# 執行行動
curl -i -X POST "http://localhost:8080/api/games/${GAME_ID}/actions" \
  -H 'Content-Type: application/json' \
  -d '{"actionId":"study"}'
```

## Phase 1 限制

- 遊戲資料存在 Backend process 的 In-memory Mock Store；重啟 Backend 後會清空，且多個 Backend instance 之間不共享資料。
- PostgreSQL Schema 已建立，但上述遊戲 API 尚未使用資料庫 CRUD。
- Redis 健康檢查與 Cache Service 已建立，遊戲 API 尚未套用快取。
- 不提供登入、使用者權限、分頁、排序查詢參數或正式的事件選項驗證。
- 行動與選項只建立示範事件，尚無正式時間推進、角色數值計算或 AI 劇情流程。
