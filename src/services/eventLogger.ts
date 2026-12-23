// 研究資料回收（小後端）— 預設關閉，測試階段不收集任何數據。
// 後端：Cloudflare Worker `carbon-quest-events` + D1 資料庫。
// 正式實驗時把 EVENT_COLLECTION_ENABLED 改為 true，並同步開啟後端
// 環境變數 COLLECT_ENABLED；兩邊都開才會真的送出。
// 只用匿名 session 代碼，不收集姓名、學號、IP 或位置。
//
// 送出方式：每筆事件即時送出（不再等累積 20 筆）；
// 送出失敗保留在待送佇列（localStorage）並自動重試，
// 離開頁面前以 sendBeacon 補送，避免中途離開遺失資料。

export const EVENT_COLLECTION_ENABLED = false;

const EVENT_ENDPOINT =
  "https://carbon-quest-events.1011139867aa.workers.dev/events";
const SESSION_KEY = 'carbon-quest-session-code';
const PENDING_KEY = 'carbon-quest-pending-events';

export interface LearningEvent {
  type: string;
  at: string;
  [key: string]: unknown;
}

function newSessionCode(): string {
  return 'S-' + Math.random().toString(36).slice(2, 10).toUpperCase();
}

/** 匿名 session 代碼（不用學號）：存在 localStorage。 */
export function getSessionCode(): string {
  try {
    let code = localStorage.getItem(SESSION_KEY);
    if (!code) {
      code = newSessionCode();
      localStorage.setItem(SESSION_KEY, code);
    }
    return code;
  } catch {
    return 'S-UNKNOWN';
  }
}

/**
 * 換一位學生／重新開始：產生新代碼，避免共用電腦把不同學生記成同一人。
 * 設定頁「換一位學生」按鈕會同時清除學習進度。
 */
export function rotateSessionCode(): string {
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  flushing = false;
  retryDelayMs = 5000;
  const code = newSessionCode();
  try {
    localStorage.setItem(SESSION_KEY, code);
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // 忽略寫入失敗
  }
  pending.length = 0;
  return code;
}

const pending: LearningEvent[] = loadPending();
let flushing = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelayMs = 5000;

function loadPending(): LearningEvent[] {
  if (!EVENT_COLLECTION_ENABLED) {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
    return [];
  }
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const parsed = raw ? (JSON.parse(raw) as LearningEvent[]) : [];
    return Array.isArray(parsed) ? parsed.slice(-500) : [];
  } catch {
    return [];
  }
}

function persistPending(): void {
  try {
    if (pending.length === 0) localStorage.removeItem(PENDING_KEY);
    else localStorage.setItem(PENDING_KEY, JSON.stringify(pending.slice(-500)));
  } catch {
    // 忽略寫入失敗
  }
}

export function logEvent(type: string, detail: Record<string, unknown> = {}): void {
  if (!EVENT_COLLECTION_ENABLED) return;
  pending.push({ type, at: new Date().toISOString(), ...detail });
  persistPending();
  void flushEvents();
}

/** 即時送出待送佇列；失敗保留並排程重試（5s → 15s → 60s 上限）。 */
export async function flushEvents(): Promise<boolean> {
  if (!EVENT_COLLECTION_ENABLED || pending.length === 0 || flushing) return false;
  flushing = true;
  const batch = pending.slice(0, 500);
  try {
    const res = await fetch(EVENT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionCode: getSessionCode(), events: batch }),
      keepalive: true,
    });
    if (!res.ok) throw new Error(`events ${res.status}`);
    pending.splice(0, batch.length);
    persistPending();
    retryDelayMs = 5000;
    return true;
  } catch {
    scheduleRetry();
    return false;
  } finally {
    flushing = false;
    if (pending.length > 0 && retryTimer === null) void flushEvents();
  }
}

function scheduleRetry(): void {
  if (retryTimer !== null) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flushEvents();
  }, retryDelayMs);
  retryDelayMs = Math.min(retryDelayMs * 3, 60000);
}

// 離開頁面前補送（sendBeacon 不等回應，適合關閉分頁時）。
if (EVENT_COLLECTION_ENABLED && typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (pending.length === 0) return;
    try {
      const body = JSON.stringify({ sessionCode: getSessionCode(), events: pending.slice(0, 500) });
      if (navigator.sendBeacon(EVENT_ENDPOINT, new Blob([body], { type: 'application/json' }))) {
        pending.length = 0;
        persistPending();
      }
    } catch {
      // 補送失敗就留在待送佇列，下次開啟再送
    }
  });
  // 開啟時先送上次未送出的
  if (pending.length > 0) void flushEvents();
}
