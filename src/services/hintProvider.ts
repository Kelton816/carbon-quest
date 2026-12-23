/**
 * AI 助教提示接口（Hint Provider）
 *
 * 設計目的：提示來源與介面解耦。介面只認 HintProvider 接口，
 * 不認實作，因此固定提示與 AI 提示可以互換，引擎與畫面不用改。
 *
 * 目前模式：'ai'（AI 助教）——透過後端代理呼叫 Google Gemini，
 * 失敗或逾時自動退回固定提示。論文實驗的無 AI 版切回 'fixed' 即可。
 *
 * 之後接 AI 模型時：
 * 1. 新增 AiHintProvider，透過後端代理（proxy）呼叫模型 API，
 *    API key 只能放在代理端，絕不能寫進前端。
 * 2. 把 HINT_PROVIDER_MODE 切換為 'ai'。
 * 3. requestHint 已內建 fallback：AI 失敗或逾時自動退回固定提示，
 *    學生不會卡住。
 *
 * 防洩題原則：HintContext 只包含學生看得到的資訊（題目敘述、
 * 觀察重點、自己答錯的面向與訊息、嘗試次數），不包含正確答案
 * （如預期 Scope 分類、正確係數、標準排放量），避免 AI 直接講出答案。
 * AI 提示詞規則：只給提示不給答案、只根據教材內容回答。
 */

export interface HintIssue {
  dimension: string;
  field?: string;
  message: string;
}

export interface HintContext {
  /** 排放源名稱（學生看得到的題目資訊） */
  sourceName: string;
  /** 設備／單據名稱 */
  equipmentName: string;
  /** 用途敘述 */
  purpose: string;
  /** 教材的觀察重點 */
  teachingObservation: string;
  /** 目前引導步驟（1–5） */
  guideStep: number;
  /** 已提交檢查的次數 */
  attemptLevel: number;
  /** 本次檢查發現的問題（不含正確答案） */
  issues: HintIssue[];
  /** 教材預先編排的分層固定提示（fallback 與 fixed 模式使用） */
  fixedHint: string;
}

export interface HintProvider {
  id: 'fixed' | 'ai';
  label: string;
  getHint(context: HintContext): Promise<string>;
}

/** 固定提示實作：原封不動回傳教材的分層提示。 */
export const fixedHintProvider: HintProvider = {
  id: 'fixed',
  label: '固定提示模式',
  async getHint(context: HintContext): Promise<string> {
    return context.fixedHint;
  },
};

/**
 * 目前啟用的提示模式。
 * 'fixed' = 固定提示（論文實驗的無 AI 版也是這個模式）；
 * 'ai' = AI 即時提示（需先完成 AiHintProvider 與後端代理）。
 */
export const HINT_PROVIDER_MODE: 'fixed' | 'ai' = 'ai';

const AI_HINT_ENDPOINT =
  'https://carbon-quest-events.1011139867aa.workers.dev/ai-hint';

/**
 * AI 提示實作：透過後端代理呼叫 Google Gemini。
 * API key 只存在後端 secret，前端不持有金鑰；
 * 只送出 HintContext（不含正確答案）。失敗時 requestHint 退回固定提示。
 */
export const aiHintProvider: HintProvider = {
  id: 'ai',
  label: 'AI 助教',
  async getHint(context: HintContext): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(AI_HINT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
      if (!res.ok) throw new Error(`ai-hint ${res.status}`);
      const data = (await res.json()) as { ok?: boolean; hint?: string };
      if (!data.ok || !data.hint) throw new Error('ai-hint empty');
      return data.hint;
    } finally {
      clearTimeout(timer);
    }
  },
};

export function getHintProvider(): HintProvider {
  return HINT_PROVIDER_MODE === 'ai' ? aiHintProvider : fixedHintProvider;
}

/**
 * 介面統一入口：向目前的提示提供者要提示。
 * 任何失敗都退回固定提示，確保學生永遠拿得到提示。
 */
export async function requestHint(context: HintContext): Promise<string> {
  try {
    const hint = await getHintProvider().getHint(context);
    return hint && hint.trim() ? hint : context.fixedHint;
  } catch {
    return context.fixedHint;
  }
}
