# 後端（Cloudflare Worker）

`worker.js` 是教材的小後端，部署在 Cloudflare Worker `carbon-quest-events`：

- `POST /ai-hint`：AI 助教代理，呼叫 Google Gemini。只接收題目敘述、觀察重點與錯誤面向，**不接收正確答案**；系統提示（版本見 `PROMPT_VERSION`）限定只給提示、不給答案。回傳提示文字、模型名稱與提示詞版本，供前端事件紀錄使用。
- `POST /events`：研究事件回收，寫入 D1 資料庫 `carbon-quest-events`。環境變數 `COLLECT_ENABLED` 不是 `"true"` 時一律拒絕（目前關閉）。
- `GET /health`：健康檢查，回報收集開關、AI 是否已設定、提示詞版本。

## 金鑰與綁定（不在程式碼裡）

- `GEMINI_API_KEY`：Worker **secret**，只存在 Cloudflare，絕不寫進本 repo 或任何前端程式碼。
- `COLLECT_ENABLED`：plain text 變數，目前 `"false"`。正式實驗才改 `"true"`，並同步開啟前端 `src/services/eventLogger.ts` 的 `EVENT_COLLECTION_ENABLED`。
- `DB`：D1 綁定（`carbon-quest-events`）。

重新部署時務必保留 secret 綁定（`keep_bindings: ["secret_text"]`），部署後打 `/health` 確認 `aiConfigured: true`、`collectEnabled: false`。

## 用量限制

AI 提示每人（匿名 sessionCode）每日 10 次（超限回 `ai_daily_limit_exceeded`，前端轉固定提示）；每 IP 每分鐘 20 次、每日 300 次（班級 20–30 人共用 IP 夠用）、全站每日 3000 次（Worker 記憶體計數，防濫用第一道閘門，非精確帳務）。單次回覆上限 700 tokens。
