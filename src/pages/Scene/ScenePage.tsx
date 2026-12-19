import React, { useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Info,
  Map as MapIcon,
  Users,
} from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { FACTORY_ORG_INFO } from '../../data/scenarios/factoryScenario';
import { SCHOOL_ORG_INFO } from '../../data/scenarios/schoolScenario';
import { IsometricSceneMap } from '../../components/map/IsometricSceneMap';
import { SurveyDrawer } from '../../components/survey/SurveyDrawer';
import { CommuteView } from '../../components/survey/CommuteView';
import { Scope3View } from '../../components/survey/Scope3View';
import { InventoryView } from '../../components/inventory/InventoryView';
import { ResultsView } from '../Results/ResultsView';
import { SceneId } from '../../types';

interface Props {
  sceneId: SceneId;
}

export const ScenePage: React.FC<Props> = ({ sceneId }) => {
  const {
    route,
    navigate,
    getSceneData,
    sceneStates,
    runZoneAudit,
    openSurvey,
    guideMode,
  } = useGame();

  const { zones, sources } = getSceneData(sceneId);
  const org = sceneId === 'factory' ? FACTORY_ORG_INFO : SCHOOL_ORG_INFO;
  const activeTab = route.page === 'scene' && route.tab ? route.tab : 'map';

  const [selectedZoneId, setSelectedZoneId] = useState<string>(zones[0].id);
  const selectedZone = zones.find((z) => z.id === selectedZoneId) ?? zones[0];
  const zoneSources = sources.filter((s) => s.zoneId === selectedZone.id);
  const zoneAudit = sceneStates[sceneId].zoneAudits[selectedZone.id];

  const totalDone = Object.values(sceneStates[sceneId].entries).filter((e) => e.status === 'passed').length;

  const setTab = (tab: 'map' | 'scope3' | 'commute' | 'inventory' | 'results') => {
    navigate({ page: 'scene', scene: sceneId, tab });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Org Banner */}
      <div className="card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 20 }}>{org.name}</h2>
            <span className="badge badge-muted">{org.inventoryYear}</span>
            <span className="badge badge-ok">已完成 {totalDone} / {sources.length} 項</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 3 }}>
            {org.tariffNote}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className={`btn btn-sm ${activeTab === 'map' ? 'btn-primary' : ''}`} onClick={() => setTab('map')}>
            <MapIcon size={14} /> 3D 盤查地圖
          </button>
          <button type="button" className={`btn btn-sm ${activeTab === 'scope3' ? 'btn-primary' : ''}`} onClick={() => setTab('scope3')}>
            <FileText size={14} /> Scope 3 單據
          </button>
          <button type="button" className={`btn btn-sm ${activeTab === 'commute' ? 'btn-primary' : ''}`} onClick={() => setTab('commute')}>
            <Users size={14} /> 通勤調查
          </button>
          <button type="button" className={`btn btn-sm ${activeTab === 'inventory' ? 'btn-primary' : ''}`} onClick={() => setTab('inventory')}>
            <ClipboardCheck size={14} /> 完整清冊檢查
          </button>
          <button type="button" className={`btn btn-sm ${activeTab === 'results' ? 'btn-primary' : ''}`} onClick={() => setTab('results')}>
            <BarChart3 size={14} /> 成果與圖表
          </button>
        </div>
      </div>

      {/* === TAB: 3D MAP === */}
      {activeTab === 'map' && (
        <div className="scene-workspace">
          {/* Left Zone Selector */}
          <aside className="zone-list">
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)', padding: '0 4px' }}>
              盤查區域（共 {zones.length} 區）
            </div>
            {zones.map((z) => {
              const zs = sources.filter((s) => s.zoneId === z.id);
              const done = zs.filter((s) => sceneStates[sceneId].entries[s.id]?.status === 'passed').length;
              const isSel = selectedZone.id === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  className={`zone-item ${isSel ? 'active' : ''}`}
                  onClick={() => setSelectedZoneId(z.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: 13.5 }}>{z.name}</span>
                    <span className={`badge ${done === zs.length && zs.length > 0 ? 'badge-ok' : 'badge-muted'}`} style={{ fontSize: 11 }}>
                      {done}/{zs.length}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {z.isCommuteZone ? '點擊前往六種交通方式頁' : `${zs.length} 項排放活動`}
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Right 3D Canvas + Selected Zone Details */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <IsometricSceneMap
              sceneId={sceneId}
              zones={zones}
              sources={sources}
              selectedZoneId={selectedZone.id}
              onSelectZone={setSelectedZoneId}
              onOpenCommute={() => setTab('commute')}
            />

            {/* Selected Zone Panel */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: '0 0 4px', fontSize: 18 }}>{selectedZone.name}</h3>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{selectedZone.description}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {selectedZone.isCommuteZone && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setTab('commute')}>
                      前往通勤六種交通方式頁面
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => runZoneAudit(sceneId, selectedZone.id)}
                  >
                    <ClipboardCheck size={14} /> 檢查本區域
                  </button>
                </div>
              </div>

              {guideMode && (
                <div className="guide-banner" style={{ marginBottom: 12, fontSize: 12.5 }}>
                  <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div><strong>本區提示：</strong>{selectedZone.teachingTip}</div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                {zoneSources.map((src) => {
                  const entry = sceneStates[sceneId].entries[src.id];
                  return (
                    <div
                      key={src.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: 12,
                        background: entry?.status === 'passed' ? '#f4fcf6' : 'var(--surface-alt)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                        <strong style={{ fontSize: 13.5 }}>{src.name}</strong>
                        {entry?.status === 'passed' ? (
                          <span className="badge badge-ok"><CheckCircle2 size={11} /> 已通過</span>
                        ) : entry?.status === 'error' ? (
                          <span className="badge badge-err">待修正</span>
                        ) : entry?.status === 'draft' ? (
                          <span className="badge badge-warn">草稿</span>
                        ) : (
                          <span className="badge badge-muted">未調查</span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {src.sourceCategory}・{src.energyOrFuelType}
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        style={{ marginTop: 'auto' }}
                        onClick={() => openSurvey(src.id)}
                      >
                        {entry?.status === 'passed' ? '檢視／修改調查表' : '開啟調查表'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {zoneAudit && (
                <div
                  style={{
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 8,
                    background: zoneAudit.passed ? 'var(--green-light)' : 'var(--amber-light)',
                    border: `1px solid ${zoneAudit.passed ? '#86efac' : '#fcd34d'}`,
                    fontSize: 13,
                  }}
                >
                  <strong>
                    區域檢查結果：{zoneAudit.passed ? '全部通過！已納入組織清冊。' : `尚未完全通過（${zoneAudit.completedCount} / ${zoneAudit.totalExpected}）`}
                  </strong>
                  {zoneAudit.issues.length > 0 && (
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      {zoneAudit.issues.map((iss, idx) => (
                        <li key={idx}>[{iss.dimension}] {iss.message}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'scope3' && <Scope3View sceneId={sceneId} />}
      {activeTab === 'commute' && <CommuteView sceneId={sceneId} />}
      {activeTab === 'inventory' && (
        <InventoryView sceneId={sceneId} onGoToResults={() => setTab('results')} />
      )}
      {activeTab === 'results' && <ResultsView sceneId={sceneId} />}

      {/* Right Slide-over Survey Drawer */}
      <SurveyDrawer sceneId={sceneId} />
    </div>
  );
};
