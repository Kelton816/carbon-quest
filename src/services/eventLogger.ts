// 研究資料回收（小後端）— 預設關閉，測試階段不收集任何數據。
// 後端：Cloudflare Worker `carbon-quest-events` + D1 資料庫。
// 正式實驗時把 EVENT_COLLECTION_ENABLED 改為 true，並同步開啟後端
// 環境變數 COLLECT_ENABLED；兩邊都開才會真的送出。
// 只用匿名 session 代碼，不收集姓名、學號、IP 或位置。
//
// 送出方式：每筆事件即時送出（不再等累積 20 筆）；
// 送出失敗保留在待送佇列（localStorage）並自動重試，
// 離開頁面前以 sendBeacon 補送，避免中途離開遺失資料。
// 每筆事件建立時即綁定當下的 sessionCode，flush/beacon 依事件
// 自己的代碼分組送出（不用目前代碼）：換學生後舊事件仍記在
// 舊學生名下、不串人，也不用為了換人把待送事件丟掉。

import {
  sectionTestDraftKey,
  sectionTestStorageKey,
  sectionTestViewKeyPrefix,
  type SectionTestSection,
} from '../data/tests/sectionTests';
import { AI_QUOTA_STORAGE_KEY } from './aiQuota';

export const EVENT_COLLECTION_ENABLED = false;

/** 教材版本：每筆研究事件都帶，分析時可分辨教材改版前後資料。
 * 改教材內容/題目/判分時必須同步更新此版本（與 HANDOFF 記錄一致）。 */
export const MATERIAL_VERSION = '2026-12-25-antigravity-fix';

const EVENT_ENDPOINT =
  "https://carbon-quest-events.1011139867aa.workers.dev/events";
const SESSION_KEY = 'carbon-quest-session-code';
const PENDING_KEY = 'carbon-quest-pending-events';

export interface LearningEvent {
  type: string;
  at: string;
  /** 建立當下綁定的匿名代碼：flush 依此分組，不用送出當下的代碼。 */
  sessionCode?: string;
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
  retryDelayMs = 5000;
  const code = newSessionCode();
  // 待送事件不清除：每筆已綁建立當下的舊代碼，之後 flush 依
  // 事件代碼分組送出，舊學生事件不會串到新學生名下，也不遺失。
  try {
    localStorage.setItem(SESSION_KEY, code);
    // 寫後讀回驗證：失敗明示 persisted=false 並回實際舊代碼，
    // 畫面不可顯示沒存下來的新代碼騙老師以為已換人。
    if (localStorage.getItem(SESSION_KEY) === code) {
      if (pending.length > 0) void flushEvents();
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
 * 設定頁換學生後的通知文案（單一定義）：代碼寫入失敗時警告與完成
 * 通知不可互相矛盾——不可一邊說「仍是舊代碼」、一邊說「已換一位
 * 學生、新匿名代碼已產生」。失敗時只說進度已清除、換人未完成。
 */
export function newStudentOutcome(rotated: RotateSessionResult): {
  warning: string;
  notice: string;
} {
  if (rotated.persisted) {
    return {
      warning: '',
      notice: '已換一位學生：進度已清除、新匿名代碼已產生。可以開始盤查，或回首頁選擇場景。',
    };
  }
  return {
    warning: `新匿名代碼寫入失敗（瀏覽器儲存不可用），目前仍是舊代碼 ${rotated.code}。請勿在此瀏覽器換人共用，或先清除瀏覽器儲存空間後再試。`,
    notice: `進度已清除，但新匿名代碼未寫入成功，仍是舊代碼 ${rotated.code}：換人尚未完成，請勿讓下一位學生在此瀏覽器作答。清除瀏覽器儲存空間後再按一次「換一位學生」。`,
  };
}

/**
 * 雙分頁換學生：另一分頁已輪換 session 代碼時，本分頁不產生新代碼、
 * 不寫 localStorage。記憶體待送事件保留：每筆已綁建立當下的舊代碼，
 * flush 依事件代碼分組送出，舊學生事件不串到新學生名下、不遺失；
 * 進度/AI 等畫面狀態由 GameContext 立即清除（不只 AI）。
 */
export function adoptExternalSessionRotation(): void {
  if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
  retryDelayMs = 5000;
  // 不刪 PENDING_KEY：儲存裡的待送事件各自綁著代碼（可能是新學生
  // 剛排入的），刪掉會遺失研究資料；本分頁之後 persistPending
  // 以記憶體佇列覆寫時，事件代碼仍逐筆保留、分組送出。
  if (pending.length > 0) void flushEvents();
}

/** 事件綁定的代碼：格式不合格/舊版無代碼一律 S-UNKNOWN，不冒用目前代碼。 */
export function boundSessionCode(event: LearningEvent): string {
  return isValidSessionCode(event.sessionCode) ? event.sessionCode : 'S-UNKNOWN';
}

/** 待送佇列上限（舊 500 太低，整班離線累積會靜默丟最舊事件）與單批送出筆數。 */
export const MAX_PENDING_EVENTS = 2000;
export const EVENT_BATCH_SIZE = 500;
/** flush 單次送出逾時：網路卡住時中止並排重試，不讓 flushing 永遠卡死、佇列再也送不出去。 */
export const EVENT_FLUSH_TIMEOUT_MS = 15000;
/** session 代碼的 localStorage key（雙分頁同步監聽用）。 */
export const SESSION_STORAGE_KEY = SESSION_KEY;
/** sendBeacon/keepalive 單次 body 上限約 64KB：超過瀏覽器直接拒收。 */
export const EVENT_BEACON_LIMIT_BYTES = 60000;
/** flush 單批 body 上限（後端 /events 上限 8MB，留餘裕分批）。 */
export const EVENT_FLUSH_BODY_LIMIT_BYTES = 7 * 1024 * 1024;

/**
 * 依筆數與 body 大小選一批事件：離線累積大批次若整批送出，
 * keepalive/beacon 超過 64KB 被瀏覽器拒收、或超過後端上限回 413，
 * 重試永遠失敗、佇列卡死。改分批送到送完為止。
 * 第一筆本身就超限時仍回傳該筆（由呼叫端失敗保留，不無限空轉）。
 */
export function selectEventBatch(
  events: LearningEvent[],
  maxCount: number,
  maxBodyBytes: number,
  sessionCode: string,
): LearningEvent[] {
  const encoder = new TextEncoder();
  let bytes = encoder.encode(JSON.stringify({ sessionCode, events: [] })).length;
  const batch: LearningEvent[] = [];
  for (const event of events) {
    if (batch.length >= maxCount) break;
    // 依事件綁定的代碼分組：只選同代碼事件（舊版無代碼事件
    // 視為未歸屬、跟著本批送，後端以 batch 代碼記錄）。
    if (event.sessionCode !== undefined && boundSessionCode(event) !== sessionCode) continue;
    const size = encoder.encode(JSON.stringify(event) ?? 'null').length + 1;
    if (batch.length > 0 && bytes + size > maxBodyBytes) break;
    batch.push(event);
    bytes += size;
  }
  return batch;
}

const pending: LearningEvent[] = loadPending();
/** 本分頁已確認送達的 eventId：雙分頁合併佇列時不把已送達事件撈回來。 */
const deliveredEventIds = new Set<string>();
const DEAD_LETTER_KEY = 'carbon-quest-dead-letter-events';

/** 雙分頁待送佇列合併：把 localStorage 裡另一分頁排入的事件併入
 * 記憶體佇列（以 eventId 去重），避免 persistPending 整包覆寫
 * 把另一分頁的待送事件洗掉。已確認送達者不撈回。 */
export function mergePendingFromStorage(): number {
  if (!EVENT_COLLECTION_ENABLED) return 0;
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as LearningEvent[];
    if (!Array.isArray(parsed)) return 0;
    const known = new Set(pending.map((e) => String(e.eventId ?? '')));
    let added = 0;
    for (const e of parsed) {
      if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
      const id = typeof e.eventId === 'string' ? e.eventId : '';
      if (id && (known.has(id) || deliveredEventIds.has(id))) continue;
      if (!id && pending.some((p) => JSON.stringify(p) === JSON.stringify(e))) continue;
      pending.push({ ...e, sessionCode: boundSessionCode(e) });
      if (id) known.add(id);
      added += 1;
    }
    if (pending.length > MAX_PENDING_EVENTS) pending.splice(0, pending.length - MAX_PENDING_EVENTS);
    return added;
  } catch { return 0; }
}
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
    if (!Array.isArray(parsed)) return [];
    // 損壞/超大單筆事件會卡住整個佇列（後端 413 永遠重試）：載入時剔除
    // 非物件與序列化超過單批上限的毒丸事件，其餘照常送。
    return parsed
      .filter((e) => e && typeof e === 'object' && !Array.isArray(e) &&
        JSON.stringify(e).length <= EVENT_FLUSH_BODY_LIMIT_BYTES)
      .slice(-MAX_PENDING_EVENTS)
      // pending 載入保留每筆綁定的代碼；無代碼/格式不合格的舊事件
      // 歸 S-UNKNOWN，不冒用目前學生的代碼（不串人）。
      .map((e) => ({ ...e, sessionCode: boundSessionCode(e) }));
  } catch {
    return [];
  }
}

function persistPending(): void {
  // 寫入前先合併另一分頁的待送事件，避免整包覆寫洗掉對方佇列。
  mergePendingFromStorage();
  if (pending.length === 0) {
    try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
    return;
  }
  // 容量滿時逐步縮小保存量（1000→100→10→1），不要一批存不下就整批放棄；
  // 記憶體佇列仍完整、會繼續即時送出。
  for (const keep of [MAX_PENDING_EVENTS, EVENT_BATCH_SIZE, 10, 1]) {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(pending.slice(-keep)));
      return;
    } catch { /* 繼續縮小 */ }
  }
}

export function logEvent(type: string, detail: Record<string, unknown> = {}): void {
  if (!EVENT_COLLECTION_ENABLED) return;
  // 每筆事件帶唯一 eventId：送出逾時重試時後端以此去重，不重複寫研究資料。
  const eventId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  // 建立當下綁定代碼，且 detail 不可覆寫：之後換學生 flush 時
  // 仍依此代碼分組送出，不用送出當下的目前代碼。
  pending.push({ type, at: new Date().toISOString(), eventId, materialVersion: MATERIAL_VERSION, ...detail, sessionCode: isValidSessionCode(detail.sessionCode) ? detail.sessionCode : getSessionCode() });
  if (pending.length > MAX_PENDING_EVENTS) {
    pending.splice(0, pending.length - MAX_PENDING_EVENTS);
  }
  persistPending();
  void flushEvents();
}

/** session_start 事件：每位學生（session 代碼）每教材版本只記一次
 * （localStorage 標記跨分頁共用，重新整理/開新分頁不重複；換學生新代碼再記）。
 * 收集關閉時 logEvent 本身不送，此函式同樣無副作用。 */
const sessionStartLogged = new Set<string>();
export function logSessionStart(detail: Record<string, unknown> = {}): void {
  if (!EVENT_COLLECTION_ENABLED) return;
  const code = getSessionCode();
  // 每位學生（代碼）每教材版本只記一次：標記存 localStorage 跨分頁共用，
  // 開第二個分頁/重新整理都不重複；換學生新代碼才再記。
  const key = `carbon-quest-session-start-${MATERIAL_VERSION}-${code}`;
  if (sessionStartLogged.has(key)) return;
  try {
    if (localStorage.getItem(key)) { sessionStartLogged.add(key); return; }
    localStorage.setItem(key, '1');
    if (localStorage.getItem(key) !== '1') return;
  } catch { /* localStorage 不可用：本分頁記憶體標記仍擋重複 */ }
  sessionStartLogged.add(key);
  logEvent('session_start', detail);
}

/** 清理用的最小 storage 介面（verify 可注入假 storage 真行為測）。 */
export interface CleanupStorage {
  length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

function defaultCleanupStorage(): CleanupStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function cleanupStorageKeys(storage: CleanupStorage): string[] {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key) keys.push(key);
  }
  return keys;
}

/**
 * 重置場景：清該段段測未送出草稿與曝光標記，保留首次成績 record
 * （重做場景後段測重新曝光計時，但首次成績不可被重置抹除）。
 * 回傳實際刪除的 key。
 */
export function clearSectionTestDraftAndView(
  section: SectionTestSection,
  sessionCode: string,
  storage: CleanupStorage | null = defaultCleanupStorage(),
): string[] {
  if (!storage || !sessionCode) return [];
  const removed: string[] = [];
  try {
    const draft = sectionTestDraftKey(section, sessionCode);
    if (storage.getItem(draft) !== null) {
      storage.removeItem(draft);
      removed.push(draft);
    }
    const viewPrefix = sectionTestViewKeyPrefix(section, sessionCode);
    for (const key of cleanupStorageKeys(storage)) {
      if (key.startsWith(viewPrefix)) {
        storage.removeItem(key);
        removed.push(key);
      }
    }
  } catch { /* 儲存不可用：草稿/曝光標記清不掉不擋重置流程 */ }
  return removed;
}

/**
 * 換一位學生：清舊代碼的段測紀錄/草稿/曝光標記（三段全清）、
 * AI 每日 quota（值屬於舊代碼才清，新學生已寫入的不動）與
 * session_start 標記（任一教材版本）。舊代碼資料不留給下一位，
 * 也不在共用電腦累積。呼叫端須確認代碼真的已換（old !== new），
 * 輪換失敗仍是同一代碼時不可呼叫，否則會清掉本人首次成績。
 * 回傳實際刪除的 key。
 */
export function clearStudentStorageKeys(
  oldCode: string,
  storage: CleanupStorage | null = defaultCleanupStorage(),
): string[] {
  if (!oldCode) return [];
  for (const key of [...sessionStartLogged]) {
    if (key.endsWith(`-${oldCode}`)) sessionStartLogged.delete(key);
  }
  if (!storage) return [];
  const removed: string[] = [];
  try {
    const exact = new Set<string>();
    for (const section of ['theory', 'factory', 'school'] as SectionTestSection[]) {
      exact.add(sectionTestStorageKey(section, oldCode));
      exact.add(sectionTestDraftKey(section, oldCode));
    }
    const viewPrefixes = (['theory', 'factory', 'school'] as SectionTestSection[])
      .map((section) => sectionTestViewKeyPrefix(section, oldCode));
    for (const key of cleanupStorageKeys(storage)) {
      const isSessionStart = key.startsWith('carbon-quest-session-start-') &&
        key.endsWith(`-${oldCode}`);
      if (exact.has(key) || isSessionStart ||
          viewPrefixes.some((prefix) => key.startsWith(prefix))) {
        storage.removeItem(key);
        removed.push(key);
      }
    }
    const quotaRaw = storage.getItem(AI_QUOTA_STORAGE_KEY);
    if (quotaRaw !== null) {
      let belongsToOld = false;
      try {
        belongsToOld = (JSON.parse(quotaRaw) as { sessionCode?: unknown })
          .sessionCode === oldCode;
      } catch {
        belongsToOld = quotaRaw.includes(oldCode);
      }
      if (belongsToOld) {
        storage.removeItem(AI_QUOTA_STORAGE_KEY);
        removed.push(AI_QUOTA_STORAGE_KEY);
      }
    }
  } catch { /* 儲存不可用：清不掉不擋換人流程（進度狀態仍全清） */ }
  return removed;
}

/** 即時送出待送佇列；失敗保留並排程重試（5s → 15s → 60s 上限）。 */
export async function flushEvents(): Promise<boolean> {
  if (!EVENT_COLLECTION_ENABLED || flushing) return false;
  mergePendingFromStorage();
  if (pending.length === 0) return false;
  flushing = true;
  // 記憶體佇列中的超大毒丸事件直接剔除，避免卡住後面所有事件。
  for (let i = pending.length - 1; i >= 0; i -= 1) {
    if (JSON.stringify(pending[i]).length > EVENT_FLUSH_BODY_LIMIT_BYTES) pending.splice(i, 1);
  }
  if (pending.length === 0) { flushing = false; persistPending(); return false; }
  // 依事件綁定的代碼分組：以佇列第一筆的代碼為本批代碼，
  // 不用目前代碼；送完本批後 finally 會接著送下一組。
  const batchSessionCode = boundSessionCode(pending[0]);
  const batch = selectEventBatch(pending, EVENT_BATCH_SIZE, EVENT_FLUSH_BODY_LIMIT_BYTES, batchSessionCode);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EVENT_FLUSH_TIMEOUT_MS);
  try {
    const body = JSON.stringify({ sessionCode: batchSessionCode, events: batch });
    const res = await fetch(EVENT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      // keepalive body 超過約 64KB 瀏覽器會拒收，大批次改一般 fetch。
      keepalive: new TextEncoder().encode(body).length <= EVENT_BEACON_LIMIT_BYTES,
      signal: controller.signal,
    });
    if (!res.ok && res.status !== 400) throw new Error(`events ${res.status}`);
    // 讀後端 skipped：不合格被跳過的事件不可跟著整批刪除。
    // 後端回 skippedEventIds 指出哪些不合格：合格者（含去重已入庫者）
    // 才刪除；不合格者保留重試，連續被跳過 5 次移入 dead-letter
    // 隔離保存（不刪除、不再無限重送），供日後人工回收。
    const data = (await res.json().catch(() => null)) as
      { skipped?: number; skippedEventIds?: string[] } | null;
    if (!res.ok && !Array.isArray(data?.skippedEventIds)) throw new Error(`events ${res.status}`);
    const skippedIds = new Set(Array.isArray(data?.skippedEventIds) ? data.skippedEventIds : []);
    const sent = new Set(batch);
    let retainedSkipped = false;
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      if (!sent.has(pending[i])) continue;
      const id = typeof pending[i].eventId === 'string' ? pending[i].eventId as string : '';
      if (id && skippedIds.has(id)) {
        const count = (typeof pending[i]._skippedCount === 'number' ? pending[i]._skippedCount as number : 0) + 1;
        if (count >= 5) {
          try {
            const raw = localStorage.getItem(DEAD_LETTER_KEY);
            const list = raw ? JSON.parse(raw) as unknown[] : [];
            if (Array.isArray(list)) {
              list.push(pending[i]);
              localStorage.setItem(DEAD_LETTER_KEY, JSON.stringify(list.slice(-500)));
            }
          } catch { /* 隔離保存失敗仍移除，避免佇列卡死；事件已在 console 外無處可去 */ }
          pending.splice(i, 1);
        } else {
          pending[i] = { ...pending[i], _skippedCount: count };
          retainedSkipped = true;
        }
        continue;
      }
      if (id) deliveredEventIds.add(id);
      pending.splice(i, 1);
    }
    persistPending();
    if (retainedSkipped) { scheduleRetry(); return false; }
    retryDelayMs = 5000;
    return true;
  } catch {
    // 逾時中止與連線失敗同路徑：事件保留（代碼不變）、排退避重試。
    scheduleRetry();
    return false;
  } finally {
    clearTimeout(timer);
    // 換學生（generation 改變）時也要清 flushing，否則新學生事件永遠送不出去。
    // （現以事件綁定代碼分組，換人不需世代守護；一律清並接著送下一組。）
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
      // 依 64KB 上限分批 beacon：整批超過上限 sendBeacon 直接回 false，
      // 一筆都送不出去。每批以事件綁定的代碼分組，不用目前代碼。
      // sendBeacon 回 true 只代表瀏覽器收下排隊，不保證送達：
      // 不刪 pending（也不 persistPending 改寫佇列），下次開啟
      // flush 重送，後端以 eventId 去重，不重複寫研究資料。
      // 分批走 remaining 副本，pending 本體不動。
      let remaining = [...pending];
      while (remaining.length > 0) {
        const sessionCode = boundSessionCode(remaining[0]);
        const batch = selectEventBatch(remaining, EVENT_BATCH_SIZE, EVENT_BEACON_LIMIT_BYTES, sessionCode);
        if (batch.length === 0) break;
        const body = JSON.stringify({ sessionCode, events: batch });
        if (!navigator.sendBeacon(EVENT_ENDPOINT, new Blob([body], { type: 'application/json' }))) break;
        const sent = new Set(batch);
        remaining = remaining.filter((event) => !sent.has(event));
      }
    } catch {
      // 補送失敗就留在待送佇列，下次開啟再送
    }
  });
  // 開啟時先送上次未送出的
  if (pending.length > 0) void flushEvents();
}
