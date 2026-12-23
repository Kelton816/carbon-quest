// 研究資料回收（小後端）— 預設關閉，測試階段不收集任何數據。
// 後端：Cloudflare Worker `carbon-quest-events` + D1 資料庫。
// 正式實驗時把 EVENT_COLLECTION_ENABLED 改為 true，並同步開啟後端
// 環境變數 COLLECT_ENABLED；兩邊都開才會真的送出。
// 只用 session 代碼，不收集學號或姓名。

export const EVENT_COLLECTION_ENABLED = false;

const EVENT_ENDPOINT =
  "https://carbon-quest-events.1011139867aa.workers.dev/events";

export interface LearningEvent {
  type: string;
  at: string;
  [key: string]: unknown;
}

const buffer: LearningEvent[] = [];

export function logEvent(type: string, detail: Record<string, unknown> = {}): void {
  if (!EVENT_COLLECTION_ENABLED) return;
  buffer.push({ type, at: new Date().toISOString(), ...detail });
}

export async function flushEvents(sessionCode: string): Promise<boolean> {
  if (!EVENT_COLLECTION_ENABLED || buffer.length === 0) return false;
  try {
    const res = await fetch(EVENT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionCode, events: buffer.splice(0) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
