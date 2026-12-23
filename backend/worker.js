// carbon-quest-events Worker
// - POST /events   : 研究事件回收（COLLECT_ENABLED=false 時拒絕）
// - POST /ai-hint  : AI 助教代理，串接 Google Gemini API。
//   API key 只存在 Worker secret GEMINI_API_KEY，前端拿不到。
//   防洩題：只接收錯誤面向與題目敘述，不接收正確答案；
//   系統提示限定只給提示、不給答案、只依教材。
// - GET  /health   : 健康檢查
// 用量限制：AI 提示每人（匿名 sessionCode）每日 10 次（Shen 決定，超限前端轉固定提示）；
// 每 IP 每分鐘 20 次、每日 300 次（班級 20-30 人共用 IP 夠用）；全站每日 3000 次。
// 計數在 Worker 記憶體（單一 isolate），是防濫用的第一道閘門，
// 不是精確帳務；金鑰只存在 secret，絕不寫進程式碼。

const PROMPT_VERSION = "ai-hint-v3-2026-12-23";
const AI_LIMITS = { perSessionPerDay: 10, perIpPerMinute: 20, perIpPerDay: 300, globalPerDay: 3000 };
const aiUsage = { day: "", global: 0, byIp: new Map(), bySession: new Map() };

function resetAiUsageIfNewDay(now = new Date()) {
  // 以台灣日期計日，與前端本地日期一致（學生在台灣上課）。
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(now);
  if (aiUsage.day !== day) {
    aiUsage.day = day;
    aiUsage.global = 0;
    aiUsage.byIp.clear();
    aiUsage.bySession.clear();
  }
}

function checkAiRateLimit(request) {
  const now = new Date();
  resetAiUsageIfNewDay(now);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const minute = Math.floor(now.getTime() / 60000);
  let rec = aiUsage.byIp.get(ip);
  if (!rec) { rec = { minute, minuteCount: 0, dayCount: 0 }; aiUsage.byIp.set(ip, rec); }
  if (rec.minute !== minute) { rec.minute = minute; rec.minuteCount = 0; }
  if (rec.minuteCount >= AI_LIMITS.perIpPerMinute) return "rate limited (per minute)";
  if (rec.dayCount >= AI_LIMITS.perIpPerDay) return "rate limited (per ip daily)";
  if (aiUsage.global >= AI_LIMITS.globalPerDay) return "rate limited (global daily)";
  rec.minuteCount += 1;
  rec.dayCount += 1;
  aiUsage.global += 1;
  return null;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

async function handleEvents(request, env) {
  if (env.COLLECT_ENABLED !== "true") {
    return json({ ok: false, error: "collection disabled" }, 403);
  }
  let data;
  try { data = await request.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }
  const sessionCode = String(data.sessionCode || "").slice(0, 64);
  const events = Array.isArray(data.events) ? data.events.slice(0, 500) : [];
  if (!sessionCode || events.length === 0) return json({ ok: false, error: "missing sessionCode/events" }, 400);
  const stmt = env.DB.prepare(
    "INSERT INTO events (session_code, event_type, payload, created_at) VALUES (?, ?, ?, ?)"
  );
  const now = new Date().toISOString();
  await env.DB.batch(events.map((e) =>
    stmt.bind(sessionCode, String(e.type || "unknown").slice(0, 64), JSON.stringify(e).slice(0, 4000), now)
  ));
  return json({ ok: true, inserted: events.length });
}

async function handleAiHint(request, env) {
  let ctx;
  try { ctx = await request.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }
  // 每人每日 10 次（匿名 sessionCode）：防繞過前端計數，超限回明確錯誤碼。
  const sessionCode = String(ctx.sessionCode || "").slice(0, 64);
  resetAiUsageIfNewDay();
  if (sessionCode && (aiUsage.bySession.get(sessionCode) || 0) >= AI_LIMITS.perSessionPerDay) {
    return json({ ok: false, error: "ai_daily_limit_exceeded", limit: AI_LIMITS.perSessionPerDay, used: aiUsage.bySession.get(sessionCode) }, 429);
  }
  const limited = checkAiRateLimit(request);
  if (limited) return json({ ok: false, error: limited }, 429);
  if (!env.GEMINI_API_KEY) {
    return json({ ok: false, error: "ai not configured" }, 503);
  }
  // 真的要呼叫 AI 才記一次（session 上限計數）。
  let sessionUsed = null;
  if (sessionCode) {
    sessionUsed = (aiUsage.bySession.get(sessionCode) || 0) + 1;
    aiUsage.bySession.set(sessionCode, sessionUsed);
  }
  const issues = Array.isArray(ctx.issues) ? ctx.issues.slice(0, 6) : [];
  const issueText = issues.map((i, idx) => {
    const where = i.step ? `第 ${i.step} 題「${String(i.question || i.field || i.dimension || "").slice(0, 40)}」` : `「${String(i.question || i.field || i.dimension || "").slice(0, 40)}」`;
    return `${idx + 1}. ${where}學生目前選/填的是「${String(i.studentAnswer || "尚未填寫").slice(0, 80)}」。檢查訊息：${String(i.message || "").slice(0, 160)}${i.reason ? ` 原因提示：${String(i.reason).slice(0, 200)}` : ""}`;
  }).join("\n") || "（學生尚未提交檢查）";
  const prompt = [
    "你是溫室氣體盤查互動教材的 AI 助教。學生正在做一個排放源盤查題目，答錯了，請對症下藥給提示。",
    "規則（嚴格遵守）：",
    "1. 逐項對應：下面列了幾項錯誤，就依序講幾項，每項先點名第幾題、學生選/填了什麼，再針對那一題引導；不要合併成泛泛而談，不要漏項，也不要講清單以外的題目。",
    "2. 只給提示與引導思考，絕對不直接說出正確答案（不要說正確的 Scope 分類、正確的台灣類別、正確係數或正確排放量數字）。用蘇格拉底式提問，讓學生自己想通。",
    "3. 只根據下面提供的題目資訊、教材觀察重點與每項的原因提示回答，不要編造教材沒有的數據。",
    "4. 用繁體中文，語氣友善。每項 1 到 2 句話，以「第 X 題」開頭；最後用一句話鼓勵學生逐項修正後再提交。",
    "5. 嘗試次數越多，提示可以越具體，但仍不可給答案；學生尚未填寫的欄位，提醒他先填並說明該看哪裡判斷。",
    "",
    `題目：${String(ctx.sourceName || "").slice(0, 100)}（${String(ctx.equipmentName || "").slice(0, 100)}）`,
    `用途：${String(ctx.purpose || "").slice(0, 200)}`,
    `教材觀察重點：${String(ctx.teachingObservation || "").slice(0, 300)}`,
    `學生已嘗試次數：${Number(ctx.attemptLevel) || 0}`,
    "本次檢查發現的問題（逐項對應回答）：",
    issueText,
  ].join("\n");

  const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
      }),
    }
  );
  if (!res.ok) return json({ ok: false, error: "ai upstream error", status: res.status }, 502);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
  if (!text) return json({ ok: false, error: "empty ai response" }, 502);
  return json({ ok: true, hint: text, model, promptVersion: PROMPT_VERSION,
    aiUsage: sessionUsed === null ? null : { used: sessionUsed, limit: AI_LIMITS.perSessionPerDay, remaining: Math.max(0, AI_LIMITS.perSessionPerDay - sessionUsed) } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (url.pathname === "/health") {
      return json({ ok: true, collectEnabled: env.COLLECT_ENABLED === "true", aiConfigured: Boolean(env.GEMINI_API_KEY), promptVersion: PROMPT_VERSION });
    }
    if (url.pathname === "/events" && request.method === "POST") return handleEvents(request, env);
    if (url.pathname === "/ai-hint" && request.method === "POST") return handleAiHint(request, env);
    return json({ ok: false, error: "not found" }, 404);
  },
};
