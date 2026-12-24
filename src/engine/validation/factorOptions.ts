import type { EmissionSourceDefinition } from '../../types';

/**
 * 係數下拉選項順序：依題目 id 做確定性洗牌，正確係數不永遠排第一位
 * （避免學生不用判斷、選第一個就對），同一題每次開啟順序一致。
 */
export function factorOptionsForSource(source: EmissionSourceDefinition): string[] {
  let h = 2166136261;
  for (const ch of source.id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const ids = [...source.allowedFactorIds];
  const rot = ids.length ? (h >>> 0) % ids.length : 0;
  return [...ids.slice(rot), ...ids.slice(0, rot)];
}
