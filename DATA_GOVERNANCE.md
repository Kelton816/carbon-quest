# DATA_GOVERNANCE.md — 溫室氣體盤查互動式教學教材資料治理與法規來源清冊

> 本專案所有工廠、學校、設備、人數、單據與活動數據皆屬 **教學模擬資料，非真實企業或學校數據**。
> 本文件建立法規、國際標準、GWP、排放係數與教學示例的區隔管理，確保每筆資料可追溯、可檢查、可替換。

資料基準日期：**2026 年 12 月 19 日**

## 1. 核驗狀態定義

- **已核實**：已對應正式公告法規、官方新聞稿／公告或國際現行標準網址。
- **待核實**：官方數據可能隨版次更新（例如燃料低位熱值年度公告、問答集 PDF 檔名變動），實務盤查前請以官方下載專區核對。
- **待更新**：修訂程序進行中，尚未正式生效之標準或規範（不可提前視為現行法規）。
- **教學示例**：供課堂練習計算、單位換算與 Scope 3 判斷之簡化係數，**絕不可冒充官方單一法定係數**。
- **不適用**：經組織邊界與實際活動評估後不適用之類別。

## 2. 法規與國際標準登記表

| 資料名稱 | 資料類型 | 發布單位 | 公告／修訂日期 | 生效日期 | 適用年度 | 版本 | 官方網址 | 核驗狀態 | 備註 |
|---|---|---|---|---|---|---|---|---|---|
| 氣候變遷因應法 | 法規 | 環境部 | 2023-02-15 | 2023-02-15 | 現行有效 | 民國112年2月15日修正 | https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=O0020098 | 已核實 | 台灣溫室氣體管理母法 |
| 溫室氣體排放量盤查登錄及查驗管理辦法 | 法規 | 環境部 | 2025-12-19 | 2025-12-19 | 現行有效 | 2025-12-19 修正 | https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=O0020102 | 已核實 | 規定每年4/30前登錄清冊、10/31前完成查驗；tCO₂e 四捨五入至小數點後三位 |
| 環境部盤查指引及下載專區 | 盤查指引 | 環境部氣候變遷署 | 2026-01-01 | 2026-01-01 | 2025–2026 | 現行平台版 | https://ghgregistry.moenv.gov.tw/EPA_GHG/GuideAndCalculation/GuideAndCalculation_02.aspx | 已核實 | 含製造業與大專校院相關指引 |
| 溫室氣體排放量盤查登錄作業問答集 | 官方問答 | 環境部氣候變遷署 | 2026-01-01 | 2026-01-01 | 2026作業 | 依官網最新PDF | https://ghgregistry.moenv.gov.tw/EPA_GHG/GuideAndCalculation/GuideAndCalculation_02.aspx | 待核實 | PDF檔名可能依版次調整，請自下載專區開啟 |
| 114年度電力排碳係數公告 | 排放係數 | 經濟部能源署 | 2026-06-02 | 2026-06-02 | 2025（114年） | 114年度首次分流 | https://www.moeaea.gov.tw/ECW/PDA.aspx?kind=1&news_id=34473 | 已核實 | 平均0.467；產業0.466；表燈非營業/包燈0.471 |
| 114年度電力排碳係數詳細附件 | 排放係數 | 經濟部能源署 | 2026-06-02 | 2026-06-02 | 2025（114年） | 附件檔 | https://www.moeaea.gov.tw/ecw/populace/content/wHandMenuFile.ashx?file_id=17083 | 已核實 | 電價類別適用條件依據 |
| IPCC AR5 第五次評估報告 (GWP 100年) | 國際標準 | IPCC／環境部採認 | 2014-11-01 | 2024-01-01 | 台灣法定盤查 | AR5 Table 8.A.1 | https://www.ipcc.ch/assessment-report/ar5/ | 已核實 | CO₂=1, 非石化CH₄=28, 石化CH₄=30, N₂O=265, R-134a=1300, R-32=677, R-410A=1924 |
| GHG Protocol Corporate Standard | 國際標準 | WRI / WBCSD | 2004-03-01 | 2004-03-01 | 現行有效 | Revised Edition | https://ghgprotocol.org/corporate-standard | 已核實 | 組織邊界與 Scope 1/2/3 基礎架構 |
| GHG Protocol Scope 3 Standard | 國際標準 | WRI / WBCSD | 2011-10-01 | 2011-10-01 | 現行有效 | 2011現行版 | https://ghgprotocol.org/corporate-value-chain-scope-3-standard | 已核實 | 完整 15 類別價值鏈盤查 |
| GHG Protocol 與 ISO 整合修訂進度 | 國際標準 | GHG Protocol / ISO | 2025-01-01 | 尚未生效 | 追蹤中 | Update Process | https://ghgprotocol.org/ghg-protocol-corporate-suite-standards-and-guidance-update-process | 待更新 | 截至2026-12-19仍修訂中，不可視為現行已生效標準 |
| ISO 14064-1:2018 | 國際標準 | ISO | 2018-12-01 | 2018-12-01 | 現行有效 | 2018 | https://www.iso.org/standard/66453.html | 已核實 | 組織層級盤查國際標準 |

## 3. 114 年度（2025 年）電力排碳係數分流說明

1. **0.467 kgCO₂e/kWh**：公用售電業整體平均，**不可直接當成所有組織的統一適用係數**。
2. **0.466 kgCO₂e/kWh**：產業盤查使用（適用於表燈營業、低壓電力、高壓電力、特高壓電力用戶）。本教材之**模擬工廠**與**明德示範大學主校區**皆假設為高壓電力用戶。
3. **0.471 kgCO₂e/kWh**：適用於住宅、表燈非營業及包燈用戶。本教材之**明德示範大學學生宿舍**明確標註為獨立表燈非營業電表，示範如何正確分流套用。

## 4. 燃料低位熱值 (NCV) 與單位熱值係數

本專案程式碼位於 `src/data/emission_factors/factors.ts` 與 `src/engine/calculations/calcEngine.ts`：
- 天然氣 NG1：NCV `8,067 kcal/m³`，CO₂ `56,100 kg/TJ`、CH₄ `1 kg/TJ`、N₂O `0.1 kg/TJ`（AR5）。
- 柴油：NCV `8,636 kcal/L`，CO₂ `74,100 kg/TJ`、CH₄ `3.9 kg/TJ`、N₂O `3.9 kg/TJ`（AR5）。
- 車用汽油：NCV `7,586 kcal/L`，CO₂ `69,300 kg/TJ`、CH₄ `33 kg/TJ`、N₂O `3.2 kg/TJ`（AR5）。

## 5. 教學示例係數邊界聲明

以下項目因實務須依供應商產品碳足跡、縣市焚化廠或車輛控制技術區分，本教材已明確標註為 `教學示例`：
- 液化石油氣 LPG 固定燃燒簡化係數
- 鋼材原材料採購、資本財支出法、上游陸運貨車、廢棄物委外焚化、食材、影印紙、高鐵差旅
- 員工／學生通勤（機車、汽車、公車、捷運）延人公里係數

最後核對日期：`2026-12-19`
