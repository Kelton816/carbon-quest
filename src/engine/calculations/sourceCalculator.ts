import { EmissionFactorRecord, EmissionSourceDefinition, SurveyEntryState } from '../../types';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { calculateDirectEmission, calculateFuelNCV } from './calcEngine';
import { extractFactorDenominator, formatFactorUnit, formatUnitLabel, getUnitConversion } from '../unitConversion/unitConverter';
import { formatNumberForDisplay, parseNumericInput } from '../../services/numericInput';

/** 固定單位題（貨運 t-km／高鐵 p-km，非通勤）：單位由題目固定標示，
 * 學生不用選；計算/判分直接以固定單位為準，不必先把單位寫進作答狀態
 * （開表寫入會把已通過狀態打成 draft 並失效稽核）。 */
export function fixedUnitForSource(source: EmissionSourceDefinition): string {
  return !source.commuteMode && (source.rawActivityUnit === 'p-km' || source.rawActivityUnit === 't-km')
    ? source.rawActivityUnit
    : '';
}

export interface SourceCalculation {
  activityValue: number;
  activityUnit: string;
  factor: EmissionFactorRecord | null;
  kgCO2e: number;
  tCO2e: number;
  formula: string[];
  supported: boolean;
  error?: string;
}

const numeric = (value: unknown) => {
  const n = parseNumericInput(value);
  return Number.isFinite(n) ? n : null;
};

export function calculateSourceEmission(source: EmissionSourceDefinition, entry: SurveyEntryState): SourceCalculation | null {
  let activityValue: number | null;
  let activityUnit = entry.activityUnitInput || fixedUnitForSource(source); // 不默認單位：學生沒選單位就不計算（固定單位題除外，單位由題目標示）
  const formula: string[] = [];

  if (source.commuteMode) {
    const headcount = numeric(entry.commuteHeadcountInput);
    const oneWayKm = numeric(entry.commuteOneWayKmInput);
    const days = numeric(entry.commuteDaysPerYearInput);
    if (headcount === null || oneWayKm === null || days === null || [headcount, oneWayKm, days].some((n) => !Number.isFinite(n) || n < 0)) return null;
    activityValue = headcount * oneWayKm * 2 * days;
    if (!Number.isFinite(activityValue)) return null;
    activityUnit = 'p-km';
    formula.push(`年度延人公里 = ${formatNumberForDisplay(headcount)} 人 × ${formatNumberForDisplay(oneWayKm)} km/單程 × 2（來回） × ${formatNumberForDisplay(days)} 天 = ${formatNumberForDisplay(activityValue)} p-km`);
  } else {
    activityValue = numeric(entry.activityInput);
    if (activityValue === null || !Number.isFinite(activityValue) || activityValue < 0) return null;
    // 單位未選：不跑計算結果，避免系統默認正確單位代答；
    // 選了單位就照學生選的單位跑，選錯自然跑出差很多的數字。
    if (!activityUnit) return null;
  }

  if (source.calculationType === 'non_emitting') {
    return { activityValue, activityUnit, factor: null, kgCO2e: 0, tCO2e: 0, formula: [...formula, '此活動無直接燃燒或能源使用排放，排放量 = 0 tCO₂e。'], supported: true };
  }

  const factor = Object.prototype.hasOwnProperty.call(EF_BY_ID, entry.selectedFactorId)
    ? EF_BY_ID[entry.selectedFactorId]
    : undefined;
  if (!factor || typeof factor.unit !== 'string') return null;

  if (source.calculationType === 'fuel_ncv') {
    // 燃料熱值法也要先把活動數據換算到係數單位，單位亂選不得算出正確值。
    const denominator = extractFactorDenominator(factor.unit) ?? source.calcActivityUnit;
    const conversion = getUnitConversion(activityValue, activityUnit, denominator);
    if (!conversion.supported) {
      return { activityValue, activityUnit, factor, kgCO2e: 0, tCO2e: 0, formula, supported: false, error: conversion.explanation };
    }
    const result = calculateFuelNCV(conversion.convertedValue, denominator, factor);
    if (!Number.isFinite(result.totalTCO2e)) return null;
    const steps = conversion.needsConversion ? [`單位換算：${conversion.explanation}`, ...result.formulaSteps] : result.formulaSteps;
    return { activityValue: conversion.convertedValue, activityUnit: denominator, factor, kgCO2e: result.totalKgCO2e, tCO2e: result.totalTCO2e, formula: [...formula, ...steps], supported: true };
  }

  const denominator = extractFactorDenominator(factor.unit);
  if (!denominator) return { activityValue, activityUnit, factor, kgCO2e: 0, tCO2e: 0, formula, supported: false, error: `係數單位「${factor.unit}」缺少可辨識的分母單位。` };
  const conversion = getUnitConversion(activityValue, activityUnit, denominator);
  if (!conversion.supported) return { activityValue, activityUnit, factor, kgCO2e: 0, tCO2e: 0, formula, supported: false, error: conversion.explanation };
  const result = calculateDirectEmission(conversion.convertedValue, denominator, denominator, factor);
  if (!Number.isFinite(result.tCO2e) || !Number.isFinite(result.kgCO2e)) return null;
  if (conversion.needsConversion) formula.push(`單位換算：${conversion.explanation}`);
  const factorUnitLabel = formatFactorUnit(factor.unit);
  const kgLabel = formatNumberForDisplay(result.kgCO2e);
  if (source.commuteMode) formula.push(`計算排放量：${formatNumberForDisplay(activityValue)} p-km × ${factor.value} ${factorUnitLabel} = ${kgLabel} kgCO₂e`);
  else formula.push(`計算排放量：${formatNumberForDisplay(conversion.convertedValue)} ${formatUnitLabel(denominator)} × ${factor.value} ${factorUnitLabel} = ${kgLabel} kgCO₂e`);
  formula.push(`單位換算：${kgLabel} kgCO₂e ÷ 1,000 kg/t = ${formatNumberForDisplay(result.tCO2e, 3)} tCO₂e`);
  return { activityValue: conversion.convertedValue, activityUnit: denominator, factor, kgCO2e: result.kgCO2e, tCO2e: result.tCO2e, formula, supported: true };
}
