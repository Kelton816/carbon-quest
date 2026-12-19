import React, { useState } from 'react';
import { AlertTriangle, BookOpen, Building2, Compass, RotateCcw } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { SceneId } from '../../types';

export const SettingsPage: React.FC = () => {
  const { route, navigate, guideMode, toggleGuideMode, resetScene, sceneStates, getSceneData } = useGame();
  const [scene, setScene] = useState<SceneId>(route.page === 'settings' ? route.scene ?? 'factory' : 'factory');
  const [chapter, setChapter] = useState<1 | 2 | 3>(1);
  const [confirmReset, setConfirmReset] = useState(false);
  const done = Object.values(sceneStates[scene].entries).filter((entry) => entry.status === 'passed').length;
  const total = getSceneData(scene).sources.length;

  const openChapter = (value: string) => {
    const next = Number(value) as 1 | 2 | 3;
    setChapter(next);
    navigate({ page: 'theory', chapter: next });
  };

  const openScene = (value: string) => {
    const next = value as SceneId;
    setScene(next);
    navigate({ page: 'scene', scene: next, tab: 'map' });
  };

  return (
    <section className="settings-screen">
      <div className="settings-heading"><span className="settings-kicker">PREFERENCES</span><h2>遊戲設定</h2><p>調整教學方式或選擇要進入的內容。</p></div>
      <div className="settings-list">
        <label className="settings-row">
          <span className="settings-icon"><BookOpen size={19} /></span>
          <span className="settings-label"><strong>章節選擇</strong><small>前往理論教學章節</small></span>
          <select value={chapter} onChange={(event) => openChapter(event.target.value)} aria-label="選擇理論章節">
            <option value={1}>第一章・氣候與溫室氣體</option><option value={2}>第二章・Scope 1、2、3</option><option value={3}>第三章・邊界與排放源</option>
          </select>
        </label>
        <label className="settings-row">
          <span className="settings-icon"><Building2 size={19} /></span>
          <span className="settings-label"><strong>場景選擇</strong><small>進入對應的盤查環境</small></span>
          <select value={scene} onChange={(event) => openScene(event.target.value)} aria-label="選擇盤查場景">
            <option value="factory">工廠・翠綠精密製造</option><option value="school">學校・明德示範大學</option>
          </select>
        </label>
        <div className="settings-row">
          <span className="settings-icon"><Compass size={19} /></span>
          <span className="settings-label"><strong>教學引導</strong><small>{guideMode ? '顯示步驟、觀察提示與錯誤解釋' : '關閉主動提示，正常調查功能仍可使用'}</small></span>
          <button type="button" className={`switch-control ${guideMode ? 'enabled' : ''}`} role="switch" aria-checked={guideMode} onClick={toggleGuideMode}><span /></button>
        </div>
        <div className="settings-row reset-row">
          <span className="settings-icon"><RotateCcw size={19} /></span>
          <span className="settings-label"><strong>重置目前選擇的場景</strong><small>{scene === 'factory' ? '一般工廠' : '學校校園'}・已完成 {done}/{total} 項</small></span>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}><RotateCcw size={15} />重置場景</button>
        </div>
      </div>
      {confirmReset && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <div className="modal-card reset-confirm-card">
          <div className="reset-confirm-title"><AlertTriangle size={22} /><h3 id="reset-title">確認重置場景？</h3></div>
          <p>將清除「{scene === 'factory' ? '一般工廠' : '學校校園'}」的調查資料與清冊檢查狀態。另一個場景和理論教學不會受到影響。</p>
          <div className="reset-confirm-actions"><button type="button" className="btn" onClick={() => setConfirmReset(false)}>取消</button><button type="button" className="btn btn-danger" onClick={() => { resetScene(scene); setConfirmReset(false); }}>確認重置</button></div>
        </div>
      </div>}
    </section>
  );
};
