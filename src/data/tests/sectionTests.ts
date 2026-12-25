/**
 * 每段後測試題庫（楊悠娟教授結構：理論＋測試、工廠＋測試、學校＋測試）。
 *
 * - 題庫：理論 14 題、工廠 12 題、學校 12 題；抽題數
 *   理論 10 題、工廠 8 題、學校 8 題，題序與選項順序都隨 seed 打亂。
 * - 首次作答用固定 seed（SECTION_TEST_FIRST_SEEDS）：AI 組與固定提示組
 *   兩組同題、同題序、同選項順序、同數字，成績可直接比較；
 *   再測才換隨機 seed 換一組題，首次成績不變。
 * - seed 可重現（mulberry32）：同 seed 同一組題、同順序、同數字，
 *   verify 可直接驗；換 seed 換題序與數字參數。
 * - 數字題用湊整簡單數字（整數或一位小數），同一題不同 seed 數字不同；
 *   干擾選項是常見錯誤：差 10 倍、差 1,000 倍、忘記換單位等。
 * - 純函式 buildSectionTest(section, seed)，不碰 localStorage / 網路。
 */

export type SectionTestSection = 'theory' | 'factory' | 'school';
/** 舊名稱相容別名。 */
export type SectionTestId = SectionTestSection;

export interface BuiltSectionTestQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  /** 數字題的參數（供驗證重算答案）；概念題沒有。 */
  params?: Record<string, number>;
}

export const SECTION_TEST_DRAW_COUNTS: Record<SectionTestSection, number> = {
  theory: 10,
  factory: 8,
  school: 8,
};

/**
 * 首次作答固定 seed（每段一個、全體學生共用）：首次題組完全相同，
 * 實驗兩組（AI 開／關）同題可比；送出後再測改隨機 seed。
 * 改這裡等於換首次題組，正式實驗開始後不可再改。
 */
export const SECTION_TEST_FIRST_SEEDS: Record<SectionTestSection, number> = {
  theory: 20261231,
  factory: 20261234,
  school: 20261241,
};

/** 可重現的偽隨機（同 seed 同結果，verify 可驗；換 seed 換一組）。 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rand = () => number;

function pick<T>(rand: Rand, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length)];
}

/** 湊整數字顯示：千分位、最多一位小數（參數設計保證不出現長小數）。 */
function fmt(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

interface TemplateResult {
  prompt: string;
  correct: string;
  distractors: [string, string, string];
  explanation: string;
  params?: Record<string, number>;
}

interface SectionTestTemplate {
  id: string;
  build: (rand: Rand) => TemplateResult;
}

const concept = (
  id: string,
  variants: readonly TemplateResult[],
): SectionTestTemplate => ({
  id,
  build: (rand) => pick(rand, variants),
});

const SCOPE_OPTIONS = {
  s1: 'Scope 1（範疇一：組織直接排放）',
  s2: 'Scope 2（範疇二：輸入能源間接排放）',
  s3: 'Scope 3（範疇三：其他間接排放）',
  none: '不算排放，不用盤查也不用記錄',
} as const;

const THEORY_TEMPLATES: SectionTestTemplate[] = [
  concept('theory-scope-direct', [
    {
      prompt: '公司自有鍋爐在廠內燒天然氣產生蒸氣，屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s1,
      distractors: [SCOPE_OPTIONS.s2, SCOPE_OPTIONS.s3, SCOPE_OPTIONS.none],
      explanation: '組織自己控制的設備直接燃燒，是 Scope 1 直接排放。',
    },
    {
      prompt: '公司自有公務車燒汽油跑業務，屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s1,
      distractors: [SCOPE_OPTIONS.s2, SCOPE_OPTIONS.s3, SCOPE_OPTIONS.none],
      explanation: '組織擁有或控制的車輛直接燃燒燃料，屬 Scope 1 移動燃燒。',
    },
    {
      prompt: '公司自己控制的辦公室冷氣冷媒逸散（漏冷媒），屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s1,
      distractors: [SCOPE_OPTIONS.s2, SCOPE_OPTIONS.s3, SCOPE_OPTIONS.none],
      explanation: '冷媒從組織控制的設備直接逸散到大氣，屬 Scope 1 逸散排放；冷氣用電則另外算 Scope 2。',
    },
  ]),
  concept('theory-scope-energy', [
    {
      prompt: '外購台電電力用在辦公室照明與電腦，屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s2,
      distractors: [SCOPE_OPTIONS.s1, SCOPE_OPTIONS.s3, SCOPE_OPTIONS.none],
      explanation: '買進來的電力在外部電廠發電，屬 Scope 2 輸入能源間接排放。',
    },
    {
      prompt: '工廠向外部供應商買蒸汽進廠使用，屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s2,
      distractors: [SCOPE_OPTIONS.s1, SCOPE_OPTIONS.s3, SCOPE_OPTIONS.none],
      explanation: '外購蒸汽是買進來的能源，屬 Scope 2；若是自己燒燃料產蒸汽才是 Scope 1。',
    },
  ]),
  concept('theory-scope-value-chain', [
    {
      prompt: '員工自己開私家車通勤上下班，屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s3,
      distractors: [SCOPE_OPTIONS.s1, SCOPE_OPTIONS.s2, SCOPE_OPTIONS.none],
      explanation: '員工私家車不是組織控制的車輛，通勤屬 Scope 3（GHG Protocol 類別 7 員工通勤）。',
    },
    {
      prompt: '公司採購影印紙，紙張在造紙廠生產時的排放，屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s3,
      distractors: [SCOPE_OPTIONS.s1, SCOPE_OPTIONS.s2, SCOPE_OPTIONS.none],
      explanation: '採購商品在供應商端生產的排放屬 Scope 3（GHG Protocol 類別 1 購買商品與服務）。',
    },
    {
      prompt: '公司廢棄物委外清運去焚化廠處理，屬於哪個 Scope？',
      correct: SCOPE_OPTIONS.s3,
      distractors: [SCOPE_OPTIONS.s1, SCOPE_OPTIONS.s2, SCOPE_OPTIONS.none],
      explanation: '第三方處理營運廢棄物屬 Scope 3（GHG Protocol 類別 5 營運產生的廢棄物）。',
    },
  ]),
  concept('theory-iso-category', [
    {
      prompt: '台灣 ISO 14064-1 類別中，員工通勤、貨運這類「運輸」間接排放是哪一類？',
      correct: '類別 3（運輸間接排放）',
      distractors: ['類別 1（直接排放與移除）', '類別 2（輸入能源間接排放）', '類別 6（其他間接排放）'],
      explanation: 'ISO 14064-1 類別 3 是運輸間接排放，對照 GHG Protocol Scope 3 的貨運、差旅、通勤等類別。',
    },
    {
      prompt: '台灣 ISO 14064-1 類別中，外購電力是哪一類？',
      correct: '類別 2（輸入能源間接排放）',
      distractors: ['類別 1（直接排放與移除）', '類別 3（運輸間接排放）', '類別 4（組織使用產品間接排放）'],
      explanation: '類別 2 是輸入能源間接排放，對照 Scope 2；類別 1 對照 Scope 1 直接排放。',
    },
    {
      prompt: '台灣 ISO 14064-1 類別中，採購商品、資本財、營運廢棄物處理是哪一類？',
      correct: '類別 4（組織使用產品間接排放）',
      distractors: ['類別 2（輸入能源間接排放）', '類別 3（運輸間接排放）', '類別 5（使用組織產品間接排放）'],
      explanation: '類別 4 是組織使用產品的間接排放；類別 5 是下游「使用組織產品」，方向相反不要混。',
    },
  ]),
  concept('theory-scope3-category', [
    {
      prompt: 'GHG Protocol Scope 3 中，採購原物料與耗材屬於哪一類？',
      correct: '類別 1（購買商品與服務）',
      distractors: ['類別 2（資本財）', '類別 5（營運產生的廢棄物）', '類別 7（員工通勤）'],
      explanation: '日常採購的商品與服務屬類別 1；長期設備等資本財才是類別 2。',
    },
    {
      prompt: 'GHG Protocol Scope 3 中，新購一台用很多年的生產設備屬於哪一類？',
      correct: '類別 2（資本財）',
      distractors: ['類別 1（購買商品與服務）', '類別 4（上游運輸與配送）', '類別 8（上游租賃資產）'],
      explanation: '長期資產（建築、機械設備、車輛）屬類別 2 資本財，於購置年度全額認列。',
    },
    {
      prompt: 'GHG Protocol Scope 3 中，員工因公搭高鐵出差屬於哪一類？',
      correct: '類別 6（商務旅行）',
      distractors: ['類別 4（上游運輸與配送）', '類別 7（員工通勤）', '類別 9（下游運輸與配送）'],
      explanation: '因公出差搭非組織控制的交通工具屬類別 6；日常上下班通勤才是類別 7。',
    },
  ]),
  {
    id: 'theory-unit-mwh',
    build: (rand) => {
      const mwh = pick(rand, [2, 3, 5, 8, 12, 20]);
      return {
        prompt: `電表紀錄用電 ${fmt(mwh)} MWh，換算成 kWh（度）是多少？`,
        correct: `${fmt(mwh * 1000)} kWh`,
        distractors: [`${fmt(mwh * 100)} kWh`, `${fmt(mwh * 10000)} kWh`, `${fmt(mwh)} kWh`],
        explanation: `1 MWh = 1,000 kWh，所以 ${fmt(mwh)} MWh × 1,000 = ${fmt(mwh * 1000)} kWh。`,
        params: { mwh },
      };
    },
  },
  {
    id: 'theory-unit-kg-t',
    build: (rand) => {
      const kg = pick(rand, [3000, 5000, 8000, 12000, 25000]);
      return {
        prompt: `算出排放量 ${fmt(kg)} kgCO₂e，換成公噸是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg / 100)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`, `${fmt(kg)} tCO₂e`],
        explanation: `kg 換 t 除以 1,000：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。`,
        params: { kg },
      };
    },
  },
  {
    id: 'theory-unit-kl',
    build: (rand) => {
      const kl = pick(rand, [2, 3, 5, 6, 10]);
      return {
        prompt: `柴油單據寫 ${fmt(kl)} kL（千公升），調查表以公升（L）填寫，要填多少？`,
        correct: `${fmt(kl * 1000)} L`,
        distractors: [`${fmt(kl * 100)} L`, `${fmt(kl * 10000)} L`, `${fmt(kl)} L`],
        explanation: `1 kL = 1,000 L，所以 ${fmt(kl)} kL × 1,000 = ${fmt(kl * 1000)} L。先換單位再填，差 1,000 倍是最常見的錯誤。`,
        params: { kl },
      };
    },
  },
  {
    id: 'theory-electricity-calc',
    build: (rand) => {
      const kwh = pick(rand, [4000, 6000, 10000, 20000, 40000]);
      const kg = kwh * 0.5;
      return {
        prompt: `用電 ${fmt(kwh)} kWh，假設電力係數用湊整的 0.5 kgCO₂e/kWh，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg / 100)} tCO₂e`, `${fmt(kg)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(kwh)} kWh × 0.5 kgCO₂e/kWh = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。`,
        params: { kwh, factor: 0.5 },
      };
    },
  },
  {
    id: 'theory-gwp-calc',
    build: (rand) => {
      const kgCh4 = pick(rand, [2, 5, 10, 20]);
      const co2e = kgCh4 * 28;
      return {
        prompt: `燃燒產生的甲烷（CH₄）${fmt(kgCh4)} kg，燃燒甲烷 GWP = 28，換算成多少 kgCO₂e？`,
        correct: `${fmt(co2e)} kgCO₂e`,
        distractors: [`${fmt(kgCh4)} kgCO₂e`, `${fmt(co2e / 10)} kgCO₂e`, `${fmt(co2e * 10)} kgCO₂e`],
        explanation: `CO₂e = 氣體質量 × GWP：${fmt(kgCh4)} kg × 28 (GWP) = ${fmt(co2e)} kgCO₂e。不同氣體要先乘 GWP 才能相加。`,
        params: { kgCh4, gwp: 28 },
      };
    },
  },
  concept('theory-gwp-co2e', [
    {
      prompt: '排放係數單位已經是 kgCO₂e/kWh，算完排放量後還要再乘 CO₂ 的 GWP 嗎？',
      correct: '不用，CO₂e 已含 GWP 折算，再乘會重複計算',
      distractors: ['要，所有排放量算完後都要再乘一次 GWP 才完整', '要，但只乘一半，另一半已經算在排放係數裡了', '看心情，乘不乘都可以，反正結果差不多就好'],
      explanation: '單位中的 e（equivalent）表示已依 GWP 換算成等效二氧化碳，不可重複乘。台灣法定盤查用 IPCC AR5 的 GWP，且不可與其他版本混用。',
    },
  ]),
  concept('theory-boundary', [
    {
      prompt: '「組織邊界」和「盤查邊界（報告邊界）」分別決定什麼？',
      correct: '組織邊界決定納入哪些單位；盤查邊界決定單位內哪些排放活動納入',
      distractors: [
        '組織邊界決定用哪一版 GWP 數值；盤查邊界決定基準年與比較方式',
        '兩者意思完全相同，寫報告時隨便用哪一個詞都可以互換',
        '組織邊界只看地理位置，圍牆內的都算、圍牆外的都不算',
      ],
      explanation: '先定組織邊界（哪些單位），再定盤查邊界（單位內哪些 Scope 1/2/3 活動）；判斷時先辨識排放活動，再判斷 Scope。',
    },
    {
      prompt: '空調同時用電又漏冷媒，盤查時怎麼處理？',
      correct: '分開算：用電 Scope 2、冷媒逸散 Scope 1',
      distractors: ['整台算 Scope 1，用電與冷媒都算組織直接排放', '整台算 Scope 2，冷媒逸散也算輸入能源間接排放', '兩種都算會重複計算，所以兩種活動都不用盤查記錄'],
      explanation: '先辨識排放活動再判斷 Scope：同一設備的兩種活動要分開認列，不可只看設備名稱。',
    },
  ]),
  concept('theory-base-year', [
    {
      prompt: '基準年（base year）的主要用途是什麼？',
      correct: '往後比較減量成效的固定參照，應選具代表性年度',
      distractors: [
        '選排放量最高的一年，之後隨便減一點都很好看',
        '每年都可以換基準年，挑對自己最有利的年度來比較',
        '基準年就是盤查當年，不用另外設定',
      ],
      explanation: '基準年是比較的錨點，要具代表性且方法一致；組織結構有重大變化（併購、出售）時，基準年排放量要依政策重算。',
    },
  ]),
  concept('theory-materiality-exclusion', [
    {
      prompt: '某個 Scope 3 類別的活動確實存在，只是還沒收集到數據，應該怎麼判斷？',
      correct: '判「適用」之後補數據；沒資料不能判不適用',
      distractors: [
        '判「不適用」，沒收集到資料的類別都不用算也不用說明',
        '直接從清冊與報告中刪掉這一類，不用留下任何說明',
        '全部類別都判不適用最省事，省下收集數據的時間',
      ],
      explanation: '適用性看活動存不存在，與資料齊不齊是兩回事。排除判斷也要計分：該適用卻判不適用（亂排除）會扣分；判不適用前要逐項檢視活動與邊界並留下理由。',
    },
    {
      prompt: '關於重大性（materiality）與排除，下列哪個說法正確？',
      correct: '重大性排量化優先順序；排除要有依據並揭露',
      distractors: [
        '覺得不重要的類別都可以不檢視、不量化，也不必在報告中說明理由',
        '只要排放量看起來比較小，該類別就一律可以判為不適用',
        '重大性就是只算 Scope 1，其他 Scope 都不用管',
      ],
      explanation: '重大性幫忙排優先順序，不等於可以任意排除；每一類都要檢視，排除理由要能說明。',
    },
  ]),
];

const FACTORY_TEMPLATES: SectionTestTemplate[] = [
  concept('factory-diesel-fixed-mobile', [
    {
      prompt: '工廠緊急發電機燒柴油發電，選柴油係數時應該選哪一種？',
      correct: '固定燃燒係數（設備固定不動燃燒）',
      distractors: ['移動燃燒係數（車輛行駛燃燒）', '外購電力係數（買電才用這個係數）', '不用選係數，柴油不算排放'],
      explanation: '發電機、鍋爐是固定設備，屬 Scope 1 固定燃燒；堆高機、貨車這類車輛才是移動燃燒，兩者係數不同不可混用。',
    },
    {
      prompt: '工廠柴油堆高機在廠內搬貨，選柴油係數時應該選哪一種？',
      correct: '移動燃燒係數（車輛移動燃燒）',
      distractors: ['固定燃燒係數（設備固定不動燃燒）', '外購電力係數（買電才用這個係數）', '不用選係數，廠內移動燃燒不算溫室氣體排放'],
      explanation: '堆高機是車輛，屬 Scope 1 移動燃燒；發電機、鍋爐等固定設備才是固定燃燒。',
    },
  ]),
  {
    id: 'factory-diesel-calc',
    build: (rand) => {
      const liters = pick(rand, [100, 200, 500, 1000]);
      const kg = liters * 3;
      return {
        prompt: `發電機用柴油 ${fmt(liters)} L，假設係數用湊整的 3 kgCO₂e/L，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg)} tCO₂e`, `${fmt(kg / 100)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(liters)} L × 3 kgCO₂e/L = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。`,
        params: { liters, factor: 3 },
      };
    },
  },
  {
    id: 'factory-electricity-calc',
    build: (rand) => {
      const kwh = pick(rand, [10000, 20000, 30000, 60000]);
      const kg = kwh * 0.5;
      return {
        prompt: `工廠用電 ${fmt(kwh)} kWh，假設電力係數用湊整的 0.5 kgCO₂e/kWh，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg / 100)} tCO₂e`, `${fmt(kg)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(kwh)} kWh × 0.5 kgCO₂e/kWh = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。外購電力屬 Scope 2。`,
        params: { kwh, factor: 0.5 },
      };
    },
  },
  {
    id: 'factory-electricity-mwh',
    build: (rand) => {
      const mwh = pick(rand, [4, 6, 10, 20, 40]);
      const t = mwh * 0.5;
      return {
        prompt: `工廠電表紀錄 ${fmt(mwh)} MWh，假設電力係數用湊整的 0.5 kgCO₂e/kWh，排放量是多少 tCO₂e？`,
        correct: `${fmt(t)} tCO₂e`,
        distractors: [`${fmt(t * 1000)} tCO₂e`, `${fmt(t * 10)} tCO₂e`, `${fmt(t / 10)} tCO₂e`],
        explanation: `先換單位：${fmt(mwh)} MWh × 1,000 = ${fmt(mwh * 1000)} kWh；排放量：${fmt(mwh * 1000)} kWh × 0.5 kgCO₂e/kWh = ${fmt(mwh * 500)} kgCO₂e；單位換算：÷ 1,000 kg/t = ${fmt(t)} tCO₂e。忘記 MWh 換 kWh 會差 1,000 倍。`,
        params: { mwh, factor: 0.5 },
      };
    },
  },
  {
    id: 'factory-freight-tkm',
    build: (rand) => {
      const [tonnes, km] = pick(rand, [[5, 200], [10, 100], [4, 250], [20, 50], [8, 125]] as const);
      const tkm = tonnes * km;
      return {
        prompt: `委外貨運載原料 ${fmt(tonnes)} 公噸、運送 ${fmt(km)} 公里，延噸公里（t-km）是多少？`,
        correct: `${fmt(tkm)} t-km`,
        distractors: [`${fmt(tkm * 10)} t-km`, `${fmt(tkm / 10)} t-km`, `${fmt(tonnes + km)} t-km`],
        explanation: `延噸公里 = 貨物重量（t）× 距離（km）：${fmt(tonnes)} t × ${fmt(km)} km = ${fmt(tkm)} t-km，不是把兩者相加。`,
        params: { tonnes, km },
      };
    },
  },
  concept('factory-freight-category', [
    {
      prompt: '供應商把原料委託第三方貨運公司載到工廠（車不是工廠的），屬於哪一類？',
      correct: 'Scope 3 類別 4（上游運輸與配送）',
      distractors: ['Scope 1（工廠自己的排放）', 'Scope 3 類別 9（下游運輸與配送）', '不算排放，車是別人的'],
      explanation: '組織購買的產品由第三方運送進來，屬上游運輸類別 4；車輛非組織控制，所以不是 Scope 1。運費含在售價裡也一樣算。',
    },
    {
      prompt: '客戶自己派車來工廠載走成品，屬於哪一類？',
      correct: 'Scope 3 類別 9（下游運輸與配送）',
      distractors: ['Scope 3 類別 4（上游運輸與配送）', 'Scope 1（工廠自己的排放）', '不算排放，成品離廠就不管'],
      explanation: '售出產品離開組織後的運輸屬下游類別 9。類別 4 不只原料進廠：工廠自己出錢請貨運把成品送給客戶，也算類別 4；客戶自己來載，才是類別 9。',
    },
  ]),
  concept('factory-waste-category', [
    {
      prompt: '工廠一般事業廢棄物委外清運焚化，屬於哪一類？',
      correct: 'Scope 3 類別 5（營運產生的廢棄物），ISO 類別 4 組織使用產品',
      distractors: [
        'Scope 1，ISO 類別 1',
        'Scope 3 類別 12（售出產品生命終期處理），ISO 類別 5',
        '不算排放，垃圾離廠就結束',
      ],
      explanation: '營運產生的廢棄物由第三方處理屬 Scope 3 類別 5、ISO 類別 4；類別 12 是售出產品在客戶端的生命終期處理。',
    },
  ]),
  {
    id: 'factory-waste-calc',
    build: (rand) => {
      const kgWaste = pick(rand, [1000, 2000, 4000, 10000]);
      const kg = kgWaste * 0.5;
      return {
        prompt: `廢棄物 ${fmt(kgWaste)} kg 委外焚化，假設係數用湊整的 0.5 kgCO₂e/kg，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg)} tCO₂e`, `${fmt(kg / 100)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(kgWaste)} kg × 0.5 kgCO₂e/kg = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。`,
        params: { kgWaste, factor: 0.5 },
      };
    },
  },
  concept('factory-capital-goods', [
    {
      prompt: '工廠今年新購一台用 8 年的自動化設備，資本財排放怎麼認列？',
      correct: 'Scope 3 類別 2 資本財，購置年全額認列不攤提',
      distractors: [
        'Scope 3 類別 1（購買商品與服務），分 8 年攤提',
        'Scope 1，因為設備在廠內',
        '不用認列，設備還沒報廢',
      ],
      explanation: '長期資產屬類別 2 資本財，於購置年度全額認列其生產階段排放，不做折舊攤提；購置年以外不重複認列。',
    },
  ]),
  {
    id: 'factory-capital-calc',
    build: (rand) => {
      const millions = pick(rand, [1, 2, 4, 10]);
      const yuan = millions * 1000000;
      const thousandYuan = yuan / 1000;
      const kg = thousandYuan * 0.5;
      return {
        prompt: `新購設備 ${fmt(yuan)} 元，假設資本財係數用湊整的 0.5 kgCO₂e/千元，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg)} tCO₂e`, `${fmt(kg / 100)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `先換單位：${fmt(yuan)} 元 ÷ 1,000 元/千元 = ${fmt(thousandYuan)} 千元；排放量：${fmt(thousandYuan)} 千元 × 0.5 kgCO₂e/千元 = ${fmt(kg)} kgCO₂e；單位換算：÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。金額填「元」的完整數字，系統內部換千元。`,
        params: { yuan, factor: 0.5 },
      };
    },
  },
  {
    id: 'factory-purchased-calc',
    build: (rand) => {
      const kgSteel = pick(rand, [500, 1000, 2000, 5000]);
      const kg = kgSteel * 2;
      return {
        prompt: `採購鋼材 ${fmt(kgSteel)} kg，假設係數用湊整的 2 kgCO₂e/kg，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg)} tCO₂e`, `${fmt(kg / 100)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(kgSteel)} kg × 2 kgCO₂e/kg = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。採購原物料屬 Scope 3 類別 1。`,
        params: { kgSteel, factor: 2 },
      };
    },
  },
  concept('factory-category-judgment', [
    {
      prompt: '工廠沒有加盟業務、也沒有金融投資組合，Scope 3 類別 14（特許經營）與 15（投資）怎麼判？',
      correct: '逐項檢視確認無此活動後，判「不適用」並留下理由說明',
      distractors: [
        '判「適用」，15 類全部都判適用最安全',
        '不用檢視，沒聽過的類別直接跳過',
        '判「尚待判斷」就好，不用實際確認公司有沒有這些活動',
      ],
      explanation: '排除判斷也要計分：確認活動不存在才判不適用；反過來，該適用卻判不適用（亂排除）會扣分。',
    },
    {
      prompt: '廠房冷氣用電又漏冷媒，怎麼判斷？',
      correct: '用電 Scope 2、冷媒逸散 Scope 1',
      distractors: ['整台算 Scope 1，用電與冷媒都算組織直接排放', '整台都算 Scope 2，冷媒逸散也算輸入能源的間接排放', '都不算，冷氣排放量小可以整台忽略不盤查'],
      explanation: '先辨識活動再判斷 Scope：同一設備兩種活動拆開認列。',
    },
  ]),
];

const SCHOOL_TEMPLATES: SectionTestTemplate[] = [
  {
    id: 'school-commute-pkm',
    build: (rand) => {
      const [people, oneWayKm, days] = pick(rand, [
        [50, 4, 200], [100, 5, 200], [20, 5, 220], [40, 3, 200], [25, 8, 200],
      ] as const);
      const pkm = people * oneWayKm * 2 * days;
      return {
        prompt: `通勤調查：${fmt(people)} 人、單程 ${fmt(oneWayKm)} km、每年通勤 ${fmt(days)} 天，年度延人公里（p-km）是多少？`,
        correct: `${fmt(pkm)} p-km`,
        distractors: [`${fmt(pkm / 2)} p-km`, `${fmt(pkm * 10)} p-km`, `${fmt(pkm / 10)} p-km`],
        explanation: `延人公里 = 人數 × 單程距離 × 2（來回）× 天數：${fmt(people)} 人 × ${fmt(oneWayKm)} km × 2 × ${fmt(days)} 天 = ${fmt(pkm)} p-km。忘記乘來回 2 會少一半。`,
        params: { people, oneWayKm, days },
      };
    },
  },
  {
    id: 'school-commute-calc',
    build: (rand) => {
      const pkm = pick(rand, [10000, 20000, 50000, 100000]);
      const kg = pkm * 0.1;
      return {
        prompt: `某通勤方式年度 ${fmt(pkm)} p-km，假設係數用湊整的 0.1 kgCO₂e/p-km，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg)} tCO₂e`, `${fmt(kg / 100)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(pkm)} p-km × 0.1 kgCO₂e/p-km = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。`,
        params: { pkm, factor: 0.1 },
      };
    },
  },
  concept('school-student-commute', [
    {
      prompt: '學生騎機車通勤上學，在校園盤查中怎麼歸類？',
      correct: 'Scope 3，比照類別 7 分列學生通勤（校園延伸）',
      distractors: [
        'Scope 1，機車只要進了校園停車場就算學校的直接排放',
        '不用盤查，學生不是學校員工，通勤排放完全不用記錄',
        'Scope 2，因為要加油買能源',
      ],
      explanation: 'GHG Protocol 類別 7 原定義是員工通勤；學生通勤是校園盤查的延伸作法，比照類別 7 但與教職員通勤分開列示。',
    },
  ]),
  concept('school-commute-record', [
    {
      prompt: '步行、自行車通勤排放係數為零，盤查時怎麼記錄？',
      correct: '照常記錄人數與延人公里，係數選零排放，排放量為 0',
      distractors: [
        '完全不用記錄人數與距離，反正排放量是零、寫了也沒用',
        '用機車通勤的排放係數替步行與自行車估一個排放值',
        '算 Scope 1 直接排放，自己走路騎車也算',
      ],
      explanation: '零排放也要記錄，才能證明有調查過、不是遺漏；教職員與學生通勤也要分開統計，不要混在一起。',
    },
    {
      prompt: '教職員通勤與學生通勤的問卷資料，彙整時怎麼處理？',
      correct: '分開統計、分開列示，不混成一組',
      distractors: [
        '全部加在一起算總人數與總延人公里就好，不用分組',
        '只算教職員通勤就好，學生通勤人數再多也不用統計',
        '只算人數多的那一組',
      ],
      explanation: '兩組對象不同、通勤天數也不同，分開列示才能看清來源；學生通勤屬校園盤查延伸。',
    },
  ]),
  {
    id: 'school-electricity-calc',
    build: (rand) => {
      const kwh = pick(rand, [4000, 8000, 20000, 50000]);
      const kg = kwh * 0.5;
      return {
        prompt: `學校用電 ${fmt(kwh)} kWh，假設電力係數用湊整的 0.5 kgCO₂e/kWh，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg / 100)} tCO₂e`, `${fmt(kg)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(kwh)} kWh × 0.5 kgCO₂e/kWh = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。外購電力屬 Scope 2。`,
        params: { kwh, factor: 0.5 },
      };
    },
  },
  concept('school-outsourced-restaurant-control', [
    {
      prompt: '學校餐廳委外經營：廠商決定菜單、設備開關與營業時間，學校只收租金，電費由學校先代付再向廠商收回。採營運控制法，餐廳用電怎麼判斷？',
      correct: '廠商有營運控制，學校不列 Scope 2，改 Scope 3 評估',
      distractors: [
        '看誰付電費：學校先代付電費，所以餐廳用電算學校 Scope 2',
        '看地點：餐廳在校園裡面營業，一律算學校 Scope 1 直接排放',
        '看誰收租金：學校收租金，所以餐廳排放全部算學校 Scope 1',
      ],
      explanation: '營運控制法的判準是誰有權力決定營運政策與設備運轉（菜單、開關機、營業時間），不是誰付電費、誰收租金或地點。廠商控制營運時學校不列 Scope 2，改在 Scope 3 依合約性質評估（如出租資產相關類別）；反之學校能決定營運時，即使廠商付電費仍屬學校 Scope 2。',
    },
    {
      prompt: '學校餐廳委外人力：菜單、設備運轉與營業時間都由學校決定，廠商只派人操作並自行繳電費。採營運控制法，餐廳用電怎麼判斷？',
      correct: '學校控制營運，算學校 Scope 2',
      distractors: [
        '看誰付電費：廠商自己繳電費，所以不算學校的排放',
        '看人力是誰的：操作人員是廠商派的，所以算 Scope 3',
        '委外就是別人的事，學校完全不用盤查餐廳用電排放',
      ],
      explanation: '營運控制法的判準是誰有權力決定營運政策與設備運轉，不是誰付電費或人力屬於誰。學校決定營運就列學校 Scope 2（外購電力）；若改由廠商決定營運，學校才改在 Scope 3 評估。',
    },
  ]),
  concept('school-waste-category', [
    {
      prompt: '校園一般廢棄物與廚餘委外清運處理，屬於哪一類？',
      correct: 'Scope 3 類別 5，ISO 類別 4',
      distractors: [
        'Scope 1 直接排放，ISO 類別 1（直接排放與移除）',
        'Scope 3 類別 1（購買商品與服務），ISO 類別 4',
        '不算排放，清運公司載走處理就與學校無關不用盤查',
      ],
      explanation: '營運廢棄物由第三方處理屬 Scope 3 類別 5；採購食材、紙張才是類別 1。',
    },
  ]),
  {
    id: 'school-waste-calc',
    build: (rand) => {
      const kgWaste = pick(rand, [2000, 5000, 8000, 20000]);
      const kg = kgWaste * 0.5;
      return {
        prompt: `校園廢棄物 ${fmt(kgWaste)} kg 委外處理，假設係數用湊整的 0.5 kgCO₂e/kg，排放量是多少 tCO₂e？`,
        correct: `${fmt(kg / 1000)} tCO₂e`,
        distractors: [`${fmt(kg)} tCO₂e`, `${fmt(kg / 100)} tCO₂e`, `${fmt(kg / 10000)} tCO₂e`],
        explanation: `排放量：${fmt(kgWaste)} kg × 0.5 kgCO₂e/kg = ${fmt(kg)} kgCO₂e；單位換算：${fmt(kg)} kgCO₂e ÷ 1,000 kg/t = ${fmt(kg / 1000)} tCO₂e。`,
        params: { kgWaste, factor: 0.5 },
      };
    },
  },
  {
    id: 'school-travel-pkm',
    build: (rand) => {
      const [people, km] = pick(rand, [[10, 300], [5, 400], [20, 250], [4, 500]] as const);
      const pkm = people * km * 2;
      return {
        prompt: `教職員搭高鐵出差：${fmt(people)} 人、單程 ${fmt(km)} km、來回一趟，延人公里（p-km）是多少？`,
        correct: `${fmt(pkm)} p-km`,
        distractors: [`${fmt(pkm / 2)} p-km`, `${fmt(pkm * 10)} p-km`, `${fmt(people + km)} p-km`],
        explanation: `延人公里 = 人數 × 單程距離 × 2（來回）：${fmt(people)} 人 × ${fmt(km)} km × 2 = ${fmt(pkm)} p-km。出差屬 Scope 3 類別 6 商務旅行。`,
        params: { people, km },
      };
    },
  },
  concept('school-travel-vs-commute', [
    {
      prompt: '老師搭高鐵去外地參加研討會，與每天騎機車上下班，分類上有何不同？',
      correct: '因公出差類別 6 商務旅行；日常上下班類別 7 員工通勤',
      distractors: [
        '兩者都是類別 7 員工通勤，出差也算通勤的一種',
        '兩者都是類別 6 商務旅行，上下班也算商務行程',
        '出差是 Scope 1，通勤是 Scope 3',
      ],
      explanation: '因公出差（非日常往返住家與工作場所）屬類別 6；日常通勤屬類別 7。先確認這趟是出差還是通勤。',
    },
  ]),
  concept('school-purchased-category', [
    {
      prompt: '學校採購影印紙、餐廳食材，這些商品生產階段的排放屬於哪一類？',
      correct: 'Scope 3 類別 1，ISO 類別 4',
      distractors: [
        'Scope 3 類別 2（資本財長期資產），ISO 類別 4',
        'Scope 1，ISO 類別 1（直接排放）',
        '不算排放，東西買回學校使用就結束、生產階段不用算',
      ],
      explanation: '日常採購商品屬類別 1；長期設備等資本財才是類別 2。ISO 對照為類別 4 組織使用產品。',
    },
  ]),
  concept('school-vehicle-scope', [
    {
      prompt: '學校自有公務車燒汽油，與學生自己騎機車通勤，Scope 有何不同？',
      correct: '學校公務車 Scope 1；學生自己通勤 Scope 3',
      distractors: [
        '兩者都是 Scope 1，因為車輛都會進到校園裡面停放',
        '兩者都是 Scope 3，因為兩種都屬於交通運輸類活動',
        '公務車 Scope 3；學生騎機車通勤反而算 Scope 1',
      ],
      explanation: '判準是車輛由誰擁有或控制：學校公務車直接燃燒屬 Scope 1 移動燃燒；學生私家車通勤屬 Scope 3。',
    },
  ]),
];

/** 題庫模板（數量供 verify 與 UI 說明使用）。 */
export const SECTION_TEST_TEMPLATES: Record<SectionTestSection, readonly SectionTestTemplate[]> = {
  theory: THEORY_TEMPLATES,
  factory: FACTORY_TEMPLATES,
  school: SCHOOL_TEMPLATES,
};

export const SECTION_TEST_POOL_SIZES: Record<SectionTestSection, number> = {
  theory: THEORY_TEMPLATES.length,
  factory: FACTORY_TEMPLATES.length,
  school: SCHOOL_TEMPLATES.length,
};

function shuffle<T>(rand: Rand, items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 依 seed 抽題：題序打亂後抽固定題數，數字參數與選項順序一併由
 * 同一 seed 決定。同 seed 結果完全相同（可重現），換 seed 換一組。
 */
export function buildSectionTest(
  section: SectionTestSection,
  seed: number,
): BuiltSectionTestQuestion[] {
  const rand = mulberry32(seed);
  const drawn = shuffle(rand, SECTION_TEST_TEMPLATES[section])
    .slice(0, SECTION_TEST_DRAW_COUNTS[section]);
  return drawn.map((template) => {
    const built = template.build(rand);
    const options = shuffle(rand, [built.correct, ...built.distractors]);
    return {
      id: template.id,
      prompt: built.prompt,
      options,
      correctIndex: options.indexOf(built.correct),
      explanation: built.explanation,
      ...(built.params ? { params: built.params } : {}),
    };
  });
}

/** 計分：answers 為 questionId -> 選項 index。 */
export function scoreSectionTest(
  questions: readonly BuiltSectionTestQuestion[],
  answers: Record<string, number>,
): number {
  return questions.filter((q) => answers[q.id] === q.correctIndex).length;
}

/** 首次成績紀錄（存 localStorage，key 含 session 代碼，換學生自動新紀錄）。 */
export interface SectionTestRecord {
  firstScore: number;
  firstTotal: number;
  attemptCount: number;
  lastScore: number;
  lastTotal: number;
  /** 首次作答 seed（固定題組稽核用；舊存檔沒有此欄位）。 */
  firstSeed?: number;
  /** 最近一次作答 seed（再測隨機題組稽核用；舊存檔沒有此欄位）。 */
  lastSeed?: number;
}

export function sectionTestStorageKey(
  section: SectionTestSection,
  sessionCode: string,
): string {
  return `carbon-quest-section-test-${section}-${sessionCode}`;
}

/** 未送出答案草稿 key（單一定義：元件存取與重置清理共用，不可各寫一份）。 */
export function sectionTestDraftKey(
  section: SectionTestSection,
  sessionCode: string,
): string {
  return `carbon-quest-section-test-draft-${section}-${sessionCode}`;
}

/** 段測曝光標記 key（同學生同段同 seed 一次；格式與既有存檔一致）。 */
export function sectionTestViewKey(
  section: SectionTestSection,
  sessionCode: string,
  seed: number,
): string {
  return `carbon-quest-section-test-view-${sessionCode}:${section}:${seed}`;
}

/** 某學生某段全部曝光標記的 key 前綴（重置場景清該段 view 用）。 */
export function sectionTestViewKeyPrefix(
  section: SectionTestSection,
  sessionCode: string,
): string {
  return `carbon-quest-section-test-view-${sessionCode}:${section}:`;
}

/**
 * 送出一次測試後的紀錄轉換（純函式）：首次送出定下 firstScore，
 * 之後再測只增加 attemptCount、更新 lastScore，首次成績永遠保留。
 */
export function nextSectionTestRecord(
  record: SectionTestRecord | null,
  score: number,
  total: number,
  seed?: number,
): { record: SectionTestRecord; isFirstSubmission: boolean; firstScore: number; attemptCount: number } {
  const isFirstSubmission = record === null;
  const firstScore = record?.firstScore ?? score;
  const attemptCount = (record?.attemptCount ?? 0) + 1;
  const validSeed = seed !== undefined && Number.isInteger(seed) && seed >= 0 && seed <= 2147483647
    ? seed : undefined;
  return {
    record: {
      firstScore,
      firstTotal: record?.firstTotal ?? total,
      attemptCount,
      lastScore: score,
      lastTotal: total,
      // 首次 seed 定下後永遠保留，再測只更新 lastSeed，不改首次紀錄。
      ...(record?.firstSeed !== undefined || validSeed !== undefined
        ? { firstSeed: record?.firstSeed ?? validSeed } : {}),
      ...(validSeed !== undefined ? { lastSeed: validSeed } : {}),
    },
    isFirstSubmission,
    firstScore,
    attemptCount,
  };
}

function isIntIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/**
 * 損壞／竄改存檔一律回 null（當作還沒測過），不讓畫面白屏、
 * 也不讓假的首次成績被當真。範圍以各段抽題數為上限。
 */
export function sanitizeSectionTestRecord(
  raw: unknown,
  section: SectionTestSection,
): SectionTestRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const maxTotal = SECTION_TEST_DRAW_COUNTS[section];
  // firstTotal/lastTotal 必須等於該段抽題數（竄改分母不接受）。
  if (r.firstTotal !== maxTotal || r.lastTotal !== maxTotal) return null;
  if (!isIntIn(r.firstScore, 0, r.firstTotal)) return null;
  if (!isIntIn(r.lastScore, 0, r.lastTotal)) return null;
  if (!isIntIn(r.attemptCount, 1, 100000)) return null;
  // seed 驗證：firstSeed 有帶就必須是該段固定首次 seed（首次題組
  // 不可被竄改換組）；不合格視為竄改整筆不接受，不只丟欄位。
  if (r.firstSeed !== undefined && r.firstSeed !== SECTION_TEST_FIRST_SEEDS[section]) return null;
  if (r.lastSeed !== undefined && !isIntIn(r.lastSeed, 0, 2147483647)) return null;
  // 只測一次時首次=最近（分數與 seed 一致），不一致為竄改。
  if (r.attemptCount === 1) {
    if (r.firstScore !== r.lastScore) return null;
    if (r.firstSeed !== undefined && r.lastSeed !== undefined && r.firstSeed !== r.lastSeed) return null;
  }
  const firstSeed = isIntIn(r.firstSeed, 0, 2147483647) ? r.firstSeed : undefined;
  const lastSeed = isIntIn(r.lastSeed, 0, 2147483647) ? r.lastSeed : undefined;
  return {
    firstScore: r.firstScore,
    firstTotal: r.firstTotal,
    attemptCount: r.attemptCount,
    lastScore: r.lastScore,
    lastTotal: r.lastTotal,
    ...(firstSeed !== undefined ? { firstSeed } : {}),
    ...(lastSeed !== undefined ? { lastSeed } : {}),
  };
}
