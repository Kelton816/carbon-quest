import { EmissionFactorRecord, FuelCalcBreakdown } from '../../types';
import { getUnitConversion } from '../unitConversion/unitConverter';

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
 * 燃料燃燒低位熱值 (NCV) 計算法：
 * 排放量 = 燃料使用量 × 低位熱值 (kcal/單位) × 4.1868×10^-9 (TJ/kcal) × [CO2係數×1 + CH4係數×28 + N2O係數×265] / 1000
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
      `能量換算：${fuelAmount.toLocaleString()} ${fuelUnit} × ${ncv.toLocaleString()} ${factor.ncvUnit} × 4.1868×10⁻⁹ TJ/kcal = ${energyTJ.toFixed(6)} TJ`,
      `CO₂ 排放：${energyTJ.toFixed(6)} TJ × ${co2F.toLocaleString()} kg/TJ × 1 = ${co2Kg.toFixed(2)} kgCO₂e`,
      `CH₄ 排放：${energyTJ.toFixed(6)} TJ × ${ch4F} kg/TJ × ${AR5_GWP_CH4_NON_FOSSIL} (AR5非石化) = ${(ch4Kg * AR5_GWP_CH4_NON_FOSSIL).toFixed(2)} kgCO₂e`,
      `N₂O 排放：${energyTJ.toFixed(6)} TJ × ${n2oF} kg/TJ × ${AR5_GWP_N2O} (AR5) = ${(n2oKg * AR5_GWP_N2O).toFixed(2)} kgCO₂e`,
      `加總並換算公噸：${totalKgCO2e.toFixed(2)} kgCO₂e ÷ 1,000 = ${roundStatutoryTCO2e(totalTCO2e).toFixed(3)} tCO₂e`,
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
    `套用排放係數：${conv.convertedValue.toLocaleString()} ${calcActivityUnit} × ${factor.value} ${factor.unit} = ${kgCO2e.toFixed(2)} kgCO₂e`
  );
  steps.push(`換算為公噸：${kgCO2e.toFixed(2)} kgCO₂e ÷ 1,000 = ${tCO2e.toFixed(3)} tCO₂e`);

  return { convertedValue: conv.convertedValue, kgCO2e, tCO2e, steps };
}
