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
import { flushEvents, logEvent } from '../services/eventLogger';
import { auditFullInventory, auditZone } from '../engine/inventoryAudit/inventoryAuditor';
import { calculateSourceEmission } from '../engine/calculations/sourceCalculator';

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
    isIncluded: true,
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
        return {
          ...prev,
          [scene]: {
            ...curScene,
            entries: {
              ...curScene.entries,
              [sourceId]: updated,
            },
            // 修改已通過之資料後清除該場景的總清冊通過狀態，要求重檢
            inventoryAudit: null,
          },
        };
      });
    },
    [getSceneData]
  );

  const submitEntry = useCallback(
    (scene: SceneId, source: EmissionSourceDefinition) => {
      setSceneStates((prev) => {
        const curScene = prev[scene];
        const existing = curScene.entries[source.id] ?? getEmptyEntry(source.id);
        const calculated = calculateSourceEmission(source, existing);
        const answer = calculated?.supported ? calculated.tCO2e.toFixed(3) : '';
        const candidate = { ...existing, answerInput: answer };
        const feedback = validateSurveyEntry(source, candidate);
        logEvent('submit_attempt', {
          scene,
          sourceId: source.id,
          passed: feedback.passed,
          attempt: existing.attempts + 1,
          issueDimensions: feedback.issues.map((i) => i.dimension),
        });
        const updated: SurveyEntryState = {
          ...candidate,
          attempts: existing.attempts + 1,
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
          nextZoneAudits[zone.id] = auditZone(zone, sources, tempState);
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
    [getSceneData]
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
