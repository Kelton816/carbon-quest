import { Scope3CategoryInfo, ScopeType, TaiwanCategory } from '../../types';

export interface GreenhouseGasCard {
  id: string;
  nameZh: string;
  nameEn: string;
  formula: string;
  gwpAR5: string;
  properties: string;
  sources: string;
  inventoryNote: string;
  color: string;
}

export const SEVEN_GHGS: GreenhouseGasCard[] = [
  {
    id: 'co2',
    nameZh: '二氧化碳',
    nameEn: 'Carbon Dioxide',
    formula: 'CO₂',
    gwpAR5: '1',
    properties: '最主要的長生命週期人為溫室氣體，作為計算全球暖化潛勢（GWP）的基準氣體。',
    sources: '化石燃料（煤、油、天然氣）燃燒發電、鍋爐、汽機車、工業製程（如水泥煅燒）。',
    inventoryNote: '在大多數工廠與學校的盤查清冊中占比最高，來自外購電力與燃料燃燒。',
    color: '#059669',
  },
  {
    id: 'ch4',
    nameZh: '甲烷',
    nameEn: 'Methane',
    formula: 'CH₄',
    gwpAR5: '28（非石化）／30（石化）',
    properties: '大氣壽命比 CO₂ 短，但單分子捕捉熱能能力強。台灣法定盤查採 AR5，須區分非石化與石化來源。',
    sources: '燃料不完全燃燒、廢棄物掩埋與厭氧處理、化糞池、畜牧業、天然氣輸配逸散。',
    inventoryNote: '燃燒產生的甲烷本教材採 GWP=28；化石燃料開採、輸配逸散等石化來源甲烷 GWP=30。判準是燃燒/逸散與碳來源：燃燒甲烷雖來自化石燃料仍採 28，不可標成非石化來源，也不可套逸散的 30。',
    color: '#0284c7',
  },
  {
    id: 'n2o',
    nameZh: '氧化亞氮',
    nameEn: 'Nitrous Oxide',
    formula: 'N₂O',
    gwpAR5: '265',
    properties: '又稱笑氣，大氣生命週期超過百年，GWP 遠高於 CO₂。',
    sources: '燃料高溫燃燒副產物、農業氮肥施用、廢水處理硝化反硝化過程、特定化學製程。',
    inventoryNote: '燃燒計算中常與 CO₂、CH₄ 一併依單位熱值係數計算，再乘上 AR5 GWP=265。',
    color: '#7c3aed',
  },
  {
    id: 'hfcs',
    nameZh: '氫氟碳化物',
    nameEn: 'Hydrofluorocarbons',
    formula: 'HFCs',
    gwpAR5: '數百至上萬（例：R-32=677, R-134a=1,300, R-410A=1,924）',
    properties: '人工合成氣體，不破壞臭氧層，但屬於高暖化潛勢的強效溫室氣體。',
    sources: '空調冷氣、冰水主機（冷凍機）、冰箱與車用空調之冷媒逸散與填充。',
    inventoryNote: '盤查時不可只看設備用電，必須另外確認冷媒種類、逸散／年度補充量並乘上對應 GWP。',
    color: '#d97706',
  },
  {
    id: 'pfcs',
    nameZh: '全氟碳化物',
    nameEn: 'Perfluorocarbons',
    formula: 'PFCs',
    gwpAR5: '約 6,630–11,100（視化合物而定）',
    properties: '化學性質極穩定，大氣壽命可達數千至數萬年。',
    sources: '半導體與光電產業蝕刻與清潔製程、鋁冶煉陽極效應。',
    inventoryNote: '一般學校與普通非高科技工廠通常不涉及，但在高科技製造業盤查中極為重要。',
    color: '#dc2626',
  },
  {
    id: 'sf6',
    nameZh: '六氟化硫',
    nameEn: 'Sulfur Hexafluoride',
    formula: 'SF₆',
    gwpAR5: '23,500',
    properties: '極強絕緣與滅弧氣體，但也是已知最強效溫室氣體之一，大氣壽命約數千年。',
    sources: '高壓配電開關設備（GIS）絕緣氣體逸散、鎂合金壓鑄保護氣體、半導體製程。',
    inventoryNote: '若有大型變電站或高壓開關設備，盤查時應檢查年度補氣紀錄。',
    color: '#b91c1c',
  },
  {
    id: 'nf3',
    nameZh: '三氟化氮',
    nameEn: 'Nitrogen Trifluoride',
    formula: 'NF₃',
    gwpAR5: '16,100',
    properties: '人工合成含氟氣體，於京都議定書第二承諾期後納入七大類溫室氣體。',
    sources: '半導體、TFT-LCD 顯示器與太陽能電池製造之腔體清潔製程。',
    inventoryNote: '依產業特性評估是否納入，資料結構預留未來增列其他主管機關公告物質之彈性。',
    color: '#9333ea',
  },
];

/** Scope 3 適用性統一原則（15 類 factory/school 判定皆依此）：
 * 活動存在、只是資料未收集 = 適用；活動不存在 = 不適用；
 * 無法確認活動是否存在 = 尚待判斷。資料齊不齊全不影響適用性。 */
export const SCOPE3_APPLICABILITY_PRINCIPLE =
  '活動存在、資料未收集 = 適用；活動不存在 = 不適用；無法確認活動是否存在 = 尚待判斷。' +
  '注意：「尚待判斷」是本教材依目前模擬資料作的暫定判斷，正式盤查報告不可直接沿用，' +
  '須補齊活動是否存在之證據、完成判斷並揭露判斷依據與未量化原因。';

export const SCOPE3_CATEGORIES: Scope3CategoryInfo[] = [
  {
    number: 1,
    nameEn: 'Purchased goods and services',
    nameZh: '購買商品與服務',
    direction: '上游 (Upstream)',
    shortDesc: '組織購買之原物料、耗材、影印紙、食材及委外服務在生產製造階段的排放。',
    example: '工廠購買鋼材、學校餐廳採購食材、辦公室採購 A4 影印紙。',
    factoryStatus: '適用',
    factoryReason: '工廠定期採購鋼材與辦公影印紙，為重要上游活動。',
    schoolStatus: '適用',
    schoolReason: '學校餐廳採購食材與行政單位採購影印紙皆屬此類。',
  },
  {
    number: 2,
    nameEn: 'Capital goods',
    nameZh: '資本財',
    direction: '上游 (Upstream)',
    shortDesc: '組織購買之建築、機械設備、車輛、資訊硬體等長期資產在生產階段的排放。認列原則：於購置年度全額認列（不依使用年限折舊攤提），購置年以外年度不重複認列。',
    example: '工廠新購自動化加工設備、學校購置教學大樓電腦主機。',
    factoryStatus: '適用',
    factoryReason: '本廠當年度購入自動化 CNC 設備一批。',
    schoolStatus: '尚待判斷',
    schoolReason: '目前無法確認學校當年度是否有重大建築或教學設備採購，故尚待判斷；若確認有採購，即使資料未收集仍屬適用。',
  },
  {
    number: 3,
    nameEn: 'Fuel- and energy-related activities',
    nameZh: '未納入 Scope 1、2 的燃料與能源相關活動',
    direction: '上游 (Upstream)',
    shortDesc: '燃料開採煉製運輸（WTT）及電力輸配損失（T&D loss）等上游排放。',
    example: '購買台電電力時，從發電廠輸配到工廠途中的線路損失。',
    factoryStatus: '適用',
    factoryReason: '工廠有購買電力與燃料，燃料與能源相關的上游活動確實存在；目前只是尚未收集輸配損失等資料，適用性與資料是否齊全是兩回事。',
    schoolStatus: '適用',
    schoolReason: '學校有購買電力與燃料，燃料與能源相關的上游活動確實存在；目前只是尚未收集輸配損失等資料，適用性與資料是否齊全是兩回事。',
  },
  {
    number: 4,
    nameEn: 'Upstream transportation and distribution',
    nameZh: '上游運輸與配送',
    direction: '上游 (Upstream)',
    shortDesc: '組織購買之產品由供應商運送至組織、及組織購買之第三方運輸／倉儲服務排放（車輛非組織擁有或控制）；判準是運輸對象為組織購買之產品或服務，不以組織直接付運費為限，運費含在售價或由供應商負擔仍屬之。',
    example: '供應商將鋼材委託第三方柴油貨運公司載送至工廠倉庫。',
    factoryStatus: '適用',
    factoryReason: '本廠委外貨運載運原料，有明確延噸公里運輸紀錄。',
    schoolStatus: '適用',
    schoolReason: '學校採購食材、影印紙等需供應商配送至校園，上游運輸活動存在；即使運費含在售價或由供應商負擔仍屬此類，目前未收集重量／里程資料不影響適用性。',
  },
  {
    number: 5,
    nameEn: 'Waste generated in operations',
    nameZh: '營運產生的廢棄物',
    direction: '上游 (Upstream)',
    shortDesc: '組織營運產生之一般或事業廢棄物，委由第三方清運、焚化、掩埋或處理的排放。',
    example: '一般事業廢棄物委託合格焚化廠處理、校園廚餘委外處理。',
    factoryStatus: '適用',
    factoryReason: '本廠有一般廢棄物委外焚化紀錄。',
    schoolStatus: '適用',
    schoolReason: '校園有一般廢棄物與廚餘委外清運處理紀錄。',
  },
  {
    number: 6,
    nameEn: 'Business travel',
    nameZh: '商務旅行',
    direction: '上游 (Upstream)',
    shortDesc: '員工因公務出差搭乘非組織擁有或控制之交通工具（高鐵、飛機、租車等）。',
    example: '工廠業務人員搭乘台灣高鐵前往客戶端拜訪。',
    factoryStatus: '適用',
    factoryReason: '本廠有完整年度高鐵出差延人公里統計。',
    schoolStatus: '尚待判斷',
    schoolReason: '目前無法確認學校當年度是否有教職員因公出差（研討會、訪視等），故尚待判斷；若確認有出差，即使紀錄尚未向人事/會計室彙整仍屬適用。',
  },
  {
    number: 7,
    nameEn: 'Employee commuting',
    nameZh: '員工通勤',
    direction: '上游 (Upstream)',
    shortDesc: '員工往返住家與工作場所所產生的交通排放。注意：學生通勤不是 GHG Protocol 類別 7 的原定義（員工通勤），是校園盤查的延伸作法，比照類別 7 分列教職員與學生兩組。',
    example: '員工騎機車、開自小客車、搭公車或捷運上下班。',
    factoryStatus: '適用',
    factoryReason: '已完成六種交通方式模擬問卷統計。',
    schoolStatus: '適用',
    schoolReason: '學校區分教職員工通勤與學生通勤兩組資料進行盤查；其中學生通勤屬校園盤查延伸、比照類別 7 歸類，非 GHG Protocol 類別 7 原定義。',
  },
  {
    number: 8,
    nameEn: 'Upstream leased assets',
    nameZh: '上游租賃資產',
    direction: '上游 (Upstream)',
    shortDesc: '組織承租且未納入 Scope 1、2（例如依選定之控制法已排除）的資產運作排放。',
    example: '向外部房東承租但未納入營運控制邊界之倉庫用電。',
    factoryStatus: '不適用',
    factoryReason: '本廠所有廠區與倉庫皆屬自有且納入營運控制，並確認無承租廠房、倉庫、車輛、設備或其他資產被排除在 Scope 1、2 之外，活動不存在，故不適用。',
    schoolStatus: '不適用',
    schoolReason: '模擬校舍與宿舍皆在學校營運控制範圍內，並確認無承租校舍、宿舍、車輛、設備或其他資產被排除在 Scope 1、2 之外，活動不存在，故不適用。',
  },
  {
    number: 9,
    nameEn: 'Downstream transportation and distribution',
    nameZh: '下游運輸與配送',
    direction: '下游 (Downstream)',
    shortDesc: '售出產品離開組織後，由客戶或第三方自付運費之運輸與配送排放。',
    example: '客戶自行派車來工廠載運成品並運送至終端市場。',
    factoryStatus: '適用',
    factoryReason: '本廠成品主要採客戶自提，客戶派車載運成品至終端市場的下游運輸活動確實存在；目前只是尚未建立下游配送里程調查，資料未收集不影響適用性。',
    schoolStatus: '不適用',
    schoolReason: '大學以教育與研究服務為主，無實體商品銷售與下游配送行為，活動不存在，故不適用。',
  },
  {
    number: 10,
    nameEn: 'Processing of sold products',
    nameZh: '售出產品加工',
    direction: '下游 (Downstream)',
    shortDesc: '售出之中間產品，由下游客戶進一步加工製造所產生之排放。',
    example: '金屬零件售予組裝廠後進行塗裝或焊接。',
    factoryStatus: '適用',
    factoryReason: '部分精密零件售予下游系統廠進行組裝／加工，售出產品加工活動確實存在；目前只是尚未取得客戶加工數據，資料未收集不影響適用性。',
    schoolStatus: '不適用',
    schoolReason: '學校無銷售需再加工之中間產品，活動不存在，故不適用。',
  },
  {
    number: 11,
    nameEn: 'Use of sold products',
    nameZh: '售出產品使用',
    direction: '下游 (Downstream)',
    shortDesc: '終端使用者在使用組織所售出產品時直接或間接產生的排放。',
    example: '汽車製造廠售出燃油車後，車主行駛期間之尾氣排放。',
    factoryStatus: '不適用',
    factoryReason: '本廠生產非直接耗能之機構零組件，產品本身在使用階段無直接排放活動，故不適用。',
    schoolStatus: '不適用',
    schoolReason: '學校提供教育服務，無耗能實體商品銷售，活動不存在，故不適用。',
  },
  {
    number: 12,
    nameEn: 'End-of-life treatment of sold products',
    nameZh: '售出產品生命終期處理',
    direction: '下游 (Downstream)',
    shortDesc: '組織售出之產品於使用壽命結束後，廢棄處理或回收過程所產生的排放。',
    example: '包裝材或報廢零組件在消費者端進行掩埋或焚化。',
    factoryStatus: '適用',
    factoryReason: '本廠售出之零組件與包裝材於使用壽命結束後終將被廢棄處理或回收，生命終期處理活動存在；目前只是尚未收集產品生命週期評估（LCA）資料，資料未收集不影響適用性。',
    schoolStatus: '不適用',
    schoolReason: '學校無售出實體商品，無生命終期廢棄處理活動，故不適用。',
  },
  {
    number: 13,
    nameEn: 'Downstream leased assets',
    nameZh: '下游租賃資產',
    direction: '下游 (Downstream)',
    shortDesc: '組織擁有但出租給第三方運作之資產（且未納入組織 Scope 1、2）的排放。',
    example: '企業將閒置廠房出租給其他廠商營運。',
    factoryStatus: '不適用',
    factoryReason: '本廠確認未將任何廠房或設備出租給外部單位，活動不存在，故不適用。',
    schoolStatus: '尚待判斷',
    schoolReason: '目前無法確認校內是否有出租／外包空間且未納入學校 Scope 1、2，故尚待判斷；若確認有此類空間，即使資料未收集仍屬適用。',
  },
  {
    number: 14,
    nameEn: 'Franchises',
    nameZh: '特許經營',
    direction: '下游 (Downstream)',
    shortDesc: '加盟主營運加盟店所產生的排放（適用於加盟總部）。',
    example: '連鎖咖啡品牌總部統計各加盟門市之電力與瓦斯排放。',
    factoryStatus: '不適用',
    factoryReason: '本廠為一般製造廠，確認無特許經營／加盟業務，活動不存在，故不適用。',
    schoolStatus: '不適用',
    schoolReason: '大學為教育機構，確認無特許經營／加盟業務，活動不存在，故不適用。',
  },
  {
    number: 15,
    nameEn: 'Investments',
    nameZh: '投資',
    direction: '下游 (Downstream)',
    shortDesc: '與組織投資活動（股權、債務、專案融資等）相關之被投資企業排放（常見於金融機構）。',
    example: '銀行或創投公司依持股或融資比例認列投資組合排放。',
    factoryStatus: '不適用',
    factoryReason: '本廠確認無金融投資組合或未納入邊界之子公司投資，活動不存在，故不適用。',
    schoolStatus: '不適用',
    schoolReason: '模擬情境中學校確認無須認列融資排放之股權／債務投資，活動不存在，故不適用。',
  },
];


/** Scope 3 適用性作答前提供的「場景資料」：每類、每場景一條中性事實，
 * 只陳述活動是否存在、由誰進行或目前是否未知，不寫判定結論，
 * 讓學生依 SCOPE3_APPLICABILITY_PRINCIPLE 自行判斷。判定與原因仍在
 * SCOPE3_CATEGORIES 的 factoryStatus/schoolStatus 與對應 reason。 */
export const SCOPE3_SCENE_FACTS: Record<number, { factory: string; school: string }> = {
  1: {
    factory: '本年度定期購入鋼材、影印紙等原物料與耗材，並留有採購紀錄。',
    school: '餐廳購入食材、行政單位購入影印紙，並留有採購紀錄。',
  },
  2: {
    factory: '本年度購入自動化 CNC 設備一批，購置發票在案。',
    school: '目前資料未載明本年度是否購入建築、教學設備或其他長期資產。',
  },
  3: {
    factory: '廠區用電由台電供電，鍋爐與車輛等使用購入的燃料；電力輸配損失等資料尚未收集。',
    school: '校園用電由台電供電，爐具與車輛等使用購入的燃料；電力輸配損失等資料尚未收集。',
  },
  4: {
    factory: '鋼材等原料由供應商委託第三方貨車運送至廠內倉庫，留有運輸紀錄。',
    school: '食材、影印紙等採購品由供應商配送至校園；貨物重量與配送里程資料尚未收集。',
  },
  5: {
    factory: '營運產生一般事業廢棄物，交由第三方清運並焚化處理。',
    school: '校園產生一般廢棄物與廚餘，交由第三方清運處理。',
  },
  6: {
    factory: '業務人員本年度搭乘高鐵前往客戶端出差，留有里程紀錄。',
    school: '目前資料未載明本年度教職員是否因公出差參加研討會或訪視。',
  },
  7: {
    factory: '員工以步行、自行車、機車、汽車、公車與捷運往返住家與工廠，已完成通勤調查。',
    school: '教職員與學生以步行、自行車、機車、汽車、公車與捷運往返住家與校園，已分組完成通勤調查。',
  },
  8: {
    factory: '所有廠區與倉庫均為本廠自有並由本廠營運管理；本廠未向外承租廠房、倉庫、車輛、設備或其他資產。',
    school: '校舍與宿舍均由學校營運管理；學校未向外承租校舍、宿舍空間、車輛、設備或其他資產。',
  },
  9: {
    factory: '成品主要由客戶自行派車到廠提貨，再運往其後續市場；配送里程尚未調查。',
    school: '學校提供教育與研究服務，沒有向外銷售實體商品，也沒有商品配送紀錄。',
  },
  10: {
    factory: '部分精密零件售予下游系統廠，客戶再進行組裝或加工；客戶加工數據尚未取得。',
    school: '學校沒有銷售供客戶再組裝或加工的中間產品。',
  },
  11: {
    factory: '售出產品為機構零組件，產品本身不使用電力或燃料運作。',
    school: '學校提供教育服務，沒有銷售會耗用電力或燃料的實體產品。',
  },
  12: {
    factory: '售出的零組件與包裝材在使用壽命結束後會被丟棄、回收或處理；相關生命週期資料尚未收集。',
    school: '學校沒有售出實體商品，也沒有隨商品交付的包裝材。',
  },
  13: {
    factory: '本廠沒有把廠房或設備出租給外部單位使用。',
    school: '目前資料未載明校內空間是否出租或外包給外部單位使用，也未載明該空間的用電由誰管理。',
  },
  14: {
    factory: '本廠以製造與銷售零組件為業務，沒有授權他人以本廠品牌經營門市或據點。',
    school: '學校以教育與研究為業務，沒有授權他人以學校品牌經營加盟門市或據點。',
  },
  15: {
    factory: '本廠沒有持有其他公司的股權或債權投資，也沒有對外提供融資。',
    school: '模擬資料記載學校未持有股權、債權或專案融資等投資。',
  },
};

/** ISO 14064-1 台灣類別 1–6：與 GHG Protocol Scope 並行，學生兩種都要判斷。
 * 類別 1 對應 Scope 1、類別 2 對應 Scope 2；Scope 3 依性質分入類別 3（運輸）、
 * 類別 4（組織使用產品）、類別 5（使用組織產品：產品使用／加工／生命終期、
 * 下游租賃、特許經營、投資等下游活動）、類別 6（其他間接）。
 * 學生通勤歸類別 3 是校園盤查延伸（比照員工通勤），非類別定義原文。 */
export const TAIWAN_CATEGORIES: { number: TaiwanCategory; nameZh: string; desc: string }[] = [
  { number: 1, nameZh: '直接排放與移除', desc: '組織擁有或控制之排放源的直接排放（燃燒、製程、逸散），以及組織邊界內之直接溫室氣體移除（如植樹碳匯）；排放與移除應分別量化揭露，不可逕行互抵。對照 GHG Protocol Scope 1（範疇一）。' },
  { number: 2, nameZh: '輸入能源間接排放', desc: '外購電力、蒸汽、熱能、冷能等輸入能源的間接排放。對照 GHG Protocol Scope 2（範疇二）。' },
  { number: 3, nameZh: '運輸間接排放', desc: '運輸造成的間接排放：上游與下游貨運配送、商務旅行、員工通勤、客戶與訪客運輸等。對照 GHG Protocol Scope 3（範疇三）類別 4、6、7、9。學生通勤歸此類是校園盤查延伸，比照員工通勤處理。' },
  { number: 4, nameZh: '組織使用產品間接排放', desc: '組織使用之產品與服務的間接排放：採購商品與服務、資本財、營運廢棄物處理、上游租賃資產及其他服務等；未納入範疇一、二之燃料與能源相關活動（燃料開採煉製運輸、電力輸配損失）對照歸本類。對照 GHG Protocol Scope 3（範疇三）類別 1、2、3、5、8。判準是組織實際使用該產品／服務，不以組織直接付費為限——費用含在售價、由供應商或第三方負擔但由組織使用者，仍屬此類。' },
  { number: 5, nameZh: '使用組織產品間接排放', desc: '使用組織產品產生的間接排放（下游）：售出產品使用、售出產品加工、售出產品生命終期處理、下游租賃資產、特許經營、投資等。對照 GHG Protocol Scope 3（範疇三）類別 10–15。' },
  { number: 6, nameZh: '其他間接排放', desc: '其他間接排放：經逐項對照後不屬於類別 2–5 的間接排放，歸入此類並說明理由，不可把未檢視的項目直接丟進來。' },
];

export interface Chapter1QuizQuestion {
  id: string;
  question: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  wrongExplanation: string;
  hint: string;
  correctExplanation: string;
}

export const CHAPTER1_QUIZ: Chapter1QuizQuestion[] = [
  {
    id: 'q1_1',
    question: '在台灣現行溫室氣體法定盤查中，應該使用哪一個版本的 GWP（全球暖化潛勢）數值？',
    options: [
      { id: 'a', text: 'IPCC 第四次評估報告（AR4）' },
      { id: 'b', text: 'IPCC 第五次評估報告（AR5）' },
      { id: 'c', text: '可自由混用 AR5 與 AR6' },
      { id: 'd', text: '不需要 GWP，所有氣體直接相加公斤數' },
    ],
    correctOptionId: 'b',
    wrongExplanation: '不同溫室氣體的增溫能力差異極大（例如 SF₆ 為 CO₂ 的 23,500 倍），且不可混用不同版本報告的數值。',
    hint: '請參閱環境部氣候變遷署現行公告與官方問答集：自 113 年起已全面改採第「五」次評估報告。',
    correctExplanation: '正確！台灣現行法定盤查採用 IPCC AR5 百年 GWP 數值，且不可與 AR6 混用。',
  },
  {
    id: 'q1_2',
    question: '某工廠使用外購電力排碳係數 0.466 kgCO₂e/kWh 計算電力排放後，是否需要再乘上 CO₂ 的 GWP？',
    options: [
      { id: 'a', text: '需要，因為係數單位含有 CO₂' },
      { id: 'b', text: '需要，再乘上 28' },
      { id: 'c', text: '不需要，因為單位已經是 kgCO₂e（二氧化碳當量）' },
      { id: 'd', text: '只有工廠需要，學校不需要' },
    ],
    correctOptionId: 'c',
    wrongExplanation: '單位中的「e」代表 equivalent（當量），表示已經將相關氣體依 GWP 換算為等效二氧化碳。',
    hint: '請注意看排放係數的單位是 kgCO₂ 還是 kgCO₂e！若已是 CO₂e 就不可重複乘上 GWP。',
    correctExplanation: '正確！係數單位已是 kgCO₂e/kWh，代表已包含各氣體的 GWP 折算，不可重複乘上 GWP。',
  },
  {
    id: 'q1_3',
    question: '以下哪一項最能正確描述「溫室氣體盤查」與「活動數據」的關係？',
    options: [
      { id: 'a', text: '活動數據是指組織的年度營收金額' },
      { id: 'b', text: '活動數據是量化導致排放之活動（如用電度數、燃料體積、冷媒補量），是計算排放量的基礎' },
      { id: 'c', text: '只要知道設備品牌，就不需要收集活動數據' },
      { id: 'd', text: '盤查只是為了填寫財務報表，與減碳管理無關' },
    ],
    correctOptionId: 'b',
    wrongExplanation: '溫室氣體盤查需要可稽核的量化證據，才能搭配排放係數算出排放量並找出減碳熱點。',
    hint: '回想一下單元五：用電度數 (kWh)、天然氣用量 (m³) 等都是典型的「活動數據」。',
    correctExplanation: '正確！活動數據是盤查計算的起點，透過盤查能掌握主要排放來源，進一步規劃減碳策略。',
  },
];

export interface DragScopeItem {
  id: string;
  label: string;
  detail: string;
  correctScope: ScopeType;
  explanation: string;
  wrongHints: Record<ScopeType, string>;
}

export const SCOPE_DRAG_ITEMS: DragScopeItem[] = [
  {
    id: 'drag_ng',
    label: '工廠鍋爐燃燒天然氣',
    detail: '場內自有鍋爐產生製程蒸氣',
    correctScope: 'Scope 1',
    explanation: '鍋爐位於組織營運控制範圍內，直接燃燒天然氣排放溫室氣體，屬於 Scope 1 固定燃燒直接排放。',
    wrongHints: {
      'Scope 1': '',
      'Scope 2': '天然氣是在工廠自己鍋爐燃燒的，不是外購電力或蒸汽喔！',
      'Scope 3': '這發生在組織控制場域內的直接燃燒，屬於 Scope 1 而非價值鏈其他間接排放。',
    },
  },
  {
    id: 'drag_elec',
    label: '工廠使用台電外購電力',
    detail: '廠區生產線與照明用電',
    correctScope: 'Scope 2',
    explanation: '發電過程在外部電廠進行，但電力由組織外購使用，屬於 Scope 2 能源間接排放。',
    wrongHints: {
      'Scope 1': '台電發電廠不在工廠圍牆內，工廠本身沒有直接燃燒燃料發電，屬於能源間接排放。',
      'Scope 2': '',
      'Scope 3': '外購電力、蒸汽、熱能與冷能有專屬的分類，屬於 Scope 2 而非 Scope 3。',
    },
  },
  {
    id: 'drag_commute',
    label: '員工騎乘私家機車通勤',
    detail: '員工往返住家與工廠',
    correctScope: 'Scope 3',
    explanation: '私家機車非組織擁有或控制，其通勤排放屬於 GHG Protocol Scope 3 類別 7（員工通勤）。',
    wrongHints: {
      'Scope 1': '停在廠內停車場不代表屬於組織控制！員工私人機車應歸類為價值鏈排放。',
      'Scope 2': '機車使用的是汽油而非外購電力／蒸汽／冷熱能，不屬於 Scope 2。',
      'Scope 3': '',
    },
  },
  {
    id: 'drag_waste',
    label: '組織委外焚化處理一般廢棄物',
    detail: '委託合格環保清運與焚化廠',
    correctScope: 'Scope 3',
    explanation: '廢棄物由第三方機構進行運輸與焚化處理，屬於 GHG Protocol Scope 3 類別 5（營運產生的廢棄物）。',
    wrongHints: {
      'Scope 1': '焚化廠並非本組織擁有或控制，因此不屬於 Scope 1 直接排放。',
      'Scope 2': '委外處理廢棄物不是購買能源，不屬於 Scope 2。',
      'Scope 3': '',
    },
  },
  {
    id: 'drag_raw',
    label: '組織向供應商購買原材料',
    detail: '生產製造用的鋼材原料',
    correctScope: 'Scope 3',
    explanation: '原物料在供應商端開採與製造所產生的隱含排放，屬於 GHG Protocol Scope 3 類別 1（購買商品與服務）。',
    wrongHints: {
      'Scope 1': '鋼材煉製排放發生在供應商工廠，不是在本組織內發生的直接排放。',
      'Scope 2': '原材料不是外購電力或蒸汽等能源，不屬於 Scope 2。',
      'Scope 3': '',
    },
  },
  {
    id: 'drag_travel',
    label: '員工搭乘高鐵進行商務旅行',
    detail: '赴外地拜訪客戶',
    correctScope: 'Scope 3',
    explanation: '高鐵列車由外部營運商控制，屬於 GHG Protocol Scope 3 類別 6（商務旅行）。',
    wrongHints: {
      'Scope 1': '高鐵並非組織自有或控制的交通工具，不可歸入 Scope 1 移動燃燒。',
      'Scope 2': '雖然高鐵用電，但本組織是購買運輸服務而非直接購買電力。',
      'Scope 3': '',
    },
  },
];

export interface OrgUnitNode {
  id: string;
  name: string;
  ownershipPct: number;
  financialControl: boolean;
  operationalControl: boolean;
  desc: string;
  examples: string;
}

export const ORG_BOUNDARY_UNITS: OrgUnitNode[] = [
  {
    id: 'hq',
    name: '總公司',
    ownershipPct: 100,
    financialControl: true,
    operationalControl: true,
    desc: '100% 持有，完全具備財務與營運控制權。',
    examples: '行政辦公用電、公務車、冷媒。',
  },
  {
    id: 'plant_a',
    name: '製造廠（A廠）',
    ownershipPct: 100,
    financialControl: true,
    operationalControl: true,
    desc: '組織核心製造據點，完全納入三種組織邊界方法。',
    examples: '天然氣鍋爐、生產線電力、冷凍機冷媒、堆高機。',
  },
  {
    id: 'warehouse_jv',
    name: '合資物流倉庫',
    ownershipPct: 50,
    financialControl: false,
    operationalControl: true,
    desc: '與合作夥伴各持股 50%；由本組織主導日常營運，但財務決策需雙方共同同意。',
    examples: '股權比例法認列 50%；營運控制法認列 100%；財務控制法不納入（依財務報表認列原則）。',
  },
  {
    id: 'branch_sub',
    name: '海外銷售子公司',
    ownershipPct: 35,
    financialControl: false,
    operationalControl: false,
    desc: '僅持股 35%，無財務與營運控制權。',
    examples: '股權比例法認列 35%；財務與營運控制法通常排除於 Scope 1/2，改評估 GHG Protocol Scope 3 類別 15（投資）。',
  },
];

/** 單位換算教學（第一章單元四）：盤查最常見的量級錯誤是單位差 1,000 倍。
 * 調查表單位由學生自己選（千公升等不在下拉，概念仍要懂：單據若以 kL 呈現，
 * 填表前先換成公升）。數字湊整、只教換算方向，不洩任何盤查題答案。 */
export interface UnitConversionRow {
  quantity: string;
  relation: string;
  example: string;
  inventoryNote: string;
}

export const UNIT_CONVERSIONS: UnitConversionRow[] = [
  {
    quantity: '電力（度）',
    relation: '1 MWh（千度）= 1,000 kWh（度）',
    example: '12.5 MWh = 12,500 kWh；反過來 12,500 kWh = 12.5 MWh',
    inventoryNote: '電費單常用「度」（kWh），大型用電統計常用 MWh。數字相同、單位選錯，排放量立刻差 1,000 倍。',
  },
  {
    quantity: '質量（排放量）',
    relation: '1 t（公噸）= 1,000 kg（公斤）',
    example: '6,250 kgCO₂e = 6.250 tCO₂e；3.2 t = 3,200 kg',
    inventoryNote: '係數算出的多半是 kgCO₂e，報告總量用 tCO₂e：最後一步才除以 1,000，不要在活動數據就先除。',
  },
  {
    quantity: '體積（燃料）',
    relation: '1 kL（千公升）= 1,000 L（公升）= 1 m³（立方公尺）',
    example: '5 kL 柴油 = 5,000 L；2 m³ 天然氣 = 2,000 L（氣體量通常直接以 m³ 記錄）',
    inventoryNote: '本教材調查表燃料以公升（L）填寫：單據若寫 kL，先乘 1,000 換成公升再填，不要把 kL 的數字直接填進公升欄。',
  },
  {
    quantity: '金額（採購）',
    relation: '1 千元 = 1,000 元',
    example: '3,500 千元 = 3,500,000 元',
    inventoryNote: '資本財係數以千元為內部計算單位，但調查表請選「元」填完整金額，系統會自行換算，不要自己先除以 1,000。',
  },
];

export interface UnitPracticeQuestion {
  id: string;
  question: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  explanation: string;
}

export const UNIT_PRACTICE: UnitPracticeQuestion[] = [
  {
    id: 'unit_q1',
    question: '電費統計寫全年用電 2.5 MWh，換成「度」（kWh）是多少？',
    options: [
      { id: 'a', text: '2.5 度' },
      { id: 'b', text: '250 度' },
      { id: 'c', text: '2,500 度' },
      { id: 'd', text: '25,000 度' },
    ],
    correctOptionId: 'c',
    explanation: '1 MWh = 1,000 kWh，所以 2.5 MWh × 1,000 = 2,500 kWh（度）。MWh 換 kWh 是乘 1,000，不是除。',
  },
  {
    id: 'unit_q2',
    question: '算出排放量 3,200 kgCO₂e，換成公噸（tCO₂e）是多少？',
    options: [
      { id: 'a', text: '3.2 tCO₂e' },
      { id: 'b', text: '32 tCO₂e' },
      { id: 'c', text: '320 tCO₂e' },
      { id: 'd', text: '3,200,000 tCO₂e' },
    ],
    correctOptionId: 'a',
    explanation: '1 t = 1,000 kg，所以 3,200 kgCO₂e ÷ 1,000 kg/t = 3.2 tCO₂e。kg 換 t 是除以 1,000。',
  },
  {
    id: 'unit_q3',
    question: '柴油單據寫 5 kL，調查表要以公升（L）填寫，應該填多少？',
    options: [
      { id: 'a', text: '5 L' },
      { id: 'b', text: '50 L' },
      { id: 'c', text: '500 L' },
      { id: 'd', text: '5,000 L' },
    ],
    correctOptionId: 'd',
    explanation: '1 kL = 1,000 L，所以 5 kL × 1,000 = 5,000 L。把 5 直接填進公升欄，排放量會少算 1,000 倍。',
  },
];
