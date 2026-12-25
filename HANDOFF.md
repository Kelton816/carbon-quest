# HANDOFF — 溫室氣體盤查互動式教學教材交接文件

> 給接手的人／AI（Antigravity、Codex、Muse 都適用）：先讀這份，再動程式。
> 每次改完程式，請更新這份文件（進度、修了什麼、還剩什麼）並一起推上 GitHub。

最後更新：2026-12-25（Muse，Antigravity 四項修復）
規則（沈董定）：GitHub 只保留最新版，每輪推新版時把被取代的舊檔刪掉。

## 2026-12-25 Antigravity 四項全修（收集OFF、AI未測）
1 gwp.ts 燃燒甲烷不再標非石化：nameZh「燃燒甲烷」、methaneType「燃燒甲烷」
（types 擴充 '燃燒甲烷'|'石化甲烷'|'非石化甲烷'，全查引用僅 gwp.ts 本身）、
id 改 gwp_ch4_combustion（無外部引用），notes 判準（燃燒/逸散與碳來源）保留；
石化逸散仍 30。verify 37-1 掃描防回歸（gwp.ts 不得再出現非石化/nonfossil）。
2 段測首次固定題組最長選項偏差：保留首次 seed（不失效既有首次紀錄），
平衡選項長度（縮正解/加長干擾，答案正確性不變）。含並列最長率
理論 40%→20%（2/10）、工廠 37.5%→25%（2/8）、學校 25%（2/8）；
學校餐廳題正解 54 字→33 字（干擾 31–32 字）。500 seed 唯一最長率
理論 18.4%、工廠 8.8%、學校 13.1%。verify 37-2 實算三段首次題組
含並列最長率設門檻（≤題數/4）＋正解超出干擾 ≤5 字。
3 SectionTest 無 IntersectionObserver 時備援掛載即記 section_test_view
（markViewed 共用同一去重邏輯），durationMs 不再恆 null。
4 verify 跨平台：讀檔比對正規化 CRLF（readTextSync 統一 31 處讀檔）；
package.json verify 改 node scripts/run-verify.mjs（esbuild 打包至
os.tmpdir()，不寫死 /tmp）。CRLF 整棵樹實測 verify 全過（舊版 CRLF 假失敗）。
教材版本 2026-12-25-antigravity-fix。後端未改、未重新部署，
/health collectEnabled=false、aiConfigured=true。
驗證：verify 1251 項全過（新增第37節 6 項）、tsc、build 通過。

## 2026-12-24 單分頁競態 A–F 全修（收集OFF、AI未測、未push/deploy，交回統一）
A單分頁：pagehide/pageshow(persisted)先降checking遮住作答再釋放/搶鎖；
WebLocks request reject不fallback心跳claim，blocked+poll（locks不存在才純心跳）；
stateRef區分owner/blocked，blocked收到鎖刪除/回前景立刻attempt、owner心跳
storage不重置blocked poll；attempt in-flight guard、release resolver identity
check；attempt try/finally看門狗非owner排poll；被接手文案「作答已由另一個
分頁接手」與一般被擋區分；onVisible owner鎖紀錄null時重寫心跳。
B成果頁Scope3：15類全對且整本稽核通過前不列正確適用/尚待判斷類別名，
只顯示自己判斷彙總數量（canRevealScope3CategoryLists/ownScope3AssessmentCounts）。
C sendBeacon回true不刪pending，下次flush重送靠eventId去重。
D AiTutorPanel useHintMode移到early return前。
E resetScene清該段段測draft/view保留首次record；換學生（代碼真的換了才清，
含外部輪換）清舊代碼段測三段/quota（屬舊代碼才清）/session_start標記key。
F理論段測門檻README與鎖定文案統一：只要求第一、二章全對，第三章不列門檻，
未加新門檻。教材版本2026-12-24-gate-fix。
驗證：verify 1245項全過（新增第36節16項；舊beacon檢查改新語意）、tsc、build通過。

## 2026-12-24 單分頁作答鎖（沈董定案解法，收集OFF、AI未測）
陳文盛教授「請學生只開一個分頁；兩分頁同時交卷兩筆首次成績取捨」一項，
沈董定解法先做：同瀏覽器只能開一個作答分頁，心跳偵測——程式自動每2秒
發心跳（思考/放著不動不誤判），分頁真的關閉心跳才停，超7秒沒心跳
釋放鎖，被擋分頁自動接手；第二分頁擋在作答程式外（SingleTabGate 包
GameProvider，不寫進度/不記事件/不交卷）顯示「請只開一個分頁作答」。
支援 Web Locks 瀏覽器另加瀏覽器層鎖（背景心跳節流不誤判、關閉自動釋放），
無則純心跳；被接手者停下不搶回；重新整理舊頁先釋放、bfcache 回來重搶。
同 IP 不擋（教室共用網路）。教材版本 2026-12-24-single-tab。
回覆老師時照此解法說明。verify 1229項全過（新增第35節12項）、tsc、build通過。
楊教授討論剩兩件未改：測驗專用入口、計算題換判斷題。

## 2026-12-24 反覆核對+不同角度自查（收集OFF、AI未測）
漏項修：hintDisplayed真看到（切頁/隱藏/換學生晚到記false且綁原學生代碼、sawWaitingFixed未顯示不記true）；
duration/waited上限放寬照收照實記不整筆退；段測曝光threshold0+切段清零；通勤舊存檔重算延人公里。
verify 1217項全過；另修Scope3送出101次首次成績抹除、指紋精度、段測草稿舊key/seed、係數第一位42%→30%、機車控制權、頁尾日期、tsc、build通過。deploy.yml仍權限推不上（沈董定自律）；開收集2-3人查DB未做（正式實驗前）。
## 2026-12-24 陳文盛 21:24 回信全改（收集仍 OFF、AI API 未測）
正式三件：1 durationMs>24h/waitedMs>10分照收照實記+durationOver24h/waitedOver10Min旗標（前後端+README）；
2 ai_hint加hintDisplayed（回覆到達時答案已改=未顯示）；3 Worker重新部署保留secret，
/health collectEnabled=false、aiConfigured=true。本地假DB模擬收集：25h成績與11分AI提示皆200入庫帶旗標。
正式收集前仍須開收集2-3人端到端查DB（未做，收集保持OFF）。
慢慢改：客戶派車解析補類別4（工廠出錢貨運送成品）vs類別9（客戶自載）；辦公室冷氣題補公司自己控制；
通勤延人公里永遠依目前欄位重算（係數不適用也更新，提交紀錄同）；燃料熱值連結改直達Record_ID=3268。
deploy.yml本地已npm ci+verify，GitHub App無workflows權限推不上去（沈董定靠自律跑檢查）。
驗證：verify 1214項全過（新增第33節7項）、tsc、build通過。教材版本2026-12-24-chen2124。

## 2026-12-24 第二輪教授角度 8 項全修（沈董同意，收集仍 OFF、AI API 未測）
1 事件移出 setState updater（submit_attempt/full_audit 在 updater 外記一次，
StrictMode/競態不重複記研究資料，updater 純函式）。
2 理論段測門檻要全對：第一章檢核全對＋第二章分類全對才解鎖，亂答不解鎖。
3 段測曝光事件 section_test_view（同學生同段同 seed 一次，含題目/seed/AI模式），
submit 加 durationMs 作答時長；Worker 白名單/必填/一致性同步，README 對齊。
4 正確選項最長線索平衡：改寫過長正確選項/過短干擾項，2000 seed 實算
最長正確率理論 35.7%→約36%、工廠 16.6%、學校 58.7%→12.3%（接近隨機25%量級）。
5 session_start 每學生每版本一次跨分頁（localStorage 標記＋記憶體標記）。
6 燃燒甲烷不標非石化：改「燃燒甲烷 GWP=28」，石化逸散 30，判準碳來源。
7 手機：理論 SVG 橫向捲動不縮字、scroll-padding/scroll-margin 避 sticky topbar、
下拉 min-height 44px。
8 Worker 註解數字修正（八種事件），教材版本 audit-fix2。
複查再修：曝光 localStorage 去重＋捲入視窗才記、首次 seed 換平衡題組（位置/最長納入 verify）、gwp.ts 甲烷漏網、attempt 上限放寬不截合法卡關、SVG 滑動提示。
驗證：verify 1207 項全過（新增第32節 13 項）、tsc、build 通過、密鑰掃描乾淨。

## 2026-12-24 審計 A–E 全修（收集仍 OFF、AI API 未測、架構/UI/玩法未大改）
A 洩答：理論單位示範改 12,500kWh×0.500 示範係數不洩工廠電題；placeholder 中性；
區域描述/已知資料/單據中性化（外購高壓電力/冷媒逸散/資本財與上游運輸/零排放/
對應係數單位/機械設備資本財全清），verify 洩露檢查擴到 name/knownData/
energyOrFuelType/documentRef/區域描述；單據階段標題說明中性不先講 Scope 3。
B 事實：學校餐廳明示學校營運控制；Scope3 類別8 補其他租賃（車輛/設備/資產）；
汽油車明示未控制預設係數、私人通勤組織未控制；貨運判準改「誰付費不是判準」；
未設題設備（分離式冷氣/接駁車）註明背景；燃料複合來源 moenv_fuel_composite_114
登記（熱值+單位熱值係數雙追溯，LPG 仍教學示例）；冷媒 GWP 單位 kgCO2e/kg 冷媒；
分公司改子公司；成果註明學生通勤為校園盤查延伸非類別7原定義。
C 段測/流程：存檔失敗警告（read-back 驗證）、跨分頁同步 record、理論段測
進度門檻（第1章檢核+第2章分類完成才解鎖，首次不被未學消耗）、成果頁段測排
下一場景按鈕前、未送答案本機暫存續答、再測捲頂、區域分母文案統一、Scope3
改判斷後舊分徽章標不計、固定提示 alert 文案分模式、總量精度統一三位小數。
D 事件/Worker：ai_hint 補 waitedMs/sawWaitingFixed/fallbackReason；submit 補
isIncluded；每筆 materialVersion=2026-12-24-audit-fix；session_start 事件；
full_audit 同狀態連點去重不限時；Worker 回 skippedEventIds、前端不刪不合格
（重試+隔離保存）；Worker 核心欄位必填+一致性（score<=total、段測題數/答案鍵/
首次一致等）；payload 截斷保留結構欄位；README 欄位清單補齊、DATA_GOVERNANCE
第7節研究資料治理、backend README 同步；待送佇列雙分頁合併；理論局部狀態
換學生重置。改存檔刷分：不做後端判分/簽章（已知限制），已做段測 firstTotal/
固定 seed 驗證、attempts 與提交指紋一致性（無指紋的舊通過存檔降草稿）。
E 手機/無障礙：徽章換行不裁、調查表第5步換行、aria-pressed 補齊、送出
role=status、固定單位 label、巢狀 main 消除、小字對比加深、開關旋鈕放大。
驗證：verify 1194 項全過（新增第31節逐項防回歸）、tsc、build 通過、密鑰掃描
乾淨（僅 verify 內 stub 字串）。正式收集前仍須：開收集後 2-3 人端到端試跑查資料庫。

## 2026-12-24 陳文盛 18:07 回信全改（沈董授權，收集仍 OFF、AI API 未測）

根因：兩版段後測試平行推送，舊版（8抽5、不持久）蓋掉新版上線。
本輪統一新版：理論14抽10、工廠/學校12抽8，首次固定seed同題
（兩組可比）、再測隨機；首次成績持久＋事件（含答案/seed/AI模式）、
送出凍結紅錯綠對、未完成盤查（全項通過＋Scope3送出）鎖定不可先測；
舊版檔案 src/components/SectionTest.tsx、src/data/sectionTests.ts 已刪。
Scope3補15類×2場景中性場景資料（作答前可見、不寫結論，未知明示）；
七題標題中性化（生產線用電等，無外購/逸散）；第3次提示不講Scope、
第4次hintLevel1、第5次步驟；AI等10秒先固定提示、晚到換AI回覆、
事件只記最終來源；委外餐廳改營運控制判準（誰決定營運，非誰付電費）；
燃料熱值補環境部114公告出處（moenv_fuel_heat_114）改已核實；
進度與每筆事件綁學生代碼（雙分頁換人不串分、pending依事件代碼分組）；
紀錄補第1題選擇/活動數據/通勤/AI開關，Worker白名單同步；
README/DATA_GOVERNANCE對齊；部署workflow npm ci+verify在build前。
驗證：verify 1153項全過（含教授清單回歸與第30節逐點防回歸）、
tsc、build通過。正式收集前仍須：開收集後2-3人端到端試跑查資料庫。

## 2026-12-24 排除判斷計分＋每段後測試（沈董定案）

定案：AI 實驗開著、題目 AI 互動式教學 vs 傳統教學、合作社題不做、
順序照現在不大改、後端判分/簽章 token 不做、單位換算已在理論章。
1 排除判斷計分（陳文盛：不列入理由不計分量不出找得完整）：
scoreScope3Assessments 接進送出與畫面，15 類逐類計分、排除子分數
X/Y、亂排除（該適用判不適用）扣分並列數、precision/recall/F1；
送出後才顯示，事件 scope3_assessment_submit 帶全部欄位可分析，
Worker 白名單同步。
2 每段後測試（楊教授結構）：理論+測試（題庫14抽10）、工廠+測試
（12抽8）、學校+測試（12抽8），題序/選項/數字參數稍隨機（seed
可重現）、數字湊整簡單、送出前不洩答案、首次成績保留、再測換題組、
換學生新紀錄，事件 section_test_submit。放置：理論第三章後、
各場景成果階段下方。
大量測試：學生/破解/教授三身份 77 項（AI API 未測），修掉場景切換
測試狀態串段洩答案 bug。verify 1134 項全過（含第20節教授清單回歸）、
tsc、build 通過。收集開關仍 OFF。Worker 已重新部署（secret 保留）。

## 2026-12-23 單位換算加進第一章理論教學（Shen 決定）

Shen 決定：後端判分不做、簽章 token 不做、單位換算直接加進第一章
理論教學（不另開獨立單元）、合作社題與實驗 AI 開關與教授討論後再說。
第一章新增單元四「單位換算——先搞懂單位，再算排放量」（知識檢核改
單元五）：換算對照表（MWh/kWh、公噸/公斤、公升/千公升/立方公尺、
千元/元，含盤查提醒：kL 單據先換公升再填、資本財選元填完整金額）、
排放量公式兩行換算示範（180,000 kWh×0.466=83,880 kgCO₂e；
÷1,000 kg/t=83.880 tCO₂e）、常見錯誤差 1,000 倍（含量級檢查）、
3 題小練習（本地狀態、不持久化、不改架構/UI/玩法）。
資料在 theoryData.ts（UNIT_CONVERSIONS/UNIT_PRACTICE）。
驗證：verify 1103 項全過（新增第 28 節 4 項；第 20 節教授清單
陳文盛 13／楊悠娟 4／Shen 6 全量回歸通過，未調 Gemini）、tsc、build 通過。
收集開關仍 OFF。本輪未改 Worker。

## 2026-12-23 最終複審 3+1 項全修（Shen 授權；架構/UI/玩法不動、收集仍 OFF）

1 答錯改一格改回死路：指紋回到 lastSubmitted 且 attempts>0 時，
restoredErrorFeedback（progressSanitizer 單一定義）重算恢復 error
feedback，不累計 attempts、不記事件，feedback 存在即可問 AI；
updateEntryDraft 與 sanitizer draft（及 error 回饋遺失）同恢復。
重算已通過不自動給 passed，通過仍須正式提交。
2 成果頁文案區分：scope3CategoryLists 拆 applicableNoQuestions
（本教材未設題量化，全通過也量化不了）與
applicableQuestionsNotAllPassed（有設題、該類題目尚未全部通過），
成果頁分兩列；applicableNotQuantified 為聯集保留。
3 指紋碰撞：整數欄（通勤人數/天數/車輛數）改 exactDecimalString
精確十進位字串，不經浮點/toPrecision 捨入；活動數據換算非有限
（溢位 Infinity）或過大（>MAX_SAFE_INTEGER）退回原始正規化字串
＋原單位，不與其他大數碰撞。一般量級等值單位同指紋不變。
4 設定換學生代碼寫入失敗通知不矛盾：eventLogger.newStudentOutcome
單一定義警告＋完成通知；失敗時只說進度已清除、換人未完成、
仍是舊代碼，不再同時宣稱已換人/新代碼已產生。
驗證：verify 1099 項全過（新增第 27 節 7 項真行為；第 20 節教授
清單陳文盛 13／楊悠娟 4／Shen 6 全量回歸通過，本地 stub 未調
Gemini）、tsc、build 通過。收集開關仍 OFF（前端+後端）。
本輪未改 Worker，無需重新部署；不推 .github/workflows（同前）。

## 2026-12-23 複審 12 項全修（Shen 授權；架構/UI/玩法不動、收集仍 OFF）

1 同答案連送繞過封死：數值指紋正規化（1000/1000.0/1e3/+1000/01000/
1,000/全形同指紋、等值單位 180,000 kWh=180 MWh 同指紋）、指紋只含
相關欄位（未選 Scope 3 時 GHG 類別不計、非通勤題通勤欄位不計）；
lastSubmitted 比對不依賴 feedback，改一格改回仍擋下不累計 attempts。
2 成果頁 Scope 3 不洩漏：未送出適用性判斷（或需重送）前不列適用
未量化/尚待判斷；「已量化」需該 GHG 類別全部題目通過，文案如實。
3 手機 order 覆寫刪除（已知資料 1/AI 2/表單 3/插圖 4/背景 5 單一
定義）；桌面 workspace stretch、左欄撐滿高度，AI sticky 有效。
4 區域/整本稽核建議遵守分層：第一次（attempts<2）不顯示 suggestion
（含 generic 建議），第二次才顯示。
5 sanitizer：attempts 上限 100 且 >0 需有格式有效的提交指紋紀錄，
否則歸零（舊存檔無指紋者 attempts 歸零，屬刻意取捨）；指紋欄位格式
驗證；firstScore 無快照一律不保留，重置保留改存 resetPreserved
獨立欄位並核對分數/次數/時間一致才保留。
6 Worker：AI 自由文字長度收緊（名稱 40/設備 60/用途 60/觀察 90、
issue 各欄同步）＋內容檢查拒絕明顯指令注入/答案確認句；/events
每 IP 每分鐘以事件筆數計上限 10,000 筆（非請求數）、payload 欄位
白名單（未知剔除、不合格整筆跳過）、eventId 截斷 64 且去重鍵一致。
已重新部署，secret 保留、COLLECT_ENABLED=false（health 已查）。
7 firstScore 合併：兩邊非空取 firstSubmittedAt 較早者、count/快照
一致（count=1 時 firstScore=快照重算分數）；本分頁換學生先 rotate
session 代碼再重置並更新 sessionCodeRef。
8 lastAiReply 每題記多筆指紋集合（上限 10、持久化相容舊格式）；
aiMode/aiModeSource 在 AI 請求前讀取記錄，請求中切換不記錯組。
9 已通過恢復同時恢復整本稽核：存 inventoryAudit 指紋快照，全部
指紋與 Scope 3 判斷回到快照時以現行判分重算恢復；等值單位改寫
指紋相同可恢復。
10 數字訊息不矛盾：通勤負數只報欄位負數、1e308 明說數值過大不說
資料不足；guideStep 格式錯誤不算已填；Enter 排除 IME 組字/下拉/
勾選；超長貼上提示以貼上後實際長度計。
11 焦點陷阱 Shift+Tab（容器本身/框外/第一個元素）回到最後一個，
不逃逸。
12 術語掃完：dimension 改「ISO 類別分類」，hint/validator/AI payload
區分 ISO 14064-1 類別（台灣盤查類別）與 GHG Protocol Scope 3 類別；
單位中文標籤；清冊/成果加 ISO/GHG 欄與通勤明細（人數×單程×2×天數
=延人公里）；Scope 1 標籤改直接排放；GHG 下拉標示 1–8 上游、
9–15 下游順序。
驗證：verify 1092 項全過（新增第 26 節 23 項真行為防回歸；第 20 節
教授清單陳文盛 13／楊悠娟 4／Shen 6 全量回歸通過，本地 stub 未調
Gemini）、tsc、build 通過。收集開關仍 OFF（前端+後端）。

### 本輪未做（列剩餘，需 Shen/教授決定）
- 後端判分、簽章 token、排除題新題、教學順序大改、單位換算獨立
  單元、合作社邊界判斷題、實驗 AI 開/關與楊教授確認（同前）。
- CI workflow 修改仍推不上去（connector 無 workflows 權限），
  本輪依指示不推 .github/workflows。
- 雙分頁同時編輯不同欄位 whole-progress last-writer-wins、
  session 代碼首次建立 race、AI 請求中關分頁回覆不找回（同前）。

## 2026-12-23 三身份審計 18 項全修（Shen 授權；架構/UI/玩法不動、收集仍 OFF）

破解組：
1 同答案連送不推進提示層級：entry 存 lastSubmittedFingerprint，指紋未變
重送擋下並明說改答案再試，不累計 attempts；改答案才推進。
2 sanitizer feedback 以 attempts 重算（hint/solutionSteps/attemptLevel/
issues 竄改丟棄、陣列 cap 50）；firstScore 無快照且 submissionCount=0
不保留，有快照分數核對不一致丟棄快照要求重送。
3 ai_hint 事件記 aiMode（on/off）+ aiModeSource（url/setting/default）；
submit_attempt 加記學生選的 Scope/ISO 類別/Scope3 類別/單位/係數 id。
4 Worker /ai-hint sourceId 43 題白名單、dimension 七面向列舉、issues
非空，擋通用代理；/events 型別白名單（五種）+ 每 IP 每分鐘 300 次
rate limit（收集仍 OFF）。已重新部署，secret 保留。
5 雙分頁採用外部進度 firstScore 非空優先、submissionCount 取 max
單調合併（session 代碼已變不合併，不串新學生）。

學生組：
6 AI 進行中切題/改答案：舊回覆丟棄仍記 lastAiReply（同答案再問先
確認）；resetScene 清本場景 aiInFlightRef 死按鈕。
7 已通過誤觸欄位改回原答案（passedFingerprint 比對+判分重驗）
自動恢復 passed 與區域完成，不累計 attempts。
8 手機區域盤查已知資料/AI 面板 order 排表單上方（插圖/背景墊後）；
桌面 AI sticky top 76px 避 64px topbar。
9 死路下一步：理論章底下一章/前往盤查、成果頁下一場景/回首頁、
設定重置/換人後返回盤查+回首頁、廢棄物空區指未完成區+單據判讀。
10 數字嚴格化：千分位分組錯誤（180,00,0、12,34）與中間空白
（1 8 0 0 0 0）判格式錯誤；負數專屬訊息不矛盾；1e308 公式科學
記號不展開；超長貼上截斷提示；Enter 提交。
11 guideStep 統一函式看單位/勾選；係數未選可「比較全部係數依據」；
抽屜開啟焦點落框本身不落關閉鈕；區域分母口徑一致（非空區）；
清冊圖示按鈕 aria-label。

教授組：
12 成果頁改「本教材已量化項目合計」、Scope 1+2 與 Scope 3 分開、
列適用未量化與尚待判斷類別，不稱完整組織總量。
13 術語：ISO 14064-1 類別（台灣盤查類別 1–6）首次定義、Scope 並列
範疇一/二/三、Scope 3 類別加 GHG Protocol 前綴、類別 1 直接排放
與移除、類別 5 使用組織產品間接排放、類別 4 含燃料能源相關活動
對照；下拉選後顯示定義。
14 理論第二章加 ISO 類別 1–6 與 Scope 對照表、基準年/重大性/
數據品質/Scope 2 雙軌概念短段。
15 柴油題（發電機/堆高機/學校車輛）同時有固定+移動係數對照；
零排放題補第三干擾項（不改答案）。
16 公式兩行例外補（堆高機 hint、零排放、學校通勤 hint2）；
單位顯示統一 kgCO₂e/tCO₂e（formatFactorUnit）；通勤清冊/成果
顯示人數×單程距離×2×天數。
17 README 宣稱對齊（七大面向、AI 送什麼、事件記什麼）；來源登記
教學示例不稱官方（modal 標題/連結如實標示）、待核實標示一致
（零排放係數改教學示例、modal 顯示來源與係數狀態）。
18 Scope 3 原則註明尚待判斷是教材暫定、正式報告須補證據/揭露；
資本財購置年全額認列註明；量級教學縮小註明（成果頁/README/
DATA_GOVERNANCE）。

驗證：verify 1069 項全過（新增第 25 節 18 項防回歸；第 20 節教授
清單陳文盛 13／楊悠娟 4／Shen 6 全量回歸通過，本地 stub 未調
Gemini）、tsc、build 通過。收集開關仍 OFF。

### 本輪未做（列剩餘，需 Shen/教授決定）
- 後端判分、簽章 token、排除題新題、教學順序大改（本輪明確不做）。
- CI workflow 修改仍推不上去（connector 無 workflows 權限），
  本輪依指示不推 .github/workflows。
- 雙分頁同時編輯不同欄位 whole-progress last-writer-wins、
  session 代碼首次建立 race、AI 請求中關分頁回覆不找回（同前）。

## 2026-12-23 第八輪十二項 bug 全修＋教授清單回歸（Shen 授權，額外循環第 3 輪）

1 換學生時事件 flush 世代改變也清 flushing，新學生事件不再永遠送不出去。
2 待送佇列容量滿逐步縮小保存（1000→100→10→1），不整批放棄。
3 損壞/超大毒丸事件載入與送出前剔除，不卡住整個佇列。
4 抽屜 AI 按鈕與 askAiTutor 通過 gating 改 isEntryPassed 重驗。
5 下一題/第一未完成題改重驗判斷，竄改 passed 不被跳過。
6 已通過重送 no-op 改重驗，答案不符可重新判分不卡死。
7 區域完成需稽核通過且項目全數重驗通過。
8 手動改 hash（hashchange）同步頁面，網址與畫面一致。
9 設定頁確認 modal backdrop 可點關閉（與其他 modal 一致）。
10 事件帶唯一 eventId、後端以 (session,eventId) 去重，逾時重試不重複寫。
11 AI 模式跨分頁即時同步（useHintMode hook），抽屜/面板標籤不 stale。
12 工作流清冊/成果完成勾需項目全數重驗通過，不只看存檔稽核。
驗證：verify 1043 項全過（新增第 24 節 12 項；第 20 節教授清單
陳文盛 13／楊悠娟 4／Shen 6 全量回歸通過）、tsc、build 通過。
收集開關仍 OFF。Worker 有改（事件去重），已重新部署。

## 2026-12-23 第七輪十二組 bug 全修＋教授清單回歸（Shen 授權）

1 Worker Origin 白名單（kelton816.github.io＋localhost）：/ai-hint、/events
跨站呼叫回 403，不被其他網站燒全站 AI 額度（curl 可偽造 Origin，
額度上限仍是後盾）。
2 數字輸入欄 maxLength 32、draft 截 64，超長貼上不卡頓不爆存檔。
3 :focus-visible 焦點外框＋prefers-reduced-motion 減少動態。
4 列印樣式：隱藏操作 UI、表格不裁切。
5 提交未完成不顯示「已提交檢查」冷卻；guideStep 計入 Scope3 類別與車輛數。
6 切頁/上一頁關閉資料依據 modal，不浮在新頁。
7 手機 active 步驟自動捲入畫面（workflow＋區域列）。
8 aria 語意：aria-expanded/pressed/current、donut aria-hidden、表格 caption。
9 稽核/檢查時間含日期、h23 時制。
10 Worker byIp 定期 prune；S-UNKNOWN 以 IP 分開計數不互相耗盡。
11 AI 再問確認紀錄持久化（只存指紋），重新整理後同答案再問先確認。
12 成果單位標籤、徽章全面 isEntryPassed 重驗、modal 欄寬、提示 z-index。
驗證：verify 1031 項全過（新增第 23 節 12 項；教授清單全量回歸通過）、
tsc、build 通過。收集開關仍 OFF。Worker 有改，已重新部署。

### 已達額外循環上限，剩餘已知事項（未修，需 Shen 決定或授權）
- CI workflow 修改（npm ci＋部署前 verify）已在本地完成，但 GitHub
  connector 無 workflows 權限推不上去（403）；需 Shen 手動套用或授權後再推。
- 雙分頁同時編輯不同欄位仍 whole-progress last-writer-wins（需 per-entry
  時間戳合併設計，屬架構改動）。
- session 代碼首次建立雙分頁 race（同步 API 難以完全解）。
- AI 請求中關閉分頁：伺服器成功扣次但學生沒看到回覆（再問確認已持久化，
  但回覆本身不找回）。
- beacon 多批總量受瀏覽器約 64KB 總配額，拒收批次保留下次送。

## 2026-12-23 第六輪十六項 bug 全修＋教授清單回歸（Shen 授權）

1 雙分頁同內容不採用/不重寫（progressContentKey），不再乒乓寫入、
切頁不再誤殺另一分頁 AI 請求；存檔內容相同不重寫 localStorage。
2 AI 事件世代守護：換學生/雙分頁輪換/重置場景後舊回覆不記 ai_hint，
不串到新學生名下。
3 舊 AI 回應不覆寫新學生前端計數槽（回應同步前比對目前 sessionCode）。
4 adoptExternalSessionRotation 不刪 PENDING_KEY，不遺失新學生待送事件。
5 巢狀對話框堆疊：只有最上層回應 Esc/Tab，抽屜內 modal 不連帶關抽屜。
6 調查抽屜 backdrop 可點關閉、背景不可操作，與 aria-modal 一致。
7 設定頁 AI 模式跨分頁同步；代碼未變 focus 不清寫入失敗警告。
8 TopBar 設定保留目前場景（設定頁學校不再打回工廠）。
9 成果頁只有零排放項目通過時明示零排放小計，不誤報尚無項目。
10 清冊稽核狀態中性化「調查中，尚未通過檢查」：提交前不揭露納入判斷，
區域檢查不直接指示勾選（取消勾選判錯/不計總量仍由 validator 把關）。
11 理論拖曳已分類卡片補 onDragEnd、drop 後清 draggedId，不誤指派殘留卡。
12 CI 部署前跑 npm run verify、改 npm ci，判分壞了不部署。
13 README 提示分層描述與實際一致（第五次才展開步驟）。
14 通勤提示寬度 min(210px, 50vw-28px)，手機 2 欄不超出畫面。
15 重置場景只失效本場景 AI，另一場景 loading 不卡死；連點暫態一併清。
16 事件批次依大小分批（selectEventBatch）：keepalive/beacon 不超 64KB、
flush 不超後端上限，離線大批次送得出去。
驗證：`npm run verify` 1019 項全過（新增第 22 節 16 項，本地 stub 未調
Gemini；第 20 節教授清單陳文盛 13／楊悠娟 4／Shen 6 全量回歸通過）、
tsc、build 通過。收集開關仍 OFF。本輪未改 Worker，無需重新部署。

### 第六輪後新找到的 bug（第七輪處理，≥10 項）
1 Worker 無 Origin 檢查：任何網站/腳本可呼叫 /ai-hint 燒全站每日額度，
整班上課時 AI 被外人耗盡。
2 數字輸入欄無長度上限：貼上超長字串造成畫面卡頓、存檔爆容量。
3 無 :focus-visible 樣式、未尊重 prefers-reduced-motion，鍵盤焦點不明顯。
4 列印成果/清冊：導覽按鈕一起印、表格橫向捲動區被裁切。
5 提交連點冷卻標籤誤導（未完成 alert 後仍顯示「已提交檢查」）；
guideStep 未計 Scope 3 類別/車輛數未填。
6 資料依據 modal 在瀏覽器上一頁/切頁後仍浮在新頁面上。
7 手機 workflow/區域步驟列 active 項目可能在畫面外，不自動捲入。
8 無障礙語意缺漏：理論展開/選項/章節/區域步驟 aria 狀態、成果圓環圖。
9 整本稽核 checkedAt 只有時間無日期，隔天看不出何時檢查。
10 Worker byIp 計數 map 只增不減；S-UNKNOWN 全站共用每日 10 次額度，
儲存被擋的學生互相耗盡。
11 AI 回覆後重新整理：再問確認紀錄遺失，同答案再問默默再扣 1 次。
12 成果追溯表單位顯示原始代碼（m3/TWD）與清冊頁不一致；
各處已通過徽章信任 status 未重驗；係數 modal 手機欄寬擠壓；
通勤提示 z-index 低於 topbar 可能被遮。

## 2026-12-23 第五輪六項 bug 全修＋教授清單回歸（Shen 授權）

1 成果頁追溯表公式逐行顯示（formula.map 每行一個 div，與清冊頁一致），
不再以「；」併成一行違反公式兩行式。
2 設定頁匿名代碼跨分頁更新：監聽 session 代碼 storage 事件＋focus 重讀
getSessionCode()，另一分頁換學生後本頁不再顯示舊代碼。
3 通勤卡提示鍵盤可達：卡片 onFocus/onBlur 顯示/隱藏問卷摘要，
aria-describedby＋role=tooltip 關聯，鍵盤操作看得到摘要。
4 /events 超過 500 筆丟棄計入 skipped 回報（超限＋非物件一併計）；
/events（8MB）與 /ai-hint（64KB）加 request body 大小上限：
先查 content-length、再串流逐塊累計，超限回 413 JSON，不整包讀進記憶體。
5 AI 冪等快取鍵含題目：session|sourceId|requestId|請求指紋，
同鍵不同題目/不同答案不回上一題快取；正常重試 payload 相同仍去重不重扣。
6 前後端每日計數時區一致：前端 aiQuota todayKey 改 Asia/Taipei 日期
（Intl formatToParts），與後端台灣日期計日一致，裝置時區非台灣也不錯開。
驗證：`npm run verify` 1003 項全過（新增第 21 節 11 項防回歸，本地 stub
未調 Gemini；第 20 節教授清單陳文盛 13／楊悠娟 4／Shen 6 全量回歸通過）、
tsc、build 通過。收集開關仍 OFF。

### 第五輪後新找到的 bug（第六輪處理，≥10 項）
1 雙分頁進度乒乓寫入：內容相同的進度被另一分頁採用後以自己 tabId/route
重寫，兩分頁互觸 storage 事件無限重寫；且採用時清 AI 面板、殺進行中請求。
2 AI 回覆在換學生/雙分頁輪換後才回來：ai_hint 事件無世代守護，
會用新學生代碼記錄上一位學生的提示全文（串人）。
3 AI 用量同步在換學生後才回來：recordAiUse 以舊代碼覆寫新學生的
前端每日計數槽，新學生前端計數被歸零（後端上限仍把關）。
4 adoptExternalSessionRotation 刪 PENDING_KEY：輪換分頁已先清舊佇列，
此時刪的可能是新學生剛持久化的待送事件。
5 巢狀對話框 Esc 一次全關：調查抽屜內開資料依據 modal，按 Esc
兩個 useDialogA11y 都觸發，抽屜跟著關；焦點陷阱亦互相干擾。
6 調查抽屜 aria-modal 但 backdrop pointer-events:none：背景可點擊操作，
與 modal 語意不一致，點背景也不關抽屜。
7 設定頁 AI 開關跨分頁 stale：另一分頁切換 AI 模式，本頁顯示舊狀態，
實驗固定設定可能誤判；focus 重讀代碼時亦不應無條件清掉寫入失敗警告。
8 TopBar 設定按鈕在設定頁（學校）/理論頁點擊把場景打回工廠，
重置場景可能誤認場景。
9 成果頁只有零排放項目通過時總量 0，圖表誤報「尚無已通過項目」。
10 清冊「已調查但未納入」狀態在提交前就紅字揭露納入判斷（oracle），
區域檢查亦直接指示勾選，繞過學生自己判斷/嘗試次數。
11 理論拖曳：已分類卡片無 onDragEnd，取消拖曳後 draggedId 殘留，
外部拖放進 dropzone 會誤指派殘留卡片。
12 CI 部署未跑 verify 且 npm install 非 npm ci：判分邏輯壞了只要
build 過就部署上線。
13 README 提示分層描述過時（寫第二次第一層/第四次展開步驟，
實際第二次方向提示、第三次 hint1、第四次 hint2、第五次步驟）。
14 通勤提示手機版（2 欄）邊緣對齊以 6 欄假設，左右欄提示超出畫面被裁。
15 重置 A 場景時 B 場景 AI 進行中：序號遞增殺掉 B 回覆但 B 面板
loading 不清，卡在「思考中」且按鈕停用。
16 事件 flush keepalive:true 批次 body 超過瀏覽器 64KB 上限會失敗，
離線累積大批次永遠送不出去（重試同樣失敗）。

## 2026-12-23 第四輪十項 bug 全修＋教授清單回歸（Shen 授權）

1 重置 firstScore 刷新抹除：sanitizer 快照為 null 時仍保留
firstScore/firstSubmittedAt/submissionCount（場景存檔損壞亦同），重做不覆寫首次成績。
2 區域通過自動跳題：移除換區清 selectedSourceId=null 的第二個 effect（它讓選題
永遠停在 null、走第一個未通過 fallback），改 pinnedZoneRef 釘住目前題目。
3 通勤幽靈錯誤：error 無帶問題的 feedback、或 passed 降級，一律回草稿，
不再只見紅色待修正卻無錯誤說明可看。
4 /events 截斷破壞 JSON：超長 payload 改存合法 JSON 包裝
（truncated/originalLength/payloadPreview），不再 slice 成無法解析的字串。
5 事件 flush 無逾時：AbortController 15 秒逾時中止並排退避重試，
flushing 不再因網路卡住永遠卡死。
6 雙分頁換學生串人：監聽 session 代碼 storage 事件，另一分頁輪換代碼時
本分頁清舊待送事件/AI 回覆/暫態（adoptExternalSessionRotation），舊事件不用新代碼送出。
7 AI 再問確認繞過：確認改以純答案指紋判定＋每題最近 AI 回覆紀錄
（lastAiReplyRef），同答案重送 attempts 改變、切題再回來都不能繞過確認默默扣次；
面板回覆以純答案指紋顯示。
8 全站上限訊息誤導：Worker 全站/IP 每日上限改專屬錯誤碼
ai_global/ip_daily_limit_exceeded，前端明示全站額度用完（非個人次數、非連不上），
不同步個人計數。
9 清冊總計標示：整本稽核未通過時清冊頁改稱「目前已通過項目小計」
（Scope 各列亦加小計），通過才稱總計。
10 通勤卡 hover 裁切：commute-row 移除 overflow-x:auto（連帶裁切上方提示），
欄寬改 minmax(0,1fr) 可縮；邊緣卡片提示靠邊對齊不超出畫面。
另修 Scope 3 檢核標題工廠名稱「一般工廠」→「精密製造股份有限公司」。
驗證：`npm run verify` 992 項全過（新增第 20 節：10 項防回歸＋教授清單逐項回歸，
本地 stub 未調 Gemini）、tsc、build 通過。收集開關仍 OFF。
教授清單回歸（verify 第 20 節逐項）：陳文盛 13 項（答案不在畫面/答錯先 AI 固定延後/
Scope3 類別 3 適用/取消勾選判錯不計/廢棄物不預設/AI 開關/fallback 標示/事件來源全文
模型版本/即時送重試換學生/後端無金鑰用量上限/README 與 DATA_GOVERNANCE/發電機
2.688t/43 題通過）、楊悠娟 4 項（單位自己選沒選列未完成選錯照跑/公式兩行帶單位/
台灣類別/數字湊整）、Shen 6 項（下拉無千元千公升公里延人延噸公里/AI 左欄大框逐項/
提交後才能問/空白列未完成/每人 10 次成功才扣/國立X大學與精密製造股份有限公司）
全數通過。理論/工廠/學校各加測試未實作，列待辦不算 bug。

### 第四輪新找到的 bug（只列不修，下一輪處理）
1 成果頁追溯表公式以「；」併成一行（ResultsView formula.join），違反公式兩行式；
清冊頁是逐行顯示，兩處不一致。
2 設定頁匿名代碼跨分頁 stale：另一分頁換學生後，本分頁設定頁顯示的代碼
（useState 初值）不更新，老師可能誤認代碼。
3 通勤卡 hover 提示只有滑鼠：鍵盤 focus 卡片時不顯示問卷摘要（無 onFocus）。
4 /events 超過 500 筆直接 slice 丟棄且回應不計 skipped；且 request.json()
無 body 大小上限，超大 body 可吃 Worker 記憶體。
5 AI 冪等快取鍵只含 session+requestId：同鍵不同題目（前端 bug 或竄改）
會回上一題的快取回覆。
6 前端 AI 每日計數用本地時區日期、後端用台灣日期：學生裝置時區非台灣時
跨日時點不一致，前端可能提早/延後放行（後端仍把關）。

## 2026-12-23 第三輪十項 bug 全修（Shen 授權）

1 手機 topbar ≤760px 不溢出：品牌 flex 可縮＋標題省略號、設定只留圖示、導覽三等分。
2 表單 label 全關聯：調查表 htmlFor/id（每題唯一）、Scope3 判定 select aria-label、
設定開關 aria-label；通勤群組標題改 span。
3 /events 後端失敗捕捉回 JSON 502（前端佇列保留重試）；sessionCode 格式驗證
（與 /ai-hint 同 pattern）、空 body/非陣列 events 回 400 不 500。
4 數字格式錯誤區分空白：classifyNumericInput（blank/invalid/valid），格式錯誤明說
「格式不正確」不說尚未填寫；嚴格十進位解析，0x10/0b10/Infinity 不當數字。
5 重置場景保留 Scope3 firstScore/firstSubmittedAt/submissionCount 並記 scene_reset
事件；換一位學生仍全清。
6 事件佇列上限 500→2000、分批 500 送出、persist 容量滿退存最近一批；
beacon 只移除本批事件、回 false 全保留，不再整批清空遺失未送事件。
7 AI 成功快取存台灣日期，跨日不回舊 body（舊 aiUsage.used 不污染今日計數），
跨日當新請求重新處理。
8 換學生代碼寫後讀回驗證：失敗回實際舊代碼＋persisted=false，設定頁 role=alert
明示，不顯示假代碼；getSessionCode 寫不進回 S-UNKNOWN。
9 設定頁已通過數改 getPassedSources（與成果頁同定義：passed＋重驗答案）。
10 死碼 IsometricSceneMap 刪除、three/@types/three 依賴移除；
新增 public/favicon.svg＋index.html icon link，不再 favicon 404。
驗證：`npm run verify` 956 項全過（新增 19 項，本地 stub 未調 Gemini）、tsc、build 通過。收集開關仍 OFF。

## 2026-12-23 第二輪十項 bug 全修（Shen 授權）

1 Worker 上游 fetch 40 秒逾時（AbortController，body 讀取也在保護內）：
逾時/連線中斷退避重試 3 次、只有成功扣次，全逾時回 502 標 timeout。
2 區域表單通過後停留該題看回饋/步驟，學生按「下一題」才前進（釘住選題）。
3 換一位學生完整重置 resetForNewStudent：兩場景＋Scope3 送出＋理論進度全清，
AI 進行中/回覆、aiInFlight、lastSubmit、整本稽核暫態一併失效。
4 localStorage 存檔失敗顯示 role=alert 警告（不靜默遺失），成功寫入自動消失。
5 研究事件管線：/events 非物件事件逐筆跳過回 inserted/skipped 不 500；
flush 世代對帳（換學生後舊 flush 不刪新學生事件、只刪本批物件）；
Scope3 同快照重送與整本稽核同狀態連點不重複計 submissionCount/事件。
6 已通過題目停用 AI（面板+抽屜按鈕停用、context 擋下），不再送空 issues 誤導扣次。
7 無障礙：共用 useDialogA11y（Esc 關閉、焦點陷阱、關閉還原焦點）套
SourceModal/設定確認框/調查抽屜；理論 SVG 熱點與設施節點可鍵盤操作
（tabIndex/role/Enter/Space＋按鈕替代列）；inline 字級 <12px 全面修正並加掃描檢查。
8 階段完成定義一致：單據階段完成=單據全通過＋15 類已送出（不要求全對），
已送出分數另標；成果頁總量標籤（組織盤查總排放量）綁整本稽核通過，未過只稱小計。
9 空區域隱藏「檢查本區」按鈕並改文案說明至單據判讀階段。
10 理論第二章未分類按檢查提示剩餘張數/名稱與已分類計數；全分類檢查顯示答對計數。
驗證：`npm run verify` 937 項全過（新增 20 項，本地 stub 未調 Gemini）、tsc、build 通過。收集開關仍 OFF。

## 2026-12-23 本輪十項 bug 全修（Shen 授權）

1 固定單位題（貨運/高鐵）開表不再寫狀態：移除 SurveyDrawer effect，
計算/判分以 fixedUnitForSource 內建固定單位，提交時 silent 補值；
開表不打 draft、不清整本稽核。清冊/成果頁顯示固定單位 fallback。
2 AI 同一答案重複按：已有 AI 回覆先 confirm 明示再扣 1 次（面板按鈕同步標示），
進行中同指紋擋下；固定提示 fallback 不扣次可直接重問。
3 區域改答案重送全通過自動重稽核恢復完成（submitEntry allRegionalPassed）；
舊存檔載入時全區通過也自動恢復 submittedZones/zoneAudits。
4 sessionCode 讀取驗 pattern（與 Worker 一致），損壞重新產生 8 碼，不再 AI 永遠失敗。
5 全形數字/小數點/正負號/e 轉半形（src/services/numericInput.ts 單一定義，
表單存入、必填檢查、判分、計算共用），不誤判未填寫。
6 提交連點：按鈕停用 800ms + GameContext 同題同答案指紋 1 秒防護，不重複累計 attempts；
故意重送看下一層提示不受影響。
7 雙分頁同毫秒碰撞：savedAt 相同以 tabId 字典序決勝（isNewerSavedVersion），
收到舊版本重寫自己的較新進度佔回 localStorage。
8 Scope3 單據卡手機單欄堆疊（scope3-doc-grid 等 class），移除 Scope3View inline 12.5px，
判定下拉手機全寬、字級回歸 iOS 16px 規則。
9 已通過同答案重送提前返回：不失效整本稽核/attempts/feedback（競態 updater 同守護），
只 silent 補固定單位。
10 AI 排隊逾時邊界：前端逾時/連線中斷後以同一冪等鍵續查結果（最多 3 次）不放棄，
避免伺服器成功扣次但學生只拿到固定提示、再問又扣；Worker 多 isolate 佇列/計數
為每 isolate 節流，排隊起點加抖動錯峰 + 上游 429 退避重試緩解，精確全域需 DO/D1（已註明）。
驗證：`npm run verify` 917 項全過（新增 38 項，本地 stub 未調 Gemini）、tsc、build 通過。收集開關仍 OFF。

## 2026-12-23 十項 bug 全修（Shen 授權）

1 AI 扣次：成功才扣（每人/同題/IP/全站皆然），失敗/限流/排隊不扣；
前端冪等鍵 requestId 重試去重（進行中共用、成功快取 10 分鐘）；
每 IP 每分鐘 20→90 只計新請求不擋整班 30 人，Google 每分鐘 15 次由
Worker 排隊間隔約 4.05 秒 FIFO + 上游 429/5xx 伺服器內重試配合，
前端逾時放寬 150 秒、依 retryAfterMs 重送。本地 stub 模擬驗證（未調 Gemini）。
2 燃料係數顯示=公式：天然氣 1.8944→1.8966、柴油移動 2.7219→2.7206
（同類一併修正柴油固定 2.6881→2.6880、汽油 2.2572→2.2573，答案不變）。
3 區域/整本稽核同一範圍（regionalSourcesForZone）：整本 zoneResults 只含
實體項目、單據/通勤另列問題；單據/通勤改答案不失效區域檢查；0/0 區不寫入。
4 成果頁填對未提交不算通過（getPassedSources：status=passed+重驗；清冊頁同）。
5 整數欄位精確（通勤人數/天數/車輛數不套 1%）、浮點邊界 epsilon。
6 verify 假檢查改真行為（初始稽核、係數洗牌用實際函式、Worker/前端 stub
模擬、存檔清理行為測試）+ 43 題答案逐題釘死表。
7 AI 競態：請求序號+答案指紋，慢舊回覆不覆寫、改答案/切題舊回覆不顯示。
8 雙分頁同步：storage 事件 + savedAt 版本 + tabId，舊分頁不覆寫新進度。
9 舊存檔降級後流程不殘留：zoneAudits 重算、inventoryAudit 不一致丟棄、
Scope3 快照不一致需重送、進度計數以 isEntryPassed 重驗。
10 存檔深層清理抽至 src/services/progressSanitizer.ts：theoryState/
feedback.issues/inventoryAudit 數值/route/列舉全驗證，損壞不白屏。
驗證：`npm run verify` 879 項全過、tsc、build 通過。收集開關仍 OFF。

## 2026-12-23 全面檢查 15 項全修（Shen 授權）

高：1 單據/通勤/完整性抽屜白屏（SurveyDrawer hooks 數量改變，拆外層+表單本體 key 掛載）；
2 AI 防套話（Worker 欄位白名單/長度上限/sessionCode 格式/attemptLevel 整數、
systemInstruction 防注入、同 session 同題每日 3 次、prompt v4）；
3 Scope3 原則統一（活動存在資料未收集=適用；類別4學校、9/10/12工廠改適用）；
4 手機版響應式（欄寬 minmax、堆疊、表單優先、數字不溢出）。
中：5 全站每日上限 450（Shen：一班30人×10=300留餘裕）、每IP每日450、
前端遇限流自動排隊重試 3/6/12 秒（Google 免費版每分鐘15次、30人同時按）；
6 換學生清 AI 面板（含進行中請求世代計數）；7 Scope3 勾勾送出後才顯示、
送出只給對錯不給正確判定、首次成績與事件紀錄、送出狀態持久化；
8 通勤步行/自行車加回（零排放也要記錄，總43題工廠20學校23，文件對齊）；
9 舊存檔已通過重驗降級（載入+清冊+成果三處）；10 總表/分表防重複說明與命名；
11 台灣類別5/6對照補完整、類別4定義修正；12 學生通勤註明校園延伸。
低：13 暫存按鈕/換區表單/捲頂/hash上一頁/下一步按鈕/教學引導開關/逗號數字；
14 容差統一相對誤差1%（絕對下限0.001）；15 誤植修正、單元順序、係數年份狀態、
公車載客率解釋、成果未完成稱小計、字級≥12px、按鈕≥40px、iOS欄位16px。
驗證：`npm run verify` 742 項全過、tsc、build 通過。測試未調 Gemini API。

## 2026-12-23 AI 助教每人每天 10 次上限（Shen 決定）

- Shen 決定：班級 20–30 人、全班共用 IP 每日 300 次夠用；每人每天 AI 上限 10 次，
  超過給正常固定提示。
- 前端 `src/services/aiQuota.ts`：匿名 sessionCode 計數（localStorage
  `carbon-quest-ai-daily-usage` 存日期＋代碼＋次數）；達 10 次按 AI 直接給固定提示，
  明示「今日 AI 助教次數已用完（每天 10 次），以下改給固定提示」，
  label「固定提示（今日 AI 次數已用完）」，不發請求。換一位學生新 sessionCode
  自動重新計數（代碼不符歸零），換日亦歸零。AI 成功後以後端回傳 used 同步計數。
- 後端 Worker：以 sessionCode 每日 10 次上限防繞過（台灣日期計日），
  超限回 429 `ai_daily_limit_exceeded`，前端收到同步本地計數並轉固定提示；
  成功回應附 `aiUsage {used, limit, remaining}`。每 IP 20/分、300/日、
  全站 3000/日保留。已部署，secret 保留（/health aiConfigured true、
  collectEnabled false）；本機模擬第 11 次 429、換 session 重新計數，
  線上假 sessionCode 實測 aiUsage 正常。
- 驗證：`npm run verify` 722 項全過（新增 AI 上限 10 項）、tsc、build 通過。

## 2026-12-23 提交前必填檢查（Shen 授權）

- 空白/未填完點「提交並檢查此項目」不再判分：跳提示逐項列
  「第 X 題：哪裡沒有完成」（排放源類型/Scope/Scope 3 類別/台灣類別/
  活動數據/單位/通勤人數距離天數車輛數/係數/納入勾選，依表單），
  不產生檢查回饋、不累計檢查次數、不解鎖 AI 助教。
- 新模組 `src/engine/validation/incompleteFields.ts`
  （getIncompleteFields/formatIncompleteAlert），GameContext submitEntry
  入口先檢查、未完成 alert 後 return。填錯（選錯分類/數值不符）不算未完成，照常判分。
  固定單位題（延人/延噸公里）不要求選單位；選了 Scope 3 就要選價值鏈類別。
- 驗證：`npm run verify` 712 項全過（新增空白列題號/只缺係數/通勤逐項/
  固定單位/43 題填完清單皆空/gating 在判分前檢查）、tsc、build 通過。

## 2026-12-23 AI 框加大＋提交 gating＋單位下拉刪四個（Shen 授權）

- AI 助教左欄加寬（area-workspace 左欄 minmax(330px,1fr)）、面板 padding 加大、
  回覆字級 13→15.5px、max-height 46→62vh、標題/說明/按鈕字級提升；手機版照舊上下排列。
- AI gating：必須先填完點「提交並檢查此項目」才能問 AI。askAiTutor 開頭檢查
  entry.feedback（只在提交後存在；改答案 updateEntryDraft 清掉 feedback，
  所以改了未再提交同樣被擋），無 feedback 跳 alert「請先點擊提交並檢查此項目」、
  不發請求；已通過項目 feedback 存在照常可問。面板說明同步提示先提交。
- 單位下拉刪千公升(kL)/公里(km)/延人公里(p-km)/延噸公里(t-km)，只留
  kg/kWh/L/t/MWh/m3/TWD/g/mL/m 共 10 個。p-km/t-km 仍是通勤/貨運/高鐵
  內部計算單位：通勤表單本無單位欄，貨運/高鐵表單改固定單位標示（不進下拉），
  判分照舊；kL 內部換算保留但學生選不到。
- 驗證：`npm run verify` 704 項全過（新增下拉無四單位、AI gating、AI 框加大檢查；
  43 題正確答案仍全過）、tsc、build 通過。

## 2026-12-23 AI 助教對症下藥＋左欄面板（Shen 授權）

- AI 助教針對學生實際錯的每一題逐項講，不再泛泛而談：payload issues 新增
  step（第幾題）/question（題目名）/studentAnswer（學生選/填的錯誤選項）/reason，
  由 `src/services/aiTutorContext.ts` 組裝；不含正確答案。
- Worker prompt 升級 `ai-hint-v3-2026-12-23`：逐項對應、每項點名第幾題與
  學生選了什麼、蘇格拉底提問、不給答案；maxOutputTokens 300→700。
  已部署，secret 保留（/health aiConfigured true、collectEnabled false），
  /ai-hint 實測逐項回覆。
- 固定提示 fallback 同步逐項列出錯題引導（分層提示第三次起才附）。
- 版面：AI 助教面板移到調查表左欄（已知調查資料/背景資料下方，sticky），
  右欄專心填表；回覆完整顯示可捲動；手機版上下排列（面板全寬）。
  狀態提升至 GameContext（aiTutor/askAiTutor），抽屜模式共用同一面板。
- 驗證：`npm run verify` 700 項全過（新增 payload 逐項/不含答案/固定提示逐項/
  左欄位置/Worker v3 檢查）、tsc、build 通過。

## 2026-12-23 新增台灣類別 1–6 判斷（老師要求，Shen 授權）

- 調查表在第 2 步 Scope 分類與活動數據之間插入新第 3 步
  「排放類別（台灣類別 1–6）」，後面改號：活動數據 4、係數 5、計算 6，總步數 6。
- 43 題逐一設定正確類別：Scope 1→類別 1（直接）、Scope 2→類別 2（輸入能源）、
  貨運/出差/通勤→類別 3（運輸）、採購/資本財/廢棄物→類別 4（組織使用產品）；
  本教材目前無類別 5/6 題目，下拉仍列 1–6 含名稱、預設未選。
- 判分納入（選錯/未選判錯、回饋不洩正確類別、完整性稽核經 validator 重驗含此欄）；
  AI payload 只送 dimension/field/message（message 只含學生所選，不含正確類別）；
  事件紀錄新增 errorDimensions 穩定代碼（台灣類別錯誤記為 category），收集開關仍 OFF。
- 類別定義集中在 `src/data/theory/theoryData.ts` 的 `TAIWAN_CATEGORIES`。
- 驗證：`npm run verify` 691 項全過（新增台灣類別檢查）、tsc、build 通過。

## 2026-12-23 單位下拉移除千元（Shen 指示）

- 「千元」從活動數據單位下拉移除（下拉剩 14 個單位）。千元只是資本財係數
  （kgCO2e/千元）的內部計算單位：學生選「元」填 2,000,000，系統內部換算判分照舊；
  提示/解題步驟的千元換算說明保留（教學內容）。
- verify 新增檢查：下拉無千元、資本財選元填對通過。

## 2026-12-23 單位下拉全單位（Shen 授權，楊教授：填錯單位看見差異）

- 活動數據單位下拉原本只有正確單位一個選項（代答）→ 改列系統單位
  （公斤/度/公升/公噸/千度/立方公尺/元/千公升/公克/公里/毫升/延人公里/
  延噸公里/公尺；千元後依 Shen 指示移除，見上），依題目 id 旋轉順序，
  正確單位不永遠第一。
- unitConverter 改同類互換（質量/體積/電量/金額/距離），補 MWh、kL 等換算；
  等值單位數值正確通過（180 MWh=180,000 kWh），跨類或數值不搭判錯，
  回饋顯示「約為原始數據的 N 倍」讓學生立刻看見差異（原始數據公開，不洩答案）。
- 通勤表單無單位欄（人數/距離/天數固定標籤），無需處理。
- 未選單位不跑計算結果（不默認正確單位代答）；選錯單位照學生選的單位跑，
  結果差很多讓學生自己看見（180,000 填 MWh → 結果大 1,000 倍）。
- 驗證：`npm run verify` 513 項全過（新增 52 項單位檢查）、tsc、build 通過。

## 2026-12-23 公式兩行式呈現（楊教授要求，Shen 授權）

- 規則：每公式第一行算排放量 A(單位) × B(單位) = C kgCO₂e，第二行單獨
  「單位換算：C kgCO₂e ÷ 1,000 kg/t = D tCO₂e」；每數字帶單位，GWP 標 (GWP)。
  數字、答案、提示分層洩露不變（hintLevel1 未給結果者用 ? kgCO₂e / ? tCO₂e）。
- 範圍：兩場景全部 hintLevel1/2 與 solutionSteps（hint 以換行分兩行，提示區
  加 whiteSpace: pre-line；步驟拆成兩個條目）、calcEngine formulaSteps
  （加總與單位換算分行、CO₂/CH₄/N₂O 補 TJ、kg/TJ、(GWP)）、sourceCalculator
  系統公式、unitConverter 換算說明補除數/乘數單位（kg/t、g/kg、mL/L、m/km、
  g/t、元/千元）、通勤延人公里式補單位、係數備註公式補單位。
- 驗證：`npm run verify` 461 項全過（新增公式兩行式檢查 53 項：43 題掃描
  不得一行同時含 × 與 ÷ 1,000 或 kgCO₂e = … tCO₂e 連等、kg/t 換算行抽查、
  hint1 不洩露、系統公式與換算說明抽查）；`npx tsc --noEmit`、`npm run build` 通過。
  未推 GitHub（由主 agent 處理）。

## 2026-12-23 場景改名（Shen 指示）

- 學校場景名稱改為「國立X大學」，工廠場景名稱改為「精密製造股份有限公司」。
- 全文搜尋舊名稱並替換：情境資料、Scope 3 檢核標題、單據標題、理論頁理由文字、
  README、DATA_GOVERNANCE 皆已更新；通用詞「示範」（如概念示範）未誤改。
- 驗證：`npm run verify`、`npx tsc --noEmit`、`npm run build` 通過（見下方紀錄）。

## 這是什麼

- 溫室氣體盤查互動式教學教材（不是遊戲，沒有金幣/XP/解鎖）。
- 網站：https://kelton816.github.io/carbon-quest/
- Repo：https://github.com/Kelton816/carbon-quest（公開，LICENSE 保留所有權利）
- 論文方向：互動式教學 vs 傳統講授（整體方法效果），招募目標 162 人。
  AI 助教是可開關模組；實驗時開或關要先定、全程固定（待與楊悠娟教授討論，
  因為實驗組開 AI、對照組講授會分不出效果來自教材還是 AI）。
- 指導：楊悠娟教授（教學與研究設計）、陳文盛教授（正確性與工程審查）。

## 目前進度（2026-12-23）

- 理論三章、工廠場景（20 項）、學校場景（23 項，教職員/學生通勤雙軌）完成並上線。
- AI 助教已串接 Google Gemini（gemini-3.5-flash-lite），經 Cloudflare Worker 代理，
  只給提示、不給答案；實測可回應。
- 研究事件紀錄已接線，**收集開關前後端都 OFF**，目前不收集任何學生資料。
- 育秀盃初賽已送件（編號 SA244196），與本 repo 程式無直接關係。

## 2026-12-23 這次修了什麼（陳教授回信意見）

A. 答案洩露（最優先）
- 全部 `teachingObservation` 改寫為只提示「看哪裡」、不給結論
  （不寫正確 Scope、類別編號、正確係數值）；區域 `teachingTip`/`description`、
  組織電價說明一併改掉。
- 調查表標題「類別：…」送出前隱藏；區域項目清單、已知資料卡、清冊表
  不再預先顯示排放源類別；通勤標題不再寫 Scope 3 類別 7。
- Scope 3「建議判定＋判定原因」改為 15 類全部判斷並按「送出適用性判斷」後才顯示。
- 答錯回饋分層：第一次只給欄位說明並引導問 AI 助教（不給固定提示）；
  第二次第一層固定提示；第三次第二層；第四次以上才展開解題步驟。
  檢查訊息（message/reason/suggestion）全部改為不洩露正確 Scope/係數/數值。
- 送 AI 的欄位（sourceName/equipmentName/purpose/teachingObservation/issues）
  逐字檢查無答案；`scripts/verify.ts` 有自動洩露檢查。

B. 三個錯誤
- Scope 3 類別 3（燃料與能源相關活動）工廠/學校皆改「適用」
  （活動存在、資料未收集是兩回事），`src/data/theory/theoryData.ts`。
- 取消勾選「納入清冊」：validator 報錯不通過；稽核狀態與總量
  （`inventoryAuditor.ts`、`ResultsView.tsx`）都不計入。
- 工廠廢棄物區初始「已完成 1/10」修正：空區域不算完成，
  標示「至 Scope 3 階段」，初始進度 0。

C. 實驗前
- AI 開關：設定頁開關 + 網址參數 `?ai=on`/`?ai=off`（網址優先），預設開，
  不必改程式重新部署（`src/services/hintProvider.ts`）。
- AI fallback 固定提示如實標「固定提示」，不冒充 AI 助教；
  事件紀錄記提示來源、提示全文、模型名、prompt 版本。
- 事件紀錄即時送出、失敗保留佇列自動重試、離開頁面 sendBeacon 補送；
  設定頁「換一位學生」清進度並產生新匿名代碼（共用電腦防混人）。
  收集開關仍 OFF。
- 後端程式放進 repo `backend/worker.js`（不含金鑰，見 `backend/README.md`）；
  Worker 加用量上限（每 IP 每分鐘 20、每日 300、全站每日 3000）與 prompt 版本回傳。
- 文件更新：README 不再寫「純前端、無後端」；`DATA_GOVERNANCE.md`
  柴油補固定燃燒 CH₄=3/N₂O=0.6（移動燃燒 3.9/3.9 分列）。
- 學校場景程式層面檢查：23 項正確答案全過、雙軌通勤各 6 項、整本稽核通過
  （`npm run verify`）。網頁逐題操作仍建議人工走一遍。

驗證：`npm run verify` 408 項檢查全過（43 題正確答案、發電機 2.688 t、
單位等值、洩露檢查、初始進度、取消勾選、類別 3、兩場景整本稽核）；
`npx tsc --noEmit`、`npm run build` 通過。


## 2026-12-23 三輪對抗性測試（Shen 要求多想奇怪操作）

輪1 輸入亂填、輪2 狀態亂操作、輪3 洩露再掃，發現並修：
- 係數下拉正確項永遠第一位（43/43）→ 依題目洗牌。
- 完整性檢查狀態逐欄洩對錯（oracle）→ 未通過前中性狀態；稽核不信任偽造 passed、重驗答案。
- knownDataSummary 含換算結果/係數值/延人公里結果 → 移除；係數備註「本模擬情境」用語移除；
  題目編號 F-S3 改 F-DOC；階段名「Scope 3 單據」改「單據判讀」。
- 第一次送出後標題顯示正確類別 → 只在通過後顯示；提示分層再延後一層（第5次才展開步驟）。
- 通勤車輛數未驗證、只驗乘積可補償 → 逐欄核對；空白單位可過 → 必須選單位；
  活動留空建議洩原始數據 → 移除；parseFloat/Number 不一致 → 統一嚴格解析。
- 超大數溢位 Infinity、fuel_ncv 忽略單位、原型鏈係數 id 當機、型別竄改繞過 → 全部防護。
- 改對又改錯區域已完成殘留、Scope3 改判斷總清冊殘留、廢棄物空區進度 111% → 狀態失效一致化。
- ?ai=off 設定頁開關說謊並污染下一位 → 網址鎖定、開關停用、參數大小寫/0/1 皆辨識。
- 損壞 localStorage 白屏 → 深層清理；全空白/已通過重送不累計 attempts；換學生清事件佇列與計時器。
- 預設勾選「納入清冊」代答 → 改預設未勾選，學生自己判斷。
驗證：`npm run verify` 408 項全過（含本輪回歸檢查）、tsc、build 通過。
已知仍屬設計取捨：流程分區與理論頁範例仍會提示分類方向（教學鷹架）；
前端 bundle 含答案為純前端架構固有問題，實驗若在意需後端判分。

## 還剩什麼／下一步建議

1. 實驗設計與楊教授確認：AI 開或關、全程固定；前後測與延宕測、倫理同意。
2. 正式實驗前才開收集：前端 `EVENT_COLLECTION_ENABLED=true` +
   後端 `COLLECT_ENABLED=true` 同時開；結束後下載資料並刪除雲端副本。
3. 單位換算獨立單元、合作社邊界判斷題：已查證、規劃中，尚未實作。
4. 學校場景人工逐題走一遍（教授只用程式驗算過）。
5. hintLevel1/2 與 solutionSteps 本身含答案型內容，靠分層延後揭露；
   若要更嚴，可再改寫成不含結論的版本。
6. 後端用量計數在 Worker 記憶體（單 isolate），是防濫用閘門非精確帳務；
   正式實驗若需精確上限，改 D1 計數。

## 重要檔案位置

- 前端：`src/`（data 情境與係數、engine 計算/驗證/稽核、components 畫面、
  services AI 與事件紀錄、contexts 狀態與 localStorage 進度）
- 後端：`backend/worker.js`、`backend/README.md`
- 驗證：`scripts/verify.ts`（`npm run verify`）
- 資料治理：`DATA_GOVERNANCE.md`；版權：`LICENSE`
- 部署：push 到 GitHub main 後 GitHub Pages 自動更新網站。

## 後端位置與開關狀態

- Cloudflare Worker：`carbon-quest-events`
  （https://carbon-quest-events.1011139867aa.workers.dev）
- D1 資料庫：`carbon-quest-events`（events 表，目前空的）
- `GET /health` 可看 `collectEnabled`（目前 false）、`aiConfigured`（true）、prompt 版本。
- 前端開關：`src/services/eventLogger.ts` 的 `EVENT_COLLECTION_ENABLED`（false）。

## 注意事項（不要踩）

- **金鑰絕不上 GitHub**：`GEMINI_API_KEY` 只存在 Cloudflare Worker secret。
  推程式前掃描要推的檔案（金鑰格式、`.env`），確認只有變數名稱、沒有金鑰值；
  推完從 GitHub 讀回複查。
- **不要把正確答案送給 AI**：新增欄位或改文字時，逐字檢查送出內容；
  觀察重點與檢查訊息只能提示看哪裡，不能寫結論。
- **收集開關維持 OFF**，直到正式實驗且兩邊同時開；不收集姓名、學號、IP、位置。
- 改完必跑 `npm run verify` + `npx tsc --noEmit` + `npm run build`，
  並用學生角度實際走一遍（未作答畫面洩露多少、故意答錯、取消勾選、初始狀態）。
- 係數用 Shen 的 115 年版本、可更新到最新公告，標示年份/版本供追溯即可。
- 重新部署 Worker 時保留 secret 綁定（`keep_bindings: ["secret_text"]`），
  部署後驗證 `/health` 的 `aiConfigured` 仍 true、`collectEnabled` 仍 false。
