# 溫室氣體盤查互動式教學教材 (Greenhouse Gas Inventory Interactive Learning Material)

專為大學課堂溫室氣體盤查教學設計的互動式教學教材：前端網站 + 小型後端（AI 助教代理與研究事件回收，見 `backend/`）。

## 功能特色

- **無帳號、進度存本機**：學習與盤查進度自動保存在瀏覽器本機（localStorage），重新整理不會消失；可在設定頁重置場景（清該段段測未送出草稿與曝光標記、保留段測首次成績），或「換一位學生」清除進度並產生新匿名代碼（共用電腦用；舊代碼的段測紀錄、AI 每日次數與 session 標記一併清除）。
- **單分頁作答**：同一個瀏覽器只能開一個作答分頁，第二個分頁只顯示「請只開一個分頁作答」，不寫進度、不記事件、不交卷。作答分頁由程式自動每 2 秒發心跳（學生思考、放著不動都不會誤判），分頁真的關閉心跳才停，超過 7 秒沒心跳自動釋放，被擋的分頁自動接手進入；支援 Web Locks 的瀏覽器另加瀏覽器層鎖，背景分頁心跳被節流也不會被誤判釋放；Web Locks 異常時被擋分頁只輪詢重試、不改用心跳硬搶。頁面離開或從瀏覽器快取（bfcache）回來時先遮住作答畫面重新確認持有者，被別的分頁接手的分頁會明示「作答已由另一個分頁接手」並停下。
- **AI 助教已串接、無音效**：透過後端代理（`backend/worker.js`，Cloudflare Worker）呼叫 Google Gemini API，金鑰只存後端 secret。送給 AI 的只有：匿名 session 代碼、題目 id（43 題白名單）、題目名稱、設備名稱、用途、教材觀察重點、目前引導步驟、嘗試次數，以及檢查發現的每個問題（面向、欄位、題號、題目名稱、學生目前選/填的內容、檢查訊息與原因提示）；**不送正確答案**（正確 Scope/範疇、ISO 類別、正確係數與標準排放量都不送）。答錯先由 AI 提問引導，固定提示與解題步驟分層延後展開（同答案重送不累計嘗試、不推進提示層級；分層見下方「答錯分層引導」）。AI 若未在 10 秒內成功（含全班同時使用時的排隊等待），先給當層固定提示並標明「AI助教等待中，先給固定提示」，背景不放棄、以同一冪等鍵續查，AI 回覆到達後再更新畫面換成 AI 助教提示；成功才扣 1 次、失敗不扣，先給固定提示不會重複扣次。今日個人次數（每天 10 次）、同一題次數（每天 3 次）或全站次數已用完時，則即時改給固定提示並明示原因，不等待也不冒充 AI；AI 連不上時同樣退回固定提示並如實標示「固定提示」。AI 開／關可在設定頁切換，或用網址參數 `?ai=on`／`?ai=off` 固定（實驗期間請固定，不要中途切換）。
- **研究事件紀錄已接線、預設關閉**：即時送出、失敗自動重試、離開頁面以 sendBeacon 補送（beacon 回傳成功不刪待送佇列，下次開啟重送並以後端 `eventId` 去重）；只用匿名代碼，不收集姓名、學號、IP 或位置（IP 只在後端做用量/速率限制，不寫入事件資料庫）。記錄的事件型別（後端白名單，每筆另帶匿名 session 代碼、時間、唯一 `eventId` 去重與教材版本 `materialVersion`）：`session_start`（每位學生每教材版本一次，帶 `aiMode`／`aiModeSource`）、`submit_attempt`（`scene`、`sourceId`、`passed`、`attempt`、`issueDimensions` 錯誤面向與 `errorDimensions` 穩定代碼，以及學生實際選的 `selectedScope`、`selectedTaiwanCategory`、`selectedScope3Category`、`selectedSourceCategory` 第1題排放源類型選擇、`activityInput` 活動數據、`activityUnit`、通勤四欄（`commuteHeadcountInput`／`commuteOneWayKmInput`／`commuteDaysPerYearInput`／`commuteVehicleCountInput`）、`selectedFactorId`、`answerInput`、`isIncluded` 是否勾選納入清冊、`aiMode`／`aiModeSource`）、`ai_hint`（`scene`、`sourceId`、`attemptLevel`、`hintSource` 提示來源、`hintText` 提示全文、`waitedMs` 等待毫秒（超過 10 分鐘照收，`waitedOver10Min` 旗標標明）、`hintDisplayed` 最終提示是否真的顯示在畫面上（改答案後才到的回覆為 false）、`sawWaitingFixed` 是否先看過等待中固定提示、`fallbackReason` 固定提示原因（`fixed_mode`／`quota_exhausted`／`source_quota_exhausted`／`global_quota_exhausted`／`ai_unavailable`，AI 成功為 null）、`model`、`promptVersion`、`aiMode` AI 開/關與 `aiModeSource` 來源 url/設定/預設；10 秒等待先給的固定提示不是最終結果，背景 AI 到達後以最終提示為準）、`scope3_assessment_submit`（`scene`、`score`、`total`、`firstScore`、`isFirstSubmission`、`submissionCount`、`exclusionCorrect`／`exclusionTotal` 排除判斷子分數、`wrongExclusions`／`missedExclusions` 亂排除／漏排除清單、`precision`／`recall`／`f1`、`assessments` 15 類判斷）、`full_audit`（`scene`、`passed`、`completedCount`、`total`、`aiMode`／`aiModeSource`；同一狀態連點只記一筆）、`scene_reset`（`scene`、保留的 `preservedFirstScore`、`submissionCount`、`aiMode`／`aiModeSource`）、`section_test_view`（段測題目第一次顯示曝光：`section`、`seed`、`questionIds`、`isFirstAttempt`、`attemptCount`、`aiMode`／`aiModeSource`；同學生同段同 seed 只記一次）、`section_test_submit`（`section` 段別、`score`、`total`、`firstScore`、`isFirstSubmission`、`attemptCount` 作答次數、`questionIds` 本次題目 id、`answers` 本次作答、`seed` 題組種子、`durationMs` 自曝光起作答時長（超過 24 小時照收，`durationOver24h` 旗標標明）、`aiMode`／`aiModeSource`）。正式實驗才同時開啟前端與後端開關。後端有 AI 用量上限與事件速率限制防濫用。
- 所有章節與場景一開始全部開放；不提供一鍵自動填入答案，作答前畫面不顯示類別、Scope 結論或建議判定。
- **基礎理論教學（三章）**：
  1. 氣候與溫室氣體基礎（互動式溫室效應 SVG 圖、七大類溫室氣體卡片、知識檢核題）
  2. Scope 1、2、3（範疇一、二、三；ISO 14064-1 類別 1–6 對照、GHG Protocol Scope 3 完整 15 類、基準年/重大性/數據品質/Scope 2 雙軌概念、拖曳分類互動練習）
  3. 組織邊界、盤查邊界與排放源辨識（三種邊界方法切換、「先辨識活動，再判斷 Scope」互動圖）
- **雙獨立盤查情境場景**：
  - **一般工廠（精密製造股份有限公司）**：8 大區域、共 20 個調查項目，含高壓電力、天然氣鍋爐 NCV、柴油發電機、冰水主機電力／R-134a 冷媒拆分、堆高機、鋼材採購與廢棄物 `kg → t` 換算、員工通勤 6 種交通方式（步行、自行車、機車、汽車、公車、捷運；步行與自行車零排放也要記錄並判分，排放量 0）。
  - **學校校園（國立X大學）**：9 大區域、共 23 個調查項目，說明主校區高壓電力（`0.466`）與宿舍獨立表燈非營業電表（`0.471`）分流、LPG 廚房、食材採購、空調電力／R-32 冷媒拆分、**教職員工通勤**與**學生通勤**雙軌獨立統計（每軌各 6 種交通方式，含步行與自行車零排放記錄）。兩場景合計 43 個調查項目。
- **每段後測試**：理論第一、二章檢核全對後（第三章不列段測門檻）、工廠與學校盤查成果頁下方各有段後測試（理論題庫 14 題抽 10、工廠與學校題庫各 12 題抽 8）。首次作答使用固定題組（抽到的題目、題序、選項順序與數字參數固定，所有學生同一組，AI 組與固定提示組同題可比），第一次送出即計分、該分數保留為首次成績；全部作答送出後才顯示分數與逐題講解，送出前不顯示答案、送出後選項凍結不可改。再測一次才隨機換一組題（題序、選項順序與數字參數隨機，數字湊整），首次成績不變、保留在本機（換一位學生自動新紀錄）。理論段須第一章知識檢核全部答對與第二章 Scope 分類全部分類正確才解鎖（只要求第一、二章，第三章不列門檻）、工廠與學校段須先完成本場景全部盤查項目並送出 Scope 3 適用性判斷才解鎖段後測試，未學完/未完成不能先測，首次固定題組不被未學狀態消耗。未送出的段測答案自動暫存在本機，切頁回來可續答。Scope 3 適用性判斷 15 類逐類計分，排除判斷也計分：該適用卻判不適用（亂排除）扣分，送出後顯示排除子分數與 F1。
- **嚴謹計算、單位換算與稽核**：
  - 燃料燃燒採低位熱值 (NCV) × 單位熱值係數 × IPCC AR5 GWP 計算。114 年度 NCV 依環境部 2026-02-10 公布熱值（汽油 7,586 kcal/L、柴油 8,636 kcal/L、天然氣 NG1 8,067 kcal/m³、LPG 5,993 kcal/L 或 10,972 kcal/kg），天然氣、柴油（固定/移動）與車用汽油四個燃料係數已核實；LPG 簡化係數仍為教學示例（見 `DATA_GOVERNANCE.md`）。
  - 依排放係數實際單位判斷是否需換算（如 `kg → t`、`TWD → 千元`）。
  - 答錯分層引導（依同一題檢查次數）：第一次只給欄位說明並引導問 AI 助教提問、不給固定提示，第二次方向提示，第三次方向提示（不講正確 Scope/類別），第四次第一層固定提示，第五次以上第二層並展開解題步驟；絕不鎖定學生。AI 等待超過 10 秒先給的固定提示就是當層提示，不會跳層或提前展開解題步驟，AI 回覆到達後再換成 AI 提問引導。
  - 區域檢查與整本清冊七大面向總檢查（排放源辨識、Scope/範疇分類、ISO 14064-1 台灣盤查類別分類、活動數據完整性、單位一致性、排放係數適用性、計算結果正確性）。成果頁合計稱「本教材已量化項目合計」，Scope 1+2 與 Scope 3 分開列示，不稱完整組織總量；正確的適用未量化與尚待判斷類別名只在 Scope 3 判斷 15 類全對且整本稽核通過後才列，未達之前只顯示學生自己判斷的彙總數量，不洩露判定。
  - 每筆係數皆可點擊「資料依據」查看來源、公告日期、版本與核驗狀態；未選係數也可「比較全部係數依據」。已核實係數（如 114 年度電力與燃料熱值係數）標示官方來源；教學示例係數如實標示「教學示例，非官方係數」，不稱官方來源，實務使用前須改用官方公告或供應商資料。
  - 情境活動數據量級經教學縮小調整（湊整數方便手算），與真實工廠/學校量級不同；Scope 3「尚待判斷」為教材暫定判斷，正式報告須補證據與揭露；資本財於購置年度全額認列。

## 本機啟動

```bash
npm install
npm run dev
```

建置正式版本：

```bash
npm run build
```

## 版權聲明

Copyright (c) 2026 Kelton Shen (沈群凱). All rights reserved.

本作品保留所有權利。未經著作權人事先書面同意，不得使用、複製、修改、散布本儲存庫之全部或一部，亦不得據以製作衍生作品。詳見 [LICENSE](LICENSE)。
