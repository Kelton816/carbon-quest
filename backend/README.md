# 後端（Cloudflare Worker）

`worker.js` 是教材的小後端，部署在 Cloudflare Worker `carbon-quest-events`：

- `POST /ai-hint`：AI 助教代理，呼叫 Google Gemini。只接收匿名 session 代碼、43 題白名單內的題目 id、題目/設備名稱、用途、觀察重點、引導步驟、嘗試次數與檢查問題（面向須在七大面向列舉內、issues 不可為空），**不接收正確答案**，不在白名單的題目直接拒絕、不當通用代理；系統提示（版本見 `PROMPT_VERSION`）限定只給提示、不給答案。回傳提示文字、模型名稱與提示詞版本，供前端事件紀錄使用。
- `POST /events`：研究事件回收，寫入 D1 資料庫 `carbon-quest-events`。只收事件型別白名單（`session_start`／`submit_attempt`／`ai_hint`／`scope3_assessment_submit`／`full_audit`／`scene_reset`／`section_test_submit`／`section_test_view`）且每種事件只保留欄位白名單內的欄位（未知欄位剔除、型別/列舉不合格整筆跳過；核心欄位必填且一致性檢查，如 `score<=total`、段測題數與段別抽題數一致、答案鍵與題目 id 一致）。每筆帶教材版本 `materialVersion`；`ai_hint` 另記 `waitedMs`（>10 分鐘照收＋`waitedOver10Min` 旗標）／`hintDisplayed`／`sawWaitingFixed`／`fallbackReason`，`section_test_submit` 的 `durationMs` >24 小時照收＋`durationOver24h` 旗標，`submit_attempt` 另記 `isIncluded` 與通勤四欄。回應含 `skippedEventIds` 指出不合格事件，前端只刪合格者、不合格保留重試並隔離保存。超長 payload 截斷時保留結構欄位與合法 JSON，每 IP 每分鐘 10,000 筆事件上限（以筆數計、不是請求數；超限 429，前端佇列退避重試）。`/ai-hint` 自由文字欄位有收緊的長度上限與內容檢查，明顯的指令注入/要求確認答案句直接拒絕。環境變數 `COLLECT_ENABLED` 不是 `"true"` 時一律拒絕（目前關閉）。
- `GET /health`：健康檢查，回報收集開關、AI 是否已設定、提示詞版本。

## 金鑰與綁定（不在程式碼裡）

- `GEMINI_API_KEY`：Worker **secret**，只存在 Cloudflare，絕不寫進本 repo 或任何前端程式碼。
- `COLLECT_ENABLED`：plain text 變數，目前 `"false"`。正式實驗才改 `"true"`，並同步開啟前端 `src/services/eventLogger.ts` 的 `EVENT_COLLECTION_ENABLED`。
- `DB`：D1 綁定（`carbon-quest-events`）。

重新部署時務必保留 secret 綁定（`keep_bindings: ["secret_text"]`），部署後打 `/health` 確認 `aiConfigured: true`、`collectEnabled: false`。

## 用量限制

AI 提示每人（匿名 sessionCode）每日 10 次（超限回 `ai_daily_limit_exceeded`，前端轉固定提示）、同一 session 同一題每日 3 次；每 IP 每日 450 次、全站每日 450 次（Worker 記憶體計數，防濫用第一道閘門，非精確帳務）。**成功才扣次**：上游失敗/限流不扣；前端每次按鈕帶冪等鍵 `requestId`，重試沿用同鍵去重不重複扣。整班 30 人共用 IP 同時按：每 IP 每分鐘 90 次閘門只計新請求不擋整班，Google 免費版每分鐘 15 次由 Worker 排隊（上游間隔約 4.05 秒 FIFO）配合，排隊過長回 429 附 `retryAfterMs`。單次回覆上限 700 tokens。
`AI_QUEUE_INTERVAL_MS`／`AI_RETRY_BASE_MS` 僅供本地模擬測試覆寫間隔，正式環境不設定。

多 isolate 邊界：排隊/計數/冪等快取在 Worker 記憶體（每 isolate 一份），並行 isolate 時上游瞬時速率可能超過 Google 每分鐘 15 次；以排隊抖動錯峰與上游 429 退避重試緩解，前端逾時以同一冪等鍵續查不重扣（同 isolate）。正式實驗若要精確全域節流/計數，改 Durable Object 或 D1 原子計數。
