/**
 * 提交前必填檢查：欄位沒填完就點「提交並檢查此項目」沒有意義。
 * 回傳未完成的題號與欄位名稱，提交時跳提示逐項列出；
 * 不產生檢查回饋、不累計檢查次數、不解鎖 AI 助教。
 * 填錯（選錯分類、數值不符等）不算未完成，照常送判分。
 */
import type { EmissionSourceDefinition, SurveyEntryState } from '../../types';
import { classifyNumericInput } from '../../services/numericInput';

export interface IncompleteField {
  step: number;
  label: string;
}

function numberFieldIssue(
  missing: IncompleteField[], step: number, name: string, raw: unknown,
): void {
  // 全形數字（１８０）先轉半形再判，不可誤判未填寫；
  // 有填但格式錯誤（如 0x10、12a）明說格式不正確，不說尚未填寫。
  const kind = classifyNumericInput(raw);
  if (kind === 'blank') missing.push({ step, label: `${name}尚未填寫` });
  else if (kind === 'invalid') missing.push({ step, label: `${name}格式不正確，請填一般數字（例如 180,000 或 1.5）` });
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
    missing.push({ step: 2, label: '排放活動 Scope 分類（範疇）尚未選擇' });
  } else if (entry.selectedScope === 'Scope 3' && !entry.selectedScope3Category) {
    // 表單在選了 Scope 3 時會顯示價值鏈類別欄，顯示了就要填完
    missing.push({ step: 2, label: 'GHG Protocol Scope 3 類別尚未選擇' });
  }
  const taiwan = Number(entry.selectedTaiwanCategory);
  if (!entry.selectedTaiwanCategory || !Number.isInteger(taiwan) || taiwan < 1 || taiwan > 6) {
    missing.push({ step: 3, label: 'ISO 14064-1 類別（台灣盤查類別 1–6）尚未選擇' });
  }

  if (source.commuteMode) {
    numberFieldIssue(missing, 4, '通勤人數', entry.commuteHeadcountInput);
    numberFieldIssue(missing, 4, '單程距離', entry.commuteOneWayKmInput);
    numberFieldIssue(missing, 4, '年度通勤天數', entry.commuteDaysPerYearInput);
    if (source.commuteMeta?.vehicleCount !== undefined) {
      numberFieldIssue(missing, 4, '車輛數', entry.commuteVehicleCountInput);
    }
  } else {
    numberFieldIssue(missing, 4, '活動數據', entry.activityInput);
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

/**
 * 目前引導到第幾步（1–6，單一定義，調查表引導與 AI guideStep 共用）：
 * 每一步的必填欄位都看——活動數據填了但單位沒選仍停在第 4 步、
 * 係數選了但納入勾選沒勾停在第 6 步，不跳步誤導。
 */
export function guideStepForEntry(
  source: EmissionSourceDefinition,
  entry: SurveyEntryState,
): number {
  if (!entry.selectedSourceCategory) return 1;
  if (!entry.selectedScope || (entry.selectedScope === 'Scope 3' && !entry.selectedScope3Category)) return 2;
  const taiwan = Number(entry.selectedTaiwanCategory);
  if (!entry.selectedTaiwanCategory || !Number.isInteger(taiwan) || taiwan < 1 || taiwan > 6) return 3;
  // 格式錯誤（如 12,34、0x10）不算已填：引導停在第 4 步，
  // 不可跳到選係數讓學生以為數字已填好。
  const filled = (raw: unknown) => classifyNumericInput(raw) === 'valid';
  if (source.commuteMode) {
    if (!filled(entry.commuteHeadcountInput) || !filled(entry.commuteOneWayKmInput) ||
        !filled(entry.commuteDaysPerYearInput) ||
        (source.commuteMeta?.vehicleCount !== undefined && !filled(entry.commuteVehicleCountInput))) return 4;
  } else {
    const fixedUnit = source.rawActivityUnit === 'p-km' || source.rawActivityUnit === 't-km';
    if (!filled(entry.activityInput) || (!fixedUnit && !entry.activityUnitInput)) return 4;
  }
  if (!entry.selectedFactorId) return 5;
  return 6;
}
