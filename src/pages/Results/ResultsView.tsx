import React from 'react';
import { CheckCircle2, FileText, Info } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { FACTORY_ORG_INFO } from '../../data/scenarios/factoryScenario';
import { SCHOOL_ORG_INFO } from '../../data/scenarios/schoolScenario';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { roundStatutoryTCO2e } from '../../engine/calculations/calcEngine';
import { calculateSourceEmission, fixedUnitForSource } from '../../engine/calculations/sourceCalculator';
import { formatUnitLabel } from '../../engine/unitConversion/unitConverter';
import { SceneId } from '../../types';
import { getPassedSources } from '../../engine/inventoryAudit/inventoryAuditor';

interface Props {
  sceneId: SceneId;
}

export const ResultsView: React.FC<Props> = ({ sceneId }) => {
  const { getSceneData, sceneStates, getEntry, openSourceModal } = useGame();
  const { zones, sources } = getSceneData(sceneId);
  const state = sceneStates[sceneId];
  const org = sceneId === 'factory' ? FACTORY_ORG_INFO : SCHOOL_ORG_INFO;

  // Summarize completed items. 不信任存檔 status：顯示時以 validator 重驗，
  // 舊存檔/竄改的 passed 若答案已不符現行判分，一律不計入。
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  // 填對但未按提交（draft）不算已通過：須 status='passed' 且重驗通過。
  const passedItems = getPassedSources(sources, state.entries);
  const isComplete = passedItems.length === sources.length;
  // 總量標籤綁整本稽核通過：項目全通過但 Scope 3 判斷未全對/未稽核時，
  // 仍只是小計，不能標成組織盤查總排放量。
  const auditPassed = isComplete && state.inventoryAudit?.passed === true;

  passedItems.forEach((s) => {
    const calculation = calculateSourceEmission(s, getEntry(sceneId, s.id));
    const val = calculation?.supported && Number.isFinite(calculation.tCO2e) ? calculation.tCO2e : 0;
    const scope = getEntry(sceneId, s.id).selectedScope;
    if (scope === 'Scope 1') s1 += val;
    else if (scope === 'Scope 2') s2 += val;
    else if (scope === 'Scope 3') s3 += val;
  });

  s1 = roundStatutoryTCO2e(s1);
  s2 = roundStatutoryTCO2e(s2);
  s3 = roundStatutoryTCO2e(s3);
  const total = roundStatutoryTCO2e(s1 + s2 + s3);

  const p1 = total > 0 ? (s1 / total) * 100 : 0;
  const p2 = total > 0 ? (s2 / total) * 100 : 0;
  const p3 = total > 0 ? (s3 / total) * 100 : 0;

  // Donut chart stroke offsets (r=70, C=439.82)
  const C = 2 * Math.PI * 70;
  const len1 = (p1 / 100) * C;
  const len2 = (p2 / 100) * C;
  const len3 = (p3 / 100) * C;

  // Zone breakdown bars
  const zoneTotals = zones.map((z) => {
    const zVal = passedItems
      .filter((s) => s.zoneId === z.id)
      .reduce((acc, s) => {
        const calculation = calculateSourceEmission(s, getEntry(sceneId, s.id));
        return acc + (calculation?.supported ? calculation.tCO2e : 0);
      }, 0);
    return { zone: z, value: roundStatutoryTCO2e(zVal) };
  });
  const maxZoneVal = Math.max(1, ...zoneTotals.map((z) => z.value));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Org Basic Info */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: '0 0 6px', fontSize: 20 }}>
              {org.name} — 盤查成果與排放分析
            </h3>
            <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
              年度：{org.inventoryYear} ｜ 組織邊界：{org.orgBoundary}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              註：以下數據僅統計目前已通過檢查之項目（{passedItems.length} / {sources.length} 項）。
              {auditPassed ? '' : '整本清冊檢查尚未通過前，下方總額為目前已完成項目小計，不是組織盤查總排放量。'}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              電力防重複計算：本教材各電力項目以互不重疊的用電範圍列計——總表／主電表項目只計該生產線或該大樓的用電，
              分表項目是其他區域的用電，同一度電只計一次。實務盤查若總表讀數已包含分表範圍，必須二擇一（用總表就不再加分表），不可重複加總。
            </div>
          </div>
          {auditPassed && (
            <span className="badge badge-ok" style={{ fontSize: 13, padding: '6px 12px' }}>
              <CheckCircle2 size={15} /> 全場域盤查已完成
            </span>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="responsive-grid-4">
        <div className="card" style={{ borderTop: '4px solid #ea580c' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 1 直接排放</div>
          <div className="kpi-value" style={{ color: '#c2410c' }}>
            {s1.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p1.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #0284c7' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 2 能源間接排放</div>
          <div className="kpi-value" style={{ color: '#0369a1' }}>
            {s2.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p2.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #7c3aed' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 3 其他間接排放</div>
          <div className="kpi-value" style={{ color: '#6d28d9' }}>
            {s3.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p3.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #0f766e', background: '#f0fdf9' }}>
          <div style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 700 }}>{auditPassed ? '組織盤查總排放量' : '目前已完成項目小計'}</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>
            {total.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>公噸 CO₂e / 年</div>
        </div>
      </div>

      {/* Charts */}
      <div className="results-chart-grid">
        <div className="card">
          <h4 style={{ margin: '0 0 12px', fontSize: 16 }}>各 Scope 排放占比</h4>
          {total === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>
              <Info size={20} style={{ marginBottom: 6 }} /><br />
{passedItems.length === 0
                ? '尚無已通過檢查的排放項目，請先完成調查並提交檢查。'
                : `已通過 ${passedItems.length} 項皆為零排放項目（步行／自行車），目前小計 0 tCO₂e。`}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28, flexWrap: 'wrap' }}>
              <svg width="180" height="180" viewBox="0 0 180 180" aria-hidden="true" style={{ width: 'min(180px, 60vw)', height: 'auto', flexShrink: 0 }}>
                <circle cx="90" cy="90" r="70" fill="none" stroke="#e5e7eb" strokeWidth="24" />
                <circle
                  cx="90" cy="90" r="70" fill="none" stroke="#ea580c" strokeWidth="24"
                  strokeDasharray={`${len1} ${C}`} transform="rotate(-90 90 90)"
                />
                <circle
                  cx="90" cy="90" r="70" fill="none" stroke="#0284c7" strokeWidth="24"
                  strokeDasharray={`${len2} ${C}`} strokeDashoffset={-len1} transform="rotate(-90 90 90)"
                />
                <circle
                  cx="90" cy="90" r="70" fill="none" stroke="#7c3aed" strokeWidth="24"
                  strokeDasharray={`${len3} ${C}`} strokeDashoffset={-(len1 + len2)} transform="rotate(-90 90 90)"
                />
                <text x="90" y="86" textAnchor="middle" fontSize="12" fill="#4b6155">{auditPassed ? '總排放' : '已完成小計'}</text>
                <text x="90" y="106" textAnchor="middle" fontSize="16" fontWeight="800" fill="#16241d">
                  {total.toFixed(1)} t
                </text>
              </svg>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
                <div><span style={{ color: '#ea580c' }}>■</span> Scope 1：{s1.toFixed(3)} t（{p1.toFixed(1)}%）</div>
                <div><span style={{ color: '#0284c7' }}>■</span> Scope 2：{s2.toFixed(3)} t（{p2.toFixed(1)}%）</div>
                <div><span style={{ color: '#7c3aed' }}>■</span> Scope 3：{s3.toFixed(3)} t（{p3.toFixed(1)}%）</div>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h4 style={{ margin: '0 0 12px', fontSize: 16 }}>各區域排放量分析（tCO₂e）</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {zoneTotals.map(({ zone, value }) => (
              <div key={zone.id} className="zone-bar-row">
                <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {zone.shortName}
                </div>
                <div style={{ background: '#edf2ef', borderRadius: 999, height: 14, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${(value / maxZoneVal) * 100}%`,
                      height: '100%',
                      background: zone.color,
                      borderRadius: 999,
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
                <div className="zone-bar-value num">{value.toFixed(3)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Traceable Completed Inventory Records */}
      <div className="card">
        <h4 style={{ margin: '0 0 10px', fontSize: 16 }}>已通過項目清冊追溯表</h4>
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="sr-only">已通過項目清冊追溯表</caption>
            <thead>
              <tr>
                <th>編號 / 排放源</th>
                <th>Scope</th>
                <th>活動數據</th>
                <th>排放係數</th>
                <th>排放量 (tCO₂e)</th>
                <th>資料依據</th>
              </tr>
            </thead>
            <tbody>
              {passedItems.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
                    尚未有通過檢查的項目。
                  </td>
                </tr>
              ) : (
                passedItems.map((s) => {
                  const entry = getEntry(sceneId, s.id);
                  const f = EF_BY_ID[entry.selectedFactorId];
                  const calculation = calculateSourceEmission(s, entry);
                  return (
                    <tr key={s.id}>
                      <td><strong>{s.code}</strong> {s.name}</td>
                      <td>{entry.selectedScope}</td>
                      <td>{entry.activityInput} {formatUnitLabel(entry.activityUnitInput || fixedUnitForSource(s))}</td>
                      <td>{f ? <>{f.value} {f.unit}<div style={{ fontSize: 12, color: 'var(--text-muted)' }}>年份：{f.applicableYear}・版本：{f.version}・狀態：{f.status}</div></> : '—'}</td>
                      <td><strong>{calculation?.supported ? calculation.tCO2e.toFixed(3) : '—'}</strong><div className="formula-text" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{calculation?.formula.map((line, i) => <div key={i}>{line}</div>)}</div></td>
                      <td>
                        {f && (
                          <button type="button" className="btn btn-sm" onClick={() => openSourceModal(f.id)}>
                            <FileText size={13} /> 查看來源
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
