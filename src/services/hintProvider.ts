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

const AI_MODE_STORAGE_KEY = 'carbon-quest-ai-mode';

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

export async function requestHint(context: HintContext): Promise<HintResult> {
  if (getHintMode() === 'fixed') {
    return { text: context.fixedHint, source: 'fixed', label: '固定提示' };
  }
  // 每人每天 10 次（匿名 sessionCode 計數；換一位學生新代碼重新計數）。
  const sessionCode = getSessionCode();
  if (isAiQuotaExhausted(getAiDailyUsage(sessionCode))) {
    return quotaExhaustedResult(context);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(AI_HINT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionCode,
        sourceName: context.sourceName,
        equipmentName: context.equipmentName,
        purpose: context.purpose,
        teachingObservation: context.teachingObservation,
        guideStep: context.guideStep,
        attemptLevel: context.attemptLevel,
        issues: context.issues,
      }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      hint?: string;
      model?: string;
      promptVersion?: string;
      error?: string;
      aiUsage?: { used?: number; limit?: number; remaining?: number };
    } | null;
    // 後端每日上限（防繞過前端計數）：同步本地計數並轉固定提示。
    if (data?.error === AI_DAILY_LIMIT_ERROR) {
      setAiDailyUsage({ ...getAiDailyUsage(sessionCode), count: AI_DAILY_LIMIT });
      return quotaExhaustedResult(context);
    }
    if (!res.ok) throw new Error(`ai-hint ${res.status}`);
    if (!data?.ok || !data.hint || !data.hint.trim()) throw new Error('ai-hint empty');
    recordAiUse(sessionCode, data.aiUsage?.used);
    return {
      text: data.hint,
      source: 'ai',
      label: 'AI 助教',
      model: data.model,
      promptVersion: data.promptVersion,
    };
  } catch {
    return { text: context.fixedHint, source: 'fixed', label: '固定提示（AI 助教連不上）' };
  } finally {
    clearTimeout(timer);
  }
}
