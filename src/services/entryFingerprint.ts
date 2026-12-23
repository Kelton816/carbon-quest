/**
 * 作答指紋（單一定義，GameContext 提交/AI 與存檔清理共用）。
 * 純答案指紋不含 attempts/status/feedback：同答案重送指紋不變，
 * 用來擋「同答案連送刷提示層級」與「已通過誤觸改回原答案自動恢復」。
 * 數字先正規化（全形/正確千分位視為同值），固定單位以題目固定值計，
 * 通勤題以人數/距離/天數/車輛數計（活動數據是系統換算的，不算學生答案）。
 */
import type { EmissionSourceDefinition, SurveyEntryState } from '../types';
import { fixedUnitForSource } from '../engine/calculations/sourceCalculator';
import { normalizeNumericInput } from './numericInput';

export function answerFingerprint(entry: SurveyEntryState, source?: EmissionSourceDefinition): string {
  const num = (v: string) => normalizeNumericInput(v ?? '');
  return JSON.stringify([
    entry.selectedSourceCategory, entry.selectedScope, entry.selectedTaiwanCategory,
    entry.selectedScope3Category,
    source?.commuteMode ? '' : num(entry.activityInput),
    source?.commuteMode ? '' : ((source && fixedUnitForSource(source)) || entry.activityUnitInput),
    num(entry.commuteHeadcountInput), num(entry.commuteOneWayKmInput),
    num(entry.commuteDaysPerYearInput), num(entry.commuteVehicleCountInput),
    entry.selectedFactorId, entry.isIncluded,
  ]);
}
