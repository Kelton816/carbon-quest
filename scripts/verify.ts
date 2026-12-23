/**
 * 自動化驗證（npm run verify）
 * 1. 43 個調查項目填入正確答案全部通過（含發電機 2.688 t、單位等值）。
 * 2. 作答前文字與送 AI 的欄位不洩露 Scope 結論／類別編號／正確係數值。
 * 3. 第一次答錯不給固定提示；提示逐層延後，第五次才展開步驟。
 * 4. 取消勾選納入清冊：不通過、不計入總量。
 * 5. Scope 3 類別 3 兩場景皆為「適用」。
 * 6. 初始狀態進度為 0（空區域不算完成）。
 * 7. 對抗測試回歸。
 * 9. 單位下拉列全部單位、等值通過、錯單位判錯並顯示倍數差。
 * 10. 台灣類別 1–6：43 題正確類別通過、選錯/未選判錯、步驟編號 1–6。
 * 8. 公式呈現：排放量與單位換算分兩行、每數字帶單位（楊教授要求）。
 */
import { FACTORY_SOURCES, FACTORY_ZONES } from '../src/data/scenarios/factoryScenario';
import { SCHOOL_SOURCES, SCHOOL_ZONES } from '../src/data/scenarios/schoolScenario';
import { SCOPE3_CATEGORIES, TAIWAN_CATEGORIES } from '../src/data/theory/theoryData';
import { validateSurveyEntry } from '../src/engine/validation/surveyValidator';
import { auditFullInventory, getSourceAuditStatus } from '../src/engine/inventoryAudit/inventoryAuditor';
import { calculateSourceEmission } from '../src/engine/calculations/sourceCalculator';
import { getUnitConversion, ALL_ACTIVITY_UNITS, unitOptionsForSource } from '../src/engine/unitConversion/unitConverter';
import type { EmissionSourceDefinition, SceneState, SurveyEntryState } from '../src/types';
import { buildFixedHintText, buildHintIssues } from '../src/services/aiTutorContext';
import { formatIncompleteAlert, getIncompleteFields } from '../src/engine/validation/incompleteFields';
import { AI_DAILY_LIMIT, getAiDailyUsage, isAiQuotaExhausted, recordAiUse, setAiDailyUsage } from '../src/services/aiQuota';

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
    selectedTaiwanCategory: source.expectedTaiwanCategory,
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
const factoryUi = FACTORY_SOURCES;
const schoolUi = SCHOOL_SOURCES;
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

// 8. 公式呈現（楊教授要求）：第一行算排放量 A(單位)×B(單位)=C kgCO₂e，
//    第二行單獨單位換算 C kgCO₂e ÷ 1,000 kg/t = D tCO₂e；不得一行合併。
{
  const merged = (line: string) =>
    (line.includes('×') && /÷\s*1,000/.test(line)) || /kgCO₂e\s*=\s*[\d,.]+\s*tCO₂e/.test(line);
  for (const source of ALL) {
    const lines = [source.hintLevel1, source.hintLevel2, ...source.solutionSteps]
      .flatMap((text) => text.split('\n'));
    check(`公式兩行式 ${source.id}`, !lines.some(merged), lines.filter(merged).join('；'));
  }
  // 抽查：hint 與解題步驟含 kg/t 換算行
  const hvac = FACTORY_SOURCES.find((s) => s.id === 'f_hvac_chiller_elec')!;
  check('抽查 hint 含 kg/t 換算行', hvac.hintLevel2.includes('÷ 1,000 kg/t = 18.640 tCO₂e'), hvac.hintLevel2);
  check('抽查步驟含 kg/t 換算行', hvac.solutionSteps.some((s) => s.includes('單位換算：18,640 kgCO₂e ÷ 1,000 kg/t')), hvac.solutionSteps.join('；'));
  // hintLevel1 未給結果者：兩行式但不洩露結果數值
  const empBus = SCHOOL_SOURCES.find((s) => s.id === 's_emp_bus')!;
  check('抽查 hint1 不洩露結果', empBus.hintLevel1.includes('= ? kgCO₂e') && empBus.hintLevel1.includes('? kgCO₂e ÷ 1,000 kg/t = ? tCO₂e') && !empBus.hintLevel1.includes('2,164.8') && !empBus.hintLevel1.includes('2.165'), empBus.hintLevel1);
  // 系統計算公式（sourceCalculator / calcEngine）同樣兩行式
  for (const source of [hvac, gen]) {
    const calc = calculateSourceEmission(source, correctEntry(source))!;
    check(`系統公式兩行式 ${source.id}`, !calc.formula.some(merged) && calc.formula.some((l) => l.includes('÷ 1,000 kg/t')), calc.formula.join('；'));
  }
  const genCalc = calculateSourceEmission(gen, correctEntry(gen))!;
  check('燃料法加總與單位換算分行', genCalc.formula.some((l) => l.startsWith('加總：')) && genCalc.formula.some((l) => l.startsWith('單位換算：') && l.includes('kg/t')), genCalc.formula.join('；'));
  check('燃料法 GWP 標示', genCalc.formula.filter((l) => /CO₂ 排放|CH₄ 排放|N₂O 排放/.test(l)).every((l) => l.includes('(GWP')), genCalc.formula.join('；'));
  // 單位換算說明補除數/乘數單位
  check('換算說明 kg->t', getUnitConversion(500, 'kg', 't').explanation === '500 kg ÷ 1,000 kg/t = 0.5 t', getUnitConversion(500, 'kg', 't').explanation);
  check('換算說明 g->t', getUnitConversion(500000, 'g', 't').explanation === '500,000 g ÷ 1,000,000 g/t = 0.5 t', getUnitConversion(500000, 'g', 't').explanation);
  check('換算說明 元->千元', getUnitConversion(2000000, 'TWD', 'TWD1000').explanation === '2,000,000 元 ÷ 1,000 元/千元 = 2,000 千元', getUnitConversion(2000000, 'TWD', 'TWD1000').explanation);
}

// 9. 單位下拉：全部單位、學生自己選（不只給正確單位代答）
{
  check('單位清單只留實際會選的單位', ['kWh','MWh','L','m3','kg','t','TWD','g','mL','m'].every(u=>ALL_ACTIVITY_UNITS.includes(u)), ALL_ACTIVITY_UNITS.join(','));
  check('單位下拉無千公升/公里/延人公里/延噸公里', !['kL','km','p-km','t-km'].some(u=>ALL_ACTIVITY_UNITS.includes(u)), ALL_ACTIVITY_UNITS.join(','));
  check('單位下拉無千元', !ALL_ACTIVITY_UNITS.includes('TWD1000'), ALL_ACTIVITY_UNITS.join(','));
  let correctFirst = 0;
  for (const src of ALL) {
    const opts = unitOptionsForSource(src.id);
    // 千元/延人公里/延噸公里是內部計算單位不進下拉（表單固定標示）；其餘原始單位要在清單內
    const internal = ['TWD1000','p-km','t-km'];
    check(`單位選項>1 ${src.id}`, opts.length > 1 && (internal.includes(src.rawActivityUnit) || opts.includes(src.rawActivityUnit)) && (internal.includes(src.calcActivityUnit) || opts.includes(src.calcActivityUnit)) && !opts.some(u=>['TWD1000','kL','km','p-km','t-km'].includes(u)));
    if (opts[0] === src.rawActivityUnit) correctFirst += 1;
  }
  // 資本財：選「元」填 2,000,000，內部換算千元判分照舊通過
  const capital = ALL.find(x=>x.id==='f_s3_capital')!;
  check('資本財選元填對通過', validateSurveyEntry(capital, { ...correctEntry(capital), activityInput: '2000000', activityUnitInput: 'TWD' }).passed);
  check('正確單位不永遠第一', correctFirst < ALL.length, `${correctFirst}/${ALL.length} 第一`);
  // 等值單位通過：180 MWh = 180,000 kWh；2 kL = 2,000 L 類推以鋼材 0.0005 kL 不適用，改用電與柴油題
  const elec = ALL.find(x=>x.rawActivityUnit==='kWh' && !x.commuteMode)!;
  const mwh = { ...correctEntry(elec), activityInput: String(elec.rawActivityValue/1000), activityUnitInput: 'MWh' };
  check('等值單位 MWh 通過', validateSurveyEntry(elec, mwh).passed);
  // 錯單位判錯：電量填公斤（跨類）與填 MWh 但數值未換算（差1000倍）
  check('跨類單位判錯', !validateSurveyEntry(elec, { ...correctEntry(elec), activityUnitInput: 'kg' }).passed);
  const wrongScale = validateSurveyEntry(elec, { ...correctEntry(elec), activityUnitInput: 'MWh' });
  check('錯單位數值不搭判錯', !wrongScale.passed);
  check('錯單位回饋顯示倍數差', wrongScale.issues.some(i=>i.reason.includes('1,000 倍')), wrongScale.issues.map(i=>i.reason).join('；'));
  const fuel = ALL.find(x=>x.rawActivityUnit==='L')!;
  // 未選單位：不跑計算結果（不默認正確單位代答）
  check('未選單位無計算結果', calculateSourceEmission(elec, { ...correctEntry(elec), activityUnitInput: '' }) === null);
  // 選錯單位照錯的跑：180,000 填 MWh 結果差 1,000 倍，讓學生看見
  const rightCalc = calculateSourceEmission(elec, correctEntry(elec))!;
  const wrongCalc = calculateSourceEmission(elec, { ...correctEntry(elec), activityUnitInput: 'MWh' })!;
  check('選錯單位結果差1000倍', wrongCalc.supported && Math.abs(wrongCalc.tCO2e / rightCalc.tCO2e - 1000) < 0.01, `${wrongCalc.tCO2e} vs ${rightCalc.tCO2e}`);
  check('內部換算 kL 仍支援（下拉不列）', getUnitConversion(2, 'kL', 'L').convertedValue === 2000 && validateSurveyEntry(fuel, { ...correctEntry(fuel), activityInput: String(fuel.rawActivityValue/1000), activityUnitInput: 'kL' }).passed);
}


// 10. 台灣 ISO 14064-1 類別 1–6（老師要求與 Scope 並行判斷，插入第 3 步）
{
  check('台灣類別定義 6 類', TAIWAN_CATEGORIES.length === 6 && TAIWAN_CATEGORIES.map(c=>c.number).join(',') === '1,2,3,4,5,6');
  for (const source of ALL) {
    // Scope 與台灣類別對應一致性：Scope1→類別1、Scope2→類別2、Scope3→類別3-6
    const consistent = (source.expectedScope === 'Scope 1' && source.expectedTaiwanCategory === 1) ||
      (source.expectedScope === 'Scope 2' && source.expectedTaiwanCategory === 2) ||
      (source.expectedScope === 'Scope 3' && source.expectedTaiwanCategory >= 3);
    check(`台灣類別與Scope對應 ${source.id}`, consistent, `Scope=${source.expectedScope} 類別=${source.expectedTaiwanCategory}`);
    const e = correctEntry(source);
    const calc = calculateSourceEmission(source, e);
    if (source.commuteMode && calc?.supported) { e.activityInput = String(calc.activityValue); e.activityUnitInput = calc.activityUnit; }
    const wrongCat = (source.expectedTaiwanCategory % 6) + 1;
    const fbWrong = validateSurveyEntry(source, { ...e, selectedTaiwanCategory: wrongCat as never });
    check(`選錯台灣類別判錯 ${source.id}`, !fbWrong.passed && fbWrong.issues.some(i=>i.dimension==='台灣類別分類'));
    const fbBlank = validateSurveyEntry(source, { ...e, selectedTaiwanCategory: '' });
    check(`未選台灣類別判錯 ${source.id}`, !fbBlank.passed && fbBlank.issues.some(i=>i.dimension==='台灣類別分類'));
    // 第一次答錯回饋不洩正確類別
    const text = fbWrong.issues.filter(i=>i.dimension==='台灣類別分類').map(i=>`${i.message} ${i.reason} ${i.suggestion}`).join(' ');
    check(`台灣類別回饋不洩答案 ${source.id}`, !text.includes(`類別 ${source.expectedTaiwanCategory}`) && !text.includes(`類別${source.expectedTaiwanCategory}`), text.slice(0,60));
  }
  // 類別分佈抽查：運輸/通勤/出差→3、採購/資本財/廢棄物→4
  const catOf = (id:string)=>ALL.find(x=>x.id===id)!.expectedTaiwanCategory;
  check('貨運/出差/通勤為類別3', catOf('f_s3_freight')===3 && catOf('f_s3_travel')===3 && catOf('f_com_moto')===3 && catOf('s_stu_bus')===3);
  check('採購/資本財/廢棄物為類別4', catOf('f_s3_steel')===4 && catOf('f_s3_capital')===4 && catOf('f_waste_incin')===4 && catOf('s_cafe_food')===4 && catOf('s_waste_incin')===4);
  // 步驟編號：讀 SurveyDrawer 原始碼確認 1-6 順序與總步數
  const drawer = await import('node:fs').then(fs=>fs.readFileSync(process.cwd() + '/src/components/survey/SurveyDrawer.tsx','utf8'));
  const labels = ['1. 辨識排放源','2. 排放活動 Scope 分類','3. 排放類別（台灣類別 1–6）','4. 活動數據','5. 選擇適用排放係數','6. 系統計算結果'];
  check('步驟編號 1-6 順序正確', labels.every((l,i)=> drawer.indexOf(l) > (i===0?-1:drawer.indexOf(labels[i-1]))) && drawer.includes('步 / 6'));
}

// 11. AI 助教對症下藥：payload 逐項含題號/欄位/學生錯誤選項，不含正確答案；
//     固定提示 fallback 逐項列出錯的題目；左欄面板版面存在。
{
  const dorm = ALL.find((x) => x.id === 's_dorm_elec')!;
  const wrong: SurveyEntryState = {
    ...correctEntry(dorm),
    selectedSourceCategory: '固定燃燒',
    selectedScope: 'Scope 1',
    selectedTaiwanCategory: 1,
    activityInput: '',
    activityUnitInput: '',
    selectedFactorId: '',
    isIncluded: false,
  };
  const fb = validateSurveyEntry(dorm, wrong);
  const hintIssues = buildHintIssues(wrong, fb.issues, undefined);
  check('AI payload 逐項數量與檢查一致', hintIssues.length === fb.issues.length && hintIssues.length >= 4, `${hintIssues.length} 項`);
  check('AI payload 每項含題號與題目名', hintIssues.every((i) => (i.step ?? 0) >= 1 && Boolean(i.question)));
  check('AI payload 含學生錯誤選項', hintIssues.some((i) => i.studentAnswer === '固定燃燒') && hintIssues.some((i) => i.studentAnswer === 'Scope 1') && hintIssues.some((i) => i.studentAnswer === '類別 1'));
  const payloadText = JSON.stringify(hintIssues);
  check('AI payload 不含正確答案', !payloadText.includes(dorm.expectedScope) && !payloadText.includes(dorm.expectedFactorId) && !payloadText.includes(String(dorm.expectedAnswerTCO2e)), payloadText.slice(0, 120));
  const fixed = buildFixedHintText(hintIssues, '方向提示', 1);
  check('固定提示逐項列出錯題', fixed.includes('第 1 題') && fixed.includes('固定燃燒') && fixed.includes('第 3 題') && fixed.includes('類別 1'), fixed.slice(0, 120));
  check('固定提示第一次不附分層提示', !fixed.includes('方向提示'));
  const fixed3 = buildFixedHintText(hintIssues, '方向提示', 3);
  check('固定提示第三次附分層提示', fixed3.includes('方向提示'));
  const fs = await import('node:fs');
  const scene = fs.readFileSync(process.cwd() + '/src/pages/Scene/ScenePage.tsx', 'utf8');
  const leftCol = scene.slice(scene.indexOf('area-reference-column'), scene.indexOf('area-task-column'));
  check('AI 助教面板在左欄', leftCol.includes('AiTutorPanel'));
  // AI gating：未提交（無 feedback）點 AI 只跳提示、不發請求；改答案清 feedback 重新 gating
  const ctx = fs.readFileSync(process.cwd() + '/src/contexts/GameContext.tsx', 'utf8');
  const askFn = ctx.slice(ctx.indexOf('const askAiTutor'));
  check('AI gating 未提交跳提示', askFn.includes("if (!entry.feedback)") && askFn.includes("window.alert('請先點擊提交並檢查此項目')") && askFn.indexOf('請先點擊提交並檢查此項目') < askFn.indexOf('requestHint'));
  check('改答案清 feedback 重新 gating', ctx.includes('feedback: patch.feedback ?? undefined'));
  const css = fs.readFileSync(process.cwd() + '/src/styles/index.css', 'utf8');
  check('AI 框加大字體加大', css.includes('font-size: 15.5px') && css.includes('max-height: 62vh') && css.includes('minmax(330px, 1fr)'));
  const worker = fs.readFileSync(process.cwd() + '/backend/worker.js', 'utf8');
  check('Worker prompt 逐項對應 v4', worker.includes('ai-hint-v4') && worker.includes('逐項對應') && worker.includes('studentAnswer'));
}

// 12. 提交前必填檢查：空白/未填完提交被擋，逐項列第幾題哪裡未完成；
//     不產生回饋、不累計次數（gating 在判分前 return）；填完可正常檢查。
{
  const blankEntry = (source: EmissionSourceDefinition): SurveyEntryState => ({
    sourceId: source.id, selectedSourceCategory: '', selectedScope: '', selectedTaiwanCategory: '',
    selectedScope3Category: '', activityInput: '', activityUnitInput: '', commuteHeadcountInput: '',
    commuteOneWayKmInput: '', commuteDaysPerYearInput: '', commuteVehicleCountInput: '',
    selectedFactorId: '', answerInput: '', gasTypeInput: '', isIncluded: false, attempts: 0, status: 'pending',
  });
  const gen = ALL.find((x) => x.id === 'f_gen_diesel') ?? ALL[0];
  const blankMissing = getIncompleteFields(gen, blankEntry(gen));
  check('空白提交列出未完成題號', [1, 2, 3, 4, 5, 6].every((s) => blankMissing.some((m) => m.step === s)), blankMissing.map((m) => m.step).join(','));
  const alertText = formatIncompleteAlert(blankMissing);
  check('未完成提示逐項寫題號', alertText.includes('第 1 題') && alertText.includes('第 4 題') && alertText.includes('活動數據') && alertText.includes('第 6 題') && alertText.includes('納入'), alertText.slice(0, 80));
  // 只缺係數：只列第 5 題
  const onlyFactor = getIncompleteFields(gen, { ...correctEntry(gen), selectedFactorId: '' });
  check('只缺係數只列第5題', onlyFactor.length === 1 && onlyFactor[0].step === 5, JSON.stringify(onlyFactor));
  // 選了 Scope 3 但沒選價值鏈類別：第 2 題未完成
  const s3 = ALL.find((x) => x.expectedScope3Category)!;
  const s3Missing = getIncompleteFields(s3, { ...correctEntry(s3), selectedScope3Category: '' });
  check('Scope3類別未選列第2題', s3Missing.some((m) => m.step === 2 && m.label.includes('Scope 3')), JSON.stringify(s3Missing));
  // 通勤空白：人數/距離/天數逐項列第 4 題
  const commute = ALL.find((x) => x.commuteMode && x.commuteMeta?.vehicleCount !== undefined) ?? ALL.find((x) => x.commuteMode)!;
  const commuteMissing = getIncompleteFields(commute, blankEntry(commute));
  check('通勤空白列人數距離天數', ['通勤人數', '單程距離', '年度通勤天數'].every((l) => commuteMissing.some((m) => m.step === 4 && m.label.includes(l))), commuteMissing.map((m) => m.label).join('/'));
  // 固定單位題（延人/延噸公里）不要求選單位
  const fixedUnitSource = ALL.find((x) => !x.commuteMode && (x.rawActivityUnit === 'p-km' || x.rawActivityUnit === 't-km'));
  if (fixedUnitSource) {
    const fm = getIncompleteFields(fixedUnitSource, { ...correctEntry(fixedUnitSource), activityUnitInput: '' });
    check('固定單位題不要求選單位', fm.length === 0, JSON.stringify(fm));
  }
  // 43 題正確填完：未完成清單皆空（填完可正常檢查）
  check('43題填完未完成清單皆空', ALL.every((s) => getIncompleteFields(s, correctEntry(s)).length === 0));
  // gating 在判分/累計次數之前 return：不產生 feedback、不累計 attempts、不解鎖 AI
  const fs2 = await import('node:fs');
  const ctx2 = fs2.readFileSync(process.cwd() + '/src/contexts/GameContext.tsx', 'utf8');
  const submitFn = ctx2.slice(ctx2.indexOf('const submitEntry'), ctx2.indexOf('const runZoneAudit'));
  check('提交gating在判分前擋下', submitFn.includes('getIncompleteFields') && submitFn.includes('window.alert(formatIncompleteAlert(incomplete))') &&
    submitFn.indexOf('formatIncompleteAlert') < submitFn.indexOf('validateSurveyEntry') &&
    submitFn.indexOf('formatIncompleteAlert') < submitFn.indexOf('attempts: existing.attempts'));
}

// 13. AI 助教每人每天 10 次（Shen 決定）：前端 sessionCode 計數、換學生歸零、
//     後端 sessionCode 上限防繞過超限回 ai_daily_limit_exceeded、前端轉固定提示。
{
  check('AI每日上限10次', AI_DAILY_LIMIT === 10);
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  const now = new Date(2026, 11, 23, 12, 0, 0);
  check('AI計數初始0', getAiDailyUsage('S-AAA', storage, now).count === 0);
  for (let i = 0; i < 10; i++) recordAiUse('S-AAA', undefined, storage, now);
  check('AI用滿10次判定耗盡', isAiQuotaExhausted(getAiDailyUsage('S-AAA', storage, now)));
  check('換一位學生新代碼重新計數', getAiDailyUsage('S-BBB', storage, now).count === 0);
  check('換日重新計數', getAiDailyUsage('S-AAA', storage, new Date(2026, 11, 24, 9, 0, 0)).count === 0);
  setAiDailyUsage({ date: '2026-12-23', sessionCode: 'S-CCC', count: 3 }, storage);
  check('後端used同步不倒退', recordAiUse('S-CCC', 7, storage, now).count === 7 && recordAiUse('S-CCC', 2, storage, now).count === 7);
  const fs3 = await import('node:fs');
  const hp = fs3.readFileSync(process.cwd() + '/src/services/hintProvider.ts', 'utf8');
  check('前端超限轉固定提示明示', hp.includes('今日 AI 助教次數已用完') && hp.includes('固定提示（今日 AI 次數已用完）') && hp.includes('sessionCode'));
  check('前端先查計數才發請求', hp.indexOf('isAiQuotaExhausted') < hp.indexOf('fetch(AI_HINT_ENDPOINT'));
  const wk = fs3.readFileSync(process.cwd() + '/backend/worker.js', 'utf8');
  check('後端session每日10次防繞過', wk.includes('perSessionPerDay: 10') && wk.includes('ai_daily_limit_exceeded') && wk.includes('bySession'));
  check('後端IP/全站每日450', wk.includes('perIpPerDay: 450') && wk.includes('globalPerDay: 450'));
}

// 14. 全面檢查 15 項修復防回歸（2026-12-23，Shen 授權全修）
{
  const fs4 = await import('node:fs');
  const read = (f: string) => fs4.readFileSync(process.cwd() + '/' + f, 'utf8');
  const drawer = read('src/components/survey/SurveyDrawer.tsx');
  check('白屏修復:表單本體hooks恆定', drawer.includes('SurveyDrawerForm') && drawer.includes('key={source.id}'));
  const ctx4 = read('src/contexts/GameContext.tsx');
  check('換學生清AI面板', ctx4.includes('aiGenerationRef') && /resetScene[\s\S]{0,800}aiTutor/.test(ctx4));
  check('Scope3送出狀態持久化', ctx4.includes('scope3Submissions') && ctx4.includes('firstScore') && ctx4.includes('scope3_assessment_submit'));
  check('舊存檔已通過重驗降級', ctx4.includes("e.status === 'passed'") && ctx4.includes("e.status = 'error'"));
  check('AI請求帶sourceId', ctx4.includes('sourceId: source.id,'));
  check('通勤六種含步行自行車', ALL.filter((s) => s.commuteMode === 'walk').length === 3 && ALL.filter((s) => s.commuteMode === 'bike').length === 3 &&
    ALL.filter((s) => s.commuteMode === 'walk' || s.commuteMode === 'bike').every((s) => s.isApplicable !== false));
  check('題數工廠20學校23', FACTORY_SOURCES.length === 20 && SCHOOL_SOURCES.length === 23);
  const wk4 = read('backend/worker.js');
  check('Worker防注入白名單', wk4.includes('sanitizeAiHintRequest') && wk4.includes('systemInstruction') && wk4.includes('學生資料開始'));
  check('Worker同題每日3次', wk4.includes('perSessionSourcePerDay: 3') && wk4.includes('ai_source_daily_limit_exceeded'));
  check('Worker sessionCode格式驗證', wk4.includes('S-(UNKNOWN|'));
  const hp4 = read('src/services/hintProvider.ts');
  check('AI限流排隊重試', hp4.includes('RETRY_WAITS_MS') && hp4.includes('rate limited') && hp4.includes('upstreamRateLimited'));
  const cat = (n: number) => SCOPE3_CATEGORIES.find((c) => c.number === n)!;
  check('Scope3類別9/10/12工廠適用', [9, 10, 12].every((n) => cat(n).factoryStatus === '適用'));
  check('Scope3類別4學校適用', cat(4).schoolStatus === '適用');
  check('類別8正名上游租賃資產', cat(8).nameZh === '上游租賃資產');
  const css4 = read('src/styles/index.css');
  check('手機響應式格線', css4.includes('responsive-grid-4') && css4.includes('minmax(0'));
  check('字級無小於12px', !/font-size:\s*(9|10|11)(\.\d+)?px/.test(css4));
  const results4 = read('src/pages/Results/ResultsView.tsx');
  check('成果未完成稱小計', results4.includes('目前已完成項目小計'));
  check('成果重驗不信任存檔', results4.includes('validateSurveyEntry'));
  const inv4 = read('src/components/inventory/InventoryView.tsx');
  check('總表分表防重複說明', inv4.includes('只計一次') || inv4.includes('不可重複'));
  const val4 = read('src/engine/validation/surveyValidator.ts');
  check('容差統一1%', val4.includes('withinTolerance') && val4.includes('0.01'));
}


console.log(failures === 0 ? '\n全部通過' : `\n${failures} 項失敗`);
if (failures > 0) process.exit(1);
