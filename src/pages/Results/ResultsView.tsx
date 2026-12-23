import React from 'react';
import { CheckCircle2, FileText, Info } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { FACTORY_ORG_INFO } from '../../data/scenarios/factoryScenario';
import { SCHOOL_ORG_INFO } from '../../data/scenarios/schoolScenario';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { roundStatutoryTCO2e } from '../../engine/calculations/calcEngine';
import { calculateSourceEmission } from '../../engine/calculations/sourceCalculator';
import { SceneId } from '../../types';

interface Props {
  sceneId: SceneId;
}

export const ResultsView: React.FC<Props> = ({ sceneId }) => {
  const { getSceneData, sceneStates, getEntry, openSourceModal } = useGame();
  const { zones, sources } = getSceneData(sceneId);
  const state = sceneStates[sceneId];
  const org = sceneId === 'factory' ? FACTORY_ORG_INFO : SCHOOL_ORG_INFO;

  // Summarize completed (passed) items
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  const passedItems = sources.filter((s) => state.entries[s.id]?.status === 'passed' && state.entries[s.id]?.isIncluded);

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
            </div>
          </div>
          {passedItems.length === sources.length && state.inventoryAudit?.passed === true && (
            <span className="badge badge-ok" style={{ fontSize: 13, padding: '6px 12px' }}>
              <CheckCircle2 size={15} /> 全場域盤查已完成
            </span>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
        <div className="card" style={{ borderTop: '4px solid #ea580c' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 1 直接排放</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#c2410c', marginTop: 4 }}>
            {s1.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p1.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #0284c7' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 2 能源間接排放</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#0369a1', marginTop: 4 }}>
            {s2.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p2.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #7c3aed' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 3 其他間接排放</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#6d28d9', marginTop: 4 }}>
            {s3.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p3.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #0f766e', background: '#f0fdf9' }}>
          <div style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 700 }}>組織盤查總排放量</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)', marginTop: 4 }}>
            {total.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>公噸 CO₂e / 年</div>
        </div>
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: 16 }}>
        <div className="card">
          <h4 style={{ margin: '0 0 12px', fontSize: 16 }}>各 Scope 排放占比</h4>
          {total === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>
              <Info size={20} style={{ marginBottom: 6 }} /><br />
              尚無已通過檢查的排放項目，請先完成調查並提交檢查。
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 28, flexWrap: 'wrap' }}>
              <svg width="180" height="180" viewBox="0 0 180 180">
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
                <text x="90" y="86" textAnchor="middle" fontSize="11" fill="#4b6155">總排放</text>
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
              <div key={zone.id} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 78px', gap: 10, alignItems: 'center', fontSize: 13 }}>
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
                <div style={{ textAlign: 'right', fontWeight: 700 }}>{value.toFixed(3)}</div>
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
                      <td>{entry.activityInput} {entry.activityUnitInput}</td>
                      <td>{f ? `${f.value} ${f.unit}` : '—'}</td>
                      <td><strong>{calculation?.supported ? calculation.tCO2e.toFixed(3) : '—'}</strong><div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{calculation?.formula.join('； ')}</div></td>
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
