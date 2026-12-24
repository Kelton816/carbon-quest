import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import {
  PageRoute,
  SceneId,
  SceneState,
  SurveyEntryState,
  EmissionSourceDefinition,
} from '../types';
import { FACTORY_SOURCES, FACTORY_ZONES } from '../data/scenarios/factoryScenario';
import { SCHOOL_SOURCES, SCHOOL_ZONES } from '../data/scenarios/schoolScenario';
import { validateSurveyEntry } from '../engine/validation/surveyValidator';
import { formatIncompleteAlert, getIncompleteFields, guideStepForEntry } from '../engine/validation/incompleteFields';
import { SESSION_STORAGE_KEY, adoptExternalSessionRotation, clearSectionTestDraftAndView, clearStudentStorageKeys, flushEvents, getSessionCode, logEvent, logSessionStart } from '../services/eventLogger';
import { todayKey } from '../services/aiQuota';
import { auditFullInventory, auditZone, isEntryPassed, regionalSourcesForZone } from '../engine/inventoryAudit/inventoryAuditor';
import { calculateSourceEmission, fixedUnitForSource } from '../engine/calculations/sourceCalculator';
import { getHintModeInfo, requestHint } from '../services/hintProvider';
import { answerFingerprint, isValidAnswerFingerprint } from '../services/entryFingerprint';
export { answerFingerprint };
import { buildFixedHintText, buildHintIssues } from '../services/aiTutorContext';
import { parseNumericInput } from '../services/numericInput';
import { EF_BY_ID } from '../data/emission_factors/factors';
import { SCOPE3_CATEGORIES } from '../data/theory/theoryData';
import { scoreScope3Assessments } from '../engine/validation/exclusionScoring';
import {
  SavedProgress,
  Scope3AssessmentValue,
  Scope3SubmissionState,
  TheoryMemoryState,
  createEmptySceneState,
  createEmptyScope3Submission,
  createEmptyTheoryState,
  normalizeNumericInput,
  restoredErrorFeedback,
  sanitizeSavedProgress,
} from '../services/progressSanitizer';

export type { Scope3AssessmentValue, Scope3SubmissionState, TheoryMemoryState };
export { normalizeNumericInput };

export interface AiTutorState {
  sceneId: SceneId;
  sourceId: string;
  text: string;
  label: string;
  loading: boolean;
  aiPending?: boolean;
  /** 提問當下答案的指紋：改答案後指紋不同，舊回覆不再顯示/寫入。 */
  fingerprint: string;
  /** 純答案指紋（不含 attempts/feedback）：同答案重送 attempts 會變，
   * 再問確認必須以此判定，否則重送一次就繞過確認、默默再扣 1 次。 */
  answerFingerprint?: string;
  /** 請求序號：只有最新一次請求可以寫入面板，慢的舊回覆不覆寫新的。 */
  requestId: number;
}

/** 答案指紋：純答案指紋（數字/等值單位正規化、只含相關欄位）
 * 加上 attempts/status/feedback 摘要，任一改變指紋就不同。 */
export function entryFingerprint(entry: SurveyEntryState, source?: EmissionSourceDefinition): string {
  return JSON.stringify([
    answerFingerprint(entry, source),
    entry.attempts, entry.status, entry.feedback?.attemptLevel ?? null,
    entry.feedback?.issues.map((i) => i.dimension + ':' + (i.field ?? '')) ?? null,
  ]);
}

/** 雙分頁版本比較：savedAt 相同（同毫秒寫入）時以 tabId 字典序分勝負，
 * 兩邊算出同一個贏家，不會互不採用或互相覆寫。 */
export function isNewerSavedVersion(
  incomingSavedAt: number, incomingTabId: string,
  currentSavedAt: number, currentTabId: string,
): boolean {
  if (incomingSavedAt !== currentSavedAt) return incomingSavedAt > currentSavedAt;
  return incomingTabId > currentTabId;
}

/** 同一答案已有 AI 回覆時再問會再扣 1 次：先確認（固定提示 fallback 不扣次，不需確認）。 */
export function shouldConfirmAiReask(
  aiTutor: AiTutorState | null, sceneId: SceneId, sourceId: string, fingerprint: string,
): boolean {
  // fingerprint 傳入純答案指紋；舊狀態沒有 answerFingerprint 時退回 fingerprint 比對。
  return !!aiTutor && !aiTutor.loading && !!aiTutor.text && aiTutor.label === 'AI 助教' &&
    aiTutor.sceneId === sceneId && aiTutor.sourceId === sourceId &&
    (aiTutor.answerFingerprint ?? aiTutor.fingerprint) === fingerprint;
}

/** 進度內容（不含 route/savedAt/tabId）是否相同：雙分頁內容相同時
 * 不採用、不重寫，避免兩分頁以各自 tabId/route 互觸 storage 事件
 * 無限乒乓寫入，也避免無謂清掉 AI 面板/殺掉進行中請求。 */
export function progressContentKey(p: {
  guideMode: boolean;
  theoryState: TheoryMemoryState;
  sceneStates: Record<SceneId, SceneState>;
  scope3Submissions: Record<SceneId, Scope3SubmissionState>;
}): string {
  return JSON.stringify({
    guideMode: p.guideMode, theoryState: p.theoryState,
    sceneStates: p.sceneStates, scope3Submissions: p.scope3Submissions,
  });
}

/** 雙分頁採用外部進度時 Scope 3 首次成績合併：
 * - 兩邊都有 firstScore 時取 firstSubmittedAt 較早者（真正的首次），
 *   不是 incoming 優先——否則後送出的分頁會覆蓋首次成績。
 * - submissionCount 取 max；快照/送出狀態取次數較多的一邊（同次數取
 *   incoming），不把一邊的 firstScore 拼另一邊的快照造成不一致：
 *   合併後若 count=1 且有快照，firstScore 必須等於快照重算分數。
 * - 無快照時 firstScore 只跟著重置保留欄位走，核對不一致就丟棄。
 * 換學生（session 輪換）不走此合併。 */
export function mergeScope3SubmissionsMonotonic(
  current: Record<SceneId, Scope3SubmissionState>,
  incoming: Record<SceneId, Scope3SubmissionState>,
): Record<SceneId, Scope3SubmissionState> {
  const merged = { ...incoming };
  for (const scene of ['factory', 'school'] as SceneId[]) {
    const cur = current[scene];
    const inc = incoming[scene];
    const count = Math.max(inc.submissionCount, cur.submissionCount);
    // 快照/送出狀態：次數多者為準，同次數 incoming 為準。
    const snapshotSide = cur.submissionCount > inc.submissionCount ? cur : inc;
    // 首次成績：兩邊都有取較早 firstSubmittedAt；只有一邊有取那邊。
    const timeOf = (v?: string) => {
      const t = v ? Date.parse(v) : NaN;
      return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
    };
    let firstSide: Scope3SubmissionState | null = null;
    if (cur.firstScore !== null && inc.firstScore !== null) {
      firstSide = timeOf(cur.firstSubmittedAt) <= timeOf(inc.firstSubmittedAt) ? cur : inc;
    } else if (cur.firstScore !== null) firstSide = cur;
    else if (inc.firstScore !== null) firstSide = inc;
    let firstScore = firstSide?.firstScore ?? null;
    let firstSubmittedAt = firstSide?.firstSubmittedAt;
    const snapshot = snapshotSide.submittedAssessments;
    if (snapshot && count === 1) {
      // 只送出一次：首次成績就是快照分數，不可拼出不一致組合。
      const expected = (cat: (typeof SCOPE3_CATEGORIES)[number]) =>
        scene === 'school' ? cat.schoolStatus : cat.factoryStatus;
      firstScore = SCOPE3_CATEGORIES.filter((cat) => snapshot[cat.number] === expected(cat)).length;
      firstSubmittedAt = snapshotSide.firstSubmittedAt ?? firstSubmittedAt;
    }
    if (!snapshot) {
      // 無快照：firstScore 只在重置保留欄位核對一致時保留。
      const preserved = [inc, cur].find((side) =>
        side.resetPreserved && side.resetPreserved.score === firstScore &&
        side.resetPreserved.submissionCount === count &&
        (side.resetPreserved.firstSubmittedAt ?? undefined) === (firstSubmittedAt ?? undefined));
      if (!preserved) { firstScore = null; firstSubmittedAt = undefined; }
      merged[scene] = {
        ...snapshotSide,
        submitted: false,
        needsResubmit: false,
        firstScore,
        firstSubmittedAt,
        lastScore: null,
        submissionCount: firstScore === null ? 0 : count,
        submittedAssessments: null,
        resetPreserved: preserved?.resetPreserved ?? null,
      };
    } else {
      merged[scene] = {
        ...snapshotSide,
        firstScore,
        firstSubmittedAt,
        submissionCount: count,
        resetPreserved: null,
      };
    }
  }
  return merged;
}

/** 整本稽核恢復條件：快照存在、全部題目指紋與稽核當下相同、
 * Scope 3 判斷與稽核當下相同。恢復時仍以現行判分重算稽核結果。 */
export function canRestoreInventoryAudit(
  snapshot: SceneState['inventoryAuditSnapshot'],
  sources: EmissionSourceDefinition[],
  entries: SceneState['entries'],
  assessments: SceneState['selectedScope3Assessments'],
): boolean {
  if (!snapshot) return false;
  return sources.every((source) => {
    const entry = entries[source.id];
    return !!entry && snapshot.fingerprints[source.id] === answerFingerprint(entry, source);
  }) && SCOPE3_CATEGORIES.every(
    (cat) => (assessments[cat.number] ?? '') === (snapshot.scope3Assessments[cat.number] ?? ''));
}

/** AI 再問確認紀錄持久化：每題記多筆答案指紋集合（不存回覆全文），
 * 重新整理後同答案再問仍先確認再扣次；改成另一答案問過、再改回
 * 舊答案，也不能繞過確認默默再扣。換學生代碼不符/換日自動失效。
 * 舊版單筆字串格式載入時自動升級為集合。 */
export const AI_LAST_REPLY_STORAGE_KEY = 'carbon-quest-ai-last-reply';
export const AI_LAST_REPLY_MAX_PER_QUESTION = 10;
export function rememberAiReply(
  replies: Map<string, Set<string>>, key: string, fingerprint: string,
): void {
  const set = replies.get(key) ?? new Set<string>();
  set.delete(fingerprint);
  set.add(fingerprint);
  while (set.size > AI_LAST_REPLY_MAX_PER_QUESTION) {
    set.delete(set.values().next().value as string);
  }
  replies.set(key, set);
}
export function hasAiReply(
  replies: Map<string, Set<string>>, key: string, fingerprint: string,
): boolean {
  return replies.get(key)?.has(fingerprint) === true;
}
export function loadLastAiReplies(): Map<string, Set<string>> {
  try {
    const raw = window.localStorage.getItem(AI_LAST_REPLY_STORAGE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as {
      sessionCode?: string; date?: string;
      replies?: Record<string, string | string[]>;
    };
    if (parsed.sessionCode !== getSessionCode() || parsed.date !== todayKey() || !parsed.replies) return new Map();
    const out = new Map<string, Set<string>>();
    for (const [key, value] of Object.entries(parsed.replies)) {
      if (!/^(factory|school):[A-Za-z0-9_-]+$/.test(key)) continue;
      const list = (Array.isArray(value) ? value : [value])
        .filter((v) => isValidAnswerFingerprint(v))
        .slice(-AI_LAST_REPLY_MAX_PER_QUESTION);
      if (list.length > 0) out.set(key, new Set(list));
    }
    return out;
  } catch {
    return new Map();
  }
}
export function persistLastAiReplies(replies: Map<string, Set<string>>): void {
  try {
    if (replies.size === 0) { window.localStorage.removeItem(AI_LAST_REPLY_STORAGE_KEY); return; }
    window.localStorage.setItem(AI_LAST_REPLY_STORAGE_KEY, JSON.stringify({
      sessionCode: getSessionCode(), date: todayKey(),
      replies: Object.fromEntries([...replies].map(([k, v]) => [k, [...v]])),
    }));
  } catch { /* 寫入失敗只影響再問確認，不擋學習 */ }
}

const NUMERIC_ENTRY_FIELDS = [
  'activityInput',
  'commuteHeadcountInput',
  'commuteOneWayKmInput',
  'commuteDaysPerYearInput',
  'commuteVehicleCountInput',
] as const;

function normalizeEntryNumerics(entry: SurveyEntryState): SurveyEntryState {
  const next = { ...entry };
  for (const field of NUMERIC_ENTRY_FIELDS) {
    if (typeof next[field] === 'string') next[field] = normalizeNumericInput(next[field]);
  }
  return next;
}

/* 路由 <-> hash：讓瀏覽器上一頁回到教材上一頁，而不是直接離開網站。 */
function routeToHash(route: PageRoute): string {
  switch (route.page) {
    case 'theory': return `#/theory/${route.chapter}`;
    case 'scene': return `#/scene/${route.scene}/${route.tab ?? 'area'}${route.zoneId ? `/${encodeURIComponent(route.zoneId)}` : ''}`;
    case 'settings': return `#/settings/${route.scene ?? 'factory'}`;
    default: return '#/home';
  }
}

function parseRouteHash(hash: string): PageRoute | null {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts[0] === 'home') return { page: 'home' };
  if (parts[0] === 'theory') {
    const chapter = Number(parts[1]);
    return chapter === 1 || chapter === 2 || chapter === 3 ? { page: 'theory', chapter } : null;
  }
  if (parts[0] === 'settings') {
    return { page: 'settings', scene: parts[1] === 'school' ? 'school' : 'factory' };
  }
  if (parts[0] === 'scene' && (parts[1] === 'factory' || parts[1] === 'school')) {
    const tabs = ['area', 'scope3', 'commute', 'inventory', 'results'] as const;
    const tab = tabs.includes(parts[2] as (typeof tabs)[number]) ? (parts[2] as (typeof tabs)[number]) : 'area';
    let zoneId: string | undefined;
    try { zoneId = parts[3] ? decodeURIComponent(parts[3]) : undefined; } catch { zoneId = undefined; }
    return { page: 'scene', scene: parts[1], tab, zoneId };
  }
  return null;
}

function getEmptyEntry(sourceId: string): SurveyEntryState {
  return {
    sourceId,
    selectedSourceCategory: '',
    selectedScope: '',
    selectedTaiwanCategory: '',
    selectedScope3Category: '',
    activityInput: '',
    activityUnitInput: '',
    commuteHeadcountInput: '',
    commuteOneWayKmInput: '',
    commuteDaysPerYearInput: '',
    commuteVehicleCountInput: '',
    selectedFactorId: '',
    answerInput: '',
    gasTypeInput: '',
    isIncluded: false,
    attempts: 0,
    status: 'pending',
  };
}

const STORAGE_KEY = 'ghg-inventory-learning-progress-v1';

function loadProgress(): SavedProgress | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = sanitizeSavedProgress(JSON.parse(raw));
    // 進度綁 session 代碼：只採用同代碼存檔。舊版無代碼或另一位
    // 學生的進度一律不載入（不串人），由存檔 effect 以空進度覆寫。
    if (!saved || saved.sessionCode !== getSessionCode()) return null;
    return saved;
  } catch {
    return null;
  }
}

interface GameContextValue {
  route: PageRoute;
  navigate: (next: PageRoute, options?: { replace?: boolean }) => void;
  guideMode: boolean;
  toggleGuideMode: () => void;
  setGuideMode: (val: boolean) => void;

  // Theory in-memory state
  theoryState: TheoryMemoryState;
  setTheoryState: React.Dispatch<React.SetStateAction<TheoryMemoryState>>;

  // Scene states (strictly separate, memory-only)
  sceneStates: Record<SceneId, SceneState>;
  getSceneData: (scene: SceneId) => {
    zones: typeof FACTORY_ZONES;
    sources: EmissionSourceDefinition[];
  };
  getEntry: (scene: SceneId, sourceId: string) => SurveyEntryState;
  updateEntryDraft: (
    scene: SceneId,
    sourceId: string,
    patch: Partial<SurveyEntryState>
  ) => void;
  submitEntry: (scene: SceneId, source: EmissionSourceDefinition) => boolean;
  runZoneAudit: (scene: SceneId, zoneId: string) => void;
  runFullAudit: (scene: SceneId) => void;
  setScope3Assessment: (
    scene: SceneId,
    catNumber: number,
    value: Scope3AssessmentValue
  ) => void;
  scope3Submissions: Record<SceneId, Scope3SubmissionState>;
  submitScope3Assessments: (scene: SceneId) => boolean;
  resetScene: (scene: SceneId) => void;
  /** 換一位學生：兩場景＋理論＋AI/提交暫態全清，不留上一位痕跡。 */
  resetForNewStudent: () => void;
  /** localStorage 存檔失敗（容量滿/隱私模式）時 true，畫面顯示警告不靜默遺失。 */
  storageWarning: boolean;

  // Active survey drawer
  activeSurveySourceId: string | null;
  openSurvey: (sourceId: string) => void;
  closeSurvey: () => void;

  // AI 助教（左欄面板與抽屜共用同一狀態，針對錯的題目逐項引導）
  aiTutor: AiTutorState | null;
  askAiTutor: (scene: SceneId, source: EmissionSourceDefinition) => Promise<void>;

  // Source registry modal
  activeFactorSourceId: string | null;
  openSourceModal: (factorOrSourceId: string) => void;
  closeSourceModal: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [saved] = useState(loadProgress);
  // 網址 hash 優先（上一頁／重新整理回到同一頁），其次才是本機存的進度路由。
  const [route, setRoute] = useState<PageRoute>(() => parseRouteHash(window.location.hash) ?? saved?.route ?? { page: 'home' });
  const routeRef = useRef(route);
  const [guideMode, setGuideMode] = useState<boolean>(saved?.guideMode ?? true);
  const [activeSurveySourceId, setActiveSurveySourceId] = useState<string | null>(null);
  const [activeFactorSourceId, setActiveFactorSourceId] = useState<string | null>(null);
  const [aiTutor, setAiTutor] = useState<AiTutorState | null>(null);
  // AI 競態防護：每次提問序號遞增，只有最新請求能寫入面板；
  // 重置／換學生／雙分頁同步也遞增序號，進行中的舊請求回來直接丟棄。
  const aiRequestSeqRef = useRef(0);
  // 雙分頁同步：本分頁識別與最後寫入/採用進度的時間戳，舊進度不覆寫新進度。
  const tabIdRef = useRef(`tab-${Math.random().toString(36).slice(2, 10)}`);
  const lastSavedAtRef = useRef(saved?.savedAt ?? 0);
  const lastSavedTabIdRef = useRef(saved?.tabId ?? '');
  // 收到較舊版本時重寫自己的進度，避免 localStorage 被舊版本佔住、重新整理後倒退。
  const [storageRewriteTick, setStorageRewriteTick] = useState(0);
  const [storageWarning, setStorageWarning] = useState(false);
  // 提交連點防護：同題同答案 1 秒內重複提交視為連點，不累計 attempts。
  const lastSubmitRef = useRef<{ key: string; fingerprint: string; at: number } | null>(null);
  // AI 進行中同答案防重按（按鈕 disabled 之外再加一層，防雙入口同時按）。
  const aiInFlightRef = useRef<string | null>(null);
  // 每題最近一次 AI 成功回覆的純答案指紋：切去別題再回來、或同答案重送
  // 讓 attempts 改變，都不能繞過「再問再扣 1 次」確認。
  const lastAiReplyRef = useRef<Map<string, Set<string>>>(loadLastAiReplies());
  // 整本稽核連點防護：同場景同狀態指紋 1 秒內只跑一次、只記一筆事件。
  const lastFullAuditRef = useRef<{ key: string; at: number } | null>(null);
  const lastProgressSerializedRef = useRef<string | null>(null);
  // AI 事件世代守護：換學生/雙分頁輪換（identity）或重置該場景後，
  // 進行中的舊 AI 回覆回來不可再記 ai_hint 事件，否則會用新學生代碼
  // 記錄上一位學生的提示全文（串人）。
  const identityGenerationRef = useRef(0);
  const sceneGenerationRef = useRef<Record<SceneId, number>>({ factory: 0, school: 0 });
  const aiTutorRef = useRef<AiTutorState | null>(null);
  aiTutorRef.current = aiTutor;
  const [scope3Submissions, setScope3Submissions] = useState<Record<SceneId, Scope3SubmissionState>>(
    saved?.scope3Submissions ?? { factory: createEmptyScope3Submission(), school: createEmptyScope3Submission() }
  );

  const [theoryState, setTheoryState] = useState<TheoryMemoryState>(saved?.theoryState ?? createEmptyTheoryState());

  const [sceneStates, setSceneStates] = useState<Record<SceneId, SceneState>>(saved?.sceneStates ?? {
    factory: createEmptySceneState(),
    school: createEmptySceneState(),
  });

  const sceneStatesRef = useRef(sceneStates);
  sceneStatesRef.current = sceneStates;
  const scope3SubmissionsRef = useRef(scope3Submissions);
  scope3SubmissionsRef.current = scope3Submissions;
  // 目前認得的 session 代碼：雙分頁換學生時進度事件可能先於代碼事件到，
  // 代碼已變就不可把舊學生 firstScore 單調合併進新學生進度。
  const sessionCodeRef = useRef(getSessionCode());
  const guideModeRef = useRef(guideMode);
  guideModeRef.current = guideMode;

  // 換學生暫態全清：AI 面板/進行中請求/再問紀錄/連點防護/抽屜，
  // 並遞增世代讓進行中的舊 AI 回覆回來直接丟棄、不記事件。
  const clearStudentTransients = useCallback(() => {
    identityGenerationRef.current += 1;
    sceneGenerationRef.current.factory += 1;
    sceneGenerationRef.current.school += 1;
    aiRequestSeqRef.current += 1;
    aiInFlightRef.current = null;
    lastAiReplyRef.current.clear();
    persistLastAiReplies(lastAiReplyRef.current);
    lastSubmitRef.current = null;
    lastFullAuditRef.current = null;
    setAiTutor(null);
    setActiveSurveySourceId(null);
    setActiveFactorSourceId(null);
  }, []);

  // 另一分頁換學生（或本分頁發現代碼已變）：立即清舊學生全部
  // 進度狀態（理論/兩場景/Scope3/AI，不只 AI），舊成績不串。
  // 儲存裡若已有新代碼的進度（換人分頁已寫入）就採用它，
  // 否則清成空進度且不 bump savedAt，避免空進度蓋掉新學生
  // 剛寫入的較新進度（雙分頁以 savedAt 決勝）。
  const adoptExternalRotation = useCallback(() => {
    const oldCode = sessionCodeRef.current;
    const code = getSessionCode();
    sessionCodeRef.current = code;
    // 舊代碼段測/quota/session 標記 key 一併清，不留給新學生。
    if (oldCode !== code) clearStudentStorageKeys(oldCode);
    adoptExternalSessionRotation();
    clearStudentTransients();
    let stored: SavedProgress | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      stored = raw ? sanitizeSavedProgress(JSON.parse(raw)) : null;
    } catch { stored = null; }
    if (stored && stored.sessionCode === code) {
      lastSavedAtRef.current = stored.savedAt ?? 0;
      lastSavedTabIdRef.current = stored.tabId ?? '';
      lastProgressSerializedRef.current = progressContentKey(stored);
      setGuideMode(stored.guideMode);
      setTheoryState(stored.theoryState);
      setSceneStates(stored.sceneStates);
      setScope3Submissions(stored.scope3Submissions);
      return;
    }
    if (stored?.savedAt) {
      lastSavedAtRef.current = Math.max(lastSavedAtRef.current, stored.savedAt);
      lastSavedTabIdRef.current = stored.tabId ?? lastSavedTabIdRef.current;
    }
    const emptyTheory = createEmptyTheoryState();
    const emptyScenes: Record<SceneId, SceneState> = {
      factory: createEmptySceneState(), school: createEmptySceneState(),
    };
    const emptySubmissions: Record<SceneId, Scope3SubmissionState> = {
      factory: createEmptyScope3Submission(), school: createEmptyScope3Submission(),
    };
    // 預先標記空進度內容：存檔 effect 不 bump savedAt，
    // 只把代碼換成新代碼寫回，不搶新學生進度的版本序。
    lastProgressSerializedRef.current = progressContentKey({
      guideMode: guideModeRef.current, theoryState: emptyTheory,
      sceneStates: emptyScenes, scope3Submissions: emptySubmissions,
    });
    setTheoryState(emptyTheory);
    setSceneStates(emptyScenes);
    setScope3Submissions(emptySubmissions);
  }, [clearStudentTransients]);

  // submit 入口核對代碼：代碼已變（另一分頁換學生、本分頁尚未
  // 收到 storage 事件）就先清舊狀態並擋下本次提交，不把舊學生
  // 答案/成績記到新代碼名下。
  const ensureSessionCurrent = useCallback((): boolean => {
    if (getSessionCode() === sessionCodeRef.current) return true;
    adoptExternalRotation();
    return false;
  }, [adoptExternalRotation]);

  const getSceneData = useCallback((scene: SceneId) => {
    // 通勤六種全部給：步行／自行車零排放也要記錄人數與里程並判分（排放 0）。
    return scene === 'factory'
      ? { zones: FACTORY_ZONES, sources: FACTORY_SOURCES }
      : { zones: SCHOOL_ZONES, sources: SCHOOL_SOURCES };
  }, []);

  // 整本稽核恢復：全部作答指紋與 Scope 3 判斷都回到稽核當下快照時，
  // 以現行判分重算稽核結果恢復（checkedAt 沿用快照），不必再按一次檢查；
  // 任一指紋不同就失效。Scope 3 判斷須已送出且未改動（改回送出版本
  // 的當下 submission 尚未更新，呼叫端以 assessmentsMatchSubmission 明示）。
  const restoredInventoryAudit = (
    scene: SceneId,
    candidate: SceneState,
    assessmentsMatchSubmission = false,
  ) => {
    const submission = scope3SubmissionsRef.current[scene];
    const submissionOk = (submission.submitted && !submission.needsResubmit) ||
      assessmentsMatchSubmission;
    if (!submissionOk) return null;
    const { zones, sources } = getSceneData(scene);
    if (!canRestoreInventoryAudit(
      candidate.inventoryAuditSnapshot, sources, candidate.entries,
      candidate.selectedScope3Assessments)) return null;
    const recomputed = auditFullInventory(zones, sources, candidate);
    return { ...recomputed, checkedAt: candidate.inventoryAuditSnapshot!.checkedAt };
  };

  // session_start：每位學生每教材版本記一次（收集 OFF 時不送）。
  useEffect(() => {
    const info = getHintModeInfo();
    logSessionStart({ aiMode: info.mode, aiModeSource: info.source });
  }, []);

  // 存檔：進度內容改變才更新 savedAt（切頁只改 route 不算新進度），
  // 雙分頁以 savedAt 比新舊，舊分頁的寫入不會蓋掉新分頁的進度。
  useEffect(() => {
    // 本分頁認得的代碼已不是目前代碼（另一分頁換學生、尚未同步）：
    // 不寫檔，避免舊學生進度覆寫新學生的存檔槽位。
    if (sessionCodeRef.current !== getSessionCode()) return;
    try {
      const progressSerialized = progressContentKey({ guideMode, theoryState, sceneStates, scope3Submissions });
      if (progressSerialized !== lastProgressSerializedRef.current) {
        lastProgressSerializedRef.current = progressSerialized;
        lastSavedAtRef.current = Math.max(Date.now(), lastSavedAtRef.current + 1);
        lastSavedTabIdRef.current = tabIdRef.current;
      }
      const progress: SavedProgress = {
        version: 1, route, guideMode, theoryState, sceneStates, scope3Submissions,
        savedAt: lastSavedAtRef.current, tabId: tabIdRef.current,
        // 存檔寫入進度所屬代碼（本分頁認得的代碼），載入/採用只認同代碼。
        sessionCode: sessionCodeRef.current,
      };
      const serialized = JSON.stringify(progress);
      // 已是同一份內容就不重寫，避免雙分頁互觸 storage 事件乒乓寫入。
      if (window.localStorage.getItem(STORAGE_KEY) !== serialized) {
        window.localStorage.setItem(STORAGE_KEY, serialized);
      }
      setStorageWarning(false);
    } catch {
      // 存檔失敗不再靜默：顯示警告讓學生知道重新整理會遺失進度，
      // 先不要關閉分頁；本次作答仍保留在記憶體可繼續。
      setStorageWarning(true);
    }
  }, [route, guideMode, theoryState, sceneStates, scope3Submissions, storageRewriteTick]);

  // 雙分頁同步：另一個分頁寫入較新進度時採用（保留本分頁目前頁面路由），
  // 不讓舊分頁之後的任何寫入把新進度整包覆寫回去。
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      // 雙分頁換學生：另一分頁輪換了 session 代碼，本分頁立刻清舊學生
      // 待送事件/AI 回覆/暫態，避免舊事件用新代碼送出串人、舊回覆留給新學生。
      if (event.key === SESSION_STORAGE_KEY) {
        // 立即清舊學生全部進度狀態（不只 AI）並採用新代碼進度/空進度。
        adoptExternalRotation();
        return;
      }
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      let incoming: SavedProgress | null = null;
      try { incoming = sanitizeSavedProgress(JSON.parse(event.newValue)); } catch { incoming = null; }
      if (!incoming || incoming.tabId === tabIdRef.current) return;
      // 雙分頁採用只認同代碼：另一位學生的進度不採用、也不重寫
      // 自己的舊進度去蓋它；代碼事件到達時由 adoptExternalRotation 處理。
      if (incoming.sessionCode !== sessionCodeRef.current ||
          getSessionCode() !== sessionCodeRef.current) return;
      // 內容與本分頁完全相同（只是 route/tabId 不同）：不採用、不重寫、
      // 不清 AI 面板。否則兩分頁會以各自 tabId 互寫無限乒乓，
      // 另一分頁切頁也會把本分頁進行中的 AI 請求殺掉。
      if (progressContentKey(incoming) === lastProgressSerializedRef.current) {
        if ((incoming.savedAt ?? 0) > lastSavedAtRef.current) {
          lastSavedAtRef.current = incoming.savedAt ?? 0;
          lastSavedTabIdRef.current = incoming.tabId ?? '';
        }
        return;
      }
      // 同毫秒碰撞：savedAt 相同以 tabId 字典序決勝（兩邊結論一致）。
      if (!isNewerSavedVersion(incoming.savedAt ?? 0, incoming.tabId ?? '', lastSavedAtRef.current, lastSavedTabIdRef.current)) {
        // 對方是舊版本卻剛寫進 localStorage：重寫自己的較新版本佔回來。
        setStorageRewriteTick((t) => t + 1);
        return;
      }
      lastSavedAtRef.current = incoming.savedAt ?? 0;
      lastSavedTabIdRef.current = incoming.tabId ?? '';
      // firstScore/submissionCount 單調合併（換學生代碼已變時不合併，
      // 不把上一位學生的首次成績帶進新學生進度）。
      const mergedSubmissions = getSessionCode() === sessionCodeRef.current
        ? mergeScope3SubmissionsMonotonic(scope3SubmissionsRef.current, incoming.scope3Submissions)
        : incoming.scope3Submissions;
      const mergedProgress = { ...incoming, scope3Submissions: mergedSubmissions };
      // 合併結果與 incoming 不同時，讓存檔 effect 以較新 savedAt 寫回，
      // 另一分頁也會採用合併後的首次成績，不乒乓。
      lastProgressSerializedRef.current =
        progressContentKey(mergedProgress) === progressContentKey(incoming)
          ? progressContentKey(incoming) : '';
      // 進度已換成另一分頁的版本，進行中/已顯示的 AI 回覆與舊答案無關，一併失效。
      aiRequestSeqRef.current += 1;
      setAiTutor(null);
      setGuideMode(incoming.guideMode);
      setTheoryState(incoming.theoryState);
      setSceneStates(incoming.sceneStates);
      setScope3Submissions(mergedSubmissions);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [adoptExternalRotation]);

  const navigate = useCallback((next: PageRoute, options?: { replace?: boolean }) => {
    const same = JSON.stringify(routeRef.current) === JSON.stringify(next);
    routeRef.current = next;
    setRoute(next);
    // 切換頁面時保留填寫資料，但關閉浮動調查抽屜/資料依據 modal 以免遮擋其他章節
    setActiveSurveySourceId(null);
    setActiveFactorSourceId(null);
    try {
      const url = `${window.location.pathname}${window.location.search}${routeToHash(next)}`;
      // replace 用於自動補齊 zoneId 等修正，避免上一頁被同頁紀錄卡住；
      // 一般切頁 push，瀏覽器上一頁回到教材上一頁而非直接離開。
      if (options?.replace || same) window.history.replaceState({ route: next }, '', url);
      else window.history.pushState({ route: next }, '', url);
    } catch {
      // history 不可用時仍照常切頁，不擋學習流程。
    }
    window.scrollTo({ top: 0, left: 0 });
  }, []);

  // 首次載入把目前頁寫進 history（replace，不多一筆）；上一頁／下一頁依 hash 還原。
  useEffect(() => {
    try {
      // 切頁一律捲回頂部，不讓瀏覽器自動還原上一頁捲動位置。
      window.history.scrollRestoration = 'manual';
      const url = `${window.location.pathname}${window.location.search}${routeToHash(routeRef.current)}`;
      window.history.replaceState({ route: routeRef.current }, '', url);
    } catch { /* 忽略 */ }
    const onPopState = (event: PopStateEvent) => {
      const next = parseRouteHash(window.location.hash)
        ?? ((event.state as { route?: PageRoute } | null)?.route ?? { page: 'home' as const });
      routeRef.current = next;
      setRoute(next);
      setActiveSurveySourceId(null);
      setActiveFactorSourceId(null);
      window.scrollTo({ top: 0, left: 0 });
    };
    window.addEventListener('popstate', onPopState);
    // 手動改 hash（貼上新連結/改網址列）只有 hashchange 沒有 popstate，
    // 也要同步頁面，避免網址與畫面不一致、重新整理才跳頁。
    const onHashChange = () => {
      const next = parseRouteHash(window.location.hash);
      if (!next || routeToHash(next) === routeToHash(routeRef.current)) return;
      routeRef.current = next;
      setRoute(next);
      setActiveSurveySourceId(null);
      setActiveFactorSourceId(null);
      window.scrollTo({ top: 0, left: 0 });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const toggleGuideMode = useCallback(() => {
    setGuideMode((prev) => !prev);
  }, []);

  const getEntry = useCallback(
    (scene: SceneId, sourceId: string): SurveyEntryState => {
      return sceneStates[scene].entries[sourceId] ?? getEmptyEntry(sourceId);
    },
    [sceneStates]
  );

  const updateEntryDraft = useCallback(
    (scene: SceneId, sourceId: string, patch: Partial<SurveyEntryState>) => {
      const cleanPatch: Partial<SurveyEntryState> = { ...patch };
      for (const field of NUMERIC_ENTRY_FIELDS) {
        const v = cleanPatch[field];
        // 數字欄位長度上限：貼上超長字串不進狀態/存檔，避免卡頓與爆容量。
        if (typeof v === 'string') cleanPatch[field] = normalizeNumericInput(v.slice(0, 64));
      }
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const existing = curScene.entries[sourceId] ?? getEmptyEntry(sourceId);
        const updated: SurveyEntryState = {
          ...existing,
          ...cleanPatch,
          status: existing.status === 'pending' ? 'draft' : patch.status ?? 'draft',
          // 修改答案後舊檢查結果失效，避免通過訊息與解題步驟殘留
          feedback: patch.feedback ?? undefined,
        };
        const source = getSceneData(scene).sources.find((item) => item.id === sourceId);
        // 固定單位題 silent 補值：學生改其他欄位時順手把固定單位寫入，
        // 不另外觸發狀態失效（失效只因學生真的改了答案）。
        const fixedUnit = source ? fixedUnitForSource(source) : '';
        if (fixedUnit) updated.activityUnitInput = fixedUnit;
        const calculated = source ? calculateSourceEmission(source, updated) : null;
        if (source?.commuteMode) {
          // 延人公里永遠依目前通勤欄位重算：係數不適用（計算不支援）時
          // 也要更新，不可留舊值進紀錄（陳文盛 2026-12-24：10km 改 9km
          // 紀錄仍 48,000）。欄位不齊/負數則清空，不留舊值。
          const hc = parseNumericInput(updated.commuteHeadcountInput);
          const km = parseNumericInput(updated.commuteOneWayKmInput);
          const dy = parseNumericInput(updated.commuteDaysPerYearInput);
          const pkm = [hc, km, dy].every((n) => Number.isFinite(n) && n >= 0) ? hc * km * 2 * dy : NaN;
          updated.activityInput = Number.isFinite(pkm) ? String(pkm) : '';
          updated.activityUnitInput = 'p-km';
        }
        updated.answerInput = calculated?.supported ? calculated.tCO2e.toFixed(3) : '';
        // 已通過誤觸欄位後改回原答案（指紋與通過當下相同）：自動恢復 passed，
        // 不必再按提交、不累計 attempts。恢復前以判分重驗，竄改指紋不能假通過。
        const restoredPassed = !!source && !!existing.passedFingerprint &&
          answerFingerprint(updated, source) === existing.passedFingerprint &&
          updated.isIncluded === true &&
          validateSurveyEntry(source, updated).passed;
        if (restoredPassed && source) {
          updated.status = 'passed';
          updated.feedback = validateSurveyEntry(source, { ...updated, attempts: Math.max(0, updated.attempts - 1) });
          updated.lastSubmittedFingerprint = existing.passedFingerprint;
        }
        // 答錯改一格再改回上次提交答案（指紋回到 lastSubmitted、
        // attempts>0）：重算恢復 error feedback，不累計 attempts、
        // 不記事件，學生可直接問 AI；否則同答案重送被擋、AI gating
        // 又要求 feedback，卡成死路。
        if (!restoredPassed && source) {
          const restoredError = restoredErrorFeedback(source, updated);
          if (restoredError) {
            updated.status = 'error';
            updated.feedback = restoredError;
          }
        }
        // 只有區域實體項目改答案才失效該區檢查；單據/通勤項目雖掛在某區，
        // 改它們不該把已通過的區域進度打回去（整本稽核仍失效重檢）。
        const isRegional = !!source && !source.documentRef && !source.commuteMode;
        const nextZoneAudits = { ...curScene.zoneAudits };
        const nextSubmitted = { ...curScene.submittedZones };
        if (isRegional && source && !restoredPassed) { delete nextZoneAudits[source.zoneId]; delete nextSubmitted[source.zoneId]; }
        if (isRegional && source && restoredPassed) {
          // 恢復通過後該區若全數通過，區域完成狀態一併恢復（與提交重送同路徑）。
          const { zones, sources } = getSceneData(scene);
          const zone = zones.find((z) => z.id === source.zoneId);
          const regional = regionalSourcesForZone(source.zoneId, sources);
          const tempEntries = { ...curScene.entries, [sourceId]: updated };
          if (zone && regional.length > 0 &&
              regional.every((item) => isEntryPassed(item, tempEntries[item.id]))) {
            nextZoneAudits[source.zoneId] = auditZone(zone, regional, { ...curScene, entries: tempEntries });
            nextSubmitted[source.zoneId] = true;
          } else {
            delete nextZoneAudits[source.zoneId];
            delete nextSubmitted[source.zoneId];
          }
        }
        const candidate: SceneState = {
          ...curScene,
          entries: { ...curScene.entries, [sourceId]: updated },
          zoneAudits: nextZoneAudits,
          submittedZones: nextSubmitted,
          inventoryAudit: null,
        };
        // 已通過恢復且全部指紋回到稽核當下：整本稽核一併恢復；
        // 否則修改答案後總清冊通過狀態失效要求重檢。
        candidate.inventoryAudit = restoredInventoryAudit(scene, candidate);
        return { ...prev, [scene]: candidate };
      });
    },
    [getSceneData]
  );

  const submitEntry = useCallback(
    (scene: SceneId, source: EmissionSourceDefinition) => {
      if (!ensureSessionCurrent()) return false;
      // 必填未完成就提交沒有意義：跳提示逐項列第幾題哪裡沒完成，
      // 不產生檢查回饋、不累計檢查次數、不解鎖 AI 助教（feedback 不產生）。
      const rawCurrent = normalizeEntryNumerics(sceneStates[scene].entries[source.id] ?? getEmptyEntry(source.id));
      // 固定單位題提交時 silent 補單位（開表不寫狀態，不打 draft/不失效稽核）。
      const fixedUnit = fixedUnitForSource(source);
      const current = fixedUnit && rawCurrent.activityUnitInput !== fixedUnit
        ? { ...rawCurrent, activityUnitInput: fixedUnit }
        : rawCurrent;
      const incomplete = getIncompleteFields(source, current);
      if (incomplete.length > 0) {
        window.alert(formatIncompleteAlert(incomplete));
        return false;
      }
      const fingerprint = answerFingerprint(current, source);
      // 已通過且答案指紋未變重送：什麼都不失效（整本稽核/attempts/feedback 全保留），
      // 只 silent 補固定單位（若舊存檔缺）且不動其他狀態。
      if (isEntryPassed(source, current)) {
        if (rawCurrent.activityUnitInput !== current.activityUnitInput) {
          setSceneStates((prev) => {
            const cur = prev[scene].entries[source.id];
            if (!cur || cur.status !== 'passed') return prev;
            return {
              ...prev,
              [scene]: {
                ...prev[scene],
                entries: { ...prev[scene].entries, [source.id]: { ...cur, activityUnitInput: current.activityUnitInput } },
              },
            };
          });
        }
        return true;
      }
      // 同答案重送不推進提示層級：答案指紋與上次提交相同就直接擋下，
      // 不累計 attempts、不解鎖下一層提示（改了答案才推進）。
      // 比對不依賴 feedback 是否存在：改一格再改回來 feedback 已被清掉，
      // 仍是同答案，照樣擋下。提示文字明說要改答案再試。
      if (current.lastSubmittedFingerprint === fingerprint) {
        window.alert(`答案和上次提交的完全相同：沒有修改答案就重送，不會累計嘗試次數，也不會解鎖下一層提示。請先修改答案再試；卡住可以按「${getHintModeInfo().mode === 'off' ? '固定提示' : 'AI 助教'}」求助。`);
        return false;
      }
      // 提交連點：同題同答案 1 秒內重複提交不累計 attempts。
      const submitKey = `${scene}:${source.id}`;
      const nowMs = Date.now();
      const lastSubmit = lastSubmitRef.current;
      if (lastSubmit && lastSubmit.key === submitKey &&
          lastSubmit.fingerprint === fingerprint && nowMs - lastSubmit.at < 1000) {
        return true;
      }
      lastSubmitRef.current = { key: submitKey, fingerprint, at: nowMs };
      const aiModeInfo = getHintModeInfo();
      // 事件在 setState updater 外記一次：updater 必須是純函式，
      // StrictMode/競態下可能被呼叫兩次，在裡面 logEvent 會重複記
      // 研究資料。以提交當下狀態先算 feedback 記事件，updater 只套用狀態。
      const preCalculated = calculateSourceEmission(source, current);
      const preAnswer = preCalculated?.supported ? preCalculated.tCO2e.toFixed(3) : '';
      const preFeedback = validateSurveyEntry(source, { ...current, answerInput: preAnswer });
      const existing = current;
      const feedback = preFeedback;
      const answer = preAnswer;
      const countAttempt = existing.status !== 'passed';
      logEvent('submit_attempt', {
        scene,
        sourceId: source.id,
        passed: feedback.passed,
        attempt: existing.attempts + (countAttempt ? 1 : 0),
        issueDimensions: feedback.issues.map((i) => i.dimension),
        errorDimensions: feedback.issues.map((i) => ({ '排放源辨識': 'source', 'Scope 分類': 'scope', 'ISO 類別分類': 'category', '活動數據完整性': 'activity', '單位一致性': 'unit', '排放係數適用性': 'factor', '計算結果正確性': 'calculation' } as Record<string, string>)[i.dimension] ?? i.dimension),
        // 學生實際選的分類/單位/係數（研究分析錯誤型態用；不記姓名學號等個資）。
        selectedScope: existing.selectedScope || null,
        selectedTaiwanCategory: existing.selectedTaiwanCategory || null,
        selectedScope3Category: existing.selectedScope3Category || null,
        selectedSourceCategory: existing.selectedSourceCategory || null,
        activityInput: source.commuteMode
          ? (() => { const hc = parseNumericInput(existing.commuteHeadcountInput); const km = parseNumericInput(existing.commuteOneWayKmInput); const dy = parseNumericInput(existing.commuteDaysPerYearInput); return [hc, km, dy].every((n) => Number.isFinite(n) && n >= 0) ? String(hc * km * 2 * dy) : null; })()
          : existing.activityInput || null,
        activityUnit: existing.activityUnitInput || null,
        commuteHeadcountInput: existing.commuteHeadcountInput || null,
        commuteOneWayKmInput: existing.commuteOneWayKmInput || null,
        commuteDaysPerYearInput: existing.commuteDaysPerYearInput || null,
        commuteVehicleCountInput: existing.commuteVehicleCountInput || null,
        answerInput: answer || null,
        selectedFactorId: existing.selectedFactorId || null,
        isIncluded: existing.isIncluded === true,
        aiMode: aiModeInfo.mode,
        aiModeSource: aiModeInfo.source,
      });
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const rawExisting = normalizeEntryNumerics(curScene.entries[source.id] ?? getEmptyEntry(source.id));
        const existing = fixedUnit && rawExisting.activityUnitInput !== fixedUnit
          ? { ...rawExisting, activityUnitInput: fixedUnit }
          : rawExisting;
        // 競態下第二次 updater 看到已通過同答案：整包不動，不清整本稽核。
        if (existing.status === 'passed' && existing.feedback?.passed &&
            answerFingerprint(existing, source) === fingerprint) {
          return prev;
        }
        // 競態下第二次 updater 看到同答案已提交：不重複累計/記事件
        // （同樣不依賴 feedback 是否存在）。
        if (existing.lastSubmittedFingerprint === fingerprint) {
          return prev;
        }
        const calculated = calculateSourceEmission(source, existing);
        const answer = calculated?.supported ? calculated.tCO2e.toFixed(3) : '';
        const candidate = { ...existing, answerInput: answer };
        const feedback = validateSurveyEntry(source, candidate);
        // 必填未完成已在提交入口擋下；已通過重複送出不累計嘗試次數（防刷提示層級與研究數據污染）。
        const countAttempt = existing.status !== 'passed';
        const updated: SurveyEntryState = {
          ...candidate,
          attempts: existing.attempts + (countAttempt ? 1 : 0),
          lastCheckedAt: new Date().toLocaleString('zh-TW', { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }),
          status: feedback.passed ? 'passed' : 'error',
          feedback,
          lastSubmittedFingerprint: fingerprint,
          passedFingerprint: feedback.passed ? fingerprint : existing.passedFingerprint,
        };
        const nextEntries = { ...curScene.entries, [source.id]: updated };
        const tempState: SceneState = { ...curScene, entries: nextEntries };
        const { zones, sources } = getSceneData(scene);
        const zone = zones.find((z) => z.id === source.zoneId);
        const nextZoneAudits = { ...curScene.zoneAudits };
        const nextSubmittedZones = { ...curScene.submittedZones };
        const isRegional = !source.documentRef && !source.commuteMode;
        if (isRegional && zone) {
          const regional = regionalSourcesForZone(zone.id, sources);
          // 區域改答案後重送、該區全通過：自動重稽核恢復完成狀態，
          // 不必學生再回去按一次區域檢查（改答案時 submittedZones 已被清掉）。
          const allRegionalPassed = regional.length > 0 &&
            regional.every((s) => isEntryPassed(s, tempState.entries[s.id]));
          if (curScene.submittedZones[zone.id] || allRegionalPassed) {
            nextZoneAudits[zone.id] = auditZone(zone, regional, tempState);
            nextSubmittedZones[zone.id] = true;
          }
        }
        const candidateState: SceneState = {
          ...curScene,
          entries: nextEntries,
          zoneAudits: nextZoneAudits,
          submittedZones: nextSubmittedZones,
          inventoryAudit: null,
        };
        candidateState.inventoryAudit = restoredInventoryAudit(scene, candidateState);
        return { ...prev, [scene]: candidateState };
      });
      return true;
    },
    [getSceneData, sceneStates, ensureSessionCurrent]
  );

  const runZoneAudit = useCallback(
    (scene: SceneId, zoneId: string) => {
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const { zones, sources } = getSceneData(scene);
        const zone = zones.find((z) => z.id === zoneId);
        if (!zone) return prev;
        const regionalSources = regionalSourcesForZone(zoneId, sources);
        if (regionalSources.length === 0) return prev; // 無實體項目區不做區域檢查
        const result = auditZone(zone, regionalSources, curScene);
        return {
          ...prev,
          [scene]: {
            ...curScene,
            submittedZones: { ...curScene.submittedZones, [zoneId]: true },
            zoneAudits: { ...curScene.zoneAudits, [zoneId]: result },
          },
        };
      });
    },
    [getSceneData]
  );

  const runFullAudit = useCallback(
    (scene: SceneId) => {
      if (!ensureSessionCurrent()) return;
      // Scope 3 適用性未送出（或改了未重新送出）前不跑整本檢查，
      // 否則檢查報告會逐類指出判斷錯誤，變成繞過送出的試答案管道。
      const submission = scope3Submissions[scene];
      if (!submission.submitted || submission.needsResubmit) {
        window.alert('請先到「單據判讀」階段完成 15 類 Scope 3 適用性判斷並按「送出適用性判斷」，再執行完整性檢查。');
        return;
      }
      // 連點去重：狀態指紋未變就不再重跑、不重複記 full_audit 事件
      // （不限 1 秒：同一狀態按幾次都只記一筆，研究數據不被連點灌水）；
      // 答案/判斷有改指紋不同，立刻可再稽核。重置場景會清此紀錄。
      const auditKey = `${scene}:${JSON.stringify(sceneStates[scene].entries)}:${JSON.stringify(sceneStates[scene].selectedScope3Assessments)}`;
      if (lastFullAuditRef.current?.key === auditKey) return;
      lastFullAuditRef.current = { key: auditKey, at: Date.now() };
      const aiModeInfo = getHintModeInfo();
      // 同 submit_attempt：事件在 updater 外記一次，updater 保持純函式。
      {
        const { zones, sources } = getSceneData(scene);
        const invPre = auditFullInventory(zones, sources, sceneStates[scene]);
        logEvent('full_audit', { scene, passed: invPre.passed, completedCount: invPre.completedCount, total: invPre.totalExpectedApplicable, aiMode: aiModeInfo.mode, aiModeSource: aiModeInfo.source });
        void flushEvents();
      }
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const { zones, sources } = getSceneData(scene);
        const inv = auditFullInventory(zones, sources, curScene);
        // 整本稽核的 zoneResults 與區域檢查同一範圍（實體項目），寫回不會倒退進度；
        // 無實體項目的區域（0/0）不寫入區域狀態，避免假完成。
        const regionalResults = inv.zoneResults.filter((z) => z.totalExpected > 0);
        const zoneAuditMap = Object.fromEntries(regionalResults.map((z) => [z.zoneId, z]));
        const submittedMap = Object.fromEntries(regionalResults.map((z) => [z.zoneId, true]));
        return {
          ...prev,
          [scene]: {
            ...curScene,
            submittedZones: { ...curScene.submittedZones, ...submittedMap },
            zoneAudits: { ...curScene.zoneAudits, ...zoneAuditMap },
            inventoryAudit: inv,
            // 指紋快照：之後誤觸改答案又改回原答案（指紋全同）時
            // 整本稽核可自動恢復，不必再按一次檢查。
            inventoryAuditSnapshot: {
              fingerprints: Object.fromEntries(sources.map((source) => [
                source.id,
                answerFingerprint(curScene.entries[source.id] ?? getEmptyEntry(source.id), source),
              ])),
              scope3Assessments: { ...curScene.selectedScope3Assessments },
              checkedAt: inv.checkedAt,
            },
          },
        };
      });
    },
    [getSceneData, scope3Submissions, sceneStates, ensureSessionCurrent]
  );

  const setScope3Assessment = useCallback(
    (scene: SceneId, catNumber: number, value: Scope3AssessmentValue) => {
      const nextAssessments = {
        ...sceneStates[scene].selectedScope3Assessments,
        [catNumber]: value,
      };
      setSceneStates((prev) => {
        const candidate: SceneState = {
          ...prev[scene],
          selectedScope3Assessments: {
            ...prev[scene].selectedScope3Assessments,
            [catNumber]: value,
          },
          inventoryAudit: null,
        };
        // 判斷改回稽核當下版本且指紋全同：整本稽核一併恢復。
        const submission = scope3SubmissionsRef.current[scene];
        const matchesSubmission = !!submission.submittedAssessments &&
          SCOPE3_CATEGORIES.every((cat) =>
            candidate.selectedScope3Assessments[cat.number] ===
              submission.submittedAssessments![cat.number]);
        candidate.inventoryAudit = restoredInventoryAudit(scene, candidate, matchesSubmission);
        return { ...prev, [scene]: candidate };
      });
      // 送出後改答案：對錯顯示先收回，必須重新送出才再顯示（改回送出版本則恢復）。
      setScope3Submissions((prev) => {
        const cur = prev[scene];
        if (!cur.submittedAssessments) return prev;
        const matchesSnapshot = SCOPE3_CATEGORIES.every(
          (cat) => nextAssessments[cat.number] === cur.submittedAssessments![cat.number]
        );
        if (cur.submitted === matchesSnapshot && cur.needsResubmit === !matchesSnapshot) return prev;
        return {
          ...prev,
          [scene]: { ...cur, submitted: matchesSnapshot, needsResubmit: !matchesSnapshot },
        };
      });
    },
    [sceneStates]
  );

  const submitScope3Assessments = useCallback(
    (scene: SceneId): boolean => {
      if (!ensureSessionCurrent()) return false;
      const assessments = sceneStates[scene].selectedScope3Assessments;
      if (!SCOPE3_CATEGORIES.every((cat) => assessments[cat.number])) return false;
      // 排除判斷計分（陳文盛教授：不列入的理由也要計分）：
      // 15 類逐類判分，亂排除（該適用判不適用）扣分，另記排除子分數與 F1。
      const scored = scoreScope3Assessments(scene, assessments);
      const score = scored.score;
      const cur = scope3Submissions[scene];
      // 連點防護：已送出且判斷與送出快照完全相同，不重複計 submissionCount/事件。
      if (cur.submitted && !cur.needsResubmit && cur.submittedAssessments &&
          SCOPE3_CATEGORIES.every((cat) => assessments[cat.number] === cur.submittedAssessments![cat.number])) {
        return true;
      }
      const isFirstSubmission = cur.firstScore === null;
      const firstScore = cur.firstScore ?? score;
      const now = new Date().toISOString();
      const aiModeInfo = getHintModeInfo();
      // 事件紀錄（收集開關仍 OFF）：首次成績與每次送出都留紀錄，改答案重新送出也會記。
      logEvent('scope3_assessment_submit', {
        scene,
        score,
        total: SCOPE3_CATEGORIES.length,
        firstScore,
        isFirstSubmission,
        submissionCount: cur.submissionCount + 1,
        exclusionCorrect: scored.exclusionCorrect,
        exclusionTotal: scored.exclusionTotal,
        wrongExclusions: scored.wrongExclusions,
        missedExclusions: scored.missedExclusions,
        // 四捨五入 4 位小數，避免浮點長尾進研究資料。
        precision: Math.round(scored.precision * 10000) / 10000,
        recall: Math.round(scored.recall * 10000) / 10000,
        f1: Math.round(scored.f1 * 10000) / 10000,
        assessments: { ...assessments },
        aiMode: aiModeInfo.mode,
        aiModeSource: aiModeInfo.source,
      });
      setScope3Submissions((prev) => ({
        ...prev,
        [scene]: {
          submitted: true,
          needsResubmit: false,
          firstScore: prev[scene].firstScore ?? score,
          lastScore: score,
          submissionCount: prev[scene].submissionCount + 1,
          firstSubmittedAt: prev[scene].firstSubmittedAt ?? now,
          lastSubmittedAt: now,
          submittedAssessments: { ...assessments },
          resetPreserved: null,
        },
      }));
      return true;
    },
    [sceneStates, scope3Submissions, ensureSessionCurrent]
  );

  const resetScene = useCallback((scene: SceneId) => {
    if (!ensureSessionCurrent()) return;
    // 同一位學生重置場景重做：作答全清，但 Scope 3 首次成績保留
    // （firstScore/firstSubmittedAt 不可被重置抹除，否則重做後首次成績
    // 變成重做成績、研究紀錄失真），並記一筆 scene_reset 事件。
    // 換一位學生走 resetForNewStudent 全清，不經這裡。
    // 該段段測草稿與曝光標記一併清（重做後重新曝光計時），
    // 首次成績 record 保留不動。
    clearSectionTestDraftAndView(scene, sessionCodeRef.current);
    sceneGenerationRef.current[scene] += 1;
    // 只失效本場景的 AI 請求：另一場景進行中的回覆照常回來顯示，
    // 不可序號遞增殺掉它又不清 loading，讓面板卡在「思考中」。
    if (aiTutorRef.current?.sceneId === scene) {
      aiRequestSeqRef.current += 1;
      setAiTutor((prev) => (prev?.sceneId === scene ? null : prev));
    }
    // 本場景 AI 進行中標記一併清：不清的話重置後同題同答案按 AI 被
    // aiInFlight 擋下、按鈕看似死了（舊請求回來也不會顯示）。
    if (aiInFlightRef.current?.startsWith(`${scene}:`)) aiInFlightRef.current = null;
    for (const key of [...lastAiReplyRef.current.keys()]) {
      if (key.startsWith(`${scene}:`)) lastAiReplyRef.current.delete(key);
    }
    persistLastAiReplies(lastAiReplyRef.current);
    if (lastSubmitRef.current?.key.startsWith(`${scene}:`)) lastSubmitRef.current = null;
    if (lastFullAuditRef.current?.key.startsWith(`${scene}:`)) lastFullAuditRef.current = null;
    const curSubmission = scope3Submissions[scene];
    const aiModeInfo = getHintModeInfo();
    logEvent('scene_reset', {
      scene,
      preservedFirstScore: curSubmission.firstScore,
      submissionCount: curSubmission.submissionCount,
      aiMode: aiModeInfo.mode,
      aiModeSource: aiModeInfo.source,
    });
    setScope3Submissions((prev) => {
      const prevSubmission = prev[scene];
      const preserved = prevSubmission.firstScore !== null && prevSubmission.submissionCount > 0
        ? {
            score: prevSubmission.firstScore,
            firstSubmittedAt: prevSubmission.firstSubmittedAt,
            submissionCount: prevSubmission.submissionCount,
          }
        : null;
      return {
        ...prev,
        [scene]: {
          ...createEmptyScope3Submission(),
          firstScore: preserved ? preserved.score : null,
          firstSubmittedAt: preserved?.firstSubmittedAt,
          submissionCount: preserved ? preserved.submissionCount : 0,
          // 獨立保留欄位：存檔清理時核對一致才保留首次成績。
          resetPreserved: preserved,
        },
      };
    });
    setSceneStates((prev) => ({
      ...prev,
      [scene]: createEmptySceneState(),
    }));
    setActiveSurveySourceId(null);
    setActiveFactorSourceId(null);
  }, [scope3Submissions, ensureSessionCurrent]);

  const resetForNewStudent = useCallback(() => {
    // 換一位學生完整重置：兩場景、Scope3 送出、理論進度全清；
    // AI 進行中/已顯示回覆、提交連點與整本稽核暫態一併失效，
    // 上一位的回覆、理論答案與暫態不留給下一位（匿名代碼由設定頁輪換）。
    identityGenerationRef.current += 1;
    sceneGenerationRef.current.factory += 1;
    sceneGenerationRef.current.school += 1;
    // 本分頁換學生也要更新認得的 session 代碼（設定頁先輪換代碼再呼叫
    // 本函式）：不更新的話之後雙分頁進度合併會誤判代碼已變、
    // 不合併新學生自己的 firstScore。
    const oldCode = sessionCodeRef.current;
    sessionCodeRef.current = getSessionCode();
    // 代碼真的換了才清舊代碼段測/quota/session 標記 key；輪換失敗
    // 仍是同一代碼（換人未完成）不可清，否則抹掉本人首次成績。
    if (oldCode !== sessionCodeRef.current) clearStudentStorageKeys(oldCode);
    aiRequestSeqRef.current += 1;
    aiInFlightRef.current = null;
    lastAiReplyRef.current.clear();
    persistLastAiReplies(lastAiReplyRef.current);
    lastSubmitRef.current = null;
    lastFullAuditRef.current = null;
    setAiTutor(null);
    setTheoryState(createEmptyTheoryState());
    setScope3Submissions({ factory: createEmptyScope3Submission(), school: createEmptyScope3Submission() });
    setSceneStates({ factory: createEmptySceneState(), school: createEmptySceneState() });
    setActiveSurveySourceId(null);
    setActiveFactorSourceId(null);
    const info = getHintModeInfo();
    logSessionStart({ aiMode: info.mode, aiModeSource: info.source });
  }, []);

  const askAiTutor = useCallback(
    async (scene: SceneId, source: EmissionSourceDefinition) => {
      if (!ensureSessionCurrent()) return;
      const entry = sceneStates[scene].entries[source.id] ?? getEmptyEntry(source.id);
      // AI 助教 gating：必須先提交並檢查此項目才能問 AI。feedback 只在提交後存在，
      // 改答案時 updateEntryDraft 會清掉 feedback，所以未提交/改了未再提交都會被擋；
      // 已通過項目 feedback 存在，照常可問。不發送任何請求。
      if (!entry.feedback) {
        window.alert(getHintModeInfo().mode === 'off'
          ? '請先點擊提交並檢查此項目，檢查後才能看固定提示。'
          : '請先點擊提交並檢查此項目，檢查後才能問 AI 助教。');
        return;
      }
      // 已通過題目停用 AI：沒有錯誤可引導，送出空 issues 只會得到
      // 「你答錯了」式誤導回覆還扣次數；改答案後 feedback 清除、重新提交未過才可再問。
      if (isEntryPassed(source, entry)) {
        window.alert(getHintModeInfo().mode === 'off' ? '這一題已通過檢查，不需要再看固定提示。想複習可看下方計算／解題步驟。' : '這一題已通過檢查，不需要再問 AI 助教。想複習可看下方計算／解題步驟。');
        return;
      }
      const attemptLevel = entry.feedback?.attemptLevel ?? entry.attempts;
      const hintIssues = buildHintIssues(
        entry,
        entry.feedback?.issues ?? [],
        EF_BY_ID[entry.selectedFactorId]?.name,
      );
      // 分層固定提示：未提交或第一次答錯只給方向，第四次才附 hintLevel1、第五次 hintLevel2。
      const layeredHint =
        attemptLevel >= 5
          ? source.hintLevel2
          : attemptLevel === 4
            ? source.hintLevel1
            : '先想三件事：排放發生在哪裡、由誰控制、是買進來的能源還是價值鏈活動？把你的想法說出來，再對照題目資料。';
      const guideStep = guideStepForEntry(source, entry);
      // 競態防護：序號確保只有最新請求寫入；指紋確保回覆對應提問當下的答案，
      // 切題後再問、改答案後舊回覆回來，都不會覆寫或顯示在新答案上。
      const fingerprint = entryFingerprint(entry, source);
      const pureAnswerFingerprint = answerFingerprint(entry, source);
      // 同一答案重複按：進行中直接擋；已有 AI 回覆先確認（再問再扣 1 次），
      // 固定提示 fallback 不扣次可直接重問（AI 連不上時重試不被擋）。
      const inFlightKey = `${scene}:${source.id}:${fingerprint}`;
      if (aiInFlightRef.current === inFlightKey) return;
      const alreadyAnsweredSameAnswer =
        shouldConfirmAiReask(aiTutor, scene, source.id, pureAnswerFingerprint) ||
        hasAiReply(lastAiReplyRef.current, `${scene}:${source.id}`, pureAnswerFingerprint);
      if (alreadyAnsweredSameAnswer &&
          !window.confirm('同一答案已有 AI 助教回覆，再問一次會再扣 1 次今日次數。確定要再問嗎？')) {
        return;
      }
      const requestId = ++aiRequestSeqRef.current;
      const identityGeneration = identityGenerationRef.current;
      const sceneGeneration = sceneGenerationRef.current[scene];
      aiInFlightRef.current = inFlightKey;
      const isCurrent = () => {
        if (aiRequestSeqRef.current !== requestId) return false;
        const nowEntry = sceneStatesRef.current[scene].entries[source.id];
        return !!nowEntry && entryFingerprint(nowEntry, source) === fingerprint;
      };
      // aiMode 在請求前讀取記錄：請求進行中切換開關，事件仍記
      // 提問當下的模式，不把固定提示組/AI 組記錯組。
      const aiModeInfo = getHintModeInfo();
      const requestSessionCode = getSessionCode();
      const requestHash = typeof window !== 'undefined' ? window.location.hash : '';
      setAiTutor({ sceneId: scene, sourceId: source.id, text: '', label: '', loading: true, fingerprint, answerFingerprint: pureAnswerFingerprint, requestId });
      let pendingLate = false;
      const finishResult = (result: Awaited<ReturnType<typeof requestHint>>) => {
        const sameGeneration = identityGenerationRef.current === identityGeneration &&
          sceneGenerationRef.current[scene] === sceneGeneration;
        {
          const displayed = sameGeneration && isCurrent() &&
            (typeof document === 'undefined' || document.visibilityState === 'visible') &&
            (typeof window === 'undefined' || window.location.hash === requestHash);
          if (sameGeneration && result.source === 'ai') {
            rememberAiReply(lastAiReplyRef.current, `${scene}:${source.id}`, pureAnswerFingerprint);
            persistLastAiReplies(lastAiReplyRef.current);
          }
          logEvent('ai_hint', {
            scene, sourceId: source.id, attemptLevel,
            hintSource: result.source, hintText: result.text,
            waitedMs: result.waitedMs ?? null,
            waitedOver10Min: (result.waitedMs ?? 0) > 600000,
            hintDisplayed: displayed,
            sawWaitingFixed: result.sawWaitingFixed === true && displayed,
            fallbackReason: result.fallbackReason ?? null,
            model: result.model ?? null, promptVersion: result.promptVersion ?? null,
            aiMode: aiModeInfo.mode, aiModeSource: aiModeInfo.source, sessionCode: requestSessionCode,
          });
        }
        if (aiInFlightRef.current === inFlightKey) aiInFlightRef.current = null;
        if (!isCurrent()) {
          if (aiRequestSeqRef.current === requestId) {
            setAiTutor((prev) => (prev?.requestId === requestId ? null : prev));
          }
          return;
        }
        setAiTutor({ sceneId: scene, sourceId: source.id, text: result.text, label: result.label, loading: false, fingerprint, answerFingerprint: pureAnswerFingerprint, requestId });
      };
      try {
        const result = await requestHint({
          sourceId: source.id,
          sourceName: source.name,
          equipmentName: source.equipmentName,
          purpose: source.purpose,
          teachingObservation: source.teachingObservation,
          guideStep,
          attemptLevel,
          issues: hintIssues,
          fixedHint: buildFixedHintText(hintIssues, layeredHint, attemptLevel),
        }, {
          // 等 10 秒先給固定提示；AI 晚到只在仍是同一學生/同一答案時換上，
          // 事件只記最終來源一次，不重複記、不串人。
          onLateAiResult: (late) => finishResult(late),
        });
        if (result.aiPending) {
          pendingLate = true;
          if (isCurrent()) {
            setAiTutor({ sceneId: scene, sourceId: source.id, text: result.text, label: result.label, loading: true, aiPending: true, fingerprint, answerFingerprint: pureAnswerFingerprint, requestId });
          }
          return;
        }
        finishResult(result);
      } catch {
        if (!isCurrent()) {
          if (aiRequestSeqRef.current === requestId) {
            setAiTutor((prev) => (prev?.requestId === requestId ? null : prev));
          }
          return;
        }
        setAiTutor({
          sceneId: scene,
          sourceId: source.id,
          text: buildFixedHintText(hintIssues, layeredHint, attemptLevel),
          label: '固定提示',
          loading: false,
          fingerprint,
          answerFingerprint: pureAnswerFingerprint,
          requestId,
        });
      } finally {
        // aiPending 時背景請求還在跑，保留 inFlight 防重複按再扣次；
        // finishResult（晚到 callback）會解除。
        if (!pendingLate && aiInFlightRef.current === inFlightKey) aiInFlightRef.current = null;
      }
    },
    [sceneStates, aiTutor, ensureSessionCurrent]
  );

  return (
    <GameContext.Provider
      value={{
        route,
        navigate,
        guideMode,
        toggleGuideMode,
        setGuideMode,
        theoryState,
        setTheoryState,
        sceneStates,
        getSceneData,
        getEntry,
        updateEntryDraft,
        submitEntry,
        runZoneAudit,
        runFullAudit,
        setScope3Assessment,
        scope3Submissions,
        submitScope3Assessments,
        resetScene,
        resetForNewStudent,
        storageWarning,
        activeSurveySourceId,
        openSurvey: (id) => setActiveSurveySourceId(id),
        closeSurvey: () => setActiveSurveySourceId(null),
        aiTutor,
        askAiTutor,
        activeFactorSourceId,
        openSourceModal: (id) => setActiveFactorSourceId(id),
        closeSourceModal: () => setActiveFactorSourceId(null),
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
