import { SCOPE3_CATEGORIES } from '../../data/theory/theoryData';

/**
 * Scope 3 適用性判斷計分（陳文盛教授書面審查：「不列入」的理由不計分，
 * 系統只判列入的項目，沒去一樓走廊也能拿到 F1 1.00；研究若要量
 * 「找得完整」，排除判斷也要計分）。
 *
 * 計分規則：
 * - 15 類逐類判分：判斷與正確判定相同得 1 分，不同（包含該適用卻
 *   判不適用＝亂排除、該不適用卻判適用）得 0 分，總分 /15。
 * - 排除子分數：正確判定為「不適用」的類別中，學生判對幾類；
 *   亂排除（正確為適用卻判不適用）逐類列出並扣總分，不能拿滿分。
 * - 另算適用判斷的精確率／召回率／F1（適用為正類），供研究量
 *   「找得完整」：漏找（適用判成不適用/尚待判斷）拉低召回率。
 */
export interface Scope3AssessmentScore {
  score: number;
  total: number;
  /** 正確為不適用且學生判對的類別數 / 正確為不適用的類別總數 */
  exclusionCorrect: number;
  exclusionTotal: number;
  /** 該適用卻判不適用（亂排除）的類別編號 */
  wrongExclusions: number[];
  /** 該不適用卻判適用/尚待判斷的類別編號 */
  missedExclusions: number[];
  precision: number;
  recall: number;
  f1: number;
}

export function scoreScope3Assessments(
  scene: 'factory' | 'school',
  assessments: Record<number, string>,
): Scope3AssessmentScore {
  let score = 0;
  let exclusionCorrect = 0;
  let exclusionTotal = 0;
  const wrongExclusions: number[] = [];
  const missedExclusions: number[] = [];
  let tp = 0; let fp = 0; let fn = 0;
  for (const cat of SCOPE3_CATEGORIES) {
    const expected = scene === 'school' ? cat.schoolStatus : cat.factoryStatus;
    const chosen = assessments[cat.number] ?? '';
    if (chosen === expected) score += 1;
    if (expected === '不適用') {
      exclusionTotal += 1;
      if (chosen === '不適用') exclusionCorrect += 1;
      else missedExclusions.push(cat.number);
    }
    if (expected === '適用' && chosen === '不適用') wrongExclusions.push(cat.number);
    if (expected === '適用' && chosen === '適用') tp += 1;
    if (expected !== '適用' && chosen === '適用') fp += 1;
    if (expected === '適用' && chosen !== '適用') fn += 1;
  }
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return {
    score, total: SCOPE3_CATEGORIES.length,
    exclusionCorrect, exclusionTotal, wrongExclusions, missedExclusions,
    precision, recall, f1,
  };
}
