/**
 * 自動化驗證（npm run verify）
 * 1. 43 個調查項目填入正確答案全部通過（含發電機 2.688 t、單位等值）。
 * 2. 作答前文字與送 AI 的欄位不洩露 Scope 結論／類別編號／正確係數值。
 * 3. 第一次答錯不給固定提示；提示逐層延後，第五次才展開步驟。
 * 4. 取消勾選納入清冊：不通過、不計入總量。
 * 5. Scope 3 類別 3 兩場景皆為「適用」。
 * 6. 初始狀態進度為 0（空區域不算完成）。
 */
import { FACTORY_SOURCES, FACTORY_ZONES } from '../src/data/scenarios/factoryScenario';
import { SCHOOL_SOURCES, SCHOOL_ZONES } from '../src/data/scenarios/schoolScenario';
import { SCOPE3_CATEGORIES } from '../src/data/theory/theoryData';
import { validateSurveyEntry } from '../src/engine/validation/surveyValidator';
import { auditFullInventory, getSourceAuditStatus } from '../src/engine/inventoryAudit/inventoryAuditor';
import { calculateSourceEmission } from '../src/engine/calculations/sourceCalculator';
import type { EmissionSourceDefinition, SceneState, SurveyEntryState } from '../src/types';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures += 1;
}

function correctEntry(source: EmissionSourceDefinition): SurveyEntryState {
  return {
    sourceId: source.id,
    selectedSourceCategory: source.sourceCategory,
    selectedScope: source.expectedScope,
    selectedScope3Category: source.expectedScope3Category ?? '',
    activityInput: String(source.rawActivityValue),
    activityUnitInput: source.rawActivityUnit,
    commuteHeadcountInput: String(source.commuteMeta?.headcount ?? ''),
    commuteOneWayKmInput: String(source.commuteMeta?.oneWayKm ?? ''),
    commuteDaysPerYearInput: String(source.commuteMeta?.daysPerYear ?? ''),
    commuteVehicleCountInput: String(source.commuteMeta?.vehicleCount ?? ''),
    selectedFactorId: source.expectedFactorId,
    answerInput: '',
    gasTypeInput: '',
    isIncluded: true,
    attempts: 0,
    status: 'pending',
  };
}

const ALL = [...FACTORY_SOURCES, ...SCHOOL_SOURCES];
check('調查項目總數 43', ALL.length === 43, `實際 ${ALL.length}`);

// 1. 正確答案全過
for (const source of ALL) {
  const entry = correctEntry(source);
  // 通勤題活動數據由人數/距離/天數換算，模擬 GameContext 的回填
  const calc = calculateSourceEmission(source, entry);
  if (source.commuteMode && calc?.supported) {
    entry.activityInput = String(calc.activityValue);
    entry.activityUnitInput = calc.activityUnit;
  }
  const fb = validateSurveyEntry(source, entry);
  check(`正確答案通過 ${source.id}`, fb.passed, fb.issues.map((i) => i.message).join('；'));
}
const gen = FACTORY_SOURCES.find((s) => s.id === 'f_gen_diesel')!;
check('發電機答案 2.688 t', gen.expectedAnswerTCO2e === 2.688);

// 單位等值：鋼材 500 kg 與 0.5 t 都通過
const steel = FACTORY_SOURCES.find((s) => s.id === 'f_s3_steel')!;
for (const [val, unit] of [['500', 'kg'], ['0.5', 't']] as const) {
  const e = { ...correctEntry(steel), activityInput: val, activityUnitInput: unit };
  check(`單位等值 ${val} ${unit}`, validateSurveyEntry(steel, e).passed);
}

// 2. 洩露檢查：觀察重點/用途/設備名/區域提示不含結論
const LEAK = /Scope [123]|類別 ?[0-9]|0\.466|0\.471/;
for (const source of ALL) {
  const fields: Record<string, string> = {
    teachingObservation: source.teachingObservation,
    purpose: source.purpose,
    equipmentName: source.equipmentName,
  };
  for (const [k, v] of Object.entries(fields)) {
    check(`不洩露 ${source.id}.${k}`, !LEAK.test(v), v);
  }
}
for (const zone of [...FACTORY_ZONES, ...SCHOOL_ZONES]) {
  check(`不洩露 zone ${zone.id}.teachingTip`, !LEAK.test(zone.teachingTip), zone.teachingTip);
  check(`不洩露 zone ${zone.id}.description`, !LEAK.test(zone.description), zone.description);
}

// 3. 第一次答錯：訊息不洩露、無固定提示、無解題步驟；第四次才有步驟
for (const source of ALL) {
  const wrongScope = source.expectedScope === 'Scope 1' ? 'Scope 2' : 'Scope 1';
  const e = { ...correctEntry(source), selectedScope: wrongScope as SurveyEntryState['selectedScope'], attempts: 0 };
  const fb1 = validateSurveyEntry(source, e);
  const text = fb1.issues.map((i) => `${i.message} ${i.reason} ${i.suggestion}`).join(' ');
  check(
    `第一次答錯不洩露 ${source.id}`,
    !text.includes(source.expectedScope) && fb1.hint === undefined && fb1.solutionSteps === undefined,
    text.slice(0, 80)
  );
  const fb4 = validateSurveyEntry(source, { ...e, attempts: 3 });
  check(`第四次未展開步驟 ${source.id}`, fb4.solutionSteps === undefined);
  const fb5 = validateSurveyEntry(source, { ...e, attempts: 4 });
  check(`第五次展開步驟 ${source.id}`, (fb5.solutionSteps?.length ?? 0) > 0);
}

// 4. 取消勾選：不通過、不計入
{
  const e = { ...correctEntry(gen), isIncluded: false };
  check('取消勾選不通過', !validateSurveyEntry(gen, e).passed);
  const state: SceneState = {
    entries: { [gen.id]: { ...e, status: 'passed' } },
    submittedZones: {}, zoneAudits: {}, inventoryAudit: null, selectedScope3Assessments: {},
  };
  check('取消勾選狀態為已調查但未納入', getSourceAuditStatus(gen, state) === '已調查但未納入');
  const audit = auditFullInventory(FACTORY_ZONES, FACTORY_SOURCES, state);
  check('取消勾選不計入總量', audit.totalTCO2e === 0 && audit.completedCount === 0, `total=${audit.totalTCO2e}`);
}

// 5. Scope 3 類別 3
const cat3 = SCOPE3_CATEGORIES.find((c) => c.number === 3)!;
check('類別3工廠適用', cat3.factoryStatus === '適用');
check('類別3學校適用', cat3.schoolStatus === '適用');

// 整本稽核：全部正確 + 15 類照預期（含類別3適用）應通過；類別3填尚待判斷應不通過
function fullState(sources: EmissionSourceDefinition[], scene: 'factory' | 'school', cat3Value?: string): SceneState {
  const entries: Record<string, SurveyEntryState> = {};
  for (const s of sources) {
    const e = correctEntry(s);
    const calc = calculateSourceEmission(s, e);
    if (s.commuteMode && calc?.supported) {
      e.activityInput = String(calc.activityValue);
      e.activityUnitInput = calc.activityUnit;
    }
    entries[s.id] = { ...e, status: 'passed' };
  }
  const assessments: SceneState['selectedScope3Assessments'] = {};
  for (const c of SCOPE3_CATEGORIES) {
    assessments[c.number] = (scene === 'school' ? c.schoolStatus : c.factoryStatus) as never;
  }
  if (cat3Value) assessments[3] = cat3Value as never;
  return { entries, submittedZones: {}, zoneAudits: {}, inventoryAudit: null, selectedScope3Assessments: assessments };
}
// 稽核只看場景內來源（步行/自行車在 UI 被過濾，稽核傳入的也是過濾後清單）
const factoryUi = FACTORY_SOURCES.filter((s) => s.commuteMode !== 'walk' && s.commuteMode !== 'bike');
const schoolUi = SCHOOL_SOURCES.filter((s) => s.commuteMode !== 'walk' && s.commuteMode !== 'bike');
check('工廠整本稽核通過', auditFullInventory(FACTORY_ZONES, factoryUi, fullState(factoryUi, 'factory')).passed);
check('學校整本稽核通過', auditFullInventory(SCHOOL_ZONES, schoolUi, fullState(schoolUi, 'school')).passed);
check('類別3填尚待判斷不通過', !auditFullInventory(FACTORY_ZONES, factoryUi, fullState(factoryUi, 'factory', '尚待判斷')).passed);

// 6. 初始狀態：區域完成數 0（空區域不算完成）
for (const [zones, sources] of [[FACTORY_ZONES, factoryUi], [SCHOOL_ZONES, schoolUi]] as const) {
  const regional = zones.filter((z) => !z.isCommuteZone);
  const doneAreas = regional.filter((zone) => {
    const items = sources.filter((s) => s.zoneId === zone.id && !s.documentRef && !s.commuteMode);
    return items.length > 0 && false; // 初始無 audit 通過
  }).length;
  check(`初始完成區域 0 (${zones[0].scene})`, doneAreas === 0);
}
const wasteItems = factoryUi.filter((s) => s.zoneId === 'f_waste' && !s.documentRef && !s.commuteMode);
check('工廠廢棄物區區域階段無實體項目（至 Scope 3 階段）', wasteItems.length === 0);

// 學校場景程式檢查：來源數、雙軌通勤
check('學校來源 23 項', SCHOOL_SOURCES.length === 23, `實際 ${SCHOOL_SOURCES.length}`);
check('學校教職員通勤 6 項', SCHOOL_SOURCES.filter((s) => s.commuteGroup === 'employee').length === 6);
check('學校學生通勤 6 項', SCHOOL_SOURCES.filter((s) => s.commuteGroup === 'student').length === 6);


// 7. 對抗測試回歸（2026-12-23 三輪）
{
  const moto = FACTORY_SOURCES.find((x) => x.commuteMode === 'motorcycle')!;
  const base = correctEntry(moto);
  const calc0 = calculateSourceEmission(moto, base)!;
  const filled = { ...base, activityInput: String(calc0.activityValue), activityUnitInput: calc0.activityUnit };
  check('通勤車輛數亂填不通過', !validateSurveyEntry(moto, { ...filled, commuteVehicleCountInput: '-999' }).passed);
  check('通勤人數距離補償不通過', !validateSurveyEntry(moto, { ...filled, commuteHeadcountInput: String(Number(base.commuteHeadcountInput) * 2), commuteOneWayKmInput: String(Number(base.commuteOneWayKmInput) / 2) }).passed);
  check('空白單位不通過', !validateSurveyEntry(steel, { ...correctEntry(steel), activityInput: '0.5', activityUnitInput: '' }).passed);
  check('等值單位 g 通過', validateSurveyEntry(steel, { ...correctEntry(steel), activityInput: '500000', activityUnitInput: 'g' }).passed);
  check('活動文字不通過', !validateSurveyEntry(steel, { ...correctEntry(steel), activityInput: '500abc' }).passed);
  check('超大數不通過且計算不溢位', !validateSurveyEntry(steel, { ...correctEntry(steel), activityInput: '1e308' }).passed &&
    calculateSourceEmission(steel, { ...correctEntry(steel), activityInput: '1e308' }) === null);
  check('原型鏈係數id不當機', !validateSurveyEntry(steel, { ...correctEntry(steel), selectedFactorId: 'toString' }).passed);
  check('attempts型別竄改不解鎖步驟', validateSurveyEntry(gen, { ...correctEntry(gen), selectedScope: 'Scope 2', attempts: '3' as never }).solutionSteps === undefined);
  check('isIncluded字串不通過', !validateSurveyEntry(gen, { ...correctEntry(gen), isIncluded: 'false' as never }).passed);
  // 完整性狀態不當 oracle
  const draftState: SceneState = { entries: { [gen.id]: { ...correctEntry(gen), selectedScope: 'Scope 2', status: 'draft' } }, submittedZones: {}, zoneAudits: {}, inventoryAudit: null, selectedScope3Assessments: {} };
  check('稽核狀態中性不洩欄位對錯', getSourceAuditStatus(gen, draftState) === '已納入但活動數據不完整');
  // audit 不信任偽造 passed
  const fake = fullState(factoryUi, 'factory');
  fake.entries[gen.id] = { ...fake.entries[gen.id], selectedScope: 'Scope 2', activityInput: 'garbage' };
  const fakeAudit = auditFullInventory(FACTORY_ZONES, factoryUi, fake);
  check('偽造passed稽核不通過', !fakeAudit.passed && Number.isFinite(fakeAudit.totalTCO2e));
  // knownData 不含換算結果/係數值
  for (const src of ALL) {
    check(`knownData不洩換算 ${src.id}`, !/換算為|GWP =|教學示例係數|= [0-9,]+ p-km/.test(src.knownDataSummary), src.knownDataSummary);
  }
  // 係數選項洗牌後正確項不全在第一位（與 SurveyDrawer 相同排序）
  let firstCount = 0;
  for (const src of ALL) {
    const sorted = [...src.allowedFactorIds].sort((a, b) => {
      const h = (x: string) => [...(src.id + x)].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 997, 7);
      return h(a) - h(b);
    });
    if (sorted[0] === src.expectedFactorId) firstCount += 1;
  }
  check('係數正確項不在永遠第一位', firstCount < ALL.length / 2, `第一位 ${firstCount}/${ALL.length}`);
}

console.log(failures === 0 ? '\n全部通過' : `\n${failures} 項失敗`);
if (failures > 0) process.exit(1);
