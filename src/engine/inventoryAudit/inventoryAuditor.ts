import {
  AuditIssue,
  EmissionSourceDefinition,
  InventoryAuditResult,
  SceneState,
  SourceAuditStatus,
  ZoneAuditResult,
  ZoneDefinition,
} from '../../types';
import { roundStatutoryTCO2e } from '../calculations/calcEngine';
import { SCOPE3_CATEGORIES } from '../../data/theory/theoryData';
import { calculateSourceEmission } from '../calculations/sourceCalculator';
import { validateSurveyEntry } from '../validation/surveyValidator';

/**
 * 區域盤查階段的項目範圍（單一定義，區域檢查與整本稽核共用）：
 * 只含該區實體項目，不含單據判讀（documentRef）與通勤（commuteMode）項目——
 * 那兩類在各自階段處理。整本稽核的 zoneResults 必須用同一範圍，
 * 否則整本檢查覆寫區域結果時，已通過的區域會因單據/通勤未完成而倒退。
 */
export function regionalSourcesForZone(
  zoneId: string,
  allSources: EmissionSourceDefinition[]
): EmissionSourceDefinition[] {
  return allSources.filter((s) => s.zoneId === zoneId && !s.documentRef && !s.commuteMode);
}

/**
 * 項目是否算「已通過」：必須真的按過提交並通過（status='passed'）、
 * 勾選納入、且以現行判分重驗仍通過。填對但未提交（draft）不算通過；
 * 舊存檔/竄改的 passed 若答案已不符也不算。
 */
export function isEntryPassed(
  source: EmissionSourceDefinition,
  entry: SceneState['entries'][string] | undefined
): boolean {
  return !!entry && entry.status === 'passed' && entry.isIncluded === true &&
    validateSurveyEntry(source, entry).passed;
}

/** 成果頁/進度統計共用：只列已提交通過的項目。 */
export function getPassedSources(
  sources: EmissionSourceDefinition[],
  entries: SceneState['entries']
): EmissionSourceDefinition[] {
  return sources.filter((s) => isEntryPassed(s, entries[s.id]));
}

export function getSourceAuditStatus(
  source: EmissionSourceDefinition,
  sceneState: SceneState
): SourceAuditStatus {
  const entry = sceneState.entries[source.id];

  if (!source.isApplicable && (!entry || entry.status === 'pending')) {
    return '不適用且有合理說明';
  }

  if (!entry || entry.status === 'pending') {
    return '尚未調查';
  }

  if (entry.isIncluded !== true) {
    return '已調查但未納入';
  }

  if (entry.status === 'passed') {
    // 不無條件信任 status：重新驗證答案，偽造/過期狀態不算完成。
    return isEntryPassed(source, entry) ? '已完成且檢查通過' : '已納入但活動數據不完整';
  }

  // 未通過前只顯示中性狀態，不逐欄告訴學生哪一欄對/錯，
  // 避免完整性檢查頁變成繞過嘗試次數的對錯 oracle。
  return '已納入但活動數據不完整';
}

export function auditZone(
  zone: ZoneDefinition,
  allSources: EmissionSourceDefinition[],
  sceneState: SceneState
): ZoneAuditResult {
  const zoneSources = allSources.filter((s) => s.zoneId === zone.id);
  const issues: AuditIssue[] = [];
  const missingSources: EmissionSourceDefinition[] = [];
  const sourceStatuses: { source: EmissionSourceDefinition; status: SourceAuditStatus }[] = [];

  let completedCount = 0;

  for (const src of zoneSources) {
    const status = getSourceAuditStatus(src, sceneState);
    sourceStatuses.push({ source: src, status });

    if (status === '已完成且檢查通過' || status === '不適用且有合理說明') {
      completedCount += 1;
      continue;
    }

    if (status === '尚未調查') {
      missingSources.push(src);
      issues.push({
        dimension: '排放源辨識',
        severity: 'error',
        sourceId: src.id,
        sourceName: src.name,
        message: `遺漏排放源：「${src.name}」尚未進行調查。`,
        reason: `區域「${zone.name}」的預期排放源清單包含此項目，不可遺漏。`,
        suggestion: `請點擊「${src.equipmentName || src.name}」並填寫調查表完成盤查。`,
      });
    } else if (status === '已調查但未納入') {
      issues.push({
        dimension: '排放源辨識',
        severity: 'error',
        sourceId: src.id,
        sourceName: src.name,
        message: `「${src.name}」已調查但未勾選納入組織清册。`,
        reason: '所有符合組織邊界與盤查邊界的排放活動都應納入清冊。',
        suggestion: '請開啟該設備調查表並勾選「納入本組織盤查清冊」。',
      });
    } else if (status === '已辨識但 Scope 錯誤') {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: src.id,
        sourceName: src.name,
        message: `「${src.name}」之 Scope 分類尚有錯誤。`,
        reason: '請確認活動是否發生在組織控制邊界內、是否為外購能源，或屬於價值鏈活動。',
        suggestion: '請返回該設備調查表，修正 Scope 分類並重新檢查。',
      });
    } else if (status === '已納入但係數不適用') {
      issues.push({
        dimension: '排放係數適用性',
        severity: 'error',
        sourceId: src.id,
        sourceName: src.name,
        message: `「${src.name}」所選排放係數不適用。`,
        reason: '可能誤選不同電價類別、不同燃料或不同冷媒之排放係數。',
        suggestion: '請開啟調查表並核對「資料依據」後重選係數。',
      });
    } else {
      const entry = sceneState.entries[src.id];
      const subIssues = entry?.feedback?.issues ?? [];
      if (subIssues.length > 0) {
        issues.push(...subIssues);
      } else {
        issues.push({
          dimension: '活動數據完整性',
          severity: 'error',
          sourceId: src.id,
          sourceName: src.name,
          message: `「${src.name}」尚未通過調查檢查。`,
          reason: '調查表資料尚未填寫完整或尚未按下「提交並檢查」。',
          suggestion: '請開啟調查表補齊欄位並提交檢查。',
        });
      }
    }
  }

  return {
    zoneId: zone.id,
    zoneName: zone.name,
    passed: zoneSources.length > 0 && completedCount === zoneSources.length,
    totalExpected: zoneSources.length,
    completedCount,
    missingSources,
    issues,
    sourceStatuses,
  };
}

export function auditFullInventory(
  zones: ZoneDefinition[],
  allSources: EmissionSourceDefinition[],
  sceneState: SceneState
): InventoryAuditResult {
  // zoneResults 用區域階段同一範圍（實體項目），與區域檢查結果可直接互換、
  // 不會互相覆寫倒退；單據/通勤項目另外逐項檢查（見下方），不塞進區域結果。
  // 無實體項目的區域（如廢棄物區只在單據階段）區域結果為 0/0 通過，不擋整本。
  const zoneResults = zones.map((z) => {
    const regional = regionalSourcesForZone(z.id, allSources);
    if (regional.length === 0) {
      return {
        zoneId: z.id, zoneName: z.name, passed: true, totalExpected: 0,
        completedCount: 0, missingSources: [], issues: [], sourceStatuses: [],
      } as ZoneAuditResult;
    }
    return auditZone(z, regional, sceneState);
  });
  const issues: AuditIssue[] = [];
  const sourceStatuses: { source: EmissionSourceDefinition; status: SourceAuditStatus }[] = [];

  let scope1 = 0;
  let scope2 = 0;
  let scope3 = 0;
  let completedCount = 0;

  for (const zr of zoneResults) {
    if (!zr.passed) {
      issues.push({
        dimension: '排放源辨識',
        severity: 'error',
        message: `區域「${zr.zoneName}」尚未全部通過檢查（完成 ${zr.completedCount} / ${zr.totalExpected} 項）。`,
        reason: '即使其他區域已完成，整體清冊仍須確保所有應盤查區域沒有遺漏或錯誤。',
        suggestion: `請前往「${zr.zoneName}」補齊遺漏或修正錯誤項目。`,
      });
    }
    sourceStatuses.push(...zr.sourceStatuses);
  }
  // 單據判讀與通勤項目不在區域結果內，整本檢查逐項確認已提交通過。
  for (const src of allSources) {
    if (!src.documentRef && !src.commuteMode) continue;
    const status = getSourceAuditStatus(src, sceneState);
    sourceStatuses.push({ source: src, status });
    if (!isEntryPassed(src, sceneState.entries[src.id])) {
      issues.push({
        dimension: '排放源辨識',
        severity: 'error',
        sourceId: src.id,
        sourceName: src.name,
        message: `「${src.name}」尚未通過${src.commuteMode ? '通勤調查' : '單據判讀'}檢查。`,
        reason: '整本清冊須包含單據判讀與通勤調查的全部項目，不可遺漏。',
        suggestion: `請前往${src.commuteMode ? '「通勤調查」' : '「單據判讀」'}階段完成此項目並提交檢查。`,
      });
    }
  }

  const sceneId = allSources[0]?.scene;
  const expectedAssessment = (category: (typeof SCOPE3_CATEGORIES)[number]) =>
    sceneId === 'school' ? category.schoolStatus : category.factoryStatus;
  for (const category of SCOPE3_CATEGORIES) {
    const chosen = sceneState.selectedScope3Assessments[category.number];
    if (!chosen) {
      issues.push({
        dimension: '排放源辨識', severity: 'error',
        message: `Scope 3 類別 ${category.number}「${category.nameZh}」尚未完成適用性評估。`,
        reason: '組織完整性檢查需要逐項記錄適用、不適用或尚待判斷，不可把未檢視當成不適用。',
        suggestion: '返回 Scope 3 單據階段，依組織活動和邊界完成本類別的判斷。',
      });
    } else if (chosen !== expectedAssessment(category)) {
      issues.push({
        dimension: '排放源辨識', severity: 'error',
        message: `Scope 3 類別 ${category.number}「${category.nameZh}」適用性判斷有誤：您選擇「${chosen}」。`,
        reason: '適用性須依組織實際活動與邊界判斷：有對應活動者為適用，確認無此活動者為不適用，證據不足者為尚待判斷。',
        suggestion: '返回 Scope 3 單據階段，重新檢視本類別的單據與活動說明後再判斷。',
      });
    }
  }

  // 統計已通過項目的各 Scope 排放量
  const seen = new Set<string>();
  for (const src of allSources) {
    if (seen.has(src.id)) continue;
    seen.add(src.id);
    const entry = sceneState.entries[src.id];
    const isDone = isEntryPassed(src, entry);
    if (isDone) {
      completedCount += 1;
      const calculation = calculateSourceEmission(src, entry!);
      const amount = calculation?.supported && Number.isFinite(calculation.tCO2e) ? calculation.tCO2e : 0;
      if (src.expectedScope === 'Scope 1') scope1 += amount;
      else if (src.expectedScope === 'Scope 2') scope2 += amount;
      else if (src.expectedScope === 'Scope 3') scope3 += amount;
    }
  }

  const totalPassed =
    zones.length > 0 &&
    allSources.length > 0 &&
    zoneResults.every((z) => z.passed) &&
    SCOPE3_CATEGORIES.every((category) => sceneState.selectedScope3Assessments[category.number] === expectedAssessment(category)) &&
    completedCount === allSources.length;

  return {
    passed: totalPassed,
    checkedAt: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
    totalExpectedApplicable: allSources.length,
    completedCount,
    scope1TCO2e: roundStatutoryTCO2e(scope1),
    scope2TCO2e: roundStatutoryTCO2e(scope2),
    scope3TCO2e: roundStatutoryTCO2e(scope3),
    totalTCO2e: roundStatutoryTCO2e(scope1 + scope2 + scope3),
    zoneResults,
    issues,
    sourceStatuses,
  };
}
