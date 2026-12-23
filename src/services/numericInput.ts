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

/** 解析學生數字欄位：先正規化（全形/逗號），空或非數字回 NaN。 */
export function parseNumericInput(raw: unknown): number {
  if (typeof raw !== 'string') return NaN;
  const normalized = normalizeNumericInput(raw);
  return normalized === '' ? NaN : Number(normalized);
}
