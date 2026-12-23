/**
 * AI 助教每日次數上限（Shen 決定：每人每天 10 次，超過給固定提示）。
 *
 * 前端以匿名 sessionCode 計數（localStorage 存日期＋代碼＋次數）；
 * 「換一位學生」產生新 sessionCode 後自動重新計數（代碼不符即歸零）。
 * 後端 Worker 同樣以 sessionCode 做每日 10 次上限防繞過，
 * 超限回 error: 'ai_daily_limit_exceeded'，前端轉固定提示。
 * 同一 session 同一題目另有每日 3 次上限（伺服器計，防重按同一題套話），
 * 超限回 error: 'ai_source_daily_limit_exceeded'，前端轉固定提示，
 * 不影響其他題目（仍受每日 10 次總上限）。
 * 班級共用 IP：30 人 × 10 次 = 300 次，後端每 IP 每日 450 次、
 * 全站每日 450 次留餘裕；成功才扣次、重試以冪等鍵去重不重複扣，
 * 整班同時按由伺服器排隊配合 Google 每分鐘 15 次。
 */

export const AI_DAILY_LIMIT = 10;
export const AI_DAILY_LIMIT_ERROR = 'ai_daily_limit_exceeded';
export const AI_SOURCE_DAILY_LIMIT = 3;
export const AI_SOURCE_LIMIT_ERROR = 'ai_source_daily_limit_exceeded';
export const AI_QUOTA_STORAGE_KEY = 'carbon-quest-ai-daily-usage';

export interface AiDailyUsage {
  /** 台灣日期 YYYY-MM-DD（與後端 Worker 計日一致） */
  date: string;
  sessionCode: string;
  count: number;
}

export interface QuotaStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function todayKey(now = new Date()): string {
  // 與後端 Worker 一致以台灣日期計日：學生裝置時區非台灣時，
  // 前端放行/歸零時點才不會與後端每日上限錯開。
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function defaultStorage(): QuotaStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** 讀今日用量；日期或 sessionCode 不符（換日／換一位學生）視為 0。 */
export function getAiDailyUsage(
  sessionCode: string,
  storage: QuotaStorage | null = defaultStorage(),
  now = new Date(),
): AiDailyUsage {
  const fresh: AiDailyUsage = { date: todayKey(now), sessionCode, count: 0 };
  if (!storage) return fresh;
  try {
    const raw = storage.getItem(AI_QUOTA_STORAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<AiDailyUsage>;
    if (parsed.date !== fresh.date || parsed.sessionCode !== sessionCode) return fresh;
    const count = Number(parsed.count);
    return { ...fresh, count: Number.isFinite(count) && count > 0 ? Math.floor(count) : 0 };
  } catch {
    return fresh;
  }
}

export function setAiDailyUsage(
  usage: AiDailyUsage,
  storage: QuotaStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(AI_QUOTA_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // 忽略寫入失敗（後端上限仍防繞過）
  }
}

/** AI 成功回應後記一次（或以後端回傳的 used 同步，避免前後端不一致）。 */
export function recordAiUse(
  sessionCode: string,
  serverUsed?: number,
  storage: QuotaStorage | null = defaultStorage(),
  now = new Date(),
): AiDailyUsage {
  const current = getAiDailyUsage(sessionCode, storage, now);
  const count =
    typeof serverUsed === 'number' && Number.isFinite(serverUsed)
      ? Math.max(current.count, Math.floor(serverUsed))
      : current.count + 1;
  const next = { ...current, count };
  setAiDailyUsage(next, storage);
  return next;
}

export function isAiQuotaExhausted(usage: AiDailyUsage): boolean {
  return usage.count >= AI_DAILY_LIMIT;
}
