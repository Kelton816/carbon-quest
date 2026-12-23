/**
 * 學生數字輸入正規化（單一定義，表單存入/必填檢查/判分/計算共用）。
 * - 千分位逗號貼上（180,000／180，000）：去掉逗號與空白。
 * - 全形數字與符號（１８００００、１．５、＋５、－３、１ｅ５）：
 *   中文輸入法常打出全形，轉半形再判分，不可誤判「未填寫」。
 */
export function normalizeNumericInput(value: string): string {
  return value
    .replace(/[\uFF10-\uFF19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/\uFF0E/g, '.')
    .replace(/\uFF0B/g, '+')
    .replace(/[\uFF0D\u2212]/g, '-')
    .replace(/[\uFF45\uFF25]/g, 'e')
    .replace(/[,，\s]/g, '');
}

/** 嚴格十進位格式：只接受一般寫法（123、1.5、.5、1e5、正負號）。
 * Number() 會把 0x10 當 16、0b10 當 2、Infinity 當無限大——
 * 學生打錯格式不可被當成正確數字判分，一律視為格式錯誤。 */
const STRICT_DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;

export type NumericInputKind = 'blank' | 'invalid' | 'valid';

/** 區分空白與格式錯誤：空白說「尚未填寫」、打錯說「格式不正確」，不混為一談。 */
export function classifyNumericInput(raw: unknown): NumericInputKind {
  if (typeof raw !== 'string') return 'blank';
  const normalized = normalizeNumericInput(raw);
  if (normalized === '') return 'blank';
  return STRICT_DECIMAL.test(normalized) && Number.isFinite(Number(normalized)) ? 'valid' : 'invalid';
}

/** 解析學生數字欄位：先正規化（全形/逗號），空白或格式錯誤回 NaN。 */
export function parseNumericInput(raw: unknown): number {
  if (classifyNumericInput(raw) !== 'valid') return NaN;
  return Number(normalizeNumericInput(raw as string));
}
