/**
 * AI 助教提示接口（Hint Provider）
 *
 * 提示來源與介面解耦：固定提示與 AI 提示可互換，引擎與畫面不用改。
 *
 * AI 開／關（實驗期間應固定，不要中途切換）：
 * - 網址參數優先：?ai=on 開、?ai=off 關（例如發給實驗組／對照組不同連結）。
 * - 其次讀教材設定頁的開關（localStorage 'carbon-quest-ai-mode'）。
 * - 都沒有時預設開（'ai'）。
 *
 * 防洩題原則：HintContext 只包含學生看得到的資訊（題目敘述、
 * 觀察重點、自己答錯的面向與訊息、嘗試次數），不包含正確答案
 * （預期 Scope、正確係數、標準排放量）。觀察重點與檢查訊息
 * 已改為只提示「看哪裡」、不給結論，送出前逐字檢查過。
 * API key 只存在後端代理（Cloudflare Worker secret），前端不持有。
 */

import { getSessionCode } from './eventLogger';
import {
  AI_DAILY_LIMIT,
  AI_DAILY_LIMIT_ERROR,
  AI_SOURCE_DAILY_LIMIT,
  AI_SOURCE_LIMIT_ERROR,
  getAiDailyUsage,
  isAiQuotaExhausted,
  recordAiUse,
  setAiDailyUsage,
} from './aiQuota';

export interface HintIssue {
  dimension: string;
  field?: string;
  /** 調查表第幾題（1–6），讓 AI 逐項對應學生錯的那一題 */
  step?: number;
  /** 題目名稱，如「排放活動 Scope 分類」 */
  question?: string;
  /** 學生目前選/填的內容（錯誤選項），不含正確答案 */
  studentAnswer?: string;
  message: string;
  /** 畫面上已顯示給學生的原因說明（不洩答案） */
  reason?: string;
}

export interface HintContext {
  /** 題目 id（可選）：後端以 session+題目計每日 3 次上限；
   * 未傳時後端以題名+設備名辨識同一題。 */
  sourceId?: string;
  sourceName: string;
  equipmentName: string;
  purpose: string;
  teachingObservation: string;
  guideStep: number;
  attemptLevel: number;
  issues: HintIssue[];
  /** 教材預先編排的分層固定提示（fallback 與 fixed 模式使用） */
  fixedHint: string;
}

export type HintMode = 'fixed' | 'ai';
export type HintSource = 'ai' | 'fixed';

export interface HintResult {
  text: string;
  /** 實際來源：AI 即時生成，或固定提示（含 AI 連不上時的 fallback） */
  source: HintSource;
  /** 畫面標示：AI 成功才標「AI 助教」，固定提示標「固定提示」 */
  label: string;
  model?: string;
  promptVersion?: string;
}

/** AI 模式 localStorage key（設定頁跨分頁同步監聽用）。 */
export const AI_MODE_STORAGE_KEY = 'carbon-quest-ai-mode';

/** 目前 AI 模式：網址參數 > 設定頁開關 > 預設開。 */
/** 網址參數是否鎖定 AI 模式（實驗分組連結）：鎖定時設定頁開關不可改。 */
export function getUrlLockedHintMode(): HintMode | null {
  try {
    const param = new URLSearchParams(window.location.search).get('ai')?.trim().toLowerCase();
    if (param === 'off' || param === 'fixed' || param === '0' || param === 'false') return 'fixed';
    if (param === 'on' || param === 'ai' || param === '1' || param === 'true') return 'ai';
  } catch { /* ignore */ }
  return null;
}

/** AI 模式與來源（事件紀錄用）：事後分析可依 aiMode 剔除/分組，
 * 並分辨是實驗連結（url）固定、設定頁（setting）切換或預設（default）。 */
export function getHintModeInfo(): { mode: 'on' | 'off'; source: 'url' | 'setting' | 'default' } {
  const locked = getUrlLockedHintMode();
  if (locked) return { mode: locked === 'ai' ? 'on' : 'off', source: 'url' };
  try {
    const saved = window.localStorage.getItem(AI_MODE_STORAGE_KEY);
    if (saved === 'fixed' || saved === 'ai') return { mode: saved === 'ai' ? 'on' : 'off', source: 'setting' };
  } catch { /* 落到預設 */ }
  return { mode: 'on', source: 'default' };
}

export function getHintMode(): HintMode {
  const locked = getUrlLockedHintMode();
  if (locked) return locked;
  try {
    const saved = window.localStorage.getItem(AI_MODE_STORAGE_KEY);
    if (saved === 'fixed' || saved === 'ai') return saved;
  } catch {
    // 無 window/localStorage 時用預設
  }
  return 'ai';
}

/** 設定頁開關寫入（網址參數存在時仍以網址為準）。 */
export function setHintMode(mode: HintMode): void {
  if (getUrlLockedHintMode()) return; // 網址鎖定時不寫入，避免污染下一位使用者
  try {
    window.localStorage.setItem(AI_MODE_STORAGE_KEY, mode);
  } catch {
    // 忽略寫入失敗
  }
}

const AI_HINT_ENDPOINT =
  'https://carbon-quest-events.1011139867aa.workers.dev/ai-hint';

/**
 * 向目前模式要提示。AI 失敗或逾時退回固定提示，
 * 並如實標示來源，不把固定提示冒充 AI 助教。
 */
/** 今日 AI 次數用完：明示並改給正常固定提示（不冒充 AI）。 */
function quotaExhaustedResult(context: HintContext): HintResult {
  return {
    text: `今日 AI 助教次數已用完（每天 ${AI_DAILY_LIMIT} 次），以下改給固定提示：\n${context.fixedHint}`,
    source: 'fixed',
    label: '固定提示（今日 AI 次數已用完）',
  };
}

/** 本題今日 AI 次數用完（同題每日 3 次，伺服器計）：轉固定提示，其他題目不受影響。 */
function sourceQuotaExhaustedResult(context: HintContext): HintResult {
  return {
    text: `這一題今日 AI 助教次數已用完（同一題每天 ${AI_SOURCE_DAILY_LIMIT} 次），以下改給固定提示；其他題目仍可問 AI 助教：\n${context.fixedHint}`,
    source: 'fixed',
    label: '固定提示（本題今日 AI 次數已用完）',
  };
}

/**
 * 送出前把欄位收斂到後端白名單上限內（後端超長直接拒絕 400）：
 * 正常教材欄位遠低於上限，這裡只防學生填超長活動數據之類被誤擋。
 */
function clampText(value: string | undefined, maxLength: number): string {
  return (value ?? '').slice(0, maxLength);
}

function clampInt(value: number, min: number, max: number): number {
  const n = Number.isFinite(value) ? Math.floor(value) : min;
  return Math.min(max, Math.max(min, n));
}

export interface RequestHintOptions {
  /** 單次 fetch 逾時（預設 150 秒配合伺服器排隊）；測試可縮短。 */
  timeoutMs?: number;
  /** 逾時/連線中斷後以同一冪等鍵續查的次數（預設 3）。 */
  timeoutRetries?: number;
  /** 續查前等候（預設 5 秒級距）；測試可縮短。 */
  retryWaitMs?: number;
}

export async function requestHint(context: HintContext, options: RequestHintOptions = {}): Promise<HintResult> {
  if (getHintMode() === 'fixed') {
    return { text: context.fixedHint, source: 'fixed', label: '固定提示' };
  }
  // 每人每天 10 次（匿名 sessionCode 計數；換一位學生新代碼重新計數）。
  const sessionCode = getSessionCode();
  if (isAiQuotaExhausted(getAiDailyUsage(sessionCode))) {
    return quotaExhaustedResult(context);
  }
  // 冪等鍵：同一次按鈕的所有重試沿用同一鍵，伺服器去重——
  // 成功才扣次、重試不重複扣（回應遺失重送也只扣一次）。
  const requestId = (() => {
    try {
      if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
    } catch { /* 落到隨機字串 */ }
    return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  })();
  // 上課集中時段 30 人可能同時按 AI，Google 免費版每分鐘 15 次：
  // 伺服器排隊依序送出（最後一位可能等約 2 分鐘），前端逾時放寬配合排隊；
  // 遇限流依伺服器 retryAfterMs 等候後以同一冪等鍵重送，不扣次數。
  // 每日/同題上限不重試（重試也沒用）。
  // 逾時邊界：前端逾時不代表伺服器放棄——它可能還在排隊、之後成功並扣次。
  // 直接放棄會讓學生拿到固定提示卻被扣次、再問又扣一次；因此逾時/連線中斷後
  // 以同一冪等鍵續查結果（進行中共用、成功快取 10 分鐘），不放棄、不重扣。
  const RETRY_WAITS_MS = [3000, 6000, 12000, 20000, 30000];
  const timeoutMs = options.timeoutMs ?? 150000;
  const maxTimeoutRetries = options.timeoutRetries ?? 3;
  let rateLimitAttempt = 0;
  let timeoutAttempt = 0;
  for (;;) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(AI_HINT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionCode,
        requestId,
        sourceId: context.sourceId,
        sourceName: clampText(context.sourceName, 80),
        equipmentName: clampText(context.equipmentName, 80),
        purpose: clampText(context.purpose, 200),
        teachingObservation: clampText(context.teachingObservation, 300),
        guideStep: clampInt(context.guideStep, 1, 6),
        attemptLevel: clampInt(context.attemptLevel, 0, 20),
        issues: context.issues.slice(0, 12).map((iss) => ({
          dimension: clampText(iss.dimension, 40),
          field: clampText(iss.field, 40),
          step: clampInt(iss.step ?? 0, 0, 6),
          question: clampText(iss.question, 60),
          studentAnswer: clampText(iss.studentAnswer, 80),
          message: clampText(iss.message, 200),
          reason: clampText(iss.reason, 300),
        })),
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      hint?: string;
      model?: string;
      promptVersion?: string;
      error?: string;
      retryAfterMs?: number;
      aiUsage?: { used?: number; limit?: number; remaining?: number };
    } | null;
    // 後端每日上限（防繞過前端計數）：同步本地計數並轉固定提示。
    if (data?.error === AI_DAILY_LIMIT_ERROR) {
      // 換學生後才回來的舊回應不可覆寫新學生的前端計數槽。
      if (getSessionCode() === sessionCode) {
        setAiDailyUsage({ ...getAiDailyUsage(sessionCode), count: AI_DAILY_LIMIT });
      }
      return quotaExhaustedResult(context);
    }
    // 同一題每日上限（伺服器計）：轉固定提示，不同步每日總計數（其他題目還能問）。
    if (data?.error === AI_SOURCE_LIMIT_ERROR) {
      return sourceQuotaExhaustedResult(context);
    }
    // 全站/IP 每日上限：明示是全站額度用完，不是連不上、也不是學生自己的
    // 10 次用完；不同步個人計數，明天（或換網路）仍可問。舊版錯誤碼一併認。
    if (data?.error === 'ai_global_daily_limit_exceeded' ||
        data?.error === 'ai_ip_daily_limit_exceeded' ||
        data?.error === 'rate limited (daily)') {
      return {
        text: `全站今日 AI 助教次數已達上限（全班共用額度），不是你的個人次數用完，也不是連線問題；以下改給固定提示，明天可再問 AI 助教：\n${context.fixedHint}`,
        source: 'fixed',
        label: '固定提示（全站今日 AI 次數已達上限）',
      };
    }
    const rateLimited =
      res.status === 429 && typeof data?.error === 'string' && data.error.startsWith('rate limited') && !data.error.includes('daily');
    const upstreamRateLimited = res.status === 502 && (data as { status?: number } | null)?.status === 429;
    if ((rateLimited || upstreamRateLimited) && rateLimitAttempt < RETRY_WAITS_MS.length) {
      clearTimeout(timer);
      const serverWait = typeof data?.retryAfterMs === 'number' && Number.isFinite(data.retryAfterMs)
        ? Math.min(45000, Math.max(1000, data.retryAfterMs)) : null;
      const wait = options.retryWaitMs ?? ((serverWait ?? RETRY_WAITS_MS[rateLimitAttempt]) + Math.random() * 2000);
      rateLimitAttempt += 1;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    if (!res.ok) throw new Error(`ai-hint ${res.status}`);
    if (!data?.ok || !data.hint || !data.hint.trim()) throw new Error('ai-hint empty');
    // 同上：舊學生請求成功回來時若已換人，不覆寫新學生的計數槽
    // （後端以 sessionCode 分別計數，舊學生次數已正確扣在舊代碼）。
    if (getSessionCode() === sessionCode) recordAiUse(sessionCode, data.aiUsage?.used);
    return {
      text: data.hint,
      source: 'ai',
      label: 'AI 助教',
      model: data.model,
      promptVersion: data.promptVersion,
    };
  } catch (err) {
    // 逾時（AbortError）或連線中斷（TypeError：回應可能已在伺服器成功但遺失）：
    // 以同一冪等鍵續查，不放棄。其他錯誤（伺服器明確回 4xx/5xx）不續查。
    const name = (err as { name?: string } | null)?.name;
    const timedOutOrLost = name === 'AbortError' || err instanceof TypeError;
    if (timedOutOrLost && timeoutAttempt < maxTimeoutRetries) {
      timeoutAttempt += 1;
      clearTimeout(timer);
      const wait = options.retryWaitMs ?? (5000 * timeoutAttempt + Math.random() * 2000);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    return { text: context.fixedHint, source: 'fixed', label: '固定提示（AI 助教連不上）' };
  } finally {
    clearTimeout(timer);
  }
  }
}
