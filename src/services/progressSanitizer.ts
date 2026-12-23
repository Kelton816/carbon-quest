/**
 * 本機存檔（localStorage）深層清理。
 *
 * 存檔可能來自舊版教材、損壞寫入或手動竄改，任何欄位都不可信任：
 * 每個欄位逐一驗型別/列舉/範圍，不合格就換成安全預設或丟棄，
 * 絕不讓缺欄位或型別錯誤（theoryState、feedback.issues、
 * inventoryAudit 數值等）造成白屏且無法自救。
 *
 * 一致性原則（舊存檔降級後流程不得殘留「已完成」）：
 * - entry status='passed' 以現行判分重驗，不通過降級為 error。
 * - zoneAudits 不信任存檔內容：已送出檢查的區域以現行資料重算。
 * - inventoryAudit 與現行重算不一致（通過結論、完成數、總量）就丟棄，
 *   要求重新執行整本檢查，流程步驟不殘留完成勾勾。
 * - Scope 3 送出快照與目前判斷不一致時回到「需重新送出」。
 */
import {
  AuditIssue,
  FeedbackResult,
  PageRoute,
  SceneId,
  SceneState,
  ScopeType,
  SurveyEntryState,
} from '../types';
import { FACTORY_SOURCES, FACTORY_ZONES } from '../data/scenarios/factoryScenario';
import { SCHOOL_SOURCES, SCHOOL_ZONES } from '../data/scenarios/schoolScenario';
import { SCOPE3_CATEGORIES } from '../data/theory/theoryData';
import { validateSurveyEntry } from '../engine/validation/surveyValidator';
import {
  auditFullInventory,
  auditZone,
  isEntryPassed,
  regionalSourcesForZone,
} from '../engine/inventoryAudit/inventoryAuditor';
import { normalizeNumericInput } from './numericInput';
import { answerFingerprint } from './entryFingerprint';

export { normalizeNumericInput };

export type Scope3AssessmentValue = '適用' | '不適用' | '尚待判斷' | '';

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

export interface TheoryMemoryState {
  ch1QuizAnswers: Record<string, string>;
  ch1QuizSubmitted: Record<string, boolean>;
  ch2DragAssignments: Record<string, ScopeType | ''>;
  ch2DragChecked: boolean;
  ch3SelectedOrgUnit: string;
  ch3SelectedBoundaryApproach: 'equity' | 'financial' | 'operational';
}

export interface SavedProgress {
  version: 1;
  route: PageRoute;
  guideMode: boolean;
  theoryState: TheoryMemoryState;
  sceneStates: Record<SceneId, SceneState>;
  scope3Submissions: Record<SceneId, Scope3SubmissionState>;
  /** 寫入時間（ms）：雙分頁同步時以較新者為準。舊存檔沒有此欄位視為 0。 */
  savedAt?: number;
  /** 寫入的分頁識別：忽略自己寫的 storage 事件。 */
  tabId?: string;
}

export function createEmptyTheoryState(): TheoryMemoryState {
  return {
    ch1QuizAnswers: {},
    ch1QuizSubmitted: {},
    ch2DragAssignments: {},
    ch2DragChecked: false,
    ch3SelectedOrgUnit: 'warehouse_jv',
    ch3SelectedBoundaryApproach: 'operational',
  };
}

export function createEmptyScope3Submission(): Scope3SubmissionState {
  return {
    submitted: false,
    needsResubmit: false,
    firstScore: null,
    lastScore: null,
    submissionCount: 0,
    submittedAssessments: null,
  };
}

export function createEmptySceneState(): SceneState {
  return {
    entries: {},
    submittedZones: {},
    zoneAudits: {},
    inventoryAudit: null,
    selectedScope3Assessments: {},
  };
}

const NUMERIC_ENTRY_FIELDS = [
  'activityInput',
  'commuteHeadcountInput',
  'commuteOneWayKmInput',
  'commuteDaysPerYearInput',
  'commuteVehicleCountInput',
] as const;

const SOURCE_CATEGORIES = ['固定燃燒', '移動燃燒', '製程排放', '逸散排放', '外購電力', '外購蒸汽', '價值鏈排放'];
const SCOPES = ['Scope 1', 'Scope 2', 'Scope 3'];
const ISSUE_DIMENSIONS = ['排放源辨識', 'Scope 分類', '台灣類別分類', '活動數據完整性', '單位一致性', '排放係數適用性', '計算結果正確性'];
const ASSESSMENT_VALUES = ['適用', '不適用', '尚待判斷'];

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function cleanString(v: unknown, maxLength = 200): string {
  return typeof v === 'string' ? v.slice(0, maxLength) : '';
}
function cleanInt(v: unknown, min: number, max: number): number | null {
  return Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : null;
}
function cleanFiniteNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function sanitizeIssue(raw: unknown): AuditIssue | null {
  if (!isRecord(raw)) return null;
  if (!ISSUE_DIMENSIONS.includes(raw.dimension as string)) return null;
  return {
    dimension: raw.dimension as AuditIssue['dimension'],
    severity: raw.severity === 'warning' || raw.severity === 'info' ? raw.severity : 'error',
    sourceId: typeof raw.sourceId === 'string' ? raw.sourceId.slice(0, 64) : undefined,
    sourceName: typeof raw.sourceName === 'string' ? raw.sourceName.slice(0, 80) : undefined,
    field: typeof raw.field === 'string' ? raw.field.slice(0, 80) : undefined,
    message: cleanString(raw.message, 500),
    reason: cleanString(raw.reason, 1000),
    suggestion: cleanString(raw.suggestion, 1000),
  };
}

function sanitizeFeedback(raw: unknown): FeedbackResult | undefined {
  if (!isRecord(raw) || typeof raw.passed !== 'boolean' || !Array.isArray(raw.issues)) return undefined;
  // issues/solutionSteps 陣列 cap 50：竄改塞爆陣列不進狀態（正常判分遠低於此）。
  const issues = raw.issues.slice(0, 50).map(sanitizeIssue).filter((i): i is AuditIssue => i !== null);
  // 通過的 feedback 不應帶錯誤項目；帶了就視為損壞丟棄（之後以重驗結果補上）。
  if (raw.passed && issues.length > 0) return undefined;
  return {
    passed: raw.passed,
    issues,
    message: cleanString(raw.message, 1000),
    hint: typeof raw.hint === 'string' ? raw.hint.slice(0, 4000) : undefined,
    solutionSteps: Array.isArray(raw.solutionSteps)
      ? raw.solutionSteps.slice(0, 50).filter((s): s is string => typeof s === 'string').map((s) => s.slice(0, 1000))
      : undefined,
    attemptLevel: cleanInt(raw.attemptLevel, 0, 10000) ?? 0,
  };
}

function sanitizeEntry(raw: unknown, sourceId: string): SurveyEntryState | null {
  if (!isRecord(raw)) return null;
  const entry: SurveyEntryState = {
    sourceId,
    selectedSourceCategory: SOURCE_CATEGORIES.includes(raw.selectedSourceCategory as string)
      ? (raw.selectedSourceCategory as SurveyEntryState['selectedSourceCategory']) : '',
    selectedScope: SCOPES.includes(raw.selectedScope as string)
      ? (raw.selectedScope as ScopeType) : '',
    selectedTaiwanCategory: (cleanInt(raw.selectedTaiwanCategory, 1, 6) ?? '') as SurveyEntryState['selectedTaiwanCategory'],
    selectedScope3Category: (cleanInt(raw.selectedScope3Category, 1, 15) ?? '') as SurveyEntryState['selectedScope3Category'],
    activityInput: cleanString(raw.activityInput, 64),
    activityUnitInput: cleanString(raw.activityUnitInput, 32),
    commuteHeadcountInput: cleanString(raw.commuteHeadcountInput, 64),
    commuteOneWayKmInput: cleanString(raw.commuteOneWayKmInput, 64),
    commuteDaysPerYearInput: cleanString(raw.commuteDaysPerYearInput, 64),
    commuteVehicleCountInput: cleanString(raw.commuteVehicleCountInput, 64),
    selectedFactorId: cleanString(raw.selectedFactorId, 64),
    answerInput: cleanString(raw.answerInput, 64),
    gasTypeInput: cleanString(raw.gasTypeInput, 64),
    isIncluded: raw.isIncluded === true,
    attempts: cleanInt(raw.attempts, 0, 10000) ?? 0,
    lastCheckedAt: typeof raw.lastCheckedAt === 'string' ? raw.lastCheckedAt.slice(0, 64) : undefined,
    status: ['pending', 'draft', 'error', 'passed'].includes(raw.status as string)
      ? (raw.status as SurveyEntryState['status']) : 'draft',
    feedback: sanitizeFeedback(raw.feedback),
    lastSubmittedFingerprint: typeof raw.lastSubmittedFingerprint === 'string'
      ? raw.lastSubmittedFingerprint.slice(0, 1000) : undefined,
    passedFingerprint: typeof raw.passedFingerprint === 'string'
      ? raw.passedFingerprint.slice(0, 1000) : undefined,
  };
  for (const field of NUMERIC_ENTRY_FIELDS) {
    entry[field] = normalizeNumericInput(entry[field]);
  }
  return entry;
}

function sanitizeScope3Submission(
  raw: unknown,
  scene: SceneId,
  currentAssessments: SceneState['selectedScope3Assessments']
): Scope3SubmissionState {
  const empty = createEmptyScope3Submission();
  if (!isRecord(raw)) return empty;
  let snapshot: Record<number, Scope3AssessmentValue> | null = null;
  if (isRecord(raw.submittedAssessments)) {
    snapshot = {};
    for (const cat of SCOPE3_CATEGORIES) {
      const v = raw.submittedAssessments[cat.number];
      snapshot[cat.number] = ASSESSMENT_VALUES.includes(v as string) ? (v as Scope3AssessmentValue) : '';
    }
    if (SCOPE3_CATEGORIES.some((cat) => !snapshot![cat.number])) snapshot = null;
  }
  if (!snapshot) {
    // 重置場景後快照為 null，但首次成績必須保留（刷新不可抹除）：
    // 只保留 firstScore/firstSubmittedAt/submissionCount，送出狀態回到未送出，
    // 重做後 submitScope3Assessments 以 firstScore 非 null 認定非首次、不覆寫。
    const keptCount = cleanInt(raw.submissionCount, 0, 10000) ?? 0;
    // submissionCount=0 卻有 firstScore 是竄改/損壞（從未送出不可能有首次成績），不保留。
    return {
      ...empty,
      firstScore: keptCount > 0 ? cleanInt(raw.firstScore, 0, 15) : null,
      firstSubmittedAt: keptCount > 0 && typeof raw.firstSubmittedAt === 'string'
        ? raw.firstSubmittedAt.slice(0, 64) : undefined,
      submissionCount: keptCount,
    };
  }
  const expected = (cat: (typeof SCOPE3_CATEGORIES)[number]) =>
    scene === 'school' ? cat.schoolStatus : cat.factoryStatus;
  const snapshotScore = SCOPE3_CATEGORIES.filter((cat) => snapshot![cat.number] === expected(cat)).length;
  const matchesCurrent = SCOPE3_CATEGORIES.every(
    (cat) => currentAssessments[cat.number] === snapshot![cat.number]
  );
  const firstScore = cleanInt(raw.firstScore, 0, 15);
  const submissionCount = cleanInt(raw.submissionCount, 0, 10000) ?? 1;
  const lastScore = cleanInt(raw.lastScore, 0, 15);
  // 分數與快照核對不一致（lastScore 應等於快照重算分數；只送出 1 次時
  // firstScore 也應等於快照分數；有快照卻 submissionCount=0 亦然）：
  // 視為竄改，丟棄送出快照與不一致分數，要求重新送出；
  // 送出多次的 firstScore 無法由目前快照核對，保留不覆寫。
  const scoreMismatch = submissionCount === 0 ||
    (lastScore !== null && lastScore !== snapshotScore) ||
    (submissionCount === 1 && firstScore !== null && firstScore !== snapshotScore);
  if (scoreMismatch) {
    return {
      ...empty,
      needsResubmit: submissionCount > 0,
      firstScore: submissionCount > 1 ? firstScore : null,
      firstSubmittedAt: submissionCount > 1 && typeof raw.firstSubmittedAt === 'string'
        ? raw.firstSubmittedAt.slice(0, 64) : undefined,
      submissionCount,
    };
  }
  return {
    // 快照與目前判斷不一致＝送出後改過答案，回到需重新送出，不顯示對錯。
    submitted: matchesCurrent,
    needsResubmit: !matchesCurrent,
    firstScore: firstScore ?? snapshotScore,
    lastScore: snapshotScore,
    submissionCount,
    firstSubmittedAt: typeof raw.firstSubmittedAt === 'string' ? raw.firstSubmittedAt.slice(0, 64) : undefined,
    lastSubmittedAt: typeof raw.lastSubmittedAt === 'string' ? raw.lastSubmittedAt.slice(0, 64) : undefined,
    submittedAssessments: snapshot,
  };
}

function sanitizeSceneState(
  raw: unknown,
  scene: SceneId,
  scope3SubmissionRaw: unknown
): { state: SceneState; scope3Submission: Scope3SubmissionState } {
  const sources = scene === 'factory' ? FACTORY_SOURCES : SCHOOL_SOURCES;
  const zones = scene === 'factory' ? FACTORY_ZONES : SCHOOL_ZONES;
  const state = createEmptySceneState();
  if (!isRecord(raw)) {
    // 場景存檔損壞也不抹除 Scope3 首次成績（與重置保留同一原則）。
    return { state, scope3Submission: sanitizeScope3Submission(scope3SubmissionRaw, scene, {}) };
  }

  const rawEntries = isRecord(raw.entries) ? raw.entries : {};
  for (const source of sources) {
    const entry = sanitizeEntry(rawEntries[source.id], source.id);
    if (!entry) continue;
    if (entry.status === 'passed') {
      // 舊存檔「已通過」重驗：係數/題目更新後不再通過者降級。
      // feedback 一律以 attempts 重算（attemptLevel=attempts），存檔裡的
      // hint/solutionSteps/attemptLevel 不信任，竄改不能提前解鎖步驟。
      const fb = validateSurveyEntry(source, { ...entry, attempts: Math.max(0, entry.attempts - 1) });
      if (entry.isIncluded === true && fb.passed) {
        entry.feedback = fb;
        entry.lastSubmittedFingerprint = answerFingerprint(entry, source);
        entry.passedFingerprint = entry.lastSubmittedFingerprint;
      } else {
        // 降級不留「幽靈錯誤」：沒有檢查回饋卻標待修正，通勤卡/調查表
        // 只見紅色待修正、點開卻沒有任何錯誤說明。改回草稿，重新提交才判分。
        entry.status = 'draft';
        entry.feedback = undefined;
      }
    } else if (entry.status === 'error') {
      // error 必須有帶問題的檢查回饋支撐；回饋遺失/已通過/無問題一律回草稿，
      // 不留無說明可看的幽靈錯誤狀態。feedback 以 attempts 重算：
      // 存檔竄改 hint/solutionSteps/attemptLevel/issues 一律丟棄，
      // 提示層級只由真實嘗試次數決定（attempts=0 卻有 error 亦為竄改）。
      if (!entry.feedback || entry.feedback.passed || entry.feedback.issues.length === 0 ||
          entry.attempts < 1) {
        entry.status = 'draft';
        entry.feedback = undefined;
      } else {
        const fb = validateSurveyEntry(source, { ...entry, attempts: entry.attempts - 1 });
        if (fb.passed || fb.issues.length === 0) {
          entry.status = 'draft';
          entry.feedback = undefined;
        } else {
          entry.feedback = fb;
          entry.lastSubmittedFingerprint = answerFingerprint(entry, source);
        }
      }
    } else {
      // draft/pending 是改過未再提交，舊檢查結果不得殘留。
      entry.feedback = undefined;
    }
    state.entries[source.id] = entry;
  }

  const rawAssessments = isRecord(raw.selectedScope3Assessments) ? raw.selectedScope3Assessments : {};
  for (const cat of SCOPE3_CATEGORIES) {
    const v = rawAssessments[cat.number];
    if (ASSESSMENT_VALUES.includes(v as string)) {
      state.selectedScope3Assessments[cat.number] = v as Scope3AssessmentValue;
    }
  }
  const scope3Submission = sanitizeScope3Submission(scope3SubmissionRaw, scene, state.selectedScope3Assessments);

  // 區域稽核：只保留「已送出檢查」且有實體項目的區域，內容以現行資料重算，
  // 存檔裡的 passed/completedCount/issues 一律不信任（降級後不殘留完成）。
  const rawSubmitted = isRecord(raw.submittedZones) ? raw.submittedZones : {};
  const rawZoneAudits = isRecord(raw.zoneAudits) ? raw.zoneAudits : {};
  for (const zone of zones) {
    const regional = regionalSourcesForZone(zone.id, sources);
    if (regional.length === 0) continue;
    // 已送出檢查的區域重算；或該區實體項目已全部通過（改答案重送後
    // 完成狀態應自動恢復，舊存檔可能缺 submittedZones 旗標）也自動重稽核。
    const allRegionalPassed = regional.every((s) => isEntryPassed(s, state.entries[s.id]));
    if (!allRegionalPassed && (rawSubmitted[zone.id] !== true || !isRecord(rawZoneAudits[zone.id]))) continue;
    state.submittedZones[zone.id] = true;
    state.zoneAudits[zone.id] = auditZone(zone, regional, state);
  }

  // 整本稽核：數值欄位全驗證，且與現行重算一致才保留；
  // 不一致（答案已降級/變更、數值竄改）丟棄，要求重新執行。
  const inv = raw.inventoryAudit;
  if (isRecord(inv) && typeof inv.passed === 'boolean' && typeof inv.checkedAt === 'string') {
    const numerics = [
      cleanFiniteNumber(inv.totalExpectedApplicable),
      cleanFiniteNumber(inv.completedCount),
      cleanFiniteNumber(inv.scope1TCO2e),
      cleanFiniteNumber(inv.scope2TCO2e),
      cleanFiniteNumber(inv.scope3TCO2e),
      cleanFiniteNumber(inv.totalTCO2e),
    ];
    if (numerics.every((n) => n !== null)) {
      const recomputed = auditFullInventory(zones, sources, state);
      const close = (a: number, b: number) => Math.abs(a - b) <= 0.0015;
      const consistent =
        inv.passed === recomputed.passed &&
        inv.totalExpectedApplicable === recomputed.totalExpectedApplicable &&
        inv.completedCount === recomputed.completedCount &&
        close(inv.scope1TCO2e as number, recomputed.scope1TCO2e) &&
        close(inv.scope2TCO2e as number, recomputed.scope2TCO2e) &&
        close(inv.scope3TCO2e as number, recomputed.scope3TCO2e) &&
        close(inv.totalTCO2e as number, recomputed.totalTCO2e) &&
        // 整本通過的前提是 Scope 3 適用性已送出且未改動。
        (!recomputed.passed || (scope3Submission.submitted && !scope3Submission.needsResubmit));
      if (consistent) {
        state.inventoryAudit = { ...recomputed, checkedAt: inv.checkedAt.slice(0, 64) };
      }
    }
  }

  return { state, scope3Submission };
}

function sanitizeTheoryState(raw: unknown): TheoryMemoryState {
  const empty = createEmptyTheoryState();
  if (!isRecord(raw)) return empty;
  const stringRecord = (v: unknown): Record<string, string> => {
    if (!isRecord(v)) return {};
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v).slice(0, 100)) {
      if (typeof val === 'string') out[k.slice(0, 64)] = val.slice(0, 200);
    }
    return out;
  };
  const boolRecord = (v: unknown): Record<string, boolean> => {
    if (!isRecord(v)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, val] of Object.entries(v).slice(0, 100)) {
      if (typeof val === 'boolean') out[k.slice(0, 64)] = val;
    }
    return out;
  };
  const dragAssignments: Record<string, ScopeType | ''> = {};
  if (isRecord(raw.ch2DragAssignments)) {
    for (const [k, val] of Object.entries(raw.ch2DragAssignments).slice(0, 100)) {
      if (SCOPES.includes(val as string) || val === '') {
        dragAssignments[k.slice(0, 64)] = val as ScopeType | '';
      }
    }
  }
  return {
    ch1QuizAnswers: stringRecord(raw.ch1QuizAnswers),
    ch1QuizSubmitted: boolRecord(raw.ch1QuizSubmitted),
    ch2DragAssignments: dragAssignments,
    ch2DragChecked: raw.ch2DragChecked === true,
    ch3SelectedOrgUnit: cleanString(raw.ch3SelectedOrgUnit, 64) || empty.ch3SelectedOrgUnit,
    ch3SelectedBoundaryApproach: ['equity', 'financial', 'operational'].includes(raw.ch3SelectedBoundaryApproach as string)
      ? (raw.ch3SelectedBoundaryApproach as TheoryMemoryState['ch3SelectedBoundaryApproach'])
      : empty.ch3SelectedBoundaryApproach,
  };
}

function sanitizeRoute(raw: unknown): PageRoute {
  if (!isRecord(raw)) return { page: 'home' };
  if (raw.page === 'theory') {
    const chapter = cleanInt(raw.chapter, 1, 3);
    return chapter ? { page: 'theory', chapter: chapter as 1 | 2 | 3 } : { page: 'home' };
  }
  if (raw.page === 'settings') {
    return { page: 'settings', scene: raw.scene === 'school' ? 'school' : 'factory' };
  }
  if (raw.page === 'scene' && (raw.scene === 'factory' || raw.scene === 'school')) {
    const tabs = ['area', 'scope3', 'commute', 'inventory', 'results'] as const;
    const tab = tabs.includes(raw.tab as (typeof tabs)[number])
      ? (raw.tab as (typeof tabs)[number]) : 'area';
    return {
      page: 'scene',
      scene: raw.scene,
      tab,
      zoneId: typeof raw.zoneId === 'string' ? raw.zoneId.slice(0, 64) : undefined,
    };
  }
  return { page: 'home' };
}

/** 清理整份存檔；版本不符或結構全毀回 null（呼叫端用全新進度）。 */
export function sanitizeSavedProgress(raw: unknown): SavedProgress | null {
  if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.sceneStates)) return null;
  const rawSubmissions = isRecord(raw.scope3Submissions) ? raw.scope3Submissions : {};
  const factory = sanitizeSceneState(raw.sceneStates.factory, 'factory', rawSubmissions.factory);
  const school = sanitizeSceneState(raw.sceneStates.school, 'school', rawSubmissions.school);
  return {
    version: 1,
    route: sanitizeRoute(raw.route),
    guideMode: typeof raw.guideMode === 'boolean' ? raw.guideMode : true,
    theoryState: sanitizeTheoryState(raw.theoryState),
    sceneStates: { factory: factory.state, school: school.state },
    scope3Submissions: { factory: factory.scope3Submission, school: school.scope3Submission },
    savedAt: cleanFiniteNumber(raw.savedAt) ?? undefined,
    tabId: typeof raw.tabId === 'string' ? raw.tabId.slice(0, 64) : undefined,
  };
}
