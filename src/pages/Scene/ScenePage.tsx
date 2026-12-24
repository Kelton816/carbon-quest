import React, { useEffect, useMemo } from 'react';
import { BarChart3, BookOpenCheck, Check, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Info, MapPinned, Users } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { FACTORY_ORG_INFO, FACTORY_ZONES } from '../../data/scenarios/factoryScenario';
import { SCHOOL_ORG_INFO, SCHOOL_ZONES } from '../../data/scenarios/schoolScenario';
import { SCOPE3_CATEGORIES } from '../../data/theory/theoryData';
import { ZoneIllustration } from '../../components/map/ZoneIllustration';
import { SurveyDrawer } from '../../components/survey/SurveyDrawer';
import { AiTutorPanel } from '../../components/survey/AiTutorPanel';
import { CommuteView } from '../../components/survey/CommuteView';
import { Scope3View } from '../../components/survey/Scope3View';
import { InventoryView } from '../../components/inventory/InventoryView';
import { ResultsView } from '../Results/ResultsView';
import { SectionTest } from '../../components/survey/SectionTest';
import { PageRoute, SceneId } from '../../types';
import { isEntryPassed } from '../../engine/inventoryAudit/inventoryAuditor';
import { formatUnitLabel } from '../../engine/unitConversion/unitConverter';

interface Props { sceneId: SceneId; }
type SceneStage = 'area' | 'scope3' | 'commute' | 'inventory' | 'results';
const STAGES = [
  { id: 'area', title: '區域盤查', icon: MapPinned },
  { id: 'scope3', title: '單據判讀', icon: FileText },
  { id: 'commute', title: '通勤調查', icon: Users },
  { id: 'inventory', title: '完整性檢查', icon: ClipboardCheck },
  { id: 'results', title: '成果與圖表', icon: BarChart3 },
] as const;

export const ScenePage: React.FC<Props> = ({ sceneId }) => {
  const { route, navigate, getSceneData, sceneStates, runZoneAudit, runFullAudit, guideMode, scope3Submissions } = useGame();
  const { zones, sources } = getSceneData(sceneId);
  const org = sceneId === 'factory' ? FACTORY_ORG_INFO : SCHOOL_ORG_INFO;
  const regionalZones = (sceneId === 'factory' ? FACTORY_ZONES : SCHOOL_ZONES).filter((z) => !z.isCommuteZone);
  const zoneId = route.page === 'scene' && route.scene === sceneId ? route.zoneId : undefined;
  const selectedZone = regionalZones.find((z) => z.id === zoneId) ?? regionalZones[0];
  const activeTab = route.page === 'scene' && route.scene === sceneId ? route.tab ?? 'area' : 'area';
  const state = sceneStates[sceneId];
  const docSources = sources.filter((source) => Boolean(source.documentRef));
  const commuteSources = sources.filter((source) => Boolean(source.commuteMode));
  const areaSources = sources.filter((source) => source.zoneId === selectedZone.id && !source.documentRef && !source.commuteMode);
  const [selectedSourceId, setSelectedSourceId] = React.useState<string | null>(null);
  const selectedSource = selectedSourceId === '' ? null : areaSources.find((source) => source.id === selectedSourceId)
    ?? areaSources.find((source) => !isEntryPassed(source, state.entries[source.id]))
    ?? areaSources[0]
    ?? null;
  // 釘住目前題目：通過後停留在該題看回饋/解題步驟，不自動跳下一題；
  // 學生按「下一題」才前進。只在尚未選題或換區後自動選第一個未通過。
  // 注意：不可再用另一個 effect 在換區時把 selectedSourceId 清成 null——
  // 兩個 effect 先後執行後選題永遠停在 null，selectedSource 改走
  // 「第一個未通過」fallback，通過當下就自動跳題（幽靈跳題 bug）。
  const pinnedZoneRef = React.useRef<string>('');
  React.useEffect(() => {
    const zoneKey = `${sceneId}:${selectedZone.id}`;
    const zoneChanged = pinnedZoneRef.current !== zoneKey;
    pinnedZoneRef.current = zoneKey;
    if (areaSources.length === 0) return;
    // 同區內學生主動關閉表單（''）就保持關閉；換區/換場景才重新選題。
    if (selectedSourceId === '' && !zoneChanged) return;
    if (!zoneChanged && selectedSourceId && areaSources.some((source) => source.id === selectedSourceId)) return;
    if (zoneChanged && selectedSourceId && selectedSourceId !== '' &&
        areaSources.some((source) => source.id === selectedSourceId)) return;
    const firstOpen = areaSources.find((source) => !isEntryPassed(source, state.entries[source.id])) ?? areaSources[0];
    setSelectedSourceId(firstOpen.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedZone.id, sceneId, selectedSourceId]);
  const nextAreaSource = selectedSource
    ? areaSources.slice(areaSources.indexOf(selectedSource) + 1).find((source) => !isEntryPassed(source, state.entries[source.id]))
      ?? areaSources.find((source) => source.id !== selectedSource.id && !isEntryPassed(source, state.entries[source.id]))
      ?? null
    : null;
  const referenceSource = selectedSource ?? areaSources.find((source) => source.id === selectedSourceId) ?? areaSources[0] ?? null;

  const areaStatus = useMemo(() => regionalZones.map((zone) => {
    const items = sources.filter((source) => source.zoneId === zone.id && !source.documentRef && !source.commuteMode);
    const audit = state.zoneAudits[zone.id];
    const touched = items.some((source) => state.entries[source.id] && state.entries[source.id].status !== 'pending');
    const completedItems = items.filter((source) => isEntryPassed(source, state.entries[source.id])).length;
    const done = items.length > 0 && audit?.passed === true && completedItems === items.length;
    return { zone, items, audit, done, touched, completedItems, empty: items.length === 0, progress: items.length ? Math.round(completedItems / items.length * 100) : 0 };
  }), [regionalZones, sources, state]);

  useEffect(() => {
    if (!selectedZone || route.page !== 'scene' || route.scene !== sceneId) return;
    // 補齊 zoneId 是修正目前頁，用 replace 才不會讓瀏覽器上一頁卡在同頁。
    if (route.zoneId !== selectedZone.id) navigate({ page: 'scene', scene: sceneId, tab: activeTab, zoneId: selectedZone.id }, { replace: true });
  }, [activeTab, navigate, route, sceneId, selectedZone]);

  // 手機步驟列橫向捲動時，active 階段/區域自動捲入畫面，不必自己找。
  const workflowRef = React.useRef<HTMLElement>(null);
  const areaStripRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    for (const container of [workflowRef.current, areaStripRef.current]) {
      if (!container || container.scrollWidth <= container.clientWidth) continue;
      container.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }, [activeTab, selectedZone.id]);

  const setStage = (tab: SceneStage) => {
    navigate({ page: 'scene', scene: sceneId, tab, zoneId: selectedZone.id });
  };
  const selectZone = (nextId: string) => navigate({ page: 'scene', scene: sceneId, tab: 'area', zoneId: nextId });

  const currentAreaIndex = Math.max(0, regionalZones.findIndex((zone) => zone.id === selectedZone.id));
  const doneAreas = areaStatus.filter((item) => item.done).length;
  // Scope 3 完成勾勾送出後才顯示：未送出／改了未重新送出時，即使判斷全對
  // 也不即時亮完成，避免逐格改到勾勾出現為止試答案。
  const scope3Submission = scope3Submissions[sceneId];
  // 階段完成定義：單據全通過＋15 類判斷已送出（不要求全對）即算完成本階段；
  // 送出分數另外標示（見單據階段標籤），全對與否由整本稽核把關。
  const docsComplete = scope3Submission.submitted && !scope3Submission.needsResubmit &&
    docSources.every((source) => isEntryPassed(source, state.entries[source.id]));
  const commuteComplete = commuteSources.length > 0 && commuteSources.every((source) => isEntryPassed(source, state.entries[source.id]));
  const phaseDone: Record<string, boolean> = {
    area: doneAreas === areaStatus.filter((item) => !item.empty).length && doneAreas > 0,
    scope3: docsComplete,
    commute: commuteComplete,
    inventory: state.inventoryAudit?.passed === true && sources.every((source) => isEntryPassed(source, state.entries[source.id])),
    results: state.inventoryAudit?.passed === true && sources.every((source) => isEntryPassed(source, state.entries[source.id])),
  };
  const phaseTouched: Record<string, boolean> = {
    area: areaStatus.some((item) => item.touched),
    scope3: docSources.some((source) => state.entries[source.id]?.status !== undefined) || Object.keys(state.selectedScope3Assessments).length > 0,
    commute: commuteSources.some((source) => state.entries[source.id]?.status !== undefined),
    inventory: Boolean(state.inventoryAudit),
    results: Boolean(state.inventoryAudit?.passed),
  };
  // 段後測試 gating：本場景全部項目通過＋Scope 3 適用性已送出
  // （改了未重新送出不算）才解鎖，未完成盤查不能先測。
  const passedSourceCount = sources.filter((source) => isEntryPassed(source, state.entries[source.id])).length;
  const scope3Submitted = scope3Submission.submitted && !scope3Submission.needsResubmit;
  const sectionTestLocked = !(passedSourceCount === sources.length && scope3Submitted);
  const sectionTestLockReason = `完成本場景全部 ${sources.length} 項盤查（目前通過 ${passedSourceCount} / ${sources.length} 項）並送出 Scope 3 適用性判斷（目前${scope3Submitted ? '已送出' : '尚未送出，或改了判斷未重新送出'}）後，才能作答段後測試；未完成盤查不能先測。`;
  const completedSteps = doneAreas + (docsComplete ? 1 : 0) + (commuteComplete ? 1 : 0) + (state.inventoryAudit?.passed ? 1 : 0);
  const totalSteps = areaStatus.filter((item) => !item.empty).length + 3;

  return (
    <div className="fieldwork-shell">
      <header className="fieldwork-header">
        <div><span className="settings-kicker">{sceneId === 'factory' ? 'FACTORY FIELDWORK' : 'CAMPUS FIELDWORK'}</span><h2>{org.name}</h2><p>{org.inventoryYear}・教學模擬資料</p></div>
        <div className="fieldwork-progress"><strong>{completedSteps} / {totalSteps}</strong><span>盤查步驟完成</span><div className="progress-track"><i style={{ width: `${Math.round(completedSteps / totalSteps * 100)}%` }} /></div></div>
      </header>

      <nav className="workflow-steps" aria-label="盤查流程" ref={workflowRef}>
        {STAGES.map((stage, index) => {
          const Icon = stage.icon;
          const active = activeTab === stage.id;
          const done = phaseDone[stage.id];
          const touched = phaseTouched[stage.id];
          const routeTab = stage.id as SceneStage;
          return <React.Fragment key={stage.id}>
            <button type="button" className={`workflow-step ${active ? 'active' : ''} ${done ? 'done' : touched ? 'in-progress' : ''}`} onClick={() => setStage(routeTab)} aria-current={active ? 'step' : undefined} aria-label={`${stage.title}${done ? '（已完成）' : touched ? '（進行中）' : ''}`}>
              <span className="workflow-step-icon">{done ? <Check size={15} /> : <Icon size={15} />}</span><span>{stage.title}</span>
            </button>
            {index < STAGES.length - 1 && <span className={`workflow-connector ${done ? 'done' : ''}`} />}
          </React.Fragment>;
        })}
      </nav>

      {activeTab === 'area' && <section className="workflow-panel">
        <div className="area-progress-summary" aria-label={`已完成 ${doneAreas} / ${areaStatus.filter((item) => !item.empty).length} 個區域`}>
          <div><strong>已完成 {doneAreas} / {areaStatus.filter((item) => !item.empty).length} 個區域</strong><span>{areaStatus.filter((item) => !item.done && item.touched).length} 個進行中・{areaStatus.filter((item) => !item.done && !item.touched).length} 個未開始</span></div>
          <div className="area-progress-line" role="progressbar" aria-valuemin={0} aria-valuemax={areaStatus.filter((item) => !item.empty).length} aria-valuenow={doneAreas} aria-valuetext={`已完成 ${doneAreas} / ${areaStatus.filter((item) => !item.empty).length} 個區域`}><i style={{ width: `${areaStatus.filter((item) => !item.empty).length ? Math.round(doneAreas / areaStatus.filter((item) => !item.empty).length * 100) : 0}%` }} /></div>
        </div>
        <div className="area-step-strip" aria-label="區域調查步驟" ref={areaStripRef}>
          {areaStatus.map(({ zone, done, touched, progress, empty }, index) => <button type="button" key={zone.id} onClick={() => selectZone(zone.id)} aria-current={zone.id === selectedZone.id ? 'step' : undefined} className={`area-step ${zone.id === selectedZone.id ? 'active' : ''} ${done ? 'done' : touched ? 'in-progress' : ''}`}>
            <strong>{zone.shortName}</strong><small>{done ? '已完成' : empty ? '至單據階段' : touched ? '進行中' : '未開始'}</small><span className="area-step-track"><i style={{ width: `${progress}%` }} /></span>
          </button>)}
        </div>
        <div className="area-heading"><div><span className="settings-kicker">區域 {currentAreaIndex + 1} / {regionalZones.length}（其中 {areaStatus.filter((item) => !item.empty).length} 區有實體調查項目，完成進度以此為分母）</span><h3>{selectedZone.name}</h3><p>{selectedZone.description}</p></div><div className="area-heading-actions">
          <button type="button" className="btn" disabled={currentAreaIndex === 0} onClick={() => selectZone(regionalZones[currentAreaIndex - 1].id)}><ChevronLeft size={16} />上一區</button>
          <button type="button" className="btn" disabled={currentAreaIndex === regionalZones.length - 1} onClick={() => selectZone(regionalZones[currentAreaIndex + 1].id)}>下一區<ChevronRight size={16} /></button>
        </div></div>
        <div className="area-workspace">
          <aside className="area-reference-column">
            <ZoneIllustration sceneId={sceneId} zone={selectedZone} />
            <section className="area-reference-card">
              <h4>已知調查資料</h4>
              {referenceSource ? <>
                <dl><div><dt>調查項目</dt><dd>{referenceSource.equipmentName || referenceSource.name}</dd></div><div><dt>用途</dt><dd>{referenceSource.purpose}</dd></div><div><dt>能源／燃料／物質</dt><dd>{referenceSource.energyOrFuelType}</dd></div><div><dt>數量</dt><dd>{referenceSource.quantity.toLocaleString()} {formatUnitLabel(referenceSource.quantityUnit)}</dd></div><div><dt>原始活動數據</dt><dd>{referenceSource.rawActivityValue.toLocaleString()} {formatUnitLabel(referenceSource.rawActivityUnit)}</dd></div></dl>
                <p>{referenceSource.knownDataSummary}</p><small>資料來源：{referenceSource.dataSourceNote}</small>
              </> : <p>本區沒有需要在此階段調查的設備項目；相關單據請至單據判讀階段處理。</p>}
            </section>
            <section className="area-reference-card area-context-card">
              <h4>{sceneId === 'factory' ? '工廠背景資料' : '校園背景資料'}</h4>
              <p>{org.subtitle}</p><p><strong>組織邊界：</strong>{org.orgBoundary}</p>
              <details><summary>能源契約與盤查邊界</summary><p>{org.tariffNote}</p><p>{org.reportingBoundary}</p></details>
              {guideMode && <div className="area-observation-note"><Info size={15} /><span>{selectedZone.teachingTip}</span></div>}
            </section>
            {selectedSource && <AiTutorPanel sceneId={sceneId} source={selectedSource} />}
          </aside>
          <section className="area-task-column" aria-label="本區調查操作">
            {areaSources.length === 0 ? <div className="area-empty-state"><strong>本區沒有實體調查項目</strong><span>請於單據判讀階段處理本區相關憑證。</span></div> : <>
              <div className="area-source-picker-heading"><h4>本區調查項目</h4><span>{areaStatus[currentAreaIndex].completedItems} / {areaSources.length} 項完成</span></div>
              <div className="area-source-picker">
                {areaSources.map((source) => {
            const entry = state.entries[source.id];
            const auditIssues = areaStatus[currentAreaIndex].audit?.issues.filter((issue) => issue.sourceId === source.id) ?? [];
            const status = auditIssues.length ? '待修正' : isEntryPassed(source, entry) ? '已完成' : entry?.status === 'error' && (entry.feedback?.issues.length ?? 0) > 0 ? '待修正' : entry?.status === 'draft' || entry?.status === 'error' ? '進行中' : '未開始';
            const selected = selectedSource?.id === source.id;
            return <button type="button" key={source.id} className={`area-source-option ${selected ? 'selected' : ''} ${auditIssues.length || entry?.status === 'error' ? 'has-error' : ''}`} aria-pressed={selected} onClick={() => setSelectedSourceId(source.id)}>
              <span className={`source-status-dot ${auditIssues.length ? 'error' : entry?.status ?? 'pending'}`} /><span className="area-option-copy"><strong>{source.equipmentName || source.name}</strong><small>{source.energyOrFuelType}</small></span><em>{status}</em>
            </button>;
          })}
              </div>
              {selectedSource && <>
                {areaStatus[currentAreaIndex].audit?.issues.filter((issue) => issue.sourceId === selectedSource.id).map((issue, index) => <div className="area-audit-errors" role="alert" key={`${issue.dimension}-${index}`}><strong>{issue.field ? `${issue.field}：` : ''}{issue.message}</strong><span>原因：{issue.reason}</span>{issue.suggestion && <span>建議：{issue.suggestion}</span>}</div>)}
                <SurveyDrawer sceneId={sceneId} presentation="inline" inlineSourceId={selectedSource.id} onInlineClose={() => setSelectedSourceId('')} showKnownData={false} />
                {isEntryPassed(selectedSource, state.entries[selectedSource.id]) && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 12 }}>
                    {nextAreaSource ? (
                      <button type="button" className="btn btn-primary" onClick={() => setSelectedSourceId(nextAreaSource.id)}>
                        下一題：{nextAreaSource.equipmentName || nextAreaSource.name}<ChevronRight size={16} />
                      </button>
                    ) : (
                      <span style={{ fontSize: 13, color: 'var(--green)', fontWeight: 700 }}>本區項目已全部通過，請按下方「檢查本區」。</span>
                    )}
                  </div>
                )}
              </>}
            </>}
            <div className={`area-review-row ${areaStatus[currentAreaIndex].audit?.passed ? 'passed' : ''}`}><span>{areaStatus[currentAreaIndex].empty ? '本區沒有實體調查項目，不需要檢查本區；相關單據請至「單據判讀」階段處理。' : areaStatus[currentAreaIndex].audit?.passed ? `本區已完成並通過檢查（${areaStatus[currentAreaIndex].audit.completedCount} / ${areaStatus[currentAreaIndex].audit.totalExpected} 項）。` : areaStatus[currentAreaIndex].audit ? `檢查發現 ${areaStatus[currentAreaIndex].audit.issues.length} 項待修正。` : '完成本區調查後，執行檢查以查看缺漏與錯誤。'}</span>{!areaStatus[currentAreaIndex].empty && <button type="button" className="btn btn-primary" onClick={() => runZoneAudit(sceneId, selectedZone.id)}><ClipboardCheck size={15} />檢查本區</button>}</div>
          </section>
        </div>
      </section>}

      {activeTab === 'scope3' && <div className="workflow-panel"><div className="phase-intro"><h3>第二階段・單據判讀</h3><p>先逐張閱讀單據、判斷每項活動與組織的關係，不要先假設它屬於哪一類；完成單據調查後，再逐項記錄完整 15 類適用性判斷。</p><span className="badge badge-muted">單據 {docSources.filter((source) => isEntryPassed(source, state.entries[source.id])).length}/{docSources.length} ・ 類別判斷 {SCOPE3_CATEGORIES.filter((c) => state.selectedScope3Assessments[c.number]).length}/15{scope3Submission.needsResubmit ? ' ・ 已修改判斷，請重新送出（舊分數不計）' : scope3Submission.submitted && scope3Submission.lastScore !== null ? ` ・ 已送出分數 ${scope3Submission.lastScore}/15` : ''}</span></div><Scope3View sceneId={sceneId} /></div>}
      {activeTab === 'commute' && <div className="workflow-panel"><div className="phase-intro"><h3>第三階段・通勤調查</h3><p>依模擬問卷記錄人數、單程距離和年度通勤天數，系統計算延人公里並即時計算排放。</p><span className="badge badge-muted">已完成 {commuteSources.filter((source) => isEntryPassed(source, state.entries[source.id])).length}/{commuteSources.length} 項</span></div><CommuteView sceneId={sceneId} /></div>}
      {activeTab === 'inventory' && <div className="workflow-panel"><div className="phase-intro"><h3>第四階段・完整性檢查</h3><p>檢查區域調查、15 類適用性評估和通勤紀錄，找出未辨識或未通過的項目。</p><button type="button" className="btn btn-primary" onClick={() => runFullAudit(sceneId)}><ClipboardCheck size={15} />執行整本清冊檢查</button></div><InventoryView sceneId={sceneId} onGoToResults={() => setStage('results')} /></div>}
      {activeTab === 'results' && <div className="workflow-panel"><div className="phase-intro"><h3>第五階段・成果與圖表</h3><p>成果僅以系統計算並通過檢查的紀錄彙總。</p></div><ResultsView sceneId={sceneId}><SectionTest key={sceneId} section={sceneId} locked={sectionTestLocked} lockReason={sectionTestLockReason} /></ResultsView></div>}

      {/* 階段／區域完成後給明確的下一步，不必自己找上方流程列 */}
      {activeTab === 'area' && (areaStatus[currentAreaIndex].done || areaStatus[currentAreaIndex].empty) && (() => {
        // 空區（如廢棄物區，項目在單據階段）或已完成區的下一步：
        // 全部區域完成才進單據判讀；否則指向下一個未完成區域
        // （含繞回前面未完成的區），不留死路。
        const unfinished = areaStatus.filter((item) => !item.empty && !item.done);
        const nextUnfinished = unfinished.find((item) => regionalZones.indexOf(item.zone) > currentAreaIndex) ?? unfinished[0];
        return (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
            {areaStatus[currentAreaIndex].empty && (
              <button type="button" className="btn" onClick={() => setStage('scope3')}>
                本區相關單據：前往單據判讀<ChevronRight size={16} />
              </button>
            )}
            {phaseDone.area ? (
              <button type="button" className="btn btn-primary" onClick={() => setStage('scope3')}>
                下一階段：單據判讀<ChevronRight size={16} />
              </button>
            ) : nextUnfinished ? (
              <button type="button" className="btn btn-primary" onClick={() => selectZone(nextUnfinished.zone.id)}>
                下一步：前往未完成區域「{nextUnfinished.zone.shortName}」<ChevronRight size={16} />
              </button>
            ) : null}
          </div>
        );
      })()}
      {activeTab !== 'area' && activeTab !== 'results' && phaseDone[activeTab] && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setStage(STAGES[STAGES.findIndex((stage) => stage.id === activeTab) + 1].id as SceneStage)}
          >
            下一階段：{STAGES[STAGES.findIndex((stage) => stage.id === activeTab) + 1].title}<ChevronRight size={16} />
          </button>
        </div>
      )}
      {activeTab !== 'area' && <SurveyDrawer sceneId={sceneId} />}
    </div>
  );
};
