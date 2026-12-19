import { EmissionFactorRecord, EmissionSourceDefinition, SurveyEntryState } from '../../types';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { calculateDirectEmission, calculateFuelNCV } from './calcEngine';
import { extractFactorDenominator, formatUnitLabel, getUnitConversion } from '../unitConversion/unitConverter';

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

const numeric = (value: string) => value.trim() === '' ? null : Number(value);

export function calculateSourceEmission(source: EmissionSourceDefinition, entry: SurveyEntryState): SourceCalculation | null {
  let activityValue: number | null;
  let activityUnit = entry.activityUnitInput || source.calcActivityUnit;
  const formula: string[] = [];

  if (source.commuteMode) {
    const headcount = numeric(entry.commuteHeadcountInput);
    const oneWayKm = numeric(entry.commuteOneWayKmInput);
    const days = numeric(entry.commuteDaysPerYearInput);
    if (headcount === null || oneWayKm === null || days === null || [headcount, oneWayKm, days].some((n) => !Number.isFinite(n) || n < 0)) return null;
    activityValue = headcount * oneWayKm * 2 * days;
    activityUnit = 'p-km';
    formula.push(`年度延人公里 = ${headcount.toLocaleString()} 人 × ${oneWayKm} km/單程 × 2（來回） × ${days} 天 = ${activityValue.toLocaleString()} p-km`);
  } else {
    activityValue = numeric(entry.activityInput);
    if (activityValue === null || !Number.isFinite(activityValue) || activityValue < 0) return null;
  }

  if (source.calculationType === 'non_emitting') {
    return { activityValue, activityUnit, factor: null, kgCO2e: 0, tCO2e: 0, formula: [...formula, '此活動無直接燃燒或能源使用排放，排放量 = 0 tCO₂e。'], supported: true };
  }

  const factor = EF_BY_ID[entry.selectedFactorId];
  if (!factor) return null;

  if (source.calculationType === 'fuel_ncv') {
    const result = calculateFuelNCV(activityValue, activityUnit, factor);
    return { activityValue, activityUnit, factor, kgCO2e: result.totalKgCO2e, tCO2e: result.totalTCO2e, formula: [...formula, ...result.formulaSteps], supported: true };
  }

  const denominator = extractFactorDenominator(factor.unit);
  if (!denominator) return { activityValue, activityUnit, factor, kgCO2e: 0, tCO2e: 0, formula, supported: false, error: `係數單位「${factor.unit}」缺少可辨識的分母單位。` };
  const conversion = getUnitConversion(activityValue, activityUnit, denominator);
  if (!conversion.supported) return { activityValue, activityUnit, factor, kgCO2e: 0, tCO2e: 0, formula, supported: false, error: conversion.explanation };
  const result = calculateDirectEmission(conversion.convertedValue, denominator, denominator, factor);
  if (conversion.needsConversion) formula.push(`單位換算：${conversion.explanation}`);
  if (source.commuteMode) formula.push(`排放量 = ${activityValue.toLocaleString()} p-km × ${factor.value} ${factor.unit} ÷ 1,000`);
  else formula.push(`排放量 = ${conversion.convertedValue.toLocaleString()} ${formatUnitLabel(denominator)} × ${factor.value} ${factor.unit} ÷ 1,000`);
  formula.push(`= ${result.kgCO2e.toLocaleString(undefined, { maximumFractionDigits: 4 })} kgCO₂e = ${result.tCO2e.toFixed(3)} tCO₂e`);
  return { activityValue: conversion.convertedValue, activityUnit: denominator, factor, kgCO2e: result.kgCO2e, tCO2e: result.tCO2e, formula, supported: true };
}
