/**
 * 單分頁作答鎖（沈董定案解法，2026-12-24）：
 * 同一個瀏覽器只能開一個作答分頁。作答分頁由程式自動每 2 秒發心跳
 * （學生思考、放著不動、切去別的程式都不影響，不會誤判）；
 * 分頁真的關掉心跳才停，超過 7 秒沒心跳視為已釋放，
 * 第二個分頁自動接手進入，不會被已關閉的分頁一直擋著。
 * 支援 Web Locks 的瀏覽器另加瀏覽器層鎖：分頁在背景被節流心跳時
 * 也不會被誤判釋放，關閉分頁瀏覽器自動釋放。
 */

export const TAB_LOCK_STORAGE_KEY = 'carbon-quest-tab-lock';
export const TAB_LOCK_NAME = 'carbon-quest-single-tab';
export const TAB_HEARTBEAT_MS = 2000;
export const TAB_LOCK_STALE_MS = 7000;
export const TAB_LOCK_POLL_MS = 1000;

export interface TabLockRecord {
  tabId: string;
  heartbeatAt: number;
}

export function parseTabLockRecord(raw: string | null): TabLockRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TabLockRecord>;
    if (typeof parsed.tabId !== 'string' || !parsed.tabId) return null;
    if (typeof parsed.heartbeatAt !== 'number' || !Number.isFinite(parsed.heartbeatAt)) return null;
    return { tabId: parsed.tabId.slice(0, 64), heartbeatAt: parsed.heartbeatAt };
  } catch {
    return null;
  }
}

/** 心跳是否已超時（分頁已關閉或當掉）。時間異常（未來太久）也視為失效。 */
export function isTabLockStale(record: TabLockRecord | null, now: number): boolean {
  if (!record) return true;
  const age = now - record.heartbeatAt;
  return age > TAB_LOCK_STALE_MS || age < -TAB_LOCK_STALE_MS;
}

/** 本分頁能否取得作答鎖：沒人持有、自己持有、或持有者心跳已超時。 */
export function canAcquireTabLock(
  record: TabLockRecord | null,
  myTabId: string,
  now: number,
): boolean {
  if (!record) return true;
  if (record.tabId === myTabId) return true;
  return isTabLockStale(record, now);
}

/** 持有者心跳時是否已被別的分頁接手（被接手就停下變被擋，不搶回）。 */
export function hasLostTabLock(
  record: TabLockRecord | null,
  myTabId: string,
  now: number,
): boolean {
  if (!record) return false;
  return record.tabId !== myTabId && !isTabLockStale(record, now);
}

export function makeTabLockRecord(tabId: string, now: number): string {
  return JSON.stringify({ tabId, heartbeatAt: now } satisfies TabLockRecord);
}
