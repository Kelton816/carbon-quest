import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  FileText,
} from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { FACTORY_ORG_INFO } from '../../data/scenarios/factoryScenario';
import { SCHOOL_ORG_INFO } from '../../data/scenarios/schoolScenario';
import { formatFactorUnit, formatUnitLabel, getUnitConversion } from '../../engine/unitConversion/unitConverter';
import { getSourceAuditStatus, isEntryPassed } from '../../engine/inventoryAudit/inventoryAuditor';
import { calculateSourceEmission, fixedUnitForSource } from '../../engine/calculations/sourceCalculator';
import { SceneId } from '../../types';

interface Props {
  sceneId: SceneId;
  onGoToResults: () => void;
}

export const InventoryView: React.FC<Props> = ({ sceneId, onGoToResults }) => {
  const {
    getSceneData,
    sceneStates,
    getEntry,
    runFullAudit,
    openSurvey,
    openSourceModal,
  } = useGame();

  const { zones, sources } = getSceneData(sceneId);
  const state = sceneStates[sceneId];
  const org = sceneId === 'factory' ? FACTORY_ORG_INFO : SCHOOL_ORG_INFO;
  const audit = state.inventoryAudit;
  // 不信任存檔 status/audit：顯示時逐項以 validator 重驗。
  const revalidatedPassed = new Map(
    sources.map((src) => {
      const entry = getEntry(sceneId, src.id);
      return [src.id, isEntryPassed(src, entry)] as const;
    })
  );
  const allRevalidatedPassed = sources.every((src) => revalidatedPassed.get(src.id));
  const auditStale = audit?.passed === true && !allRevalidatedPassed;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Org Header + Full Audit Action */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <h3 style={{ margin: '0 0 6px', fontSize: 20 }}>
              {org.name} — 組織溫室氣體盤查清冊
            </h3>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div><strong>盤查年度：</strong>{org.inventoryYear} ｜ <strong>組織邊界：</strong>{org.orgBoundary}</div>
              <div><strong>盤查邊界：</strong>{org.reportingBoundary}</div>
              <div>電力防重複計算：總表／主電表項目只計該生產線或該大樓的用電，分表項目是其他區域的用電，各項目範圍互不重疊、同一度電只計一次；實務上若總表已包含分表範圍，必須二擇一，不可把總表與分表重複加總。</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => runFullAudit(sceneId)}>
              <ClipboardCheck size={16} />
              執行整本清冊總檢查（七大面向）
            </button>
            <button type="button" className="btn" onClick={onGoToResults}>
              <FileSearch size={16} />
              查看成果與圖表
            </button>
          </div>
        </div>

        {/* Full Audit Result Summary（舊存檔的通過結論須經重驗，失效就要求重跑） */}
        {auditStale && (
          <div style={{ marginTop: 14, padding: 14, borderRadius: 10, border: '1px solid #fcd34d', background: 'var(--amber-light)', fontSize: 13 }}>
            先前整本清冊總檢查的「通過」結果已失效（答案已變更，或舊存檔狀態與現行判分不符），請重新執行整本清冊總檢查。
          </div>
        )}
        {audit && !auditStale && (
          <div
            style={{
              marginTop: 14,
              padding: 14,
              borderRadius: 10,
              border: `1px solid ${audit.passed ? '#86efac' : '#fcd34d'}`,
              background: audit.passed ? 'var(--green-light)' : 'var(--amber-light)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: audit.passed ? 'var(--green)' : 'var(--amber)', fontSize: 15 }}>
                {audit.passed ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
                {audit.passed
                  ? `整本清冊總檢查通過！（檢查時間：${audit.checkedAt}）`
                  : `整本清冊尚有遺漏或待修正項目（完成 ${audit.completedCount} / ${audit.totalExpectedApplicable} 項，檢查時間：${audit.checkedAt}）`}
              </div>
              <div style={{ display: 'flex', gap: 8, fontSize: 13 }}>
                <span className="badge badge-s1">Scope 1（範疇一）小計: {audit.scope1TCO2e.toFixed(3)} tCO₂e</span>
                <span className="badge badge-s2">Scope 2（範疇二）小計: {audit.scope2TCO2e.toFixed(3)} tCO₂e</span>
                <span className="badge badge-s3">Scope 3（範疇三）小計: {audit.scope3TCO2e.toFixed(3)} tCO₂e</span>
                <span className="badge badge-ok">本教材已量化項目合計: {audit.totalTCO2e.toFixed(3)} tCO₂e</span>
              </div>
            </div>

            {audit.issues.length > 0 && (
              <ul style={{ margin: '10px 0 0', paddingLeft: 20, fontSize: 13 }}>
                {audit.issues.map((iss, i) => (
                  <li key={i} style={{ marginBottom: 3 }}>
                    <strong>[{iss.dimension}]</strong> {iss.message}{iss.suggestion ? ` — ${iss.suggestion}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Inventory Complete Table */}
      <div className="card">
        <h4 style={{ margin: '0 0 12px', fontSize: 16 }}>
          排放源清冊明細與狀態稽核（共 {sources.length} 項預期排放源）
        </h4>
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="sr-only">排放源清冊明細與狀態稽核</caption>
            <thead>
              <tr>
                <th>編號 / 區域</th>
                <th>排放源與活動</th>
                <th>稽核狀態</th>
                <th>Scope（範疇）</th>
                <th>ISO 14064-1 類別（台灣盤查類別）</th>
                <th>GHG Protocol Scope 3 類別</th>
                <th>活動數據 / 換算</th>
                <th>排放係數</th>
                <th>計算公式</th>
                <th>排放量 (tCO₂e)</th>
                <th>操作 / 依據</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((src) => {
                const zone = zones.find((z) => z.id === src.zoneId);
                const entry = getEntry(sceneId, src.id);
                const status = getSourceAuditStatus(src, state);
                const passedNow = revalidatedPassed.get(src.id) === true;
                const factor = EF_BY_ID[entry.selectedFactorId];
                const calculation = calculateSourceEmission(src, entry);
                const conv = getUnitConversion(
                  src.rawActivityValue,
                  src.rawActivityUnit,
                  src.calcActivityUnit
                );
                const statusBadge =
                  status === '已完成且檢查通過'
                    ? 'badge-ok'
                    : status === '不適用且有合理說明'
                    ? 'badge-muted'
                    : status === '尚未調查'
                    ? 'badge-muted'
                    : 'badge-warn';

                return (
                  <tr key={src.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{src.code}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{zone?.shortName}</div>
                    </td>
                    <td>
                      <strong>{src.name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{passedNow ? `${src.sourceCategory}・` : ''}{src.energyOrFuelType}</div>
                    </td>
                    <td>
                      <span className={`badge ${statusBadge}`}>{status}</span>
                    </td>
                    <td>
                      {entry.selectedScope ? (
                        <span className={`badge ${entry.selectedScope === 'Scope 1' ? 'badge-s1' : entry.selectedScope === 'Scope 2' ? 'badge-s2' : 'badge-s3'}`}>
                          {entry.selectedScope}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>未填</span>
                      )}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {entry.selectedTaiwanCategory
                        ? `ISO 類別 ${entry.selectedTaiwanCategory}`
                        : <span style={{ color: 'var(--text-muted)' }}>未填</span>}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {entry.selectedScope3Category
                        ? `GHG Protocol 類別 ${entry.selectedScope3Category}`
                        : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {src.commuteMode && entry.commuteHeadcountInput ? (
                        <div>
                          <strong>{entry.commuteHeadcountInput} 人 × 單程 {entry.commuteOneWayKmInput} 公里 (km) × 2（來回） × {entry.commuteDaysPerYearInput} 天 = {entry.activityInput} 延人公里 (p-km)</strong>
                          {src.commuteMeta?.vehicleCount !== undefined && (
                            <div style={{ color: 'var(--text-muted)' }}>車輛數：{entry.commuteVehicleCountInput} 輛</div>
                          )}
                        </div>
                      ) : entry.activityInput ? (
                        <div>
                          <strong>{entry.activityInput} {formatUnitLabel(entry.activityUnitInput || fixedUnitForSource(src))}</strong>
                          {conv.needsConversion && (
                            <div style={{ color: 'var(--blue)' }}>原：{conv.rawValue.toLocaleString()} {formatUnitLabel(conv.rawUnit)}</div>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {entry.selectedFactorId && EF_BY_ID[entry.selectedFactorId] ? (
                        <div>
                          {EF_BY_ID[entry.selectedFactorId].value} {formatFactorUnit(EF_BY_ID[entry.selectedFactorId].unit)}
                          <div style={{ color: 'var(--text-muted)' }}>年份：{EF_BY_ID[entry.selectedFactorId].applicableYear}・版本：{EF_BY_ID[entry.selectedFactorId].version}・狀態：{EF_BY_ID[entry.selectedFactorId].status}</div>
                          <button type="button" className="btn btn-sm" onClick={() => openSourceModal(EF_BY_ID[entry.selectedFactorId].id)}><FileText size={12} />資料來源</button>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>未選</span>
                      )}
                    </td>
                    <td className="formula-text" style={{ fontSize: 12, minWidth: 180 }}>
                      {calculation?.supported ? calculation.formula.map((line, i) => <div key={i}>{line}</div>) : '—'}
                      {calculation && !calculation.supported && <span className="calculation-error">{calculation.error}</span>}
                    </td>
                    <td style={{ fontWeight: 700 }}>
                      {passedNow && calculation?.supported ? calculation.tCO2e.toFixed(3) : '—'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm" onClick={() => openSurvey(src.id)}>
                          {passedNow ? '修正' : '調查'}
                        </button>
                        {factor && (
                          <button type="button" className="btn btn-sm" aria-label={`查看「${src.name}」排放係數資料來源`} title="排放係數資料來源" onClick={() => openSourceModal(factor.id)}>
                            <FileText size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
