# 系統架構

本應用採模組化單體架構。Vite 在主機上提供前端；前端的 `/api` 代理會連至 8080 埠的 Nginx，再由 Nginx 將 API 請求轉送至 Compose 網路中的 Express 後端。PostgreSQL 保存遊戲狀態、事件紀錄與行動紀錄。Redis 提供快取與健康檢查用途，但不參與遊戲狀態正確性的維護。

```mermaid
flowchart LR
  Browser[瀏覽器] --> Vite[前端 / Vite :5173]
  Vite -->|/api 代理| Nginx[Nginx :8080]
  Nginx --> Backend[Express 後端 :3000]
  Backend --> PostgreSQL[(PostgreSQL + pgvector)]
  Backend --> Redis[(Redis AOF / 健康檢查)]
  Backend -. 選用，AI_ENABLED .-> LLM[外部語言模型與向量嵌入 API]
  Seed[知識庫匯入腳本] --> PostgreSQL
```

## 遊戲行動流程

`gameRoutes` 與巢狀的 `eventRoutes` 會先驗證路由識別碼，再將請求交給控制器。控制器驗證 HTTP 請求內容並整理回應格式。`gameService` 負責協調遊戲流程；`gameEngine` 的純規則函式會驗證行動條件、計算效果、推進行事曆並挑選符合條件的事件。`gameRepository` 負責 SQL 與交易邊界。

一次遊戲行動會在同一個 PostgreSQL 交易中完成：

1. 使用 `SELECT ... FOR UPDATE` 鎖定遊戲資料列，避免同一存檔的狀態同時被多個請求修改。
2. 檢查選用的 `Idempotency-Key`；若該請求已完成，回傳先前保存的結果。
3. 載入目前狀態，依資源、地點和時段驗證行動，再套用效果並推進時間。
4. 保存遊戲狀態、學年與版本，並新增行動紀錄及可能觸發的事件。
5. 將回應快照保存到行動紀錄後提交交易。

處理事件選擇時會先鎖定遊戲，再鎖定事件資料列。選項必須屬於該遊戲、仍待處理，且符合當下資源條件。套用選項效果不會再消耗一個時段；更新遊戲狀態與解決事件會在同一個交易中完成。重複解決同一事件會回傳衝突錯誤。

玩家也可以輸入自訂事件決定。AI 呼叫會在資料庫交易之前進行；取得結構化結果後，後端才鎖定遊戲並再次確認事件仍待處理。金錢效果最多增減 500，其他屬性最多增減 10，且仍受一般屬性上下限限制。玩家輸入與 AI 結果會和事件選項一起保存。

## 事件挑選

事件目錄固定包含 20 個主要事件題目，另有獨立的額外隨機事件池與特殊條件事件池。引擎會先檢查特殊條件，例如體力過低且壓力偏高，或金錢所剩不多。若沒有特殊事件觸發，再檢查 20 個主要事件；主要事件也沒有觸發時，才可能檢查額外隨機事件。額外隨機事件與特殊事件不計入 20 個主要事件。若同一事件池中有多個事件符合條件，會依設定觸發機率加權挑選，避免清單順序影響結果。每次行動最多開啟一個事件；待處理事件解決後，後續行動仍可能觸發新事件。事件 ID 會記錄在存檔中，且單次遊戲觸發規則可避免同一事件重複出現。

## 資料保存與結構更新

`database/init/001_schema.sql` 會在新 PostgreSQL 資料卷初始化擴充功能、遊戲資料表與知識庫資料表。後端啟動時，`backend/src/config/migrate.js` 會依檔名排序，逐一套用 `database/migrations/` 中尚未執行的 SQL，並將完成的檔名記錄在 `schema_migrations`。`002_core_game_engine.sql` 擴充既有資料表，加入行動紀錄與冪等請求支援，並保留知識庫資料。`003_myai_voyage_embeddings.sql` 新增 Voyage 使用的 1024 維向量欄位和 HNSW 索引，同時保留舊有 1536 維向量欄位。

PostgreSQL 是遊戲狀態的唯一資料來源。資料庫存取層會載入遊戲狀態、待處理或最新事件，以及近期行動紀錄。資料庫約束與服務層驗證會共同確保數值範圍。Redis 快取與分散式鎖目前不管理遊戲狀態。

## 控制器職責

- `gameController` 處理遊戲建立、讀取、刪除、可用行動、行動提交與 AI 旁白，並驗證請求內容、讀取 `Idempotency-Key` 和整理 HTTP 回應。
- `eventController` 處理事件歷史、目前事件、固定選項及 AI 評估的自訂決定。
- `healthController` 檢查 PostgreSQL 與 Redis；任一依賴檢查失敗時回傳 `503`。
- 控制器不直接執行 SQL，也不計算遊戲效果；這些工作由資料庫存取層及遊戲規則、服務層負責。
- `eventRoutes` 使用 Express `mergeParams` 掛載於 `/games/:gameId/events` 下，因此處理函式能同時取得上層 `gameId` 與路由中的 `eventId`。

AI 服務預設使用 MyAI168 政大租戶的 OpenAI 相容 API，且不會直接修改遊戲狀態。RAG 使用政大租戶的 Voyage 向量嵌入 API，向量維度為 1024。`003_myai_voyage_embeddings.sql` 會新增獨立向量欄位和 HNSW 索引，保留舊有的 1536 維向量資料。
