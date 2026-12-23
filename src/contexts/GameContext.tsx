import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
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

export interface AiTutorState {
  sceneId: SceneId;
  sourceId: string;
  text: string;
  label: string;
  loading: boolean;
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
        if (!(typeof e.selectedScope3Category === 'number' || e.selectedScope3Category === '')) e.selectedScope3Category = '';
        if (!(Number.isInteger(e.selectedTaiwanCategory) && (e.selectedTaiwanCategory as number) >= 1 && (e.selectedTaiwanCategory as number) <= 6)) e.selectedTaiwanCategory = '';
        e.isIncluded = e.isIncluded === true;
        e.attempts = Number.isInteger(e.attempts) && (e.attempts as number) >= 0 ? e.attempts : 0;
        if (!['pending','draft','error','passed'].includes(e.status as string)) e.status = 'draft';
        const fb = e.feedback as Record<string, unknown> | undefined;
        if (fb && (!Array.isArray(fb.issues) || typeof fb.passed !== 'boolean')) delete e.feedback;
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
    return value;
  } catch {
    return null;
  }
}

interface GameContextValue {
  route: PageRoute;
  navigate: (next: PageRoute) => void;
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
    value: '適用' | '不適用' | '尚待判斷' | ''
  ) => void;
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
  const [route, setRoute] = useState<PageRoute>(saved?.route ?? { page: 'home' });
  const [guideMode, setGuideMode] = useState<boolean>(saved?.guideMode ?? true);
  const [activeSurveySourceId, setActiveSurveySourceId] = useState<string | null>(null);
  const [activeFactorSourceId, setActiveFactorSourceId] = useState<string | null>(null);
  const [aiTutor, setAiTutor] = useState<AiTutorState | null>(null);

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
    const sources = scene === 'factory' ? FACTORY_SOURCES : SCHOOL_SOURCES;
    return scene === 'factory'
      ? { zones: FACTORY_ZONES, sources: sources.filter((source) => source.commuteMode !== 'walk' && source.commuteMode !== 'bike') }
      : { zones: SCHOOL_ZONES, sources: sources.filter((source) => source.commuteMode !== 'walk' && source.commuteMode !== 'bike') };
  }, []);

  useEffect(() => {
    try {
      const progress: SavedProgress = { version: 1, route, guideMode, theoryState, sceneStates };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Private browsing or quota restrictions should not interrupt the in-session game.
    }
  }, [route, guideMode, theoryState, sceneStates]);

  const navigate = useCallback((next: PageRoute) => {
    setRoute(next);
    // 切換頁面時保留填寫資料，但關閉浮動調查抽屜以免遮擋其他章節
    setActiveSurveySourceId(null);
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
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const existing = curScene.entries[sourceId] ?? getEmptyEntry(sourceId);
        const updated: SurveyEntryState = {
          ...existing,
          ...patch,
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
      const current = sceneStates[scene].entries[source.id] ?? getEmptyEntry(source.id);
      const incomplete = getIncompleteFields(source, current);
      if (incomplete.length > 0) {
        window.alert(formatIncompleteAlert(incomplete));
        return;
      }
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const existing = curScene.entries[source.id] ?? getEmptyEntry(source.id);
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
    [getSceneData]
  );

  const setScope3Assessment = useCallback(
    (scene: SceneId, catNumber: number, value: '適用' | '不適用' | '尚待判斷' | '') => {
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
    },
    []
  );

  const resetScene = useCallback((scene: SceneId) => {
    setSceneStates((prev) => ({
      ...prev,
      [scene]: createEmptySceneState(),
    }));
    setActiveSurveySourceId(null);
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
      setAiTutor({ sceneId: scene, sourceId: source.id, text: '', label: '', loading: true });
      try {
        const result = await requestHint({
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
        setAiTutor({ sceneId: scene, sourceId: source.id, text: result.text, label: result.label, loading: false });
      } catch {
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
