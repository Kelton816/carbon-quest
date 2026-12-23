/**
 * 提交前必填檢查：欄位沒填完就點「提交並檢查此項目」沒有意義。
 * 回傳未完成的題號與欄位名稱，提交時跳提示逐項列出；
 * 不產生檢查回饋、不累計檢查次數、不解鎖 AI 助教。
 * 填錯（選錯分類、數值不符等）不算未完成，照常送判分。
 */
import type { EmissionSourceDefinition, SurveyEntryState } from '../../types';
import { parseNumericInput } from '../../services/numericInput';

export interface IncompleteField {
  step: number;
  label: string;
}

function isBlankNumber(raw: unknown): boolean {
  // 全形數字（１８０）先轉半形再判，不可誤判未填寫。
  return !Number.isFinite(parseNumericInput(raw));
}

export function getIncompleteFields(
  source: EmissionSourceDefinition,
  entry: SurveyEntryState,
): IncompleteField[] {
  const missing: IncompleteField[] = [];

  if (!entry.selectedSourceCategory) {
    missing.push({ step: 1, label: '辨識排放源／活動類型尚未選擇' });
  }
  if (!entry.selectedScope) {
    missing.push({ step: 2, label: '排放活動 Scope 分類尚未選擇' });
  } else if (entry.selectedScope === 'Scope 3' && !entry.selectedScope3Category) {
    // 表單在選了 Scope 3 時會顯示價值鏈類別欄，顯示了就要填完
    missing.push({ step: 2, label: 'Scope 3 價值鏈類別尚未選擇' });
  }
  const taiwan = Number(entry.selectedTaiwanCategory);
  if (!entry.selectedTaiwanCategory || !Number.isInteger(taiwan) || taiwan < 1 || taiwan > 6) {
    missing.push({ step: 3, label: '排放類別（台灣類別 1–6）尚未選擇' });
  }

  if (source.commuteMode) {
    if (isBlankNumber(entry.commuteHeadcountInput)) missing.push({ step: 4, label: '通勤人數尚未填寫' });
    if (isBlankNumber(entry.commuteOneWayKmInput)) missing.push({ step: 4, label: '單程距離尚未填寫' });
    if (isBlankNumber(entry.commuteDaysPerYearInput)) missing.push({ step: 4, label: '年度通勤天數尚未填寫' });
    if (source.commuteMeta?.vehicleCount !== undefined && isBlankNumber(entry.commuteVehicleCountInput)) {
      missing.push({ step: 4, label: '車輛數尚未填寫' });
    }
  } else {
    if (isBlankNumber(entry.activityInput)) {
      missing.push({ step: 4, label: '活動數據尚未填寫' });
    }
    // 延人公里/延噸公里題單位固定標示、不用學生選，不算未完成
    const fixedUnit = source.rawActivityUnit === 'p-km' || source.rawActivityUnit === 't-km';
    if (!fixedUnit && !entry.activityUnitInput) {
      missing.push({ step: 4, label: '活動數據單位尚未選擇' });
    }
  }

  if (!entry.selectedFactorId) {
    missing.push({ step: 5, label: '適用排放係數尚未選擇' });
  }
  if (entry.isIncluded !== true) {
    missing.push({ step: 6, label: '尚未勾選「納入本組織溫室氣體盤查清冊」' });
  }

  return missing;
}

/** 跳提示文字：逐項寫第幾題哪裡沒有完成。 */
export function formatIncompleteAlert(missing: IncompleteField[]): string {
  const lines = missing.map((m) => `・第 ${m.step} 題：${m.label}`);
  return `還有 ${missing.length} 項沒有完成，填完才能提交檢查：\n${lines.join('\n')}`;
}
