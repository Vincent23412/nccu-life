# AI Prompt 與 Context

## Prompt 模組

- `backend/src/prompts/eventResolution.prompt.js`：事件選擇裁定，輸出沿用既有 JSON Schema：`outcome`、`successful`、六項核心屬性的整數 `effects`。
- `backend/src/prompts/campusNarrative.prompt.js`：根據已完成的事件生成校園敘事正文，不重新裁定或修改遊戲狀態。
- 畢業結算目前由 `backend/src/game/progression.js` 確定性計算，沒有畢業評語 AI prompt。

Provider 與 Responses API 呼叫仍由 `backend/src/services/aiService.js` 負責。一般 prompt 或 Context 的文案可以在上述檔案調整；不得移除輸出 schema、信任邊界與 Backend 驗證。

## Context 組成

`backend/src/services/contextBuilder.js` 集中建立兩種 AI 情境：

- 事件裁定：玩家資料、六項數值、學期與主線進度、目前事件及選擇、近期已完成事件、重要經歷、RAG 來源標記與效果限制。
- 校園旁白：玩家資料、數值、進度、地點、最近事件／選擇／結果、近期歷史、由既有事件推導的 `narrativeMemory` 與 RAG 來源標記。

記憶目前為輕量推導資料，僅包含從已完成事件選出的重要經歷；不存在的人物關係和未解劇情維持空陣列，不另建玩家向量資料庫。

RAG chunks 會附上 `verified`、`safeAsFact`、資料集的 `credibility`、`sourceType`、`sourceUrl`、相似度及 `trustLabel`。未驗證資料僅作個人經驗或參考，不可當成校務規定或已證實事實；所有玩家輸入、歷史與檢索內容皆視為不受信任資料。

## 效果驗證與失敗處理

`backend/src/config/gameRules.js` 集中設定單項上限 10、一般事件總絕對值預算 18、進階事件 30，以及一次 schema／商業規則重試。一般事件預算也適用 RANDOM 事件。總預算按六項效果絕對值總和計算。

AI JSON 由 Structured Outputs 約束，並由 `backend/src/validators/aiResponse.validator.js` 檢查欄位、整數、單項與總預算、money 資源上限。AI Service 會在回應無效時重試一次；Service 層仍會再驗證一次，防止測試替身或 Provider 回傳不合規結果。

- 固定選項：AI 不可用或回應無效時，使用事件設定中該選項的既有結果與 effects，經單項、資源及總預算限制後完成結算。
- 自訂決策：不可用安全的固定選項結果替代玩家文字，會回傳可重試錯誤，不套用未驗證效果。
- 資源條件、進階事件成功／解鎖及畢業評級仍由 Backend 判定。

外部 AI／RAG 請求均在交易及 row lock 之外；AI 回傳後重新鎖定並檢查遊戲版本。Idempotency-Key 的既有回放流程保留。

## 旁白保存

`database/migrations/005_ai_narrative_memory.sql` 在事件紀錄加入可空的 `narrative_json`。旁白掛在最近一筆已完成事件上；相同狀態再次請求會重用保存內容，下一個事件完成後即使用新的事件紀錄，不影響 API 路徑或既有存檔。

## 測試

`backend/test/ai-context.test.js` 驗證效果預算與資源、fallback、注入邊界、重要經歷推導及 RAG 可信度標記。`backend/test/game.integration.test.js` 涵蓋資料庫存檔、Idempotency-Key 與完整畢業流程；該檔需設定 `RUN_DB_TESTS=true` 並連接本機 PostgreSQL/Redis 才執行。
