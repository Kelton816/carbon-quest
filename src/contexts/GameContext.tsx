import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import {
  PageRoute,
  SceneId,
  SceneState,
  ScopeType,
  SurveyEntryState,
  EmissionSourceDefinition,
} from '../types';
import { FACTORY_SOURCES, FACTORY_ZONES } from '../data/scenarios/factoryScenario';
import { SCHOOL_SOURCES, SCHOOL_ZONES } from '../data/scenarios/schoolScenario';
import { validateSurveyEntry } from '../engine/validation/surveyValidator';
import { formatIncompleteAlert, getIncompleteFields } from '../engine/validation/incompleteFields';
import { flushEvents, logEvent } from '../services/eventLogger';
import { auditFullInventory, auditZone } from '../engine/inventoryAudit/inventoryAuditor';
import { calculateSourceEmission } from '../engine/calculations/sourceCalculator';
import { requestHint } from '../services/hintProvider';
import { buildFixedHintText, buildHintIssues } from '../services/aiTutorContext';
import { EF_BY_ID } from '../data/emission_factors/factors';
import { SCOPE3_CATEGORIES } from '../data/theory/theoryData';

export interface AiTutorState {
  sceneId: SceneId;
  sourceId: string;
  text: string;
  label: string;
  loading: boolean;
}

export type Scope3AssessmentValue = '適用' | '不適用' | '尚待判斷' | '';

/**
 * Scope 3 適用性判斷的送出狀態（與進度一起存 localStorage）。
 * 未送出前不顯示對錯／完成勾勾，避免逐格試答案；送出後改答案
 * 必須重新送出（needsResubmit），首次送出成績另外保留供研究紀錄。
 */
export interface Scope3SubmissionState {
  submitted: boolean;
  needsResubmit: boolean;
  firstScore: number | null;
  lastScore: number | null;
  submissionCount: number;
  firstSubmittedAt?: string;
  lastSubmittedAt?: string;
  submittedAssessments: Record<number, Scope3AssessmentValue> | null;
}

function createEmptyScope3Submission(): Scope3SubmissionState {
  return {
    submitted: false,
    needsResubmit: false,
    firstScore: null,
    lastScore: null,
    submissionCount: 0,
    submittedAssessments: null,
  };
}

function sanitizeScope3Submission(raw: unknown): Scope3SubmissionState {
  const empty = createEmptyScope3Submission();
  if (!raw || typeof raw !== 'object') return empty;
  const value = raw as Record<string, unknown>;
  const score = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 15 ? (v as number) : null);
  let snapshot: Record<number, Scope3AssessmentValue> | null = null;
  if (value.submittedAssessments && typeof value.submittedAssessments === 'object') {
    snapshot = {};
    for (const cat of SCOPE3_CATEGORIES) {
      const v = (value.submittedAssessments as Record<string, unknown>)[cat.number];
      snapshot[cat.number] = v === '適用' || v === '不適用' || v === '尚待判斷' ? v : '';
    }
    if (SCOPE3_CATEGORIES.some((cat) => !snapshot![cat.number])) snapshot = null;
  }
  return {
    // 沒有完整送出快照就不算已送出（舊存檔／損壞存檔回到未送出，不洩對錯）。
    submitted: value.submitted === true && snapshot !== null,
    needsResubmit: value.needsResubmit === true && snapshot !== null,
    firstScore: score(value.firstScore),
    lastScore: score(value.lastScore),
    submissionCount: Number.isInteger(value.submissionCount) && (value.submissionCount as number) >= 0 ? (value.submissionCount as number) : 0,
    firstSubmittedAt: typeof value.firstSubmittedAt === 'string' ? value.firstSubmittedAt : undefined,
    lastSubmittedAt: typeof value.lastSubmittedAt === 'string' ? value.lastSubmittedAt : undefined,
    submittedAssessments: snapshot,
  };
}

/** 活動數據接受千分位逗號貼上（180,000／180，000）：存入前去掉逗號與空白。 */
export function normalizeNumericInput(value: string): string {
  return value.replace(/[,，\s]/g, '');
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

function createEmptySceneState(): SceneState {
  return {
    entries: {},
    submittedZones: {},
    zoneAudits: {},
    inventoryAudit: null,
    selectedScope3Assessments: {},
  };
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

interface TheoryMemoryState {
  ch1QuizAnswers: Record<string, string>;
  ch1QuizSubmitted: Record<string, boolean>;
  ch2DragAssignments: Record<string, ScopeType | ''>;
  ch2DragChecked: boolean;
  ch3SelectedOrgUnit: string;
  ch3SelectedBoundaryApproach: 'equity' | 'financial' | 'operational';
}

interface SavedProgress {
  version: 1;
  route: PageRoute;
  guideMode: boolean;
  theoryState: TheoryMemoryState;
  sceneStates: Record<SceneId, SceneState>;
  scope3Submissions?: Record<SceneId, Scope3SubmissionState>;
}

const STORAGE_KEY = 'ghg-inventory-learning-progress-v1';

function loadProgress(): SavedProgress | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as SavedProgress;
    if (value.version !== 1 || !value.sceneStates?.factory || !value.sceneStates?.school) return null;
    // 深層清理損壞/舊版存檔，避免缺欄位或型別錯誤造成白屏且無法自救。
    for (const scene of ['factory', 'school'] as SceneId[]) {
      const st = value.sceneStates[scene] as unknown as Record<string, unknown>;
      const entries = (st.entries && typeof st.entries === 'object') ? st.entries as Record<string, Record<string, unknown>> : {};
      for (const [id, e] of Object.entries(entries)) {
        if (!e || typeof e !== 'object') { delete entries[id]; continue; }
        for (const k of ['selectedSourceCategory','selectedScope','activityInput','activityUnitInput','commuteHeadcountInput','commuteOneWayKmInput','commuteDaysPerYearInput','commuteVehicleCountInput','selectedFactorId','answerInput','gasTypeInput']) {
          if (typeof e[k] !== 'string') e[k] = '';
        }
        // 舊存檔若存了千分位逗號（180,000），讀回時正規化成可解析數字。
        for (const k of NUMERIC_ENTRY_FIELDS) e[k] = normalizeNumericInput(e[k] as string);
        if (!(typeof e.selectedScope3Category === 'number' || e.selectedScope3Category === '')) e.selectedScope3Category = '';
        if (!(Number.isInteger(e.selectedTaiwanCategory) && (e.selectedTaiwanCategory as number) >= 1 && (e.selectedTaiwanCategory as number) <= 6)) e.selectedTaiwanCategory = '';
        e.isIncluded = e.isIncluded === true;
        e.attempts = Number.isInteger(e.attempts) && (e.attempts as number) >= 0 ? e.attempts : 0;
        if (!['pending','draft','error','passed'].includes(e.status as string)) e.status = 'draft';
        const fb = e.feedback as Record<string, unknown> | undefined;
        if (fb && (!Array.isArray(fb.issues) || typeof fb.passed !== 'boolean')) delete e.feedback;
        // 舊存檔「已通過」重驗：係數/題目更新後不再通過者降級，避免進度與稽核打架。
        if (e.status === 'passed') {
          const src = (scene === 'factory' ? FACTORY_SOURCES : SCHOOL_SOURCES).find((s) => s.id === id);
          const ok = !!src && e.isIncluded === true && validateSurveyEntry(src, e as unknown as SurveyEntryState).passed;
          if (!ok) { e.status = 'error'; delete e.feedback; }
        }
      }
      st.entries = entries;
      if (!st.submittedZones || typeof st.submittedZones !== 'object') st.submittedZones = {};
      if (!st.zoneAudits || typeof st.zoneAudits !== 'object') st.zoneAudits = {};
      for (const [zid, za] of Object.entries(st.zoneAudits as Record<string, Record<string, unknown>>)) {
        if (!za || !Array.isArray(za.issues) || !Array.isArray(za.sourceStatuses)) delete (st.zoneAudits as Record<string, unknown>)[zid];
      }
      const inv = st.inventoryAudit as Record<string, unknown> | null;
      if (inv && (typeof inv.passed !== 'boolean' || !Array.isArray(inv.issues) || !Array.isArray(inv.zoneResults))) st.inventoryAudit = null;
      if (!st.selectedScope3Assessments || typeof st.selectedScope3Assessments !== 'object') st.selectedScope3Assessments = {};
    }
    const route = value.route as unknown as Record<string, unknown>;
    if (!route || !['home','theory','scene','settings'].includes(route.page as string)) value.route = { page: 'home' };
    else if (route.page === 'scene' && route.scene !== 'factory' && route.scene !== 'school') value.route = { page: 'home' };
    if (typeof value.guideMode !== 'boolean') value.guideMode = true;
    if (!value.theoryState || typeof value.theoryState !== 'object') return null;
    value.scope3Submissions = {
      factory: sanitizeScope3Submission(value.scope3Submissions?.factory),
      school: sanitizeScope3Submission(value.scope3Submissions?.school),
    };
    return value;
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
  submitEntry: (scene: SceneId, source: EmissionSourceDefinition) => void;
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
  // 重置／換學生時遞增該場景世代，進行中的 AI 請求回來也不得把舊回覆寫回面板。
  const aiGenerationRef = useRef<Record<SceneId, number>>({ factory: 0, school: 0 });
  const [scope3Submissions, setScope3Submissions] = useState<Record<SceneId, Scope3SubmissionState>>(
    saved?.scope3Submissions ?? { factory: createEmptyScope3Submission(), school: createEmptyScope3Submission() }
  );

  const [theoryState, setTheoryState] = useState<TheoryMemoryState>(saved?.theoryState ?? {
    ch1QuizAnswers: {},
    ch1QuizSubmitted: {},
    ch2DragAssignments: {},
    ch2DragChecked: false,
    ch3SelectedOrgUnit: 'warehouse_jv',
    ch3SelectedBoundaryApproach: 'operational',
  });

  const [sceneStates, setSceneStates] = useState<Record<SceneId, SceneState>>(saved?.sceneStates ?? {
    factory: createEmptySceneState(),
    school: createEmptySceneState(),
  });

  const getSceneData = useCallback((scene: SceneId) => {
    // 通勤六種全部給：步行／自行車零排放也要記錄人數與里程並判分（排放 0）。
    return scene === 'factory'
      ? { zones: FACTORY_ZONES, sources: FACTORY_SOURCES }
      : { zones: SCHOOL_ZONES, sources: SCHOOL_SOURCES };
  }, []);

  useEffect(() => {
    try {
      const progress: SavedProgress = { version: 1, route, guideMode, theoryState, sceneStates, scope3Submissions };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Private browsing or quota restrictions should not interrupt the in-session game.
    }
  }, [route, guideMode, theoryState, sceneStates, scope3Submissions]);

  const navigate = useCallback((next: PageRoute, options?: { replace?: boolean }) => {
    const same = JSON.stringify(routeRef.current) === JSON.stringify(next);
    routeRef.current = next;
    setRoute(next);
    // 切換頁面時保留填寫資料，但關閉浮動調查抽屜以免遮擋其他章節
    setActiveSurveySourceId(null);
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
      window.scrollTo({ top: 0, left: 0 });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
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
        if (typeof v === 'string') cleanPatch[field] = normalizeNumericInput(v);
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
        const calculated = source ? calculateSourceEmission(source, updated) : null;
        if (source?.commuteMode && calculated?.supported) {
          updated.activityInput = String(calculated.activityValue);
          updated.activityUnitInput = calculated.activityUnit;
        }
        updated.answerInput = calculated?.supported ? calculated.tCO2e.toFixed(3) : '';
        const zoneId = source?.zoneId;
        const nextZoneAudits = { ...curScene.zoneAudits };
        const nextSubmitted = { ...curScene.submittedZones };
        if (zoneId) { delete nextZoneAudits[zoneId]; delete nextSubmitted[zoneId]; }
        return {
          ...prev,
          [scene]: {
            ...curScene,
            entries: {
              ...curScene.entries,
              [sourceId]: updated,
            },
            // 修改答案後區域與總清冊通過狀態都失效，要求重檢
            zoneAudits: nextZoneAudits,
            submittedZones: nextSubmitted,
            inventoryAudit: null,
          },
        };
      });
    },
    [getSceneData]
  );

  const submitEntry = useCallback(
    (scene: SceneId, source: EmissionSourceDefinition) => {
      // 必填未完成就提交沒有意義：跳提示逐項列第幾題哪裡沒完成，
      // 不產生檢查回饋、不累計檢查次數、不解鎖 AI 助教（feedback 不產生）。
      const current = normalizeEntryNumerics(sceneStates[scene].entries[source.id] ?? getEmptyEntry(source.id));
      const incomplete = getIncompleteFields(source, current);
      if (incomplete.length > 0) {
        window.alert(formatIncompleteAlert(incomplete));
        return;
      }
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const existing = normalizeEntryNumerics(curScene.entries[source.id] ?? getEmptyEntry(source.id));
        const calculated = calculateSourceEmission(source, existing);
        const answer = calculated?.supported ? calculated.tCO2e.toFixed(3) : '';
        const candidate = { ...existing, answerInput: answer };
        const feedback = validateSurveyEntry(source, candidate);
        // 必填未完成已在提交入口擋下；已通過重複送出不累計嘗試次數（防刷提示層級與研究數據污染）。
        const countAttempt = existing.status !== 'passed';
        logEvent('submit_attempt', {
          scene,
          sourceId: source.id,
          passed: feedback.passed,
          attempt: existing.attempts + (countAttempt ? 1 : 0),
          issueDimensions: feedback.issues.map((i) => i.dimension),
          errorDimensions: feedback.issues.map((i) => ({ '排放源辨識': 'source', 'Scope 分類': 'scope', '台灣類別分類': 'category', '活動數據完整性': 'activity', '單位一致性': 'unit', '排放係數適用性': 'factor', '計算結果正確性': 'calculation' } as Record<string, string>)[i.dimension] ?? i.dimension),
        });
        const updated: SurveyEntryState = {
          ...candidate,
          attempts: existing.attempts + (countAttempt ? 1 : 0),
          lastCheckedAt: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
          status: feedback.passed ? 'passed' : 'error',
          feedback,
        };
        const nextEntries = { ...curScene.entries, [source.id]: updated };
        const tempState: SceneState = { ...curScene, entries: nextEntries };
        const { zones, sources } = getSceneData(scene);
        const zone = zones.find((z) => z.id === source.zoneId);
        const nextZoneAudits = { ...curScene.zoneAudits };
        if (zone && curScene.submittedZones[zone.id]) {
          const regional = sources.filter((item) => item.zoneId === zone.id && !item.documentRef && !item.commuteMode);
          nextZoneAudits[zone.id] = auditZone(zone, regional, tempState);
        }
        return {
          ...prev,
          [scene]: {
            ...curScene,
            entries: nextEntries,
            zoneAudits: nextZoneAudits,
            inventoryAudit: null,
          },
        };
      });
    },
    [getSceneData, sceneStates]
  );

  const runZoneAudit = useCallback(
    (scene: SceneId, zoneId: string) => {
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const { zones, sources } = getSceneData(scene);
        const zone = zones.find((z) => z.id === zoneId);
        if (!zone) return prev;
        const regionalSources = sources.filter((source) => source.zoneId === zoneId && !source.documentRef && !source.commuteMode);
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
      // Scope 3 適用性未送出（或改了未重新送出）前不跑整本檢查，
      // 否則檢查報告會逐類指出判斷錯誤，變成繞過送出的試答案管道。
      const submission = scope3Submissions[scene];
      if (!submission.submitted || submission.needsResubmit) {
        window.alert('請先到「單據判讀」階段完成 15 類 Scope 3 適用性判斷並按「送出適用性判斷」，再執行完整性檢查。');
        return;
      }
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const { zones, sources } = getSceneData(scene);
        const inv = auditFullInventory(zones, sources, curScene);
        logEvent('full_audit', { scene, passed: inv.passed, completedCount: inv.completedCount, total: inv.totalExpectedApplicable });
        void flushEvents();
        const zoneAuditMap = Object.fromEntries(inv.zoneResults.map((z) => [z.zoneId, z]));
        const submittedMap = Object.fromEntries(inv.zoneResults.map((z) => [z.zoneId, true]));
        return {
          ...prev,
          [scene]: {
            ...curScene,
            submittedZones: { ...curScene.submittedZones, ...submittedMap },
            zoneAudits: { ...curScene.zoneAudits, ...zoneAuditMap },
            inventoryAudit: inv,
          },
        };
      });
    },
    [getSceneData, scope3Submissions]
  );

  const setScope3Assessment = useCallback(
    (scene: SceneId, catNumber: number, value: Scope3AssessmentValue) => {
      const nextAssessments = {
        ...sceneStates[scene].selectedScope3Assessments,
        [catNumber]: value,
      };
      setSceneStates((prev) => ({
        ...prev,
        [scene]: {
          ...prev[scene],
          selectedScope3Assessments: {
            ...prev[scene].selectedScope3Assessments,
            [catNumber]: value,
          },
          inventoryAudit: null,
        },
      }));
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
      const assessments = sceneStates[scene].selectedScope3Assessments;
      if (!SCOPE3_CATEGORIES.every((cat) => assessments[cat.number])) return false;
      const score = SCOPE3_CATEGORIES.filter(
        (cat) => assessments[cat.number] === (scene === 'school' ? cat.schoolStatus : cat.factoryStatus)
      ).length;
      const cur = scope3Submissions[scene];
      const isFirstSubmission = cur.firstScore === null;
      const firstScore = cur.firstScore ?? score;
      const now = new Date().toISOString();
      // 事件紀錄（收集開關仍 OFF）：首次成績與每次送出都留紀錄，改答案重新送出也會記。
      logEvent('scope3_assessment_submit', {
        scene,
        score,
        total: SCOPE3_CATEGORIES.length,
        firstScore,
        isFirstSubmission,
        submissionCount: cur.submissionCount + 1,
        assessments: { ...assessments },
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
        },
      }));
      return true;
    },
    [sceneStates, scope3Submissions]
  );

  const resetScene = useCallback((scene: SceneId) => {
    // 換一位學生會對兩個場景各呼叫一次：AI 面板回覆與 Scope 3 送出狀態一併清掉，
    // 不讓上一位學生的助教回覆或首次成績留給下一位。
    aiGenerationRef.current[scene] += 1;
    setAiTutor((prev) => (prev?.sceneId === scene ? null : prev));
    setScope3Submissions((prev) => ({ ...prev, [scene]: createEmptyScope3Submission() }));
    setSceneStates((prev) => ({
      ...prev,
      [scene]: createEmptySceneState(),
    }));
    setActiveSurveySourceId(null);
    setActiveFactorSourceId(null);
  }, []);

  const askAiTutor = useCallback(
    async (scene: SceneId, source: EmissionSourceDefinition) => {
      const entry = sceneStates[scene].entries[source.id] ?? getEmptyEntry(source.id);
      // AI 助教 gating：必須先提交並檢查此項目才能問 AI。feedback 只在提交後存在，
      // 改答案時 updateEntryDraft 會清掉 feedback，所以未提交/改了未再提交都會被擋；
      // 已通過項目 feedback 存在，照常可問。不發送任何請求。
      if (!entry.feedback) {
        window.alert('請先點擊提交並檢查此項目');
        return;
      }
      const attemptLevel = entry.feedback?.attemptLevel ?? entry.attempts;
      const hintIssues = buildHintIssues(
        entry,
        entry.feedback?.issues ?? [],
        EF_BY_ID[entry.selectedFactorId]?.name,
      );
      // 分層固定提示：未提交或第一次答錯只給方向，第三次起才附 hintLevel1/2。
      const layeredHint =
        attemptLevel >= 4
          ? source.hintLevel2
          : attemptLevel === 3
            ? source.hintLevel1
            : '先想三件事：排放發生在哪裡、由誰控制、是買進來的能源還是價值鏈活動？把你的想法說出來，再對照題目資料。';
      const guideStep = !entry.selectedSourceCategory ? 1 : !entry.selectedScope ? 2 : !entry.selectedTaiwanCategory ? 3 : !entry.activityInput ? 4 : !entry.selectedFactorId ? 5 : 6;
      const generation = aiGenerationRef.current[scene];
      setAiTutor({ sceneId: scene, sourceId: source.id, text: '', label: '', loading: true });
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
        });
        logEvent('ai_hint', {
          scene,
          sourceId: source.id,
          attemptLevel,
          hintSource: result.source,
          hintText: result.text,
          model: result.model ?? null,
          promptVersion: result.promptVersion ?? null,
        });
        // 請求途中若已重置／換學生，舊回覆不得寫回面板。
        if (aiGenerationRef.current[scene] !== generation) return;
        setAiTutor({ sceneId: scene, sourceId: source.id, text: result.text, label: result.label, loading: false });
      } catch {
        if (aiGenerationRef.current[scene] !== generation) return;
        setAiTutor({
          sceneId: scene,
          sourceId: source.id,
          text: buildFixedHintText(hintIssues, layeredHint, attemptLevel),
          label: '固定提示',
          loading: false,
        });
      }
    },
    [sceneStates]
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
