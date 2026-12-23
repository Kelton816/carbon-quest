import { formatNumberForDisplay } from '../../services/numericInput';
import { UnitConversionSpec } from '../../types';

// 單位換算：同類單位（質量/體積/電量/金額/距離）可互換，跨類不可。
// 活動數據單位下拉列出全部單位由學生自己判斷，不只給正確單位（避免代答）。

// 每單位換算為該類基準單位的倍數
const UNIT_FAMILIES: Record<string, { family: string; toBase: number }> = {
  g: { family: 'mass', toBase: 0.001 },
  kg: { family: 'mass', toBase: 1 },
  t: { family: 'mass', toBase: 1000 },
  mL: { family: 'volume', toBase: 0.001 },
  L: { family: 'volume', toBase: 1 },
  kL: { family: 'volume', toBase: 1000 },
  m3: { family: 'volume', toBase: 1000 },
  kWh: { family: 'electricity', toBase: 1 },
  MWh: { family: 'electricity', toBase: 1000 },
  TWD: { family: 'money', toBase: 1 },
  TWD1000: { family: 'money', toBase: 1000 },
  m: { family: 'distance', toBase: 0.001 },
  km: { family: 'distance', toBase: 1 },
  'p-km': { family: 'passenger-km', toBase: 1 },
  't-km': { family: 'tonne-km', toBase: 1 },
};

// 下拉清單：只留學生實際會選的單位。千元（資本財係數）、千公升、公里、
// 延人公里、延噸公里不列入下拉（Shen 指示，實際盤查不會這樣選、只會誤導）；
// p-km/t-km 仍是通勤/貨運/高鐵的內部計算單位，表單以固定單位標示。
// 順序固定但依題目旋轉，正確單位不永遠排第一
export const ALL_ACTIVITY_UNITS = [
  'kg', 'kWh', 'L', 't', 'MWh', 'm3', 'TWD',
  'g', 'mL', 'm',
];

/** 單位所屬類別與換算到基準單位的倍數（指紋等值正規化用）。 */
export function unitFamilyBase(unit: string): { family: string; toBase: number } | null {
  return UNIT_FAMILIES[unit.trim()] ?? null;
}

export function unitOptionsForSource(sourceId: string): string[] {
  let hash = 0;
  for (const ch of sourceId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const start = hash % ALL_ACTIVITY_UNITS.length;
  return [...ALL_ACTIVITY_UNITS.slice(start), ...ALL_ACTIVITY_UNITS.slice(0, start)];
}

function unitSymbol(unit: string): string {
  switch (unit) {
    case 'm3': return 'm³';
    case 'TWD': return '元';
    case 'TWD1000': return '千元';
    default: return unit;
  }
}

export function getUnitConversion(rawValue: number, rawUnit: string, calcUnit: string): UnitConversionSpec {
  const cleanRaw = rawUnit.trim();
  const cleanCalc = calcUnit.trim();

  if (cleanRaw === cleanCalc) {
    return {
      rawValue,
      rawUnit: cleanRaw,
      calcUnit: cleanCalc,
      factor: 1,
      convertedValue: rawValue,
      needsConversion: false,
      supported: true,
      explanation: `原始單位 (${cleanRaw}) 與排放係數計算單位 (${cleanCalc}) 一致，不需換算。`,
    };
  }

  const raw = UNIT_FAMILIES[cleanRaw];
  const calc = UNIT_FAMILIES[cleanCalc];
  if (raw && calc && raw.family === calc.family) {
    const factor = raw.toBase / calc.toBase;
    const convertedValue = Number((rawValue * factor).toFixed(6));
    const rawSym = unitSymbol(cleanRaw);
    const calcSym = unitSymbol(cleanCalc);
    const resText = formatNumberForDisplay(convertedValue, 6);
    const explanation = factor < 1
      ? `${formatNumberForDisplay(rawValue)} ${rawSym} ÷ ${(1 / factor).toLocaleString()} ${rawSym}/${calcSym} = ${resText} ${calcSym}`
      : `${formatNumberForDisplay(rawValue)} ${rawSym} × ${factor.toLocaleString()} ${calcSym}/${rawSym} = ${resText} ${calcSym}`;
    return {
      rawValue,
      rawUnit: cleanRaw,
      calcUnit: cleanCalc,
      factor,
      convertedValue,
      needsConversion: true,
      supported: true,
      explanation,
    };
  }

  return {
    rawValue,
    rawUnit: cleanRaw,
    calcUnit: cleanCalc,
    factor: 1,
    convertedValue: rawValue,
    needsConversion: true,
    supported: false,
    explanation: `目前不支援從「${cleanRaw}」換算至「${cleanCalc}」，不可直接使用原始數值計算。`,
  };
}

export function extractFactorDenominator(factorUnit: string): string {
  const parts = factorUnit.split('/');
  return parts.length > 1 ? parts[1].trim() : '';
}

export function formatUnitLabel(unit: string): string {
  switch (unit) {
    case 'kWh': return '度 (kWh)';
    case 'MWh': return '千度 (MWh)';
    case 'L': return '公升 (L)';
    case 'kL': return '千公升 (kL)';
    case 'mL': return '毫升 (mL)';
    case 'm3': return '立方公尺 (m³)';
    case 'kg': return '公斤 (kg)';
    case 't': return '公噸 (t)';
    case 'g': return '公克 (g)';
    case 'TWD': return '元';
    case 'TWD1000': return '千元';
    case 'km': return '公里 (km)';
    case 'm': return '公尺 (m)';
    case 't-km': return '延噸公里 (t-km)';
    case 'p-km': return '延人公里 (p-km)';
    default: return unit;
  }
}

/** 係數單位顯示統一：kgCO₂e／tCO₂e 用下標 ₂、千元/m³ 用中文與上標，
 * 資料層 unit 代碼（kgCO2e/kWh 等）不直接露給學生。 */
export function formatFactorUnit(unit: string): string {
  return unit.replace(/CO2e/g, 'CO₂e').replace(/CO2/g, 'CO₂')
    .replace('TWD1000', '千元').replace('m3', 'm³');
}
