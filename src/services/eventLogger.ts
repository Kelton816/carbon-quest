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

/** 後端接受的 sessionCode 格式（與 Worker SESSION_CODE_PATTERN 一致）。 */
export const SESSION_CODE_PATTERN = /^S-(UNKNOWN|[A-Z0-9]{4,12})$/;

export function isValidSessionCode(code: unknown): code is string {
  return typeof code === 'string' && SESSION_CODE_PATTERN.test(code);
}

function newSessionCode(): string {
  // 保證 8 碼：Math.random().toString(36) 尾數為 0 時長度會縮短，補齊再截。
  let suffix = '';
  while (suffix.length < 8) suffix += Math.random().toString(36).slice(2).toUpperCase();
  return 'S-' + suffix.slice(0, 8);
}

/** 匿名 session 代碼（不用學號）：存在 localStorage。
 * 存檔損壞/格式不符（舊版、竄改）時重新產生，否則後端每次都拒絕、AI 永遠失敗。 */
export function getSessionCode(): string {
  try {
    const code = localStorage.getItem(SESSION_KEY);
    if (isValidSessionCode(code)) return code;
    const fresh = newSessionCode();
    localStorage.setItem(SESSION_KEY, fresh);
    // 寫後讀回驗證：寫不進去（隱私模式/容量滿）就回 S-UNKNOWN，
    // 不回一個沒存下來的假代碼（每次呼叫還會換一個，計數全亂）。
    return localStorage.getItem(SESSION_KEY) === fresh ? fresh : 'S-UNKNOWN';
  } catch {
    return 'S-UNKNOWN';
  }
}

export interface RotateSessionResult {
  /** 實際生效的代碼（寫入失敗時是舊代碼或 S-UNKNOWN，不是沒存下的新碼） */
  code: string;
  /** 新代碼是否真的寫入並讀回驗證成功 */
  persisted: boolean;
}

/**
 * 換一位學生／重新開始：產生新代碼，避免共用電腦把不同學生記成同一人。
 * 設定頁「換一位學生」按鈕會同時清除學習進度。
 */
export function rotateSessionCode(): RotateSessionResult {
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  // 世代 +1：進行中的舊學生 flush 回來時認得自己已過期，
  // 不會把新學生剛排入的事件一起刪掉或排舊重試。
  queueGeneration += 1;
  flushing = false;
  retryDelayMs = 5000;
  const code = newSessionCode();
  pending.length = 0;
  try {
    localStorage.removeItem(PENDING_KEY);
    localStorage.setItem(SESSION_KEY, code);
    // 寫後讀回驗證：失敗明示 persisted=false 並回實際舊代碼，
    // 畫面不可顯示沒存下來的新代碼騙老師以為已換人。
    if (localStorage.getItem(SESSION_KEY) === code &&
        localStorage.getItem(PENDING_KEY) === null) {
      return { code, persisted: true };
    }
  } catch { /* 落到失敗回報 */ }
  let actual = 'S-UNKNOWN';
  try {
    const stored = localStorage.getItem(SESSION_KEY);
    if (isValidSessionCode(stored)) actual = stored;
  } catch { /* 讀不到就 S-UNKNOWN */ }
  return { code: actual, persisted: false };
}

/**
 * 雙分頁換學生：另一分頁已輪換 session 代碼時，本分頁跟著清掉舊學生
 * 待送事件與重試（不產生新代碼、不寫 localStorage）。不清的話本分頁
 * 記憶體裡的舊事件之後 flush 會用新代碼送出，舊學生事件串到新學生名下。
 */
export function adoptExternalSessionRotation(): void {
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  queueGeneration += 1;
  flushing = false;
  retryDelayMs = 5000;
  pending.length = 0;
  try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
}

/** 待送佇列上限（舊 500 太低，整班離線累積會靜默丟最舊事件）與單批送出筆數。 */
export const MAX_PENDING_EVENTS = 2000;
export const EVENT_BATCH_SIZE = 500;
/** flush 單次送出逾時：網路卡住時中止並排重試，不讓 flushing 永遠卡死、佇列再也送不出去。 */
export const EVENT_FLUSH_TIMEOUT_MS = 15000;
/** session 代碼的 localStorage key（雙分頁同步監聽用）。 */
export const SESSION_STORAGE_KEY = SESSION_KEY;

const pending: LearningEvent[] = loadPending();
let queueGeneration = 0;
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
    return Array.isArray(parsed) ? parsed.slice(-MAX_PENDING_EVENTS) : [];
  } catch {
    return [];
  }
}

function persistPending(): void {
  try {
    if (pending.length === 0) { localStorage.removeItem(PENDING_KEY); return; }
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending.slice(-MAX_PENDING_EVENTS)));
  } catch {
    // 容量滿：退而只存最近一批，至少不整批遺失（記憶體佇列仍完整、會繼續送）。
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(pending.slice(-EVENT_BATCH_SIZE)));
    } catch { /* 連一批都存不下就靠記憶體佇列即時送出 */ }
  }
}

export function logEvent(type: string, detail: Record<string, unknown> = {}): void {
  if (!EVENT_COLLECTION_ENABLED) return;
  pending.push({ type, at: new Date().toISOString(), ...detail });
  if (pending.length > MAX_PENDING_EVENTS) {
    pending.splice(0, pending.length - MAX_PENDING_EVENTS);
  }
  persistPending();
  void flushEvents();
}

/** 即時送出待送佇列；失敗保留並排程重試（5s → 15s → 60s 上限）。 */
export async function flushEvents(): Promise<boolean> {
  if (!EVENT_COLLECTION_ENABLED || pending.length === 0 || flushing) return false;
  flushing = true;
  const generation = queueGeneration;
  const batch = pending.slice(0, EVENT_BATCH_SIZE);
  const batchSessionCode = getSessionCode();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EVENT_FLUSH_TIMEOUT_MS);
  try {
    const res = await fetch(EVENT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionCode: batchSessionCode, events: batch }),
      keepalive: true,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`events ${res.status}`);
    if (generation !== queueGeneration) return true; // 已換學生：新佇列不歸這批管
    // 對帳刪除：只移除本批送出的事件物件，flush 期間新排入的事件保留。
    const sent = new Set(batch);
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      if (sent.has(pending[i])) pending.splice(i, 1);
    }
    persistPending();
    retryDelayMs = 5000;
    return true;
  } catch {
    // 逾時中止與連線失敗同路徑：事件保留、排退避重試。
    if (generation === queueGeneration) scheduleRetry();
    return false;
  } finally {
    clearTimeout(timer);
    if (generation === queueGeneration) {
      flushing = false;
      if (pending.length > 0 && retryTimer === null) void flushEvents();
    }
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
      const batch = pending.slice(0, EVENT_BATCH_SIZE);
      const body = JSON.stringify({ sessionCode: getSessionCode(), events: batch });
      // 只移除本批送出的事件：超過一批的其餘事件留在佇列下次送，
      // 不可整批清空（舊寫法 >500 筆時未送的也一起被刪）。
      // sendBeacon 回 false（瀏覽器拒收）就全部保留，下次開啟再送。
      if (navigator.sendBeacon(EVENT_ENDPOINT, new Blob([body], { type: 'application/json' }))) {
        const sent = new Set(batch);
        for (let i = pending.length - 1; i >= 0; i -= 1) {
          if (sent.has(pending[i])) pending.splice(i, 1);
        }
        persistPending();
      }
    } catch {
      // 補送失敗就留在待送佇列，下次開啟再送
    }
  });
  // 開啟時先送上次未送出的
  if (pending.length > 0) void flushEvents();
}
