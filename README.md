# 政大大學生模擬器

以國立政治大學校園生活為背景的大學生模擬器，提供遊戲存檔、回合行動、時間推進、事件選擇、自訂決定與 AI 校園旁白。

## 技術架構

- 前端：HTML、CSS、原生 JavaScript、Vite
- 後端：Node.js 22、Express、模組化單體架構
- 資料：PostgreSQL 16、pgvector、Redis 7
- 反向代理與本機服務：Nginx、Docker Compose
- AI：OpenAI 相容 API，可選啟用
- 套件管理：npm workspaces

```mermaid
flowchart LR
  Browser[瀏覽器] --> Vite[前端 / Vite :5173]
  Vite -->|/api| Nginx[Nginx :8080]
  Nginx --> Backend[Express 後端 :3000]
  Backend --> PG[(PostgreSQL + pgvector)]
  Backend --> Redis[(Redis)]
  Backend -. 選用 .-> LLM[外部語言模型與向量嵌入 API]
```

詳細說明請參考[架構文件](docs/architecture.md)、[API 文件](docs/api.md)、[OpenAPI 3.1 規格](docs/openapi.yaml)與[政大 RAG 知識庫說明](docs/nccu-rag-knowledge.md)。

## 專案目錄

```text
frontend/                 Vite 前端與 API 用戶端
backend/src/              Express 路由、控制器、服務、資料庫存取與設定
backend/scripts/          知識匯入與向量嵌入腳本
database/init/            PostgreSQL 初始化結構
database/seeds/knowledge/ 知識庫 JSON 檔（108 筆資料）
nginx/                    API 反向代理設定
docs/                     架構、API 與知識庫文件
docker-compose.yml        Nginx、後端、PostgreSQL、Redis 服務設定
.env.example              環境變數範本
```

## 環境需求與啟動

請安裝 Docker Desktop（含 Compose）、Node.js 22 以上版本與 npm。在專案根目錄執行：

```sh
cp .env.example .env   # 尚無 .env 時建立，並依需要修改設定
npm install
docker compose up --build -d
npm run dev:frontend
```

前端網址：<http://localhost:5173>。API 健康檢查網址：<http://localhost:8080/api/health>。前端透過 Vite 的 `/api` 代理連至 Nginx，再轉送至後端。後端、PostgreSQL 與 Redis 不會直接發布到主機連接埠。Compose 會等待資料庫與 Redis 健康後再啟動後端，Nginx 則會等待後端健康。

執行 `docker compose down` 會停止服務並保留具名資料卷。資料庫初始化 SQL 只會在建立新的資料目錄時執行。`docker compose down -v` 會刪除資料庫與 Redis 資料卷，只有確定要重設本機資料時才使用。

## 環境變數

`.env` 僅供本機使用並已加入 Git 忽略清單；`.env.example` 可安全提交。API 金鑰只會傳給後端容器，前端程式不會讀取金鑰。

| 變數 | 預設值 | 用途 |
|---|---|---|
| `NODE_ENV` | `development` | 執行環境 |
| `PORT` | `3000` | 後端容器內部連接埠 |
| `NGINX_PORT` | `8080` | 主機對外發布的 Nginx 連接埠 |
| `POSTGRES_DB` | `university_simulator` | 資料庫名稱 |
| `POSTGRES_USER` | `simulator` | 資料庫使用者 |
| `POSTGRES_PASSWORD` | `change_me` | 本機資料庫密碼；正式環境請更換 |
| `DATABASE_URL` | `postgresql://simulator:change_me@postgres:5432/university_simulator` | 後端資料庫連線字串 |
| `REDIS_URL` | `redis://redis:6379` | 後端 Redis 連線字串 |
| `LLM_PROVIDER` | `openai` | AI 服務提供者類型 |
| `API_KEY` / `OPENAI_API_KEY` | 空白 | 後端使用的 API 金鑰；若兩者都有值，以 `API_KEY` 優先 |
| `OPENAI_BASE_URL` | `https://www.myai168.com/nccu/api/openai/v1` | MyAI168 政大租戶的 OpenAI 相容 API 網址 |
| `LLM_MODEL` | `gpt-6.1-sol` | 文字生成模型；請確認模型 ID 存在於服務提供者的 `/models` 清單 |
| `EMBEDDING_MODEL` | `voyage-4-large` | MyAI168 Voyage 向量嵌入模型 |
| `EMBEDDING_DIMENSIONS` | `1024` | 向量維度，需與資料庫欄位及索引一致 |
| `AI_ENABLED` | `false` | 是否啟用 AI API 呼叫；預設關閉以避免產生費用 |

即使沒有 API 金鑰，服務仍可啟動並以本機規則執行遊戲。匯入知識原文不需要 API 金鑰；產生向量則需要設定 `AI_ENABLED=true` 與有效金鑰，且必須手動執行，不會在 Compose 啟動時自動呼叫外部服務。

## 資料庫初始化與更新

`pgvector/pgvector:pg16` 容器會在首次建立資料目錄時執行 `database/init/001_schema.sql`。每次後端啟動時，更新管理程式會依檔名順序套用尚未執行的 `database/migrations/` SQL 檔，並將完成項目記錄在 `schema_migrations`。`002_core_game_engine.sql` 加入遊戲版本、學年、事件處理資訊與具冪等性的行動紀錄。`003_myai_voyage_embeddings.sql` 新增 1024 維 Voyage 向量欄位與索引，同時保留舊的向量欄位和資料。

## 知識匯入與向量嵌入

知識庫包含 108 筆資料，其中 57 筆校園文化內容依主題整理成 12 個檔案。來源網址與可信度資訊會一併保留；未查證的傳聞只供故事使用，不會當成已證實的校園事實。詳情請見[知識庫說明](docs/nccu-rag-knowledge.md)。

匯入知識原文與分塊，不會呼叫外部 API：

```sh
docker compose exec backend npm run seed:knowledge
```

若要產生真實向量，請在 `.env` 設定 `AI_ENABLED=true` 和 `API_KEY`（或 `OPENAI_API_KEY`），重新建立後端容器以載入設定，再執行：

```sh
docker compose exec backend npm run seed:embeddings
```

知識匯入會依文件 ID 更新資料，可重複執行。修改種子資料後請重新匯入。RAG 向量搜尋只會使用已寫入向量的分塊；尚未產生向量的知識不會參與搜尋，也不會以假資料補值。

## API 與 AI 旁白

端點、請求格式、回應範例與錯誤碼請參考 [API 文件](docs/api.md)及 [OpenAPI 規格](docs/openapi.yaml)。遊戲建立、行動與事件選擇會保存到 PostgreSQL。行動 API 可使用 `Idempotency-Key` 避免重試時重複執行。目前沒有實作使用者驗證。

遊戲畫面的「AI 校園旁白」按鈕會呼叫後端 `POST /api/games/{gameId}/narrative`；後端再使用 MyAI168 OpenAI 相容的 `POST /responses` 產生內容並回傳前端。請設定 `API_KEY`、`OPENAI_BASE_URL=https://www.myai168.com/nccu/api/openai/v1`、`LLM_MODEL=gpt-6.1-sol` 與 `AI_ENABLED=true`，並只將金鑰留在後端環境。可用 `docker compose exec backend npm run test:ai` 驗證 AI 連線；此呼叫會使用服務額度。

執行遊戲規則測試：

```sh
npm --workspace backend test
```

Compose 啟動後，可執行資料庫持久化與並行處理整合測試：

```sh
docker compose exec backend npm run test:integration
```

## Redis 使用方式

Redis 使用 AOF 持久化並掛載具名資料卷。`cacheService` 提供 JSON 讀寫、TTL、刪除與健康檢查。遊戲狀態以 PostgreSQL 為準，目前不使用 Redis 作為遊戲狀態快取或分散式鎖；同一遊戲的行動與選擇由 PostgreSQL 資料列鎖依序處理。

## 疑難排解

- **Vite 無法連接 API：**確認 `docker compose ps` 顯示 Nginx 與後端健康，並檢查 8080 連接埠是否被占用。
- **後端未通過健康檢查：**查看 `docker compose logs backend postgres redis`；後端啟動需要 PostgreSQL 與 Redis 正常就緒。
- **資料表更新未生效：**查看後端記錄中的資料庫更新錯誤。更新 SQL 會在後端啟動時執行；初始化 SQL 只會套用在新的資料庫資料目錄。
- **連接埠衝突：**修改 `.env` 的 `NGINX_PORT` 後重啟 Compose。
- **AI 呼叫失敗：**執行 `docker compose exec backend npm run test:ai`，確認 API 金鑰有效、模型受目前端點支援，且 `AI_ENABLED=true`。
- **向量維度不符：**MyAI168 Voyage 模型回傳 1024 維向量。資料庫更新會新增 1024 維欄位與索引，並保留舊有 1536 維向量資料。

## 目前功能範圍

目前尚未提供登入、多人遊戲、自動將 RAG 知識套用到所有遊戲事件、Redis 遊戲狀態快取與正式環境部署。遊戲內容與行動、事件規則目前由本機設定管理。
