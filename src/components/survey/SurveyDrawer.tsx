import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  HelpCircle,
  Info,
  X,
} from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { SCOPE3_CATEGORIES } from '../../data/theory/theoryData';
import { formatUnitLabel, getUnitConversion } from '../../engine/unitConversion/unitConverter';
import { SceneId, ScopeType } from '../../types';

interface Props {
  sceneId: SceneId;
}

export const SurveyDrawer: React.FC<Props> = ({ sceneId }) => {
  const {
    activeSurveySourceId,
    closeSurvey,
    getSceneData,
    getEntry,
    updateEntryDraft,
    submitEntry,
    guideMode,
    openSourceModal,
  } = useGame();

  if (!activeSurveySourceId) return null;

  const { sources, zones } = getSceneData(sceneId);
  const source = sources.find((s) => s.id === activeSurveySourceId);
  if (!source) return null;

  const zone = zones.find((z) => z.id === source.zoneId);
  const entry = getEntry(sceneId, source.id);
  const conv = getUnitConversion(
    source.rawActivityValue,
    source.rawActivityUnit,
    source.calcActivityUnit
  );
  const selectedFactor = EF_BY_ID[entry.selectedFactorId];
  const unitOptions = Array.from(
    new Set([source.rawActivityUnit, source.calcActivityUnit, 'kg', 't', 'L', 'mL', 'm3', 'kWh', 'p-km', 't-km', 'TWD', 'TWD1000'])
  ).slice(0, 6);

  return (
    <div className="drawer-backdrop">
      <div className="drawer-panel" role="dialog" aria-label={`調查表：${source.name}`}>
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
              <span className="badge badge-muted">{source.code}</span>
              <span className="badge badge-s2">{zone?.shortName}</span>
              {entry.status === 'passed' && <span className="badge badge-ok">已通過</span>}
              {entry.status === 'error' && <span className="badge badge-err">待修正</span>}
              {entry.status === 'draft' && <span className="badge badge-warn">草稿暫存</span>}
            </div>
            <h3 style={{ margin: 0, fontSize: 18 }}>{source.name}</h3>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              設備／單據：{source.equipmentName}・類別：{source.sourceCategory}
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={closeSurvey} title="關閉調查表（內容會自動暫存）">
            <X size={16} />
          </button>
        </div>

        <div className="drawer-body">
          {/* 題目提供之明確已知資料 */}
          <div style={{ background: '#f0f7f4', border: '1px solid #b8d8cc', borderRadius: 10, padding: 12, fontSize: 13 }}>
            <div style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>已知調查資料（請依此填寫）</div>
            <div><strong>用途：</strong>{source.purpose}</div>
            <div><strong>能源／燃料／物質：</strong>{source.energyOrFuelType}</div>
            <div><strong>數量：</strong>{source.quantity} {source.quantityUnit}</div>
            <div><strong>原始活動數據：</strong>{source.rawActivityValue.toLocaleString()} {formatUnitLabel(source.rawActivityUnit)}</div>
            <div style={{ marginTop: 4, color: 'var(--blue)' }}><strong>數據說明：</strong>{source.knownDataSummary}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>來源：{source.dataSourceNote}</div>
          </div>

          {/* 教學引導 */}
          {guideMode && (
            <div className="guide-banner" style={{ fontSize: 12.5 }}>
              <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>觀察重點：</strong>{source.teachingObservation}
                {conv.needsConversion && (
                  <div style={{ marginTop: 4, color: 'var(--amber)' }}>
                    <strong>單位換算提醒：</strong>原始單位為「{formatUnitLabel(source.rawActivityUnit)}」，但對應排放係數單位為「{formatUnitLabel(source.calcActivityUnit)}」，請先換算後再填寫與計算！
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 1. Scope 分類 */}
          <div className="form-group">
            <label>1. 排放活動 Scope 分類</label>
            <select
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
              <option value="Scope 1">Scope 1（直接溫室氣體排放）</option>
              <option value="Scope 2">Scope 2（能源間接排放）</option>
              <option value="Scope 3">Scope 3（其他間接／價值鏈排放）</option>
            </select>
          </div>

          {entry.selectedScope === 'Scope 3' && (
            <div className="form-group">
              <label>Scope 3 價值鏈類別（GHG Protocol 15 類）</label>
              <select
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
                    類別 {c.number}：{c.nameZh}（{c.nameEn}）
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 2. 活動數據與單位 */}
          <div className="form-row">
            <div className="form-group">
              <label>2. 計算用活動數據（請自行填入）</label>
              <input
                type="number"
                step="any"
                className="form-control"
                placeholder={`例：自行輸入${formatUnitLabel(source.calcActivityUnit)}數值`}
                value={entry.activityInput}
                onChange={(e) =>
                  updateEntryDraft(sceneId, source.id, { activityInput: e.target.value })
                }
              />
            </div>
            <div className="form-group">
              <label>活動數據單位</label>
              <select
                className="form-control"
                value={entry.activityUnitInput}
                onChange={(e) =>
                  updateEntryDraft(sceneId, source.id, { activityUnitInput: e.target.value })
                }
              >
                <option value="">-- 選擇單位 --</option>
                {unitOptions.map((u) => (
                  <option key={u} value={u}>{formatUnitLabel(u)}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 3. 排放係數選擇 */}
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label>3. 選擇適用排放係數</label>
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
            </div>
            <select
              className="form-control"
              value={entry.selectedFactorId}
              onChange={(e) =>
                updateEntryDraft(sceneId, source.id, { selectedFactorId: e.target.value })
              }
            >
              <option value="">-- 請比較適用條件後選擇 --</option>
              {source.allowedFactorIds.map((fid) => {
                const f = EF_BY_ID[fid];
                if (!f) return null;
                return (
                  <option key={fid} value={fid}>
                    {f.name} ({f.value} {f.unit}) [{f.status}]
                  </option>
                );
              })}
            </select>
            {selectedFactor && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--surface-alt)', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)' }}>
                <strong>係數說明：</strong>{selectedFactor.value} {selectedFactor.unit} ｜ GWP：{selectedFactor.gwpVersion ?? '—'} ｜ 狀態：<strong>{selectedFactor.status}</strong>
                {selectedFactor.ncv && (
                  <div>低位熱值 NCV：{selectedFactor.ncv.toLocaleString()} {selectedFactor.ncvUnit}（CO₂={selectedFactor.co2FactorKgTJ}、CH₄={selectedFactor.ch4FactorKgTJ}、N₂O={selectedFactor.n2oFactorKgTJ} kg/TJ）</div>
                )}
              </div>
            )}
          </div>

          {/* 4. 計算結果 */}
          <div className="form-group">
            <label>4. 自行計算最終排放量（公噸 CO₂e / tCO₂e，容許誤差 ±{source.tolerance}）</label>
            <input
              type="number"
              step="any"
              className="form-control"
              placeholder="請自行計算並填入 tCO₂e 數值（零排放請填 0）"
              value={entry.answerInput}
              onChange={(e) =>
                updateEntryDraft(sceneId, source.id, { answerInput: e.target.value })
              }
            />
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              提示：依規定清冊呈現至小數點後三位；本系統不提供一鍵自動填入答案。
            </span>
          </div>

          {/* 納入勾選 */}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={entry.isIncluded}
              onChange={(e) => updateEntryDraft(sceneId, source.id, { isIncluded: e.target.checked })}
            />
            納入本組織溫室氣體盤查清冊
          </label>

          {/* 檢查回饋區塊 */}
          {entry.feedback && (
            <div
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
                      {(guideMode || entry.feedback!.attemptLevel >= 2) && (
                        <div style={{ marginTop: 2, color: 'var(--amber)' }}>建議：{iss.suggestion}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!entry.feedback.passed && entry.feedback.hint && (guideMode || entry.feedback.attemptLevel >= 2) && (
                <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 6, background: 'var(--amber-light)', color: '#92400e', display: 'flex', gap: 6 }}>
                  <HelpCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div><strong>提示（第 {entry.feedback.attemptLevel} 次）：</strong>{entry.feedback.hint}</div>
                </div>
              )}

              {entry.feedback.solutionSteps && entry.feedback.solutionSteps.length > 0 && (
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
        </div>

        <div className="drawer-footer">
          <button type="button" className="btn" onClick={closeSurvey}>
            暫存並關閉
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => submitEntry(sceneId, source)}
          >
            提交並檢查此項目
          </button>
        </div>
      </div>
    </div>
  );
};
