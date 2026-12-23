import type { EmissionSourceDefinition } from '../../types';

/**
 * 係數下拉選項順序：依題目 id 做確定性洗牌，正確係數不永遠排第一位
 * （避免學生不用判斷、選第一個就對），同一題每次開啟順序一致。
 */
export function factorOptionsForSource(source: EmissionSourceDefinition): string[] {
  const hash = (factorId: string) =>
    [...(source.id + factorId)].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 997, 7);
  return [...source.allowedFactorIds].sort((a, b) => hash(a) - hash(b));
}
