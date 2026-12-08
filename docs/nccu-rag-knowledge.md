# 政大校園 RAG 知識庫

本知識集以政大校園文化、地點與學生生活為背景，供模擬器生成有在地感的故事和 NPC 對話。資料由 `database/seeds/knowledge/` 的 JSON 檔提供，匯入 `knowledge_documents` 與 `knowledge_chunks`。

## 本次整理內容

新增 57 筆條目，保留原始 ID、標題、內容、標籤、地點、來源網址與可信度。它們依主題拆分為 12 個檔案：

| 分類 | 筆數 | ID 範圍 |
|---|---:|---|
| 校史與校園發展 `campus_history` | 4 | `HIS-*` |
| 建築與校園路線 `buildings_secret_spots` | 5 | `BLD-*` |
| 都市傳說 `urban_legends` | 5 | `LEG-*` |
| 校園傳聞 `campus_rumors` | 4 | `RUM-*` |
| 學生用語與迷因 `memes_slang` | 5 | `MEM-*` |
| 宿舍生活 `dorm_life` | 5 | `DOR-*` |
| 飲食與指南路生活圈 `food_local_area` | 4 | `FOOD-*` |
| 交通與移動 `transport_daily_life` | 5 | `TRA-*` |
| 課程與系所文化 `course_department_culture` | 5 | `ACA-*` |
| 社團與校園活動 `clubs_events` | 4 | `CLB-*` |
| 校園動物 `campus_animals` | 5 | `ANI-*` |
| 學生生活情境 `student_anecdotes` | 6 | `ANE-*` |

31 筆標示 `verified: true`，26 筆標示 `verified: false`。每筆資料的可信度、`safe_as_fact`、來源類型及來源網址也會放進 chunk 的 JSONB metadata。學生傳聞、迷因與都市傳說保留作為虛構劇情素材，不能被敘述成已證實的真實事件。來源網址是原始文件提供的引用，並未在匯入流程中自動重新驗證。

## 匯入與 Embedding

匯入原文、建立 chunks（不會呼叫外部 API）：

```sh
docker compose exec backend npm run seed:knowledge
```

同一 ID 會更新既有文件及 chunks，因此可重複執行。Embedding 另行執行，須在 `.env` 設定 `AI_ENABLED=true` 和有效的 `API_KEY`（或 `OPENAI_API_KEY`）：

```sh
docker compose exec backend npm run seed:embeddings
```

目前 `vector(1536)` 需要實際 Embedding API 才能完成向量檢索；只有匯入原始文件時，這 57 筆資料尚未有向量，RAG Vector Search 會略過它們。更換向量維度前必須同步修改資料庫欄位與 HNSW Index。

Chunk 以知識條目為單位，先按句子組合，最多約 700 個字元；超長句才拆分，分段保留約 100 字元重疊。短條目維持一筆文件對應一個 chunk，以降低事實與傳聞混在同一向量的機率。

## 欄位與檢索語意

- `category`：主題分類，可在檢索時用作 metadata filter。
- `source_type`：`official`、`news`、`student_anecdote`、`student_culture`、`rumor`、`urban_legend` 或 `scenario`。
- `verified`：是否依原始整理稿標記為可查證資料。
- `metadata.credibility`：`high`、`medium` 或 `low`，保留原稿的可信度判斷。
- `metadata.safe_as_fact`：僅在 `verified` 為 true 時允許當作背景事實；其他資料只作為被明確標示的傳聞或虛構情境。
- `metadata.tags`、`metadata.locations`、`metadata.source_urls`：提供主題、地點與來源篩選線索。

檢索層目前只搜尋有非空 embedding 的 chunks。正式接入生成流程時，建議先依玩家位置、時段與事件類型篩選類別，再做向量相似度排序；提示詞應要求模型保留 `verified`／`safe_as_fact` 區別。
