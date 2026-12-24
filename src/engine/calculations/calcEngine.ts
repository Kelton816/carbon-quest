import { EmissionFactorRecord, FuelCalcBreakdown } from '../../types';
import { formatFactorUnit, formatUnitLabel, getUnitConversion } from '../unitConversion/unitConverter';
import { formatNumberForDisplay } from '../../services/numericInput';

// 1 kcal = 4.1868 kJ = 4.1868 × 10^-9 TJ
export const KCAL_TO_TJ = 4.1868e-9;

// AR5 GWP 常數（與 src/data/emission_factors/gwp.ts 同步）
export const AR5_GWP_CO2 = 1;
export const AR5_GWP_CH4_NON_FOSSIL = 28;
export const AR5_GWP_CH4_FOSSIL = 30;
export const AR5_GWP_N2O = 265;

/**
 * 依台灣現行規範，法定清冊結果以公噸 CO2e 表示，四捨五入至小數點後三位。
 */
export function roundStatutoryTCO2e(val: number): number {
  return Math.round(val * 1000) / 1000;
}

/**
 * 燃料燃燒低位熱值 (NCV) 計算法（公式分兩行呈現：先算排放量，再單獨單位換算）：
 * 計算排放量：燃料使用量 (單位) × 低位熱值 (kcal/單位) × 4.1868×10⁻⁹ TJ/kcal
 *   × [CO₂係數 (kg/TJ) × 1 (GWP) + CH₄係數 (kg/TJ) × 28 (GWP) + N₂O係數 (kg/TJ) × 265 (GWP)] = 排放量 (kgCO₂e)
 * 單位換算：排放量 (kgCO₂e) ÷ 1,000 kg/t = 排放量 (tCO₂e)
 */
export function calculateFuelNCV(
  fuelAmount: number,
  fuelUnit: string,
  factor: EmissionFactorRecord
): FuelCalcBreakdown {
  const ncv = factor.ncv ?? 0;
  const co2F = factor.co2FactorKgTJ ?? 0;
  const ch4F = factor.ch4FactorKgTJ ?? 0;
  const n2oF = factor.n2oFactorKgTJ ?? 0;

  const energyTJ = fuelAmount * ncv * KCAL_TO_TJ;
  const co2Kg = energyTJ * co2F;
  const ch4Kg = energyTJ * ch4F;
  const n2oKg = energyTJ * n2oF;
  const totalKgCO2e =
    co2Kg * AR5_GWP_CO2 + ch4Kg * AR5_GWP_CH4_NON_FOSSIL + n2oKg * AR5_GWP_N2O;
  const totalTCO2e = totalKgCO2e / 1000;

  return {
    fuelAmount,
    fuelUnit,
    ncv,
    ncvUnit: factor.ncvUnit ?? '',
    energyTJ,
    co2Kg,
    ch4Kg,
    n2oKg,
    ch4Gwp: AR5_GWP_CH4_NON_FOSSIL,
    n2oGwp: AR5_GWP_N2O,
    totalKgCO2e,
    totalTCO2e: roundStatutoryTCO2e(totalTCO2e),
    formulaSteps: [
      `能量換算：${formatNumberForDisplay(fuelAmount)} ${formatUnitLabel(fuelUnit)} × ${ncv.toLocaleString()} ${(factor.ncvUnit ?? '').replace('m3', 'm³')} × 4.1868×10⁻⁹ TJ/kcal = ${energyTJ.toFixed(6)} TJ`,
      `CO₂ 排放：${energyTJ.toFixed(6)} TJ × ${co2F.toLocaleString()} kg/TJ × 1 (GWP) = ${(co2Kg * AR5_GWP_CO2).toFixed(2)} kgCO₂e`,
      `CH₄ 排放：${energyTJ.toFixed(6)} TJ × ${ch4F} kg/TJ × ${AR5_GWP_CH4_NON_FOSSIL} (GWP，AR5燃燒甲烷) = ${(ch4Kg * AR5_GWP_CH4_NON_FOSSIL).toFixed(2)} kgCO₂e`,
      `N₂O 排放：${energyTJ.toFixed(6)} TJ × ${n2oF} kg/TJ × ${AR5_GWP_N2O} (GWP，AR5) = ${(n2oKg * AR5_GWP_N2O).toFixed(2)} kgCO₂e`,
      `加總：${(co2Kg * AR5_GWP_CO2).toFixed(2)} kgCO₂e + ${(ch4Kg * AR5_GWP_CH4_NON_FOSSIL).toFixed(2)} kgCO₂e + ${(n2oKg * AR5_GWP_N2O).toFixed(2)} kgCO₂e ≈ ${totalKgCO2e.toFixed(2)} kgCO₂e`,
      `單位換算：${totalKgCO2e.toFixed(2)} kgCO₂e ÷ 1,000 kg/t = ${roundStatutoryTCO2e(totalTCO2e).toFixed(3)} tCO₂e`,
    ],
  };
}

/**
 * 通用直接排放係數計算（含自動單位換算與 kg -> t 轉換）。
 */
export function calculateDirectEmission(
  rawActivityValue: number,
  rawActivityUnit: string,
  calcActivityUnit: string,
  factor: EmissionFactorRecord
): {
  convertedValue: number;
  kgCO2e: number;
  tCO2e: number;
  steps: string[];
} {
  const conv = getUnitConversion(rawActivityValue, rawActivityUnit, calcActivityUnit);
  if (!conv.supported) {
    throw new Error(conv.explanation);
  }
  const kgCO2e = conv.convertedValue * factor.value;
  const tCO2e = roundStatutoryTCO2e(kgCO2e / 1000);

  const steps: string[] = [];
  if (conv.needsConversion) {
    steps.push(`單位換算：${conv.explanation}`);
  }
  steps.push(
    `計算排放量：${formatNumberForDisplay(conv.convertedValue)} ${formatUnitLabel(calcActivityUnit)} × ${factor.value} ${formatFactorUnit(factor.unit)} = ${formatNumberForDisplay(kgCO2e, 2)} kgCO₂e`
  );
  steps.push(`單位換算：${formatNumberForDisplay(kgCO2e, 2)} kgCO₂e ÷ 1,000 kg/t = ${formatNumberForDisplay(tCO2e, 3)} tCO₂e`);

  return { convertedValue: conv.convertedValue, kgCO2e, tCO2e, steps };
}
