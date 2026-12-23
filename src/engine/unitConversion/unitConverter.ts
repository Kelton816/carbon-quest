import { UnitConversionSpec } from '../../types';

// 嚴格單位換算規則：依據排放係數實際使用的單位決定換算需求。
// 僅支援合理科學單位間的換算，絕不隨機要求學生在不必要時換算。

const CONVERSION_MAP: Record<string, { factor: number; explanation: (raw: number, res: number) => string }> = {
  'kg->t': {
    factor: 0.001,
    explanation: (raw, res) => `${raw.toLocaleString()} kg ÷ 1,000 kg/t = ${res.toLocaleString(undefined, { maximumFractionDigits: 6 })} t`,
  },
  't->kg': {
    factor: 1000,
    explanation: (raw, res) => `${raw.toLocaleString()} t × 1,000 kg/t = ${res.toLocaleString()} kg`,
  },
  'g->kg': {
    factor: 0.001,
    explanation: (raw, res) => `${raw.toLocaleString()} g ÷ 1,000 g/kg = ${res.toLocaleString(undefined, { maximumFractionDigits: 6 })} kg`,
  },
  'mL->L': {
    factor: 0.001,
    explanation: (raw, res) => `${raw.toLocaleString()} mL ÷ 1,000 mL/L = ${res.toLocaleString(undefined, { maximumFractionDigits: 6 })} L`,
  },
  'L->mL': {
    factor: 1000,
    explanation: (raw, res) => `${raw.toLocaleString()} L × 1,000 mL/L = ${res.toLocaleString()} mL`,
  },
  'm->km': {
    factor: 0.001,
    explanation: (raw, res) => `${raw.toLocaleString()} m ÷ 1,000 m/km = ${res.toLocaleString(undefined, { maximumFractionDigits: 6 })} km`,
  },
  'g->t': {
    factor: 0.000001,
    explanation: (raw, res) => `${raw.toLocaleString()} g ÷ 1,000,000 g/t = ${res.toLocaleString(undefined, { maximumFractionDigits: 6 })} t`,
  },
  't->g': {
    factor: 1000000,
    explanation: (raw, res) => `${raw.toLocaleString()} t × 1,000,000 g/t = ${res.toLocaleString()} g`,
  },
  'TWD1000->TWD': {
    factor: 1000,
    explanation: (raw, res) => `${raw.toLocaleString()} 千元 × 1,000 元/千元 = ${res.toLocaleString()} 元`,
  },
  'TWD->TWD1000': {
    factor: 0.001,
    explanation: (raw, res) => `${raw.toLocaleString()} 元 ÷ 1,000 元/千元 = ${res.toLocaleString(undefined, { maximumFractionDigits: 6 })} 千元`,
  },
};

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

  const key = `${cleanRaw}->${cleanCalc}`;
  const rule = CONVERSION_MAP[key];
  if (rule) {
    const convertedValue = Number((rawValue * rule.factor).toFixed(6));
    return {
      rawValue,
      rawUnit: cleanRaw,
      calcUnit: cleanCalc,
      factor: rule.factor,
      convertedValue,
      needsConversion: true,
      supported: true,
      explanation: rule.explanation(rawValue, convertedValue),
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
    case 'm3':
      return 'm³';
    case 'TWD1000':
      return '千元';
    case 't-km':
      return '延噸公里 (t-km)';
    case 'p-km':
      return '延人公里 (p-km)';
    case 'kWh':
      return '度 (kWh)';
    default:
      return unit;
  }
}
