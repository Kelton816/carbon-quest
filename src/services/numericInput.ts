/**
 * 學生數字輸入正規化（單一定義，表單存入/必填檢查/判分/計算共用）。
 * - 千分位逗號貼上（180,000／180，000）：只接受正確分組（整數部分
 *   首組 1–3 位、之後每組恰 3 位），去掉逗號。分組錯誤（180,00,0、
 *   12,34）是格式錯誤，不可默默去掉逗號當成正確數字判分。
 * - 空白：只容忍頭尾空白；數字中間的空白（1 8 0 0 0 0）是格式錯誤，
 *   不可去掉空白湊成數字。
 * - 全形數字與符號（１８００００、１．５、＋５、－３、１ｅ５）：
 *   中文輸入法常打出全形，轉半形再判分，不可誤判「未填寫」。
 */
const GROUPED_DECIMAL = /^[+-]?\d{1,3}(,\d{3})+(\.\d*)?([eE][+-]?\d+)?$/;

export function normalizeNumericInput(value: string): string {
  const halfWidth = value
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/\uFF0E/g, '.')
    .replace(/\uFF0B/g, '+')
    .replace(/[\uFF0D\u2212]/g, '-')
    .replace(/[\uFF45\uFF25]/g, 'e')
    .replace(/\uFF0C/g, ',')
    .trim();
  // 只有正確千分位分組才去逗號；分組錯誤原樣保留，交 classify 判格式錯誤。
  return GROUPED_DECIMAL.test(halfWidth) ? halfWidth.replace(/,/g, '') : halfWidth;
}

/** 嚴格十進位格式：只接受一般寫法（123、1.5、.5、1e5、正負號）。
 * Number() 會把 0x10 當 16、0b10 當 2、Infinity 當無限大——
 * 學生打錯格式不可被當成正確數字判分，一律視為格式錯誤。
 * 含逗號者必須先通過千分位分組（normalize 已處理），殘留逗號/空白即格式錯誤。 */
const STRICT_DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

export type NumericInputKind = 'blank' | 'invalid' | 'valid';

/** 區分空白與格式錯誤：空白說「尚未填寫」、打錯說「格式不正確」，不混為一談。 */
export function classifyNumericInput(raw: unknown): NumericInputKind {
  if (typeof raw !== 'string') return 'blank';
  const normalized = normalizeNumericInput(raw);
  if (normalized === '') return 'blank';
  return STRICT_DECIMAL.test(normalized) && Number.isFinite(Number(normalized)) ? 'valid' : 'invalid';
}

/** 解析學生數字欄位：先正規化（全形/正確千分位逗號），空白或格式錯誤回 NaN。 */
export function parseNumericInput(raw: unknown): number {
  if (classifyNumericInput(raw) !== 'valid') return NaN;
  return Number(normalizeNumericInput(raw as string));
}

/**
 * 公式/訊息中的數字顯示：一般量級用千分位；極大/極小量級（學生填 1e308
 * 之類）用科學記號，不把 300 位數字展開塞滿畫面與存檔。
 */
export function formatNumberForDisplay(value: number, maximumFractionDigits = 4): string {
  if (!Number.isFinite(value)) return String(value);
  if (value !== 0 && (Math.abs(value) >= 1e15 || Math.abs(value) < 1e-4)) {
    return value.toExponential(3).replace('e+', '×10^').replace('e', '×10^');
  }
  return value.toLocaleString(undefined, { maximumFractionDigits });
}

/**
 * 數值指紋正規化：1000／1000.0／1e3／+1000／01000／1,000 都是同一個數，
 * 指紋必須相同，否則改寫法重送就能繞過同答案連送防護、刷提示層級。
 * 格式錯誤原樣保留（與正確寫法不同指紋，學生改對格式可再送）；
 * 空白回空字串。toPrecision(12) 吸收等值單位換算的浮點誤差
 * （如 0.5 t 與 500 kg 換算到基準單位後指紋一致）。
 */
export function canonicalNumericString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const normalized = normalizeNumericInput(raw);
  if (normalized === '') return '';
  if (classifyNumericInput(raw) !== 'valid') return normalized;
  const value = Number(normalized);
  if (value === 0) return '0';
  return Number(value.toPrecision(12)).toString();
}

/** 已是正規化數值字串的量再正規化（等值單位換算後用）。 */
export function canonicalNumberValue(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  return Number(value.toPrecision(12)).toString();
}
