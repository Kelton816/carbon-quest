import React from 'react';
import { CheckCircle2, FileText, Info } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { FACTORY_ORG_INFO } from '../../data/scenarios/factoryScenario';
import { SCHOOL_ORG_INFO } from '../../data/scenarios/schoolScenario';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { roundStatutoryTCO2e } from '../../engine/calculations/calcEngine';
import { calculateSourceEmission, fixedUnitForSource } from '../../engine/calculations/sourceCalculator';
import { formatFactorUnit, formatUnitLabel } from '../../engine/unitConversion/unitConverter';
import { SceneId } from '../../types';
import { SCOPE3_CATEGORIES } from '../../data/theory/theoryData';
import { canRevealScope3CategoryLists, getPassedSources, ownScope3AssessmentCounts, scope3CategoryLists } from '../../engine/inventoryAudit/inventoryAuditor';

interface Props {
  sceneId: SceneId;
  /** 段後測試等內容：排在「下一場景」按鈕之前，先測再換場景。 */
  children?: React.ReactNode;
}

export const ResultsView: React.FC<Props> = ({ sceneId, children }) => {
  const { getSceneData, sceneStates, getEntry, openSourceModal, navigate, scope3Submissions } = useGame();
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
  // 合計一律稱「本教材已量化項目合計」：適用未量化/尚待判斷類別未計入，
  // 即使整本稽核通過也不等同完整組織總量。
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

  const scope12 = roundStatutoryTCO2e(s1 + s2);
  // 正確的適用/尚待判斷類別名只在 15 類全對且整本稽核通過後才列：
  // 只送出但未全對（或整本未通過）就列，等於洩露正確判定讓學生
  // 照清單改答案。那之前只顯示學生自己判斷的彙總數量。
  // 量化以該類全部題目通過為準。
  const submission = scope3Submissions[sceneId];
  const assessmentsSubmitted = submission.submitted && !submission.needsResubmit;
  const revealScope3Lists = canRevealScope3CategoryLists(
    sceneId,
    assessmentsSubmitted ? submission.submittedAssessments : null,
    auditPassed);
  const { applicableNoQuestions, applicableQuestionsNotAllPassed, pendingCategories } = scope3CategoryLists(
    sceneId, sources, state.entries, revealScope3Lists);
  const ownCounts = ownScope3AssessmentCounts(
    assessmentsSubmitted && submission.submittedAssessments
      ? submission.submittedAssessments
      : state.selectedScope3Assessments);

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
              註：以下為「本教材已量化項目合計」，僅統計目前已通過檢查之項目（{passedItems.length} / {sources.length} 項），
              {revealScope3Lists
                ? '適用但未量化與尚待判斷的類別（見下方清單）未計入；'
                : '尚未計入的 GHG Protocol Scope 3 類別須待 15 類判斷全對且整本稽核通過後才列示；'}
              即使全部通過，也不等同完整組織盤查總量，
              正式報告須依實際邊界補齊未量化類別。活動數據量級經教學縮小調整，與真實組織量級不同。
            </div>
            {sceneId === 'school' && (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
                註：學生通勤不是 GHG Protocol 類別 7（員工通勤）的原定義，是校園盤查的延伸作法，本教材比照類別 7 與教職員通勤分列；合計含學生通勤時，跨校比較須先確認對方是否也納入學生通勤。
              </div>
            )}
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
              電力防重複計算：本教材各電力項目以互不重疊的用電範圍列計——總表／主電表項目只計該生產線或該大樓的用電，
              分表項目是其他區域的用電，同一度電只計一次。實務盤查若總表讀數已包含分表範圍，必須二擇一（用總表就不再加分表），不可重複加總。
            </div>
          </div>
          {auditPassed && (
            <span className="badge badge-ok" style={{ fontSize: 13, padding: '6px 12px' }}>
              <CheckCircle2 size={15} /> 本教材項目已全部完成
            </span>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="responsive-grid-4">
        <div className="card" style={{ borderTop: '4px solid #ea580c' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 1（範疇一）直接排放</div>
          <div className="kpi-value" style={{ color: '#c2410c' }}>
            {s1.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p1.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #0284c7' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 2（範疇二）輸入能源間接排放</div>
          <div className="kpi-value" style={{ color: '#0369a1' }}>
            {s2.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p2.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #7c3aed' }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Scope 3（範疇三）其他間接排放</div>
          <div className="kpi-value" style={{ color: '#6d28d9' }}>
            {s3.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e（占比 {p3.toFixed(1)}%）</div>
        </div>
        <div className="card" style={{ borderTop: '4px solid #0f766e', background: '#f0fdf9' }}>
          <div style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 700 }}>{'本教材已量化項目合計'}</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>
            {total.toFixed(3)}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>tCO₂e / 年（Scope 1+2：{scope12.toFixed(3)} tCO₂e；Scope 3：{s3.toFixed(3)} tCO₂e，分開列示）</div>
        </div>
      </div>

      {/* Charts */}
      <div className="results-chart-grid">
        <div className="card">
          <h4 style={{ margin: '0 0 12px', fontSize: 16 }}>各 Scope（範疇）已量化排放占比</h4>
          {total === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>
              <Info size={20} style={{ marginBottom: 6 }} /><br />
{passedItems.length === 0
                ? '尚無已通過檢查的排放項目，請先完成調查並提交檢查。'
                : `已通過 ${passedItems.length} 項皆為零排放項目（步行／自行車），目前已量化合計 0 tCO₂e。`}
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
                <text x="90" y="86" textAnchor="middle" fontSize="12" fill="#4b6155">{'已量化合計'}</text>
                <text x="90" y="106" textAnchor="middle" fontSize="16" fontWeight="800" fill="#16241d">
                  {total.toFixed(3)} tCO₂e
                </text>
              </svg>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
                <div><span style={{ color: '#ea580c' }}>■</span> Scope 1：{s1.toFixed(3)} tCO₂e（{p1.toFixed(1)}%）</div>
                <div><span style={{ color: '#0284c7' }}>■</span> Scope 2：{s2.toFixed(3)} tCO₂e（{p2.toFixed(1)}%）</div>
                <div><span style={{ color: '#7c3aed' }}>■</span> Scope 3：{s3.toFixed(3)} tCO₂e（{p3.toFixed(1)}%）</div>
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

      {/* 適用未量化與尚待判斷：全對且整本通過後才列正確類別名，
          那之前只顯示自己判斷彙總數量，不洩露判定 */}
      <div className="card">
        <h4 style={{ margin: '0 0 10px', fontSize: 16 }}>尚未計入合計的 GHG Protocol Scope 3（範疇三）類別</h4>
        {!revealScope3Lists ? (
          <div style={{ fontSize: 13.5, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div>
              {assessmentsSubmitted ? '你送出的判斷彙總' : '你目前的判斷彙總'}：
              適用 {ownCounts.applicable} 類、不適用 {ownCounts.notApplicable} 類、
              尚待判斷 {ownCounts.pending} 類
              {ownCounts.unjudged > 0 ? `、尚未判斷 ${ownCounts.unjudged} 類` : ''}。
            </div>
            <div>
              {assessmentsSubmitted
                ? '15 類判斷全對且整本稽核通過後，這裡才會列出適用但未量化與尚待判斷的正確類別；在此之前只顯示你自己的判斷彙總，不列正確類別名。'
                : '尚未送出 GHG Protocol Scope 3 適用性判斷：請先至「單據判讀」階段完成 15 類判斷並送出；15 類全對且整本稽核通過後，這裡才會列出適用但未量化與尚待判斷的正確類別。'}
              在此之前，合計僅含目前已通過檢查的項目，不可視為完整組織總量。
            </div>
          </div>
        ) : (
        <div style={{ fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div>
            <strong>適用、本教材有設題但該類題目尚未全部通過（通過後才計入合計）：</strong>
            {applicableQuestionsNotAllPassed.length === 0
              ? '無，有設題的適用類別題目皆已全部通過並量化。'
              : applicableQuestionsNotAllPassed.map((cat) => `GHG Protocol 類別 ${cat.number}「${cat.nameZh}」`).join('、')}
          </div>
          <div>
            <strong>適用、但本教材未設題量化（合計未計入，與是否通過題目無關；正式報告須另行量化）：</strong>
            {applicableNoQuestions.length === 0
              ? '無。'
              : applicableNoQuestions.map((cat) => `GHG Protocol 類別 ${cat.number}「${cat.nameZh}」`).join('、')}
          </div>
          <div>
            <strong>尚待判斷（教材暫定）：</strong>
            {pendingCategories.length === 0
              ? '無。'
              : pendingCategories.map((cat) => `GHG Protocol 類別 ${cat.number}「${cat.nameZh}」`).join('、')}
            <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
              「尚待判斷」是本教材依目前模擬資料的暫定判斷；正式盤查報告須補齊活動是否存在之證據、完成判斷並揭露依據與未量化原因，不可直接沿用暫定結論。
            </div>
          </div>
          <div style={{ color: 'var(--text-muted)' }}>
            Scope 1+2（範疇一＋二）小計 {scope12.toFixed(3)} tCO₂e 與 Scope 3（範疇三）{s3.toFixed(3)} tCO₂e 分開列示；
            範疇三涵蓋範圍依教材量化項目而定，與其他組織或年度比較時須先確認涵蓋類別一致。
          </div>
        </div>
        )}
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
                <th>Scope（範疇）</th>
                <th>ISO 14064-1 類別（台灣盤查類別）</th>
                <th>GHG Protocol Scope 3 類別</th>
                <th>活動數據</th>
                <th>排放係數</th>
                <th>排放量 (tCO₂e)</th>
                <th>資料依據</th>
              </tr>
            </thead>
            <tbody>
              {passedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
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
                      <td>{entry.selectedTaiwanCategory ? `ISO 類別 ${entry.selectedTaiwanCategory}` : '—'}</td>
                      <td>{entry.selectedScope3Category ? `GHG Protocol 類別 ${entry.selectedScope3Category}` : '—'}</td>
                      <td>{s.commuteMode
                        ? `${entry.commuteHeadcountInput} 人 × 單程 ${entry.commuteOneWayKmInput} km × 2（來回） × ${entry.commuteDaysPerYearInput} 天 = ${entry.activityInput} 延人公里 (p-km)`
                        : `${entry.activityInput} ${formatUnitLabel(entry.activityUnitInput || fixedUnitForSource(s))}`}</td>
                      <td>{f ? <>{f.value} {formatFactorUnit(f.unit)}<div style={{ fontSize: 12, color: 'var(--text-muted)' }}>年份：{f.applicableYear}・版本：{f.version}・狀態：{f.status}</div></> : '—'}</td>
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
      {children}
      {/* 下一步：換場景或回首頁，不留死路 */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="btn" onClick={() => navigate({ page: 'home' })}>回首頁</button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => navigate({ page: 'scene', scene: sceneId === 'factory' ? 'school' : 'factory', tab: 'area' })}
        >
          下一場景：{sceneId === 'factory' ? '學校盤查（國立X大學）' : '工廠盤查（精密製造股份有限公司）'}
        </button>
      </div>
    </div>
  );
};
