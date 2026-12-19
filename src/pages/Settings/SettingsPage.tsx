import React, { useState } from 'react';
import { AlertTriangle, Compass, RotateCcw } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { SceneId } from '../../types';

export const SettingsPage: React.FC = () => {
  const { route, guideMode, toggleGuideMode, resetScene, sceneStates, getSceneData } = useGame();
  const scene: SceneId = route.page === 'settings' ? route.scene ?? 'factory' : 'factory';
  const [confirmReset, setConfirmReset] = useState(false);
  const done = Object.values(sceneStates[scene].entries).filter((entry) => entry.status === 'passed').length;
  const total = getSceneData(scene).sources.length;

  return (
    <section className="settings-screen">
      <div className="settings-heading"><span className="settings-kicker">PREFERENCES</span><h2>遊戲設定</h2><p>調整教學引導，或重置目前盤查場景。</p></div>
      <div className="settings-list">
        <div className="settings-row">
          <span className="settings-icon"><Compass size={19} /></span>
          <span className="settings-label"><strong>教學引導</strong><small>{guideMode ? '依照目前問題顯示步驟、觀察重點與原理說明' : '已關閉主動引導；調查表和錯誤狀態仍會正常運作'}</small></span>
          <button type="button" className={`switch-control ${guideMode ? 'enabled' : ''}`} role="switch" aria-checked={guideMode} onClick={toggleGuideMode}><span /></button>
        </div>
        <div className="settings-row reset-row">
          <span className="settings-icon"><RotateCcw size={19} /></span>
          <span className="settings-label"><strong>重置目前場景</strong><small>{scene === 'factory' ? '工廠盤查' : '學校盤查'}・已通過 {done}/{total} 項；進度會自動保存在此瀏覽器</small></span>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}><RotateCcw size={15} />重置場景</button>
        </div>
      </div>
      {confirmReset && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <div className="modal-card reset-confirm-card">
          <div className="reset-confirm-title"><AlertTriangle size={22} /><h3 id="reset-title">確認重置場景？</h3></div>
          <p>將清除「{scene === 'factory' ? '工廠盤查' : '學校盤查'}」的調查與清冊進度。另一場景和三章理論學習不會受到影響。</p>
          <div className="reset-confirm-actions"><button type="button" className="btn" onClick={() => setConfirmReset(false)}>取消</button><button type="button" className="btn btn-danger" onClick={() => { resetScene(scene); setConfirmReset(false); }}>確認重置</button></div>
        </div>
      </div>}
    </section>
  );
};
