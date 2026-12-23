/**
 * 作答指紋（單一定義，GameContext 提交/AI 與存檔清理共用）。
 * 純答案指紋不含 attempts/status/feedback：同答案重送指紋不變，
 * 用來擋「同答案連送刷提示層級」與「已通過誤觸改回原答案自動恢復」。
 *
 * 正規化原則（改寫法不算改答案）：
 * - 數字以數值計：1000／1000.0／1e3／+1000／01000／1,000 同指紋。
 * - 等值單位以基準單位量計：180,000 度 (kWh) 與 180 千度 (MWh)、
 *   500 公斤 (kg) 與 0.5 公噸 (t) 同指紋（判分本就接受等值單位）。
 * - 只含與本題判分相關的欄位：未選 Scope 3 時 GHG Protocol 類別不計、
 *   非通勤題通勤欄位不計、通勤題活動數據（系統換算）不計、
 *   無車輛數欄位的通勤題車輛數不計。改無關欄位再改回來，
 *   或只改無關欄位，都不能繞過同答案連送防護。
 */
import type { EmissionSourceDefinition, SurveyEntryState } from '../types';
import { fixedUnitForSource } from '../engine/calculations/sourceCalculator';
import { unitFamilyBase } from '../engine/unitConversion/unitConverter';
import { canonicalNumberValue, canonicalNumericString, classifyNumericInput, parseNumericInput } from './numericInput';

function activityFingerprint(entry: SurveyEntryState, source?: EmissionSourceDefinition): string {
  if (source?.commuteMode) return '';
  const unit = (source && fixedUnitForSource(source)) || entry.activityUnitInput || '';
  const raw = entry.activityInput ?? '';
  if (classifyNumericInput(raw) !== 'valid') {
    // 空白/格式錯誤：保留原寫法與單位，改對格式是真的改答案。
    return `${unit}:${canonicalNumericString(raw)}`;
  }
  const value = parseNumericInput(raw);
  const family = unit ? unitFamilyBase(unit) : null;
  if (family) return `${family.family}:${canonicalNumberValue(value * family.toBase)}`;
  return `${unit}:${canonicalNumericString(raw)}`;
}

export function answerFingerprint(entry: SurveyEntryState, source?: EmissionSourceDefinition): string {
  const commute = !!source?.commuteMode;
  const num = (v: string) => canonicalNumericString(v ?? '');
  return JSON.stringify([
    entry.selectedSourceCategory,
    entry.selectedScope,
    entry.selectedTaiwanCategory,
    // GHG Protocol Scope 3 類別只在選了 Scope 3 時才參與判分。
    entry.selectedScope === 'Scope 3' ? entry.selectedScope3Category : '',
    activityFingerprint(entry, source),
    commute ? num(entry.commuteHeadcountInput) : '',
    commute ? num(entry.commuteOneWayKmInput) : '',
    commute ? num(entry.commuteDaysPerYearInput) : '',
    commute && source?.commuteMeta?.vehicleCount !== undefined
      ? num(entry.commuteVehicleCountInput) : '',
    entry.selectedFactorId,
    entry.isIncluded === true,
  ]);
}

const SOURCE_CATEGORIES = ['固定燃燒', '移動燃燒', '製程排放', '逸散排放', '外購電力', '外購蒸汽', '價值鏈排放', ''];
const SCOPES = ['Scope 1', 'Scope 2', 'Scope 3', ''];
const CANONICAL_NUMERIC = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

/**
 * 存檔指紋格式驗證：竄改/損壞的指紋字串不可信任（一律丟棄）。
 * 現行格式 11 欄；舊版 12 欄（數字未正規化）仍接受格式，
 * 但與現行指紋比對不會相等，升級後最多多送一次，不誤擋。
 */
export function isValidAnswerFingerprint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1000) return false;
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { return false; }
  if (!Array.isArray(parsed)) return false;
  if (parsed.length === 12) {
    // 舊版：[類型,Scope,ISO類別,GHG類別,活動,單位,人數,距離,天數,車輛,係數,納入]
    return SOURCE_CATEGORIES.includes(parsed[0]) && SCOPES.includes(parsed[1]) &&
      (parsed[2] === '' || (Number.isInteger(parsed[2]) && parsed[2] >= 1 && parsed[2] <= 6)) &&
      (parsed[3] === '' || (Number.isInteger(parsed[3]) && parsed[3] >= 1 && parsed[3] <= 15)) &&
      parsed.slice(4, 11).every((v) => typeof v === 'string' && v.length <= 200) &&
      typeof parsed[11] === 'boolean';
  }
  if (parsed.length !== 11) return false;
  const [category, scope, taiwan, scope3, activity, head, km, days, vehicles, factor, included] = parsed;
  return SOURCE_CATEGORIES.includes(category) && SCOPES.includes(scope) &&
    (taiwan === '' || (Number.isInteger(taiwan) && taiwan >= 1 && taiwan <= 6)) &&
    (scope3 === '' || (Number.isInteger(scope3) && scope3 >= 1 && scope3 <= 15)) &&
    typeof activity === 'string' && activity.length <= 120 &&
    [head, km, days, vehicles].every(
      (v) => typeof v === 'string' && (v === '' || CANONICAL_NUMERIC.test(v) || v.length <= 64)) &&
    typeof factor === 'string' && factor.length <= 64 &&
    typeof included === 'boolean';
}
