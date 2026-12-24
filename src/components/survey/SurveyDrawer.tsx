import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  HelpCircle,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import { useHintMode } from './useHintMode';
import { AiTutorPanel } from './AiTutorPanel';
import { entryFingerprint, useGame } from '../../contexts/GameContext';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { SCOPE3_CATEGORIES, TAIWAN_CATEGORIES } from '../../data/theory/theoryData';
import { formatFactorUnit, formatUnitLabel, getUnitConversion, unitOptionsForSource } from '../../engine/unitConversion/unitConverter';
import { calculateSourceEmission, fixedUnitForSource } from '../../engine/calculations/sourceCalculator';
import { factorOptionsForSource } from '../../engine/validation/factorOptions';
import { guideStepForEntry } from '../../engine/validation/incompleteFields';
import { EmissionSourceDefinition, SceneId, ScopeType, TaiwanCategory } from '../../types';
import { useDialogA11y } from '../common/useDialogA11y';
import { isEntryPassed } from '../../engine/inventoryAudit/inventoryAuditor';

interface Props {
  sceneId: SceneId;
  presentation?: 'drawer' | 'inline';
  inlineSourceId?: string;
  onInlineClose?: () => void;
  showKnownData?: boolean;
}

/**
 * 外層只負責決定「開哪一題」；表單本體是獨立元件。
 * 舊寫法在同一元件先 early return、後面才呼叫 useEffect，抽屜從關閉
 * （sourceId=null）變開啟時 hooks 數量改變，React 直接丟錯整頁白屏
 * （單據判讀／通勤／完整性檢查點開調查表即中）。拆開後表單 hooks 恆定。
 */
export const SurveyDrawer: React.FC<Props> = (props) => {
  const { activeSurveySourceId, getSceneData } = useGame();
  const sourceId = props.presentation === 'inline' ? props.inlineSourceId : activeSurveySourceId;
  if (!sourceId) return null;
  const source = getSceneData(props.sceneId).sources.find((s) => s.id === sourceId);
  if (!source) return null;
  return <SurveyDrawerForm key={source.id} {...props} source={source} />;
};

const SurveyDrawerForm: React.FC<Props & { source: EmissionSourceDefinition }> = ({ sceneId, presentation = 'drawer', onInlineClose, showKnownData = true, source }) => {
  const {
    closeSurvey,
    getSceneData,
    getEntry,
    updateEntryDraft,
    submitEntry,
    guideMode,
    openSourceModal,
    aiTutor,
    askAiTutor,
  } = useGame();

  const inline = presentation === 'inline';
  const { zones } = getSceneData(sceneId);
  const zone = zones.find((z) => z.id === source.zoneId);
  const entry = getEntry(sceneId, source.id);
  const calculation = calculateSourceEmission(source, entry);
  const conv = getUnitConversion(
    source.rawActivityValue,
    source.rawActivityUnit,
    source.calcActivityUnit
  );
  const selectedFactor = EF_BY_ID[entry.selectedFactorId];
  const commuteReady = Boolean(source.commuteMode);
  const unitOptions = unitOptionsForSource(source.id); // 實際會選的單位列出，學生自己判斷
  // 延人公里/延噸公里不進下拉（Shen 指示）：貨運/高鐵題以固定單位標示。
  // 開表不寫狀態（舊 effect 寫單位會把已通過打成 draft、清整本稽核）：
  // 計算/判分直接用固定單位，提交時才 silent 補值。
  const fixedUnit = fixedUnitForSource(source);
  // 表單欄位 id（label htmlFor 關聯，螢幕閱讀器/點標籤聚焦）：每題唯一。
  const fid = (name: string) => `survey-${sceneId}-${source.id}-${name}`;
  // 提交連點防護：點下後短暫停用按鈕（GameContext 同指紋 1 秒防護為第二層）。
  const hintMode = useHintMode();
  const [submitCooling, setSubmitCooling] = React.useState(false);
  const submitTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => {
    if (submitTimerRef.current) clearTimeout(submitTimerRef.current);
  }, []);
  const handleSubmit = () => {
    if (submitCooling) return;
    // 未完成跳提示時沒有真的提交，不顯示「已提交檢查」冷卻標籤。
    if (!submitEntry(sceneId, source)) return;
    setSubmitCooling(true);
    submitTimerRef.current = setTimeout(() => setSubmitCooling(false), 800);
  };
  // 超長貼上截斷提示：欄位上限 32 字元，貼上更長內容會被截斷，
  // 明說已截斷，不讓學生以為整串都進去了、判分卻莫名不符。
  const handleNumericPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    // 以貼上後的實際長度判斷：欄位已有內容、只選取一部分取代時，
    // 貼上文字本身未超 32 字元也可能被截斷，提示數字要正確。
    const input = e.currentTarget;
    const selectionLength = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0);
    const resultLength = input.value.length - selectionLength + text.length;
    if (resultLength > 32) {
      window.alert(`貼上後會有 ${resultLength} 個字元，超過欄位上限 32 個字元，只會保留前 32 個字元（已截斷）。請確認數值是否完整。`);
    }
  };
  // Enter 提交：只在數字輸入欄按 Enter 等同按「提交並檢查此項目」。
  // IME 組字中（注音/拼音選字）的 Enter 是確認組字，不可提交；
  // 下拉選單與勾選框的 Enter 是選取/勾選操作，也不可提交。
  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Enter') return;
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'text') {
      e.preventDefault();
      handleSubmit();
    }
  };
  const panelRef = React.useRef<HTMLDivElement>(null);
  // 抽屜模式：Esc 關閉、焦點陷阱與還原；inline 模式是頁面內容，不攔截。
  useDialogA11y(!inline, closeSurvey, panelRef);
  const guideStep = guideStepForEntry(source, entry);


  return (
    <div className={inline ? 'survey-inline' : 'drawer-backdrop'} onClick={inline ? undefined : closeSurvey}>
      <div className={`drawer-panel ${inline ? 'survey-inline-panel' : ''}`} onClick={inline ? undefined : (e) => e.stopPropagation()} ref={panelRef} tabIndex={inline ? undefined : -1} role={inline ? undefined : 'dialog'} aria-modal={inline ? undefined : true} aria-label={`調查表：${source.name}`}>
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
              <span className="badge badge-muted">{source.code}</span>
              <span className="badge badge-s2">{zone?.shortName}</span>
              {isEntryPassed(source, entry) && <span className="badge badge-ok">已通過</span>}
              {entry.status === 'error' && (entry.feedback?.issues.length ?? 0) > 0 && <span className="badge badge-err">待修正</span>}
              {entry.status === 'draft' && <span className="badge badge-warn">草稿暫存</span>}
            </div>
            <h3 style={{ margin: 0, fontSize: 18 }}>{source.name}</h3>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              設備／單據：{source.equipmentName}{isEntryPassed(source, entry) ? `・類別：${source.sourceCategory}` : ''}
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => inline ? onInlineClose?.() : closeSurvey()} title="關閉調查表（內容會自動暫存）" aria-label="關閉調查表">
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body" onKeyDown={handleFormKeyDown}>
          {/* 題目提供之明確已知資料 */}
          {showKnownData && <div style={{ background: '#f0f7f4', border: '1px solid #b8d8cc', borderRadius: 10, padding: 12, fontSize: 13 }}>
            <div style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>已知調查資料（請依此填寫）</div>
            <div><strong>用途：</strong>{source.purpose}</div>
            <div><strong>能源／燃料／物質：</strong>{source.energyOrFuelType}</div>
            <div><strong>數量：</strong>{source.quantity} {formatUnitLabel(source.quantityUnit)}</div>
            <div><strong>原始活動數據：</strong>{source.rawActivityValue.toLocaleString()} {formatUnitLabel(source.rawActivityUnit)}</div>
            <div style={{ marginTop: 4, color: 'var(--blue)' }}><strong>數據說明：</strong>{source.knownDataSummary}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>來源：{source.dataSourceNote}</div>
          </div>}

          {/* 教學引導：設定關閉時區域盤查（inline）也要真的關，不可強制顯示 */}
          {guideMode && <div className={`${inline ? 'inline-step-guide' : 'guide-banner'}`}>
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div><strong>第 {guideStep} 步 / 6：</strong>{[
              '先依設備用途、能源和資料來源辨識排放源類型。',
              '接著判斷排放發生在組織邊界內、來自外購能源，或屬於價值鏈活動。',
              '再依 ISO 14064-1 判斷台灣盤查類別 1–6：直接排放與移除、輸入能源、運輸、組織使用產品、使用組織產品或其他。',
              '依據模擬單據輸入活動數據；通勤數據會由人數、距離和天數自動換算。',
              '查看係數的單位、年度、版本和適用條件，再選擇符合此活動的係數。',
              '檢查系統即時計算的公式與結果，確認單位換算和數值合理後提交。',
            ][guideStep - 1]}<div style={{ marginTop: 4 }}><strong>觀察重點：</strong>{source.teachingObservation}</div>
              <div style={{ marginTop: 4, color: 'var(--text-muted)' }}><strong>判斷原理：</strong>{source.purpose}；Scope 判斷依排放活動與組織邊界，排放源類型則描述活動本身，兩者分開判斷。</div>
            </div>
          </div>}

          {/* 1. 排放源辨識 */}
          <div className="form-group">
            <label htmlFor={fid('source-category')}>1. 辨識排放源／活動類型</label>
            <select id={fid('source-category')} className="form-control" value={entry.selectedSourceCategory} onChange={(e) => updateEntryDraft(sceneId, source.id, { selectedSourceCategory: e.target.value as EmissionSourceDefinition['sourceCategory'] | '' })}>
              <option value="">-- 先辨識活動類型 --</option>
              <option value="固定燃燒">固定燃燒（鍋爐、爐具）</option><option value="移動燃燒">移動燃燒（組織控制車輛）</option>
              <option value="製程排放">製程排放</option><option value="逸散排放">逸散排放（冷媒等）</option>
              <option value="外購電力">外購電力</option><option value="外購蒸汽">外購蒸汽／能源</option><option value="價值鏈排放">價值鏈活動</option>
            </select>
          </div>

          {/* 2. Scope 分類 */}
          <div className="form-group">
            <label htmlFor={fid('scope')}>2. 排放活動 Scope 分類（範疇）</label>
            <select
              id={fid('scope')}
              className="form-control"
              value={entry.selectedScope}
              onChange={(e) =>
                updateEntryDraft(sceneId, source.id, {
                  selectedScope: e.target.value as ScopeType | '',
                  selectedScope3Category: e.target.value === 'Scope 3' ? entry.selectedScope3Category : '',
                })
              }
            >
              <option value="">-- 請自行判斷選擇 --</option>
              <option value="Scope 1">Scope 1（範疇一：直接排放）</option>
              <option value="Scope 2">Scope 2（範疇二：輸入能源間接排放）</option>
              <option value="Scope 3">Scope 3（範疇三：其他間接／價值鏈排放）</option>
            </select>
          </div>

          {/* 3. 台灣類別 1-6（ISO 14064-1，與 Scope 並行判斷） */}
          <div className="form-group">
            <label htmlFor={fid('taiwan-category')}>3. ISO 14064-1 類別（台灣盤查類別 1–6）</label>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
              台灣盤查依 ISO 14064-1 分為類別 1–6（台灣盤查類別），與 GHG Protocol Scope（範疇）是兩套並行分類，兩者都要判斷；類別 1 對應範疇一、類別 2 對應範疇二，範疇三再依性質分入類別 3–6。
            </div>
            <select
              id={fid('taiwan-category')}
              className="form-control"
              value={entry.selectedTaiwanCategory}
              onChange={(e) =>
                updateEntryDraft(sceneId, source.id, {
                  selectedTaiwanCategory: e.target.value ? (Number(e.target.value) as TaiwanCategory) : '',
                })
              }
            >
              <option value="">-- 請自行判斷選擇 --</option>
              {TAIWAN_CATEGORIES.map((c) => (
                <option key={c.number} value={c.number}>
                  ISO 類別 {c.number}：{c.nameZh}
                </option>
              ))}
            </select>
            {entry.selectedTaiwanCategory !== '' && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                定義：{TAIWAN_CATEGORIES.find((c) => c.number === entry.selectedTaiwanCategory)?.desc}
              </div>
            )}
          </div>

          {entry.selectedScope === 'Scope 3' && (
            <div className="form-group">
              <label htmlFor={fid('scope3-category')}>GHG Protocol Scope 3 類別（範疇三價值鏈 15 類，依編號順序：類別 1–8 上游、類別 9–15 下游）</label>
              <select
                id={fid('scope3-category')}
                className="form-control"
                value={entry.selectedScope3Category}
                onChange={(e) =>
                  updateEntryDraft(sceneId, source.id, {
                    selectedScope3Category: e.target.value ? Number(e.target.value) : '',
                  })
                }
              >
                <option value="">-- 請選擇對應類別 --</option>
                {SCOPE3_CATEGORIES.map((c) => (
                  <option key={c.number} value={c.number}>
                    GHG Protocol 類別 {c.number}（{c.number <= 8 ? '上游' : '下游'}）：{c.nameZh}（{c.nameEn}）
                  </option>
                ))}
              </select>
              {entry.selectedScope3Category !== '' && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  定義：{SCOPE3_CATEGORIES.find((c) => c.number === entry.selectedScope3Category)?.shortDesc}
                </div>
              )}
            </div>
          )}

          {/* 4. 活動數據 */}
          {commuteReady ? <div className="form-group">
            <span className="form-group-label">4. 通勤活動數據</span>
            <div className="commute-input-grid">
              <label htmlFor={fid('commute-headcount')}>通勤人數<input id={fid('commute-headcount')} type="text" inputMode="numeric" maxLength={32} onPaste={handleNumericPaste} className="form-control" value={entry.commuteHeadcountInput} onChange={(e) => updateEntryDraft(sceneId, source.id, { commuteHeadcountInput: e.target.value })} /><small>模擬資料：{source.commuteMeta?.headcount ?? 0} 人</small></label>
              <label htmlFor={fid('commute-oneway-km')}>單程距離（km）<input id={fid('commute-oneway-km')} type="text" inputMode="decimal" maxLength={32} onPaste={handleNumericPaste} className="form-control" value={entry.commuteOneWayKmInput} onChange={(e) => updateEntryDraft(sceneId, source.id, { commuteOneWayKmInput: e.target.value })} /><small>模擬資料：{source.commuteMeta?.oneWayKm ?? 0} km</small></label>
              <label htmlFor={fid('commute-days')}>年度通勤天數<input id={fid('commute-days')} type="text" inputMode="numeric" maxLength={32} onPaste={handleNumericPaste} className="form-control" value={entry.commuteDaysPerYearInput} onChange={(e) => updateEntryDraft(sceneId, source.id, { commuteDaysPerYearInput: e.target.value })} /><small>模擬資料：{source.commuteMeta?.daysPerYear ?? 0} 天</small></label>
              {source.commuteMeta?.vehicleCount !== undefined && <label htmlFor={fid('commute-vehicles')}>車輛數<input id={fid('commute-vehicles')} type="text" inputMode="numeric" maxLength={32} onPaste={handleNumericPaste} className="form-control" value={entry.commuteVehicleCountInput} onChange={(e) => updateEntryDraft(sceneId, source.id, { commuteVehicleCountInput: e.target.value })} /><small>模擬資料：{source.commuteMeta.vehicleCount} 輛</small></label>}
            </div>
            <div className="calculation-data-note">年度延人公里 (p-km) 由系統計算：人數 (人) × 單程距離 (km/單程) × 2（來回） × 通勤天數 (天)。</div>
          </div> : <div className="form-row">
            <div className="form-group"><label htmlFor={fid('activity')}>4. 活動數據</label><input id={fid('activity')} type="text" inputMode="decimal" maxLength={32} onPaste={handleNumericPaste} className="form-control" placeholder="輸入數值（可貼上含千分位逗號的數字）" value={entry.activityInput} onChange={(e) => updateEntryDraft(sceneId, source.id, { activityInput: e.target.value })} /></div>
            <div className="form-group"><label id={fid('activity-unit-label')} htmlFor={fixedUnit ? undefined : fid('activity-unit')}>活動數據單位{fixedUnit ? '（固定）' : ''}</label>{fixedUnit ? <div id={fid('activity-unit')} className="form-control" role="note" aria-labelledby={fid('activity-unit-label')} style={{ display: 'flex', alignItems: 'center', background: 'var(--surface-alt)' }}>{formatUnitLabel(fixedUnit)}</div> : <select id={fid('activity-unit')} className="form-control" value={entry.activityUnitInput} onChange={(e) => updateEntryDraft(sceneId, source.id, { activityUnitInput: e.target.value })}><option value="">-- 選擇單位 --</option>{unitOptions.map((u) => <option key={u} value={u}>{formatUnitLabel(u)}</option>)}</select>}</div>
          </div>}

          {/* 5. 排放係數選擇 */}
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <label htmlFor={fid('factor')}>5. 選擇適用排放係數</label>
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: '2px 8px', fontSize: 12 }}
                  onClick={() => openSourceModal(`compare:${source.id}`)}
                >
                  <FileText size={13} />
                  比較全部係數依據
                </button>
                {selectedFactor && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 8px', fontSize: 12 }}
                    onClick={() => openSourceModal(selectedFactor.id)}
                  >
                    <FileText size={13} />
                    資料依據
                  </button>
                )}
              </span>
            </div>
            <select
              id={fid('factor')}
              className="form-control"
              value={entry.selectedFactorId}
              onChange={(e) =>
                updateEntryDraft(sceneId, source.id, { selectedFactorId: e.target.value })
              }
            >
              <option value="">-- 請比較適用條件後選擇 --</option>
              {factorOptionsForSource(source).map((fid) => {
                const f = EF_BY_ID[fid];
                if (!f) return null;
                return (
                  <option key={fid} value={fid}>
                    {f.name} ({f.value} {formatFactorUnit(f.unit)}) [{f.status}]
                  </option>
                );
              })}
            </select>
            {selectedFactor && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--surface-alt)', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>
                <strong>係數說明：</strong>{selectedFactor.value} {formatFactorUnit(selectedFactor.unit)} ｜ GWP：{selectedFactor.gwpVersion ?? '—'} ｜ 狀態：<strong>{selectedFactor.status}</strong>
                {selectedFactor.ncv && (
                  <div>低位熱值 NCV：{selectedFactor.ncv.toLocaleString()} {selectedFactor.ncvUnit}（CO₂={selectedFactor.co2FactorKgTJ}、CH₄={selectedFactor.ch4FactorKgTJ}、N₂O={selectedFactor.n2oFactorKgTJ} kg/TJ）</div>
                )}
              </div>
            )}
          </div>

          <div className="live-calculation" aria-live="polite"><div><span>6. 系統計算結果</span><strong>{calculation?.supported ? `${calculation.tCO2e.toFixed(3)} tCO₂e` : '輸入資料、選擇單位與係數後自動計算'}</strong></div>{calculation?.formula.map((line, index) => <p key={index}>{line}</p>)}{calculation && !calculation.supported && <p className="calculation-error">{calculation.error}</p>}</div>

          {/* 納入勾選 */}
          <label htmlFor={fid('included')} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              id={fid('included')}
              type="checkbox"
              checked={entry.isIncluded}
              onChange={(e) => updateEntryDraft(sceneId, source.id, { isIncluded: e.target.checked })}
            />
            納入本組織溫室氣體盤查清冊
          </label>

          {/* 檢查回饋區塊 */}
          {entry.feedback && (
            <div
              role="status"
              style={{
                borderRadius: 10,
                padding: 12,
                border: `1px solid ${entry.feedback.passed ? '#86efac' : '#fca5a5'}`,
                background: entry.feedback.passed ? 'var(--green-light)' : 'var(--red-light)',
                fontSize: 13,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: entry.feedback.passed ? 'var(--green)' : 'var(--red)', marginBottom: 6 }}>
                {entry.feedback.passed ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                {entry.feedback.message}
              </div>

              {entry.feedback.issues.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {entry.feedback.issues.map((iss, i) => (
                    <div key={i} style={{ background: 'rgba(255,255,255,0.75)', padding: '8px 10px', borderRadius: 6 }}>
                      <div style={{ fontWeight: 700, color: 'var(--red)' }}>[{iss.dimension}] {iss.message}</div>
                      <div style={{ marginTop: 2 }}>原因：{iss.reason}</div>
                      {entry.feedback!.attemptLevel >= 2 && (
                        <div style={{ marginTop: 2, color: 'var(--amber)' }}>建議：{iss.suggestion}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!entry.feedback.passed && entry.feedback.hint && entry.feedback.attemptLevel >= 2 && (
                <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 6, background: 'var(--amber-light)', color: '#92400e', display: 'flex', gap: 6 }}>
                  <HelpCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div style={{ whiteSpace: 'pre-line' }}><strong>提示（第 {entry.feedback.attemptLevel} 次）：</strong>{entry.feedback.hint}</div>
                </div>
              )}

              {entry.feedback.solutionSteps && entry.feedback.solutionSteps.length > 0 && (entry.feedback.passed || entry.feedback.attemptLevel >= 4) && (
                <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 6, background: '#ffffff', border: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>計算／解題步驟：</div>
                  <ol style={{ margin: 0, paddingLeft: 18 }}>
                    {entry.feedback.solutionSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          {!inline && <AiTutorPanel sceneId={sceneId} source={source} />}
        </div>

        <div className="drawer-footer">
{!inline && (
          <button type="button" className="btn" onClick={() => void askAiTutor(sceneId, source)} disabled={isEntryPassed(source, entry) || (aiTutor?.loading && aiTutor.sourceId === source.id && aiTutor.fingerprint === entryFingerprint(entry, source))}>
            <Sparkles size={15} />
            {isEntryPassed(source, entry) ? '已通過，不需再問' : aiTutor?.loading && aiTutor.sourceId === source.id && aiTutor.fingerprint === entryFingerprint(entry, source) ? '思考中…' : hintMode === 'ai' ? 'AI 助教' : '固定提示'}
          </button>
          )}
          <button type="button" className="btn" onClick={() => inline ? onInlineClose?.() : closeSurvey()}>
            暫存並關閉
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={submitCooling}
          >
            {submitCooling ? '已提交檢查…' : '提交並檢查此項目'}
          </button>
        </div>
      </div>
    </div>
  );
};
