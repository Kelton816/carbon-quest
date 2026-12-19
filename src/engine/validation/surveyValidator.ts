import {
  AuditIssue,
  EmissionSourceDefinition,
  FeedbackResult,
  SurveyEntryState,
} from '../../types';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { getUnitConversion } from '../unitConversion/unitConverter';

export function validateSurveyEntry(
  source: EmissionSourceDefinition,
  entry: SurveyEntryState
): FeedbackResult {
  const issues: AuditIssue[] = [];
  const nextAttempt = entry.attempts + 1;

  // 若為非排放源（如步行／自行車）
  if (!source.isApplicable || source.calculationType === 'non_emitting') {
    if (!entry.selectedScope) {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: 'Scope',
        message: '請先選擇此活動的 Scope 分類（通勤歸屬 Scope 3）。',
        reason: '所有調查項目皆須明確標註邊界分類或確認不適用原因。',
        suggestion: '步行與自行車仍屬員工／學生通勤統計項目（Scope 3 類別 7），但排放係數為 0。',
      });
    } else if (entry.selectedScope !== source.expectedScope) {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: 'Scope',
        message: `Scope 分類錯誤：您選擇了 ${entry.selectedScope}。`,
        reason: source.commonMistakes.wrongScope ?? '人力通勤非組織直接燃燒或外購能源。',
        suggestion: '請將步行／自行車分類於 Scope 3（類別 7：員工通勤）。',
      });
    }

    if (entry.selectedFactorId && entry.selectedFactorId !== 'ef_commute_zero') {
      issues.push({
        dimension: '排放係數適用性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '排放係數',
        message: '不應為步行或自行車套用燃料燃燒排放係數！',
        reason: source.commonMistakes.wrongFactor ?? '步行與自行車屬於人力移動，沒有燃料燃燒或外購電力排放。',
        suggestion: '請選擇「零燃料排放（步行／自行車）」，係數為 0。',
      });
    } else if (!entry.selectedFactorId) {
      issues.push({
        dimension: '排放係數適用性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '排放係數',
        message: '請選擇適用的排放係數選項（即使排放量為 0 也須確認）。',
        reason: '清楚記錄 0 排放係數可避免盤查清冊被誤判為遺漏。',
        suggestion: '請選擇「零燃料排放（步行／自行車）」。',
      });
    }

    const ans = parseFloat(entry.answerInput);
    if (entry.answerInput.trim() === '' || Number.isNaN(ans)) {
      issues.push({
        dimension: '計算結果正確性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '計算結果',
        message: '請輸入最終排放量（tCO₂e），零排放請填寫 0。',
        reason: '明確填寫數值 0 代表已完成確認，而非漏填。',
        suggestion: '請於排放量欄位輸入 0。',
      });
    } else if (Math.abs(ans - 0) > source.tolerance) {
      issues.push({
        dimension: '計算結果正確性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '計算結果',
        message: `排放量不正確（您填寫了 ${ans} tCO₂e）。`,
        reason: '步行與自行車不產生直接燃料燃燒排放。',
        suggestion: '正確排放量應為 0 tCO₂e。',
      });
    }

    return buildFeedback(source, issues, nextAttempt);
  }

  // 1. Scope 分類檢查
  if (!entry.selectedScope) {
    issues.push({
      dimension: 'Scope 分類',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: 'Scope',
      message: '尚未選擇 Scope 分類。',
      reason: '每個排放活動都必須先判斷屬於 Scope 1、Scope 2 或 Scope 3。',
      suggestion: source.hintLevel1,
    });
  } else if (entry.selectedScope !== source.expectedScope) {
    issues.push({
      dimension: 'Scope 分類',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: 'Scope',
      message: `Scope 分類錯誤：您選擇了 ${entry.selectedScope}。`,
      reason:
        source.commonMistakes.wrongScope ??
        `此活動在盤查邏輯中不屬於 ${entry.selectedScope}，請重新檢視排放是否發生在組織控制邊界內、是否為外購能源，或屬於價值鏈活動。`,
      suggestion:
        nextAttempt === 1 ? source.hintLevel1 : `提示：此排放活動應歸類為 ${source.expectedScope}。`,
    });
  }

  // Scope 3 子類別檢查
  if (
    source.expectedScope === 'Scope 3' &&
    entry.selectedScope === 'Scope 3' &&
    source.expectedScope3Category
  ) {
    if (!entry.selectedScope3Category) {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: 'Scope 3 類別',
        message: '尚未選擇對應的 Scope 3 類別（1–15）。',
        reason: 'GHG Protocol Scope 3 要求明確標示活動所屬的 15 類價值鏈類別之一。',
        suggestion: source.hintLevel1,
      });
    } else if (Number(entry.selectedScope3Category) !== source.expectedScope3Category) {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: 'Scope 3 類別',
        message: `Scope 3 類別有誤：您選擇了類別 ${entry.selectedScope3Category}。`,
        reason: '請再次閱讀活動說明與單據內容，確認屬於上游採購、運輸、廢棄物、商務旅行或通勤。',
        suggestion:
          nextAttempt >= 2
            ? `提示：請檢視 GHG Protocol Scope 3 類別 ${source.expectedScope3Category} 的定義。`
            : source.hintLevel1,
      });
    }
  }

  // 2. 活動數據完整性與單位一致性檢查
  const conv = getUnitConversion(
    source.rawActivityValue,
    source.rawActivityUnit,
    source.calcActivityUnit
  );
  if (!conv.supported) {
    issues.push({
      dimension: '單位一致性', severity: 'error', sourceId: source.id, sourceName: source.name,
      field: '活動數據單位', message: `無法將 ${source.rawActivityUnit} 換算為 ${source.calcActivityUnit}。`,
      reason: '目前沒有這組單位的可靠換算規則，直接使用原始數值會造成錯誤計算。',
      suggestion: '請確認排放係數與活動數據單位，並補上正確且可追溯的換算方式。',
    });
  }
  const inputAct = parseFloat(entry.activityInput);
  if (entry.activityInput.trim() === '' || Number.isNaN(inputAct)) {
    issues.push({
      dimension: '活動數據完整性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '活動數據',
      message: '尚未填寫活動數據數值。',
      reason: '活動數據是計算排放量的必要輸入，不得留空。',
      suggestion: `請依據題目提供的數據填入數值（原始數據：${source.rawActivityValue.toLocaleString()} ${source.rawActivityUnit}）。`,
    });
  } else {
    const unitChosen = entry.activityUnitInput || source.calcActivityUnit;
    if (unitChosen !== source.calcActivityUnit) {
      issues.push({
        dimension: '單位一致性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '活動數據單位',
        message: `活動數據單位 (${unitChosen}) 與排放係數計算單位 (${source.calcActivityUnit}) 不一致。`,
        reason:
          source.commonMistakes.wrongUnit ??
          `此項目的排放係數是以「${source.calcActivityUnit}」計算，若直接代入 ${unitChosen} 會造成數值相差 1,000 倍等嚴重錯誤。`,
        suggestion: conv.needsConversion
          ? `請先換算單位：${conv.explanation}，並將單位選單切換為「${source.calcActivityUnit}」。`
          : `請確認單位選單選擇「${source.calcActivityUnit}」。`,
      });
    } else if (Math.abs(inputAct - conv.convertedValue) > Math.max(0.001, conv.convertedValue * 0.005)) {
      issues.push({
        dimension: '活動數據完整性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '活動數據',
        message: `活動數據數值 (${inputAct} ${unitChosen}) 與題目換算後數據不符。`,
        reason: conv.needsConversion
          ? `原始數據為 ${source.rawActivityValue.toLocaleString()} ${source.rawActivityUnit}，但計算單位為 ${source.calcActivityUnit}，可能漏做或做錯單位換算。`
          : `請核對題目提供的活動數據：${source.rawActivityValue.toLocaleString()} ${source.rawActivityUnit}。`,
        suggestion: conv.needsConversion
          ? `單位換算公式：${conv.explanation}`
          : `正確活動數據應為 ${conv.convertedValue.toLocaleString()} ${source.calcActivityUnit}。`,
      });
    }
  }

  // 3. 排放係數適用性檢查
  const chosenFactor = EF_BY_ID[entry.selectedFactorId];
  if (!entry.selectedFactorId || !chosenFactor) {
    issues.push({
      dimension: '排放係數適用性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '排放係數',
      message: '尚未選擇適用的排放係數。',
      reason: '需選定與排放源燃料、電價類別或活動相符之排放係數，才能追溯計算依據。',
      suggestion: source.hintLevel1,
    });
  } else if (entry.selectedFactorId !== source.expectedFactorId) {
    issues.push({
      dimension: '排放係數適用性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '排放係數',
      message: `所選排放係數不適用：「${chosenFactor.name}」。`,
      reason:
        source.commonMistakes.wrongFactor ??
        `此係數之適用條件（如燃料種類、電價類別或氣體種類）與本設備不符。`,
      suggestion:
        nextAttempt === 1
          ? source.hintLevel1
          : `請點開各係數的「資料依據」比較適用條件；${source.hintLevel2}`,
    });
  }

  // 4. 計算結果正確性檢查
  const ans = parseFloat(entry.answerInput);
  if (entry.answerInput.trim() === '' || Number.isNaN(ans)) {
    issues.push({
      dimension: '計算結果正確性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '計算結果 (tCO₂e)',
      message: '尚未輸入自行計算的排放量結果（單位：公噸 CO₂e）。',
      reason: '學生須自行計算並填入結果，系統不提供一鍵自動填入答案。',
      suggestion: '計算公式所得結果若為 kgCO₂e，記得除以 1,000 換算為公噸 (tCO₂e)。',
    });
  } else {
    const diff = Math.abs(ans - source.expectedAnswerTCO2e);
    if (diff > source.tolerance) {
      let specificReason = '計算結果與正確數值差距超過本題容許誤差。';
      if (Math.abs(ans / 1000 - source.expectedAnswerTCO2e) <= Math.max(0.5, source.expectedAnswerTCO2e * 0.05)) {
        specificReason = '數值似乎放大了 1,000 倍！您可能填入了 kgCO₂e（公斤），忘記除以 1,000 換算為 tCO₂e（公噸）。';
      } else if (Math.abs(ans * 1000 - source.expectedAnswerTCO2e) <= Math.max(0.5, source.expectedAnswerTCO2e * 0.05)) {
        specificReason = '數值似乎縮小了 1,000 倍！請檢查是否多除以一次 1,000，或單位換算方向相反。';
      } else if (source.calculationType === 'commute_distance' && Math.abs(ans * 2 - source.expectedAnswerTCO2e) <= source.tolerance * 2) {
        specificReason = '計算結果約為正確值的一半！可能忘記將「單程距離」乘以 2（來回往返）。';
      }
      issues.push({
        dimension: '計算結果正確性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '計算結果 (tCO₂e)',
        message: `計算結果錯誤：您輸入 ${ans} tCO₂e（本題容許誤差 ±${source.tolerance} tCO₂e）。`,
        reason: specificReason,
        suggestion: nextAttempt === 1 ? source.hintLevel1 : source.hintLevel2,
      });
    }
  }

  return buildFeedback(source, issues, nextAttempt);
}

function buildFeedback(
  source: EmissionSourceDefinition,
  issues: AuditIssue[],
  attemptLevel: number
): FeedbackResult {
  if (issues.length === 0) {
    return {
      passed: true,
      issues: [],
      message: '檢查通過！此排放源之 Scope 分類、活動數據、單位換算、排放係數與計算結果皆正確。',
      solutionSteps: source.solutionSteps,
      attemptLevel,
    };
  }

  let hint = source.hintLevel1;
  let solutionSteps: string[] | undefined = undefined;
  let message = `第 ${attemptLevel} 次檢查：發現 ${issues.length} 項待修正問題，請檢視下方具體欄位說明。`;

  if (attemptLevel === 2) {
    hint = source.hintLevel2;
    message = `第 ${attemptLevel} 次檢查：仍有 ${issues.length} 項錯誤。系統已提供更具體的公式與條件提示，請修正後再試。`;
  } else if (attemptLevel >= 3) {
    hint = source.hintLevel2;
    solutionSteps = source.solutionSteps;
    message = `第 ${attemptLevel} 次檢查：系統不會鎖定作答。以下已展開完整解題步驟，請對照修正並理解計算原理。`;
  }

  return {
    passed: false,
    issues,
    message,
    hint,
    solutionSteps,
    attemptLevel,
  };
}
