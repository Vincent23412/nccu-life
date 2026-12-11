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

## 遊戲事件回合流程

`gameRoutes` 與巢狀的 `eventRoutes` 會先驗證路由識別碼，再將請求交給控制器。`gameService` 協調回合與畢業流程，`gameEngine` 驗證並套用效果，`gameRepository` 負責 SQL 和交易邊界。

新存檔會在同一個 PostgreSQL 交易中完成角色、狀態與 20 題主線事件排程。依八學期 3、2、3、2、3、2、3、2 配額抽取 MAIN 事件並保存順序；第一題設為 pending，其餘為 scheduled。進階事件先保存為 locked，留待條件成立後解鎖。

處理事件選擇時會先鎖定遊戲，再鎖定事件資料列。固定選項必須屬於該事件且仍待處理。MAIN 完成數只在 MAIN 解決時增加；每次主線結算最多排入一個額外事件。額外事件解決後直接進入下一個已保存的 MAIN，不再遞迴抽取額外事件。

玩家也可以輸入自訂事件決定。RAG 與 AI 呼叫在交易外進行；取得結構化結果後，後端鎖定遊戲並重新驗證存檔版本和事件仍待處理。AI 每項核心效果限制在 ±10，且不得修改進度、畢業評級、稱號或系統旗標。結果、玩家輸入、數值前後值與實際變化保存於事件紀錄。事件選擇支援 `Idempotency-Key`。

## 事件挑選

事件分類為 MAIN、ADVANCED、RANDOM。事件內容位於 `config/eventDefinitions.js` 與 `config/advancedEvents.js`，排程與通用效果規則則分別在 `progression.js`、`gameEngine.js`。完成 20 個 MAIN 且沒有待處理額外事件後，系統自動保存畢業評級、最終數值與稱號。事件排程在建立時持久化；舊存檔首次讀取時也會以鎖定交易建立一次排程。

## 資料保存與結構更新

`database/init/001_schema.sql` 會在新 PostgreSQL 資料卷初始化擴充功能、遊戲資料表與知識庫資料表。後端啟動時，`backend/src/config/migrate.js` 會依檔名排序，逐一套用 `database/migrations/` 中尚未執行的 SQL，並將完成的檔名記錄在 `schema_migrations`。`002_core_game_engine.sql` 擴充既有資料表，加入行動紀錄與冪等請求支援，並保留知識庫資料。`003_myai_voyage_embeddings.sql` 新增 Voyage 使用的 1024 維向量欄位和 HNSW 索引，同時保留舊有 1536 維向量欄位。

`004_graduation_gameplay.sql` 新增技能、經驗、主線／額外事件計數、遊戲狀態、畢業結果、事件定義快照和選擇結果欄位。舊版貨幣尺度會換算至 0–200 的抽象資源點數。

PostgreSQL 是遊戲狀態的唯一資料來源。核心六項屬性上下限、初始值、學期配額、隨機事件機率及畢業門檻集中在 `backend/src/config/gameRules.js`。舊 Action GET 回傳空陣列，Action POST 回傳 409 `ACTION_SYSTEM_RETIRED`；一般 Action 不再推進主線。

## 控制器職責

- `gameController` 處理遊戲建立、讀取、刪除、畢業結算、舊 Action 相容路徑與 AI 旁白。
- `eventController` 處理事件歷史、目前事件、固定選項及 AI 評估的自訂決定。
- `healthController` 檢查 PostgreSQL 與 Redis；任一依賴檢查失敗時回傳 `503`。
- 控制器不直接執行 SQL，也不計算遊戲效果；這些工作由資料庫存取層及遊戲規則、服務層負責。
- `eventRoutes` 使用 Express `mergeParams` 掛載於 `/games/:gameId/events` 下，因此處理函式能同時取得上層 `gameId` 與路由中的 `eventId`。

AI 服務預設使用 MyAI168 政大租戶的 OpenAI 相容 API，且不會直接修改遊戲狀態。RAG 使用政大租戶的 Voyage 向量嵌入 API，向量維度為 1024。`003_myai_voyage_embeddings.sql` 會新增獨立向量欄位和 HNSW 索引，保留舊有的 1536 維向量資料。
