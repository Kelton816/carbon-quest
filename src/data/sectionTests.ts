/**
 * Per-section 測試題庫（楊悠娟教授結構：理論＋測試、工廠＋測試、
 * 學校＋測試；Shen 2026-12-24 定案）。每段題庫 8 題，每次隨機抽
 * 5 題、選項順序隨機；數字用簡單整數，不出刁鑽小數。
 * 本地狀態、不持久化、不改架構/UI 大方向（與單位小練習同模式）。
 */
export type SectionTestId = 'theory' | 'factory' | 'school';

export interface SectionTestQuestion {
  id: string;
  question: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  explanation: string;
}

const q = (
  id: string, question: string,
  options: [string, string, string, string], correct: number, explanation: string,
): SectionTestQuestion => ({
  id, question,
  options: options.map((text, i) => ({ id: 'abcd'[i], text })),
  correctOptionId: 'abcd'[correct],
  explanation,
});

export const SECTION_TEST_POOLS: Record<SectionTestId, SectionTestQuestion[]> = {
  theory: [
    q('th1', '公司自有鍋爐燒天然氣，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 0,
      '組織自己控制的設備直接燃燒，是 Scope 1 直接排放。'),
    q('th2', '外購台電電力用在辦公室，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 1,
      '買進來的能源在外部電廠發電，屬 Scope 2 能源間接排放。'),
    q('th3', '員工自己開車通勤上班，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 2,
      '員工私家車不是組織控制的車輛，通勤屬 Scope 3。'),
    q('th4', '排放量公式：活動數據 2,000 kWh × 係數 0.5 kgCO₂e/kWh = ？',
      ['100 kgCO₂e', '1,000 kgCO₂e', '4,000 kgCO₂e', '1 kgCO₂e'], 1,
      '2,000 × 0.5 = 1,000 kgCO₂e；再換單位 ÷1,000 = 1 tCO₂e。'),
    q('th5', '算出 5,000 kgCO₂e，換成公噸是多少？',
      ['0.5 tCO₂e', '5 tCO₂e', '50 tCO₂e', '5,000 tCO₂e'], 1,
      'kg 換 t 除以 1,000：5,000 ÷ 1,000 = 5 tCO₂e。'),
    q('th6', '空調同時用電又漏冷媒，怎麼判斷？',
      ['整台算 Scope 1', '整台算 Scope 2', '用電 Scope 2、冷媒逸散 Scope 1，分開算', '都不算'], 2,
      '先辨識排放活動再判斷 Scope：同一設備兩種活動要拆分。'),
    q('th7', '台灣 ISO 類別裡，運輸（通勤、貨運）是哪一類？',
      ['類別 1', '類別 2', '類別 3', '類別 6'], 2,
      'ISO 14064-1 類別 3 是運輸的間接排放。'),
    q('th8', '判斷某類別「不適用」之前，正確做法是？',
      ['沒看到單據就直接判不適用', '逐項檢視活動與邊界，確認無此活動才判不適用', '全部判不適用省事', '看別人怎麼判'], 1,
      '不可把未檢視當成不適用；排除判斷也要計分。'),
  ],
  factory: [
    q('fa1', '工廠緊急發電機燒柴油，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 0,
      '廠內自有設備直接燃燒柴油，屬 Scope 1 固定燃燒。'),
    q('fa2', '工廠買蒸汽進來用，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 1,
      '外購蒸汽是買進來的能源，屬 Scope 2。'),
    q('fa3', '柴油 100 L × 係數 3 kgCO₂e/L = ？',
      ['30 kgCO₂e', '103 kgCO₂e', '300 kgCO₂e', '3,000 kgCO₂e'], 2,
      '100 × 3 = 300 kgCO₂e，換單位 ÷1,000 = 0.3 tCO₂e。'),
    q('fa4', '委外廢棄物清運去焚化，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 2,
      '第三方處理廢棄物，屬 Scope 3 類別 5。'),
    q('fa5', '用電 10,000 kWh × 係數 0.5 kgCO₂e/kWh，排放量是多少 tCO₂e？',
      ['0.5 tCO₂e', '5 tCO₂e', '50 tCO₂e', '5,000 tCO₂e'], 1,
      '10,000 × 0.5 = 5,000 kgCO₂e，÷1,000 = 5 tCO₂e。'),
    q('fa6', '公司公務貨車燒汽油，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 0,
      '組織自有或控制的車輛，屬 Scope 1 移動燃燒。'),
    q('fa7', '單據寫柴油 2 kL，調查表以公升填，填多少？',
      ['2 L', '20 L', '200 L', '2,000 L'], 3,
      '1 kL = 1,000 L，2 kL = 2,000 L。'),
    q('fa8', '工廠採購原物料的排放，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 2,
      '採購商品與服務屬 Scope 3 類別 1。'),
  ],
  school: [
    q('sc1', '學校外購電力，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 1,
      '買進來的電力屬 Scope 2 能源間接排放。'),
    q('sc2', '學生騎機車通勤，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 2,
      '學生通勤屬 Scope 3 類別 7。'),
    q('sc3', '通勤計算：100 人 × 單程 5 km × 來回 2 × 200 天 = 多少延人公里？',
      ['20,000 p-km', '100,000 p-km', '200,000 p-km', '2,000,000 p-km'], 2,
      '100 × 5 × 2 × 200 = 200,000 延人公里。'),
    q('sc4', '學校公務車燒汽油，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 0,
      '學校自有車輛直接燃燒，屬 Scope 1。'),
    q('sc5', '步行通勤的排放量怎麼記錄？',
      ['不用記錄', '記錄人數與里程，係數選零排放，排放量 0', '用機車係數估', '算 Scope 1'], 1,
      '零排放也要記錄，避免清冊被誤判遺漏。'),
    q('sc6', '用電 4,000 kWh × 係數 0.5 kgCO₂e/kWh = 多少 tCO₂e？',
      ['0.2 tCO₂e', '2 tCO₂e', '20 tCO₂e', '2,000 tCO₂e'], 1,
      '4,000 × 0.5 = 2,000 kgCO₂e，÷1,000 = 2 tCO₂e。'),
    q('sc7', '委外餐廳獨立經營、電費自付，學校盤查怎麼處理？',
      ['算學校 Scope 1', '算學校 Scope 2', '不列入學校範疇一、二（獨立法人自付）', '整間不看'], 2,
      '看誰實際經營、誰支付電費；獨立經營自付者不列學校範疇一、二。'),
    q('sc8', '學校採購紙張文具的排放，屬於哪個 Scope？',
      ['Scope 1（範疇一）', 'Scope 2（範疇二）', 'Scope 3（範疇三）', '不算排放'], 2,
      '採購商品與服務屬 Scope 3 類別 1。'),
  ],
};

/** 可重現的偽隨機（同 seed 同題序，verify 可驗；換 seed 換一組）。 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SECTION_TEST_SIZE = 5;

/** 隨機抽 5 題並打亂選項順序（正確答案 id 隨選項走，不洩位置）。 */
export function pickSectionTest(section: SectionTestId, seed: number): SectionTestQuestion[] {
  const rand = mulberry32(seed);
  const pool = [...SECTION_TEST_POOLS[section]];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, SECTION_TEST_SIZE).map((item) => {
    const options = [...item.options];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return { ...item, options };
  });
}

export function scoreSectionTest(
  questions: SectionTestQuestion[],
  answers: Record<string, string>,
): number {
  return questions.filter((item) => answers[item.id] === item.correctOptionId).length;
}
