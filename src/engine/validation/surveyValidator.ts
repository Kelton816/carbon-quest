import {
  AuditIssue,
  EmissionSourceDefinition,
  FeedbackResult,
  SurveyEntryState,
} from '../../types';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { formatUnitLabel, getUnitConversion } from '../unitConversion/unitConverter';
import { calculateSourceEmission, fixedUnitForSource } from '../calculations/sourceCalculator';
import { formatNumberForDisplay, parseNumericInput } from '../../services/numericInput';

/**
 * 全教材統一容差標準（柴油、電力、通勤與其他項目皆同，不再依題目使用
 * 各自的絕對 tolerance）：相對誤差 1% 以內通過；另設絕對下限 0.001
 * （單位為該欄位本身的單位，排放量則為 tCO2e），避免期望值為 0 或
 * 很小時因四捨五入被判錯。活動數據、通勤逐欄與系統計算結果共用此標準。
 */
export const RELATIVE_TOLERANCE = 0.01;
export const ABSOLUTE_TOLERANCE_FLOOR = 0.001;

export function withinTolerance(actual: number, expected: number): boolean {
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false;
  // 浮點邊界：恰好 1% 的值經二進位浮點運算可能差 1e-16 量級而被誤判，
  // 加極小 epsilon（遠小於任何教學數值精度）只吸收浮點誤差，不放寬容差。
  const limit = Math.max(ABSOLUTE_TOLERANCE_FLOOR, Math.abs(expected) * RELATIVE_TOLERANCE);
  return Math.abs(actual - expected) <= limit + 1e-9 * Math.max(1, Math.abs(expected));
}

/**
 * 整數欄位（通勤人數／天數／車輛數）精確核對，不套 1% 容差：
 * 人數 100 填 101、天數 240 填 242 都是填錯已知資料，不是量測誤差。
 */
export function exactIntegerMatch(actual: number, expected: number): boolean {
  return Number.isInteger(actual) && Number.isInteger(expected) && actual === expected;
}

export function validateSurveyEntry(
  source: EmissionSourceDefinition,
  entry: SurveyEntryState
): FeedbackResult {
  const issues: AuditIssue[] = [];
  // 存檔/外部輸入型別不可信：attempts 必須是非負整數，isIncluded 必須是布林 true。
  const safeAttempts = Number.isInteger(entry.attempts) && entry.attempts >= 0 ? entry.attempts : 0;
  const nextAttempt = safeAttempts + 1;

  // 未勾選納入清冊：不得通過（排放量也不計入總量，見 inventoryAuditor）。
  if (entry.isIncluded !== true) {
    issues.push({ dimension: '排放源辨識', severity: 'error', sourceId: source.id, sourceName: source.name, field: '納入清冊', message: '尚未勾選「納入本組織溫室氣體盤查清冊」。', reason: '先想一想：這項活動在不在組織的盤查邊界內？在邊界內的活動都要納入清冊，不可遺漏。', suggestion: '確認邊界判斷後，勾選納入再提交檢查。' });
  }

  if (!entry.selectedSourceCategory) {
    issues.push({ dimension: '排放源辨識', severity: 'error', sourceId: source.id, sourceName: source.name, field: '排放源類型', message: '尚未辨識此項目的排放源類型。', reason: '排放源類型描述活動或排放發生方式；它與 Scope 的邊界分類是不同判斷。', suggestion: '先觀察設備用途、能源或活動憑證，再選擇最符合的排放源類型。' });
  } else if (entry.selectedSourceCategory !== source.sourceCategory) {
    issues.push({ dimension: '排放源辨識', severity: 'error', sourceId: source.id, sourceName: source.name, field: '排放源類型', message: `排放源類型辨識不符：目前選擇「${entry.selectedSourceCategory}」。`, reason: '先回到設備用途、能源種類與活動憑證，想想排放是怎麼發生的。', suggestion: '對照各活動類型的定義，重新辨識一次。' });
  }

  // 若為非排放源（如步行／自行車）
  if (!source.isApplicable || source.calculationType === 'non_emitting') {
    if (!entry.selectedScope) {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: 'Scope',
        message: '請先選擇此活動的 Scope 分類。',
        reason: '所有調查項目皆須明確標註邊界分類或確認不適用原因。',
        suggestion: '想想這趟移動是誰在移動、車輛或燃料由誰控制，再判斷分類。',
      });
    } else if (entry.selectedScope !== source.expectedScope) {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: 'Scope',
        message: `Scope 分類錯誤：您選擇了 ${entry.selectedScope}。`,
        reason: '先想排放發生在哪裡、由誰控制，再重新判斷分類。',
        suggestion: '對照三種 Scope 的定義，重新判斷這趟移動屬於哪一種。',
      });
    }

    if (entry.selectedFactorId && entry.selectedFactorId !== 'ef_commute_zero') {
      issues.push({
        dimension: '排放係數適用性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '排放係數',
        message: '所選排放係數與這種移動方式不相符。',
        reason: '先想這種移動方式有沒有燒燃料或用電，再選係數。',
        suggestion: '比較各係數的適用條件，選與這種移動方式相符的一個。',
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
        suggestion: '比較各係數的適用條件，選與這種移動方式相符的一個。',
      });
    }

    if (source.expectedScope3Category && Number(entry.selectedScope3Category) !== source.expectedScope3Category) {
      issues.push({ dimension: 'Scope 分類', severity: 'error', sourceId: source.id, sourceName: source.name, field: 'GHG Protocol Scope 3 類別', message: '尚未正確選擇對應的 GHG Protocol Scope 3 價值鏈類別（15 類）。', reason: '想想這項活動在價值鏈的哪個位置；這是 GHG Protocol 的 15 類，不是 ISO 14064-1 類別 1–6。', suggestion: '對照 GHG Protocol 各類別定義重新判斷。' });
    }
    issues.push(...taiwanCategoryIssues(source, entry));
    issues.push(...commuteFieldIssues(source, entry));
    const result = calculateSourceEmission(source, entry);
    if (result && !withinTolerance(result.tCO2e, 0)) issues.push({ dimension: '計算結果正確性', severity: 'error', sourceId: source.id, sourceName: source.name, field: '計算結果', message: '系統計算結果與這種移動方式不相符。', reason: '先想這種移動方式有沒有燃料燃燒或能源使用排放。', suggestion: '確認此項目是否仍被錯誤納入排放計算。' });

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
      suggestion: '先想排放發生在哪裡、由誰控制，再做分類。',
    });
  } else if (entry.selectedScope !== source.expectedScope) {
    issues.push({
      dimension: 'Scope 分類',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: 'Scope',
      message: `Scope 分類錯誤：您選擇了 ${entry.selectedScope}。`,
      reason: '先想三件事：排放發生在組織控制邊界內嗎？是買進來的能源嗎？還是價值鏈裡其他人的活動？',
      suggestion: '對照三種 Scope 的定義，重新判斷一次；卡住可以按「AI 助教」提問。',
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
        field: 'GHG Protocol Scope 3 類別',
        message: '尚未選擇對應的 GHG Protocol Scope 3 類別（1–15）。',
        reason: 'GHG Protocol Scope 3 要求明確標示活動所屬的 15 類價值鏈類別之一。',
        suggestion: '先看活動說明與單據內容，想想它在價值鏈的哪個位置（GHG Protocol 15 類）。',
      });
    } else if (Number(entry.selectedScope3Category) !== source.expectedScope3Category) {
      issues.push({
        dimension: 'Scope 分類',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: 'GHG Protocol Scope 3 類別',
        message: `GHG Protocol Scope 3 類別有誤：您選擇了 GHG Protocol 類別 ${entry.selectedScope3Category}。`,
        reason: '請再次閱讀活動說明與單據內容，確認屬於上游採購、運輸、廢棄物、商務旅行或通勤。',
        suggestion: '逐一對照 GHG Protocol 15 類的定義，想想這項活動是買進來的、運送的、丟棄的，還是人員移動。',
      });
    }
  }

  // 台灣類別 1–6 檢查（與 Scope 並行）
  issues.push(...taiwanCategoryIssues(source, entry));

  // 2. 活動數據完整性與單位一致性檢查
  const conv = getUnitConversion(
    source.rawActivityValue,
    source.rawActivityUnit,
    source.calcActivityUnit
  );
  if (!conv.supported) {
    issues.push({
      dimension: '單位一致性', severity: 'error', sourceId: source.id, sourceName: source.name,
      field: '活動數據單位', message: `無法將 ${formatUnitLabel(source.rawActivityUnit)} 換算為 ${formatUnitLabel(source.calcActivityUnit)}。`,
      reason: '目前沒有這組單位的可靠換算規則，直接使用原始數值會造成錯誤計算。',
      suggestion: '請確認排放係數與活動數據單位，並補上正確且可追溯的換算方式。',
    });
  }
  const inputAct = parseNumericInput(entry.activityInput);
  if (source.commuteMode) {
    // 通勤題活動數據由人數/距離/天數系統換算，不是學生填的欄位：
    // 只逐欄核對通勤欄位，不拿系統換算值（或舊值）再報一次活動數據
    // 負數/不符，避免與通勤欄位訊息互相矛盾。
    issues.push(...commuteFieldIssues(source, entry));
  } else if (Number.isFinite(inputAct) && inputAct < 0) {
    // 負數專屬訊息：不可同時說「尚未填寫/資料不足」互相矛盾。
    issues.push({
      dimension: '活動數據完整性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '活動數據',
      message: `活動數據不可為負數（目前填 ${formatNumberForDisplay(inputAct)}）。`,
      reason: '活動數據是用電量、燃料量等實際用量，物理上不可能為負；負號多半是誤填或把減量誤當用量。',
      suggestion: '去掉負號，依原始數據填入正數用量再提交。',
    });
  } else if (typeof entry.activityInput !== 'string' || entry.activityInput.trim() === '' || !Number.isFinite(inputAct)) {
    issues.push({
      dimension: '活動數據完整性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '活動數據',
      message: '尚未填寫活動數據數值。',
      reason: '活動數據是計算排放量的必要輸入，不得留空。',
      suggestion: '請回到已知資料，依原始數據填入數值並選擇單位。',
    });
  } else {
    const unitChosen = entry.activityUnitInput || fixedUnitForSource(source);
    if (!unitChosen) {
      issues.push({ dimension: '單位一致性', severity: 'error', sourceId: source.id, sourceName: source.name, field: '活動數據單位', message: '尚未選擇活動數據單位。', reason: '數值必須搭配單位才有意義，也才能判斷是否需要換算。', suggestion: '先確認原始數據的單位，再選擇你填的數值所用的單位。' });
    } else {
    // 單位判定與預覽計算一致：只要數值換算到計算單位後正確即通過，
    // 不因學生選用等值單位（如 500 kg 與 0.5 t）而判錯。
    const inputConv = getUnitConversion(inputAct, unitChosen, source.calcActivityUnit);
    if (!inputConv.supported) {
      issues.push({
        dimension: '單位一致性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '活動數據單位',
        message: `活動數據單位（${formatUnitLabel(unitChosen)}）與這項活動的數據類別不同，無法換算。`,
        reason: '單位類別不同（例如用質量單位填電量）無法換算，直接代入會造成嚴重錯誤。',
        suggestion: '先確認原始數據是什麼類別的量，再改選同類別的單位。',
      });
    } else if (!withinTolerance(inputConv.convertedValue, conv.convertedValue)) {
      issues.push({
        dimension: '活動數據完整性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '活動數據',
        message: `活動數據數值（${formatNumberForDisplay(inputAct)} ${formatUnitLabel(unitChosen)}）與題目數據不符。`,
        reason: (() => {
          // 顯示差多少（楊教授：填錯單位立刻看見數值差異）；原始數據本來就公開，不洩答案
          const expected = conv.convertedValue;
          const ratio = expected !== 0 ? inputConv.convertedValue / expected : NaN;
          const diffText = Number.isFinite(ratio) && ratio > 0
            ? `你填的數值換算後約為原始數據的 ${formatNumberForDisplay(ratio, ratio >= 1 ? 3 : 6)} 倍。`
            : '你填的數值換算後與原始數據差距很大。';
          return `${diffText}可能漏做或做錯單位換算，先對照原始數據的單位與你填的單位。`;
        })(),
        suggestion: '把原始數據、你填的數值與單位三者對照一次，確認換算方向。',
      });
    }
    }
  }

  // 3. 排放係數適用性檢查
  const chosenFactor = Object.prototype.hasOwnProperty.call(EF_BY_ID, entry.selectedFactorId) ? EF_BY_ID[entry.selectedFactorId] : undefined;
  if (!entry.selectedFactorId || !chosenFactor) {
    issues.push({
      dimension: '排放係數適用性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '排放係數',
      message: '尚未選擇適用的排放係數。',
      reason: '需選定與排放源燃料、電價類別或活動相符之排放係數，才能追溯計算依據。',
      suggestion: '比較各係數的適用條件（燃料、電價類別、物質種類），再做選擇。',
    });
  } else if (entry.selectedFactorId !== source.expectedFactorId) {
    issues.push({
      dimension: '排放係數適用性',
      severity: 'error',
      sourceId: source.id,
      sourceName: source.name,
      field: '排放係數',
      message: `所選排放係數不適用：「${chosenFactor.name}」。`,
      reason: '先核對係數的適用條件：燃料種類、電價類別或物質種類，和本項目相符嗎？',
      suggestion: '點開各係數的「資料依據」比較適用條件，再重新選擇。',
    });
  }

  // 4. 排放量由統一計算引擎依輸入資料和係數自動計算。
  const calculation = calculateSourceEmission(source, entry);
  if (!calculation) {
    // 訊息不可矛盾：負數/通勤欄位錯誤已在上方逐欄說明，不再疊加
    // 「資料不足」；欄位都填了但數值大到計算溢位（如 1e308）要明說
    // 數值過大，不可說資料不足。
    const commuteValues = [entry.commuteHeadcountInput, entry.commuteOneWayKmInput,
      entry.commuteDaysPerYearInput].map((v) => parseNumericInput(v));
    const hasNegative = source.commuteMode
      ? commuteValues.some((v) => Number.isFinite(v) && v < 0)
      : Number.isFinite(inputAct) && inputAct < 0;
    const fieldsProvided = source.commuteMode
      ? commuteValues.every((v) => Number.isFinite(v) && v >= 0)
      : Number.isFinite(inputAct) && inputAct >= 0 &&
        !!(entry.activityUnitInput || fixedUnitForSource(source));
    if (!hasNegative && fieldsProvided && chosenFactor) {
      issues.push({
        dimension: '計算結果正確性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '系統計算結果 (tCO₂e)',
        message: '填入的數值過大，系統計算結果超出可表示範圍，與題目數據差距極大。',
        reason: '欄位都已填寫，不是資料不足；請回到已知資料核對數量級與單位，不要填入天文數字。',
        suggestion: '依原始數據的數量級重新填寫，再提交檢查。',
      });
    } else if (!hasNegative && !source.commuteMode) {
      issues.push({
        dimension: '活動數據完整性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '計算資料',
        message: '目前資料不足，無法由系統計算排放量。',
        reason: '請確認活動數據、活動單位和排放係數均已提供。',
        suggestion: '補齊計算所需欄位後，系統會自動更新公式和結果。',
      });
    }
  } else if (!calculation.supported) {
    issues.push({ dimension: '單位一致性', severity: 'error', sourceId: source.id, sourceName: source.name, field: '活動數據單位', message: '目前無法可靠地換算此活動數據。', reason: calculation.error ?? '計算單位不受支援。', suggestion: '請核對活動數據與係數的適用單位。' });
  } else {
    if (!withinTolerance(calculation.tCO2e, source.expectedAnswerTCO2e)) {
      let specificReason = '計算結果與正確數值差距超過本題容許誤差。';
      if (source.commuteMode) specificReason = '系統依人數、單程距離、來回和通勤天數自動計算延人公里；請再次確認這些活動數據。';
      issues.push({
        dimension: '計算結果正確性',
        severity: 'error',
        sourceId: source.id,
        sourceName: source.name,
        field: '系統計算結果 (tCO₂e)',
        message: `系統計算得到 ${formatNumberForDisplay(calculation.tCO2e, 3)} tCO₂e，與模擬資料基準不符。`,
        reason: `${specificReason}（統一容差：相對誤差 1%，絕對下限 0.001 tCO₂e。）`,
        suggestion: '回頭檢查活動數據、單位換算與係數選擇，哪一步可能出錯？',
      });
    }
  }

  return buildFeedback(source, issues, nextAttempt);
}


/** 台灣 ISO 14064-1 類別 1–6 判斷（與 Scope 並行；回饋不洩正確類別）。 */
function taiwanCategoryIssues(source: EmissionSourceDefinition, entry: SurveyEntryState): AuditIssue[] {
  const chosen = Number(entry.selectedTaiwanCategory);
  if (!entry.selectedTaiwanCategory || !Number.isInteger(chosen) || chosen < 1 || chosen > 6) {
    return [{ dimension: 'ISO 類別分類', severity: 'error', sourceId: source.id, sourceName: source.name, field: 'ISO 14064-1 類別（台灣盤查類別）', message: '尚未選擇 ISO 14064-1 類別（台灣盤查類別）（類別 1–6）。', reason: '台灣盤查除了 Scope，還要依 ISO 14064-1 分類別：直接、輸入能源、運輸、使用產品、產品使用、其他。', suggestion: '想想這項排放是組織自己產生的、買能源的、運輸的，還是使用產品造成的，再選類別。' }];
  }
  if (chosen !== source.expectedTaiwanCategory) {
    return [{ dimension: 'ISO 類別分類', severity: 'error', sourceId: source.id, sourceName: source.name, field: 'ISO 14064-1 類別（台灣盤查類別）', message: `ISO 14064-1 類別（台灣盤查類別）判斷有誤：您選擇了 ISO 類別 ${chosen}。`, reason: '先分清楚：排放是組織自己直接產生的、輸入能源的、運輸造成的，還是組織使用產品／服務造成的？', suggestion: '對照 ISO 六種類別的定義重新判斷；Scope 3 活動要再依性質分運輸、使用產品、產品使用或其他（這與 GHG Protocol 15 類是兩套分類）。' }];
  }
  return [];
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
      message: '檢查通過！此排放源之 Scope 分類、ISO 14064-1 類別（台灣盤查類別）、活動數據、單位換算、排放係數與計算結果皆正確。',
      solutionSteps: source.solutionSteps,
      attemptLevel,
    };
  }

  // 分層提示：第一次答錯先讓 AI 助教提問引導，不給固定提示；
  // 第二、三次只給方向提示（第三次的方向提示不含正確 Scope 數字、
  // 類別編號或正確係數，不直接講出答案）；第四次才給 hintLevel1，
  // 第五次以上展開解題步驟。hintLevel1 本身內容不變。
  let hint: string | undefined = undefined;
  let solutionSteps: string[] | undefined = undefined;
  let message = `第 ${attemptLevel} 次檢查：發現 ${issues.length} 項待修正問題。先看下方欄位說明想一想，卡住可以按「AI 助教」提問。`;

  if (attemptLevel === 2) {
    hint = '先逐欄回想：排放發生在哪裡、由誰控制？活動數據的單位和係數單位一致嗎？係數的適用條件和本項目相符嗎？';
    message = `第 ${attemptLevel} 次檢查：仍有 ${issues.length} 項錯誤。下方有一層方向提示，也可以繼續問 AI 助教。`;
  } else if (attemptLevel === 3) {
    hint = '再逐項對照題目給的事實：排放或活動發生在哪裡、由誰擁有或控制、能源或物質從哪裡來、活動是在組織內部還是外部價值鏈；同時檢查填入數值與單位是否對得上、所選係數的適用條件是否符合本項目。先修正最不確定的一欄，再重新提交。';
    message = `第 ${attemptLevel} 次檢查：仍有 ${issues.length} 項錯誤。下方是方向提示，請對照題目事實逐欄修正，也可以繼續問 AI 助教。`;
  } else if (attemptLevel === 4) {
    hint = source.hintLevel1;
    message = `第 ${attemptLevel} 次檢查：仍有 ${issues.length} 項錯誤。下方提示更具體了，請對照修正。`;
  } else if (attemptLevel >= 5) {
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

/** 通勤逐欄檢查：人數/天數/車輛數為整數欄位，精確核對不套容差；
 * 單程距離為連續量，套統一容差（相對誤差 1%，絕對下限 0.001）。 */
function commuteFieldIssues(source: EmissionSourceDefinition, entry: SurveyEntryState): AuditIssue[] {
  const meta = source.commuteMeta;
  if (!meta) return [];
  const fields: Array<[string, string, number | undefined, boolean]> = [
    ['通勤人數', entry.commuteHeadcountInput, meta.headcount, true],
    ['單程距離', entry.commuteOneWayKmInput, meta.oneWayKm, false],
    ['年度通勤天數', entry.commuteDaysPerYearInput, meta.daysPerYear, true],
    ['車輛數', entry.commuteVehicleCountInput, meta.vehicleCount, true],
  ];
  const out: AuditIssue[] = [];
  for (const [label, raw, expected, integer] of fields) {
    if (expected === undefined) continue;
    const value = parseNumericInput(raw);
    const bad = !Number.isFinite(value) || value < 0 ||
      (integer ? !exactIntegerMatch(value, expected) : !withinTolerance(value, expected));
    if (bad) {
      const negative = Number.isFinite(value) && value < 0;
      out.push({
        dimension: '活動數據完整性', severity: 'error', sourceId: source.id, sourceName: source.name,
        field: label,
        message: negative ? `${label}不可為負數（目前填 ${formatNumberForDisplay(value)}）。` : `${label}與已知資料不符或尚未正確填寫。`,
        reason: negative ? '人數、距離、天數與車輛數都是實際數量，不可能為負；負號多半是誤填。' : '通勤活動數據要逐欄依已知資料填寫，不能只讓乘積湊對。',
        suggestion: negative ? `去掉負號，回到已知資料核對${label}後重新填寫。` : `回到已知資料，核對${label}後重新填寫。`,
      });
    }
  }
  return out;
}
