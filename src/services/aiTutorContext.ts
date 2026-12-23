/**
 * AI 助教「對症下藥」context 組裝。
 *
 * 把檢查發現的每個問題對應到調查表的第幾題、欄位名與學生目前選/填的內容，
 * 讓 AI（與固定提示 fallback）能逐項針對學生實際錯的那一題引導，
 * 而不是泛泛而談。只帶學生自己看得到的資訊：他選了什麼、檢查訊息、
 * 畫面上已顯示的原因；不帶正確答案（正確 Scope/類別/係數/排放量）。
 */
import type { AuditIssue, SurveyEntryState } from '../types';
import type { HintIssue } from './hintProvider';

/** 欄位 → 調查表題號與題目名稱（與 SurveyDrawer 的 1–6 步一致）。 */
const FIELD_META: Record<string, { step: number; question: string }> = {
  '排放源類型': { step: 1, question: '辨識排放源／活動類型' },
  'Scope': { step: 2, question: '排放活動 Scope 分類（範疇）' },
  'GHG Protocol Scope 3 類別': { step: 2, question: 'GHG Protocol Scope 3 類別（15 類）' },
  'ISO 14064-1 類別（台灣盤查類別）': { step: 3, question: 'ISO 14064-1 類別（台灣盤查類別 1–6）' },
  '活動數據': { step: 4, question: '活動數據' },
  '活動數據單位': { step: 4, question: '活動數據單位' },
  '通勤人數': { step: 4, question: '通勤人數' },
  '單程距離': { step: 4, question: '單程距離' },
  '年度通勤天數': { step: 4, question: '年度通勤天數' },
  '車輛數': { step: 4, question: '車輛數' },
  '排放係數': { step: 5, question: '選擇適用排放係數' },
  '計算資料': { step: 6, question: '系統計算結果' },
  '系統計算結果 (tCO₂e)': { step: 6, question: '系統計算結果' },
  '納入清冊': { step: 6, question: '納入本組織溫室氣體盤查清冊（勾選）' },
};

/** 學生在該欄位目前選/填的內容（沒填就明說尚未填寫）。 */
export function studentAnswerForField(
  entry: SurveyEntryState,
  field: string | undefined,
  selectedFactorName?: string,
): string {
  const blank = '尚未填寫／尚未選擇';
  switch (field) {
    case '排放源類型':
      return entry.selectedSourceCategory || blank;
    case 'Scope':
      return entry.selectedScope || blank;
    case 'GHG Protocol Scope 3 類別':
      return entry.selectedScope3Category ? `GHG Protocol 類別 ${entry.selectedScope3Category}` : blank;
    case 'ISO 14064-1 類別（台灣盤查類別）':
      return entry.selectedTaiwanCategory ? `ISO 14064-1 類別 ${entry.selectedTaiwanCategory}（台灣盤查類別）` : blank;
    case '活動數據':
      return entry.activityInput
        ? `${entry.activityInput}${entry.activityUnitInput ? ` ${entry.activityUnitInput}` : '（單位未選）'}`
        : blank;
    case '活動數據單位':
      return entry.activityUnitInput || blank;
    case '通勤人數':
      return entry.commuteHeadcountInput || blank;
    case '單程距離':
      return entry.commuteOneWayKmInput || blank;
    case '年度通勤天數':
      return entry.commuteDaysPerYearInput || blank;
    case '車輛數':
      return entry.commuteVehicleCountInput || blank;
    case '排放係數':
      return selectedFactorName || (entry.selectedFactorId ? '已選擇係數' : blank);
    case '納入清冊':
      return entry.isIncluded ? '已勾選納入' : '未勾選納入';
    default:
      return blank;
  }
}

/** 把檢查問題轉成逐項對應的 HintIssue（題號、欄位、學生答案、原因）。 */
export function buildHintIssues(
  entry: SurveyEntryState,
  issues: AuditIssue[],
  selectedFactorName?: string,
): HintIssue[] {
  return issues.map((iss) => {
    const meta = (iss.field && FIELD_META[iss.field]) || { step: 0, question: iss.field || iss.dimension };
    return {
      dimension: iss.dimension,
      field: iss.field,
      step: meta.step,
      question: meta.question,
      studentAnswer: studentAnswerForField(entry, iss.field, selectedFactorName),
      message: iss.message,
      reason: iss.reason,
    };
  });
}

/**
 * 固定提示 fallback：逐項列出錯的題目引導（不給正確答案）。
 * 分層提示（hintLevel1/2）只在嘗試次數夠多時附在最後，維持原本延後揭露。
 */
export function buildFixedHintText(
  hintIssues: HintIssue[],
  layeredHint: string,
  attemptLevel: number,
): string {
  if (hintIssues.length === 0) return layeredHint;
  const lines = hintIssues.map((iss) => {
    const where = (iss.step ?? 0) > 0 ? `第 ${iss.step} 題「${iss.question}」` : `「${iss.question}」`;
    return `${where}：你目前選/填的是「${iss.studentAnswer}」。想一想：${iss.reason || iss.message}`;
  });
  const parts = [`這次檢查有 ${hintIssues.length} 項要修正，逐項看：`, ...lines];
  if (attemptLevel >= 3) parts.push(`再給你一個方向：${layeredHint}`);
  return parts.join('\n');
}
