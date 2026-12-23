import React, { useEffect, useState } from 'react';
import { AlertTriangle, Compass, RotateCcw, Sparkles, UserRoundPlus } from 'lucide-react';
import { AI_MODE_STORAGE_KEY, getHintMode, getUrlLockedHintMode, setHintMode, HintMode } from '../../services/hintProvider';
import { getSessionCode, rotateSessionCode, SESSION_STORAGE_KEY } from '../../services/eventLogger';
import { useGame } from '../../contexts/GameContext';
import { getPassedSources } from '../../engine/inventoryAudit/inventoryAuditor';
import { SceneId } from '../../types';
import { useDialogA11y } from '../../components/common/useDialogA11y';

export const SettingsPage: React.FC = () => {
  const { route, navigate, guideMode, toggleGuideMode, resetScene, resetForNewStudent, sceneStates, getSceneData } = useGame();
  const scene: SceneId = route.page === 'settings' ? route.scene ?? 'factory' : 'factory';
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmNewStudent, setConfirmNewStudent] = useState(false);
  const [aiMode, setAiMode] = useState<HintMode>(() => getHintMode());
  const aiLocked = getUrlLockedHintMode() !== null;
  const [sessionCode, setSessionCode] = useState(() => getSessionCode());
  const sessionCodeRef = React.useRef(sessionCode);
  const [sessionCodeWarning, setSessionCodeWarning] = useState('');
  const [resetDoneNotice, setResetDoneNotice] = useState('');
  // 跨分頁同步：另一分頁換學生（代碼）或切換 AI 模式時，本頁顯示同步更新，
  // 不可停在 useState 初值讓老師誤認代碼/實驗 AI 設定；focus 時也重讀。
  // 代碼沒變就不清寫入失敗警告（alt-tab 回來警告不可無聲消失）。
  useEffect(() => {
    const refresh = () => {
      const next = getSessionCode();
      if (next !== sessionCodeRef.current) {
        sessionCodeRef.current = next;
        setSessionCode(next);
        setSessionCodeWarning('');
      }
      setAiMode(getHintMode());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_STORAGE_KEY || e.key === AI_MODE_STORAGE_KEY || e.key === null) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const newStudentCardRef = React.useRef<HTMLDivElement>(null);
  const resetCardRef = React.useRef<HTMLDivElement>(null);
  useDialogA11y(confirmNewStudent, () => setConfirmNewStudent(false), newStudentCardRef);
  useDialogA11y(confirmReset, () => setConfirmReset(false), resetCardRef);
  const toggleAiMode = () => {
    if (aiLocked) return;
    const next: HintMode = aiMode === 'ai' ? 'fixed' : 'ai';
    setHintMode(next);
    setAiMode(next);
  };
  const startNewStudent = () => {
    // 先輪換代碼再重置：resetForNewStudent 會把 GameContext 認得的
    // session 代碼更新為新代碼，之後雙分頁合併才認得是同一位新學生。
    const rotated = rotateSessionCode();
    resetForNewStudent();
    sessionCodeRef.current = rotated.code;
    setSessionCode(rotated.code);
    // 新代碼寫入失敗明示：畫面顯示的是實際舊代碼，不可假裝已換人。
    setSessionCodeWarning(rotated.persisted ? '' :
      `新匿名代碼寫入失敗（瀏覽器儲存不可用），目前仍是舊代碼 ${rotated.code}。請勿在此瀏覽器換人共用，或先清除瀏覽器儲存空間後再試。`);
    setConfirmNewStudent(false);
    setResetDoneNotice('已換一位學生：進度已清除、新匿名代碼已產生。可以開始盤查，或回首頁選擇場景。');
  };
  // 已通過數與成果頁同一定義（getPassedSources：status=passed 且重驗答案），
  // 不只看存檔 status，改答案未重送/舊存檔降級時數字一致。
  const done = getPassedSources(getSceneData(scene).sources, sceneStates[scene].entries).length;
  const total = getSceneData(scene).sources.length;

  return (
    <section className="settings-screen">
      <div className="settings-heading"><span className="settings-kicker">PREFERENCES</span><h2>教材設定</h2><p>調整教學引導，或重置目前盤查場景。</p></div>
      <div className="settings-list">
        <div className="settings-row">
          <span className="settings-icon"><Compass size={19} /></span>
          <span className="settings-label"><strong>教學引導</strong><small>{guideMode ? '依照目前問題顯示步驟、觀察重點與原理說明' : '已關閉主動引導；調查表和錯誤狀態仍會正常運作'}</small></span>
          <button type="button" className={`switch-control ${guideMode ? 'enabled' : ''}`} role="switch" aria-label="教學引導" aria-checked={guideMode} onClick={toggleGuideMode}><span /></button>
        </div>
        <div className="settings-row">
          <span className="settings-icon"><Sparkles size={19} /></span>
          <span className="settings-label"><strong>AI 助教</strong><small>{aiLocked ? `已由連結固定為${aiMode === 'ai' ? '開啟' : '關閉'}，此頁不可更改（實驗分組設定）` : aiMode === 'ai' ? '開啟：答錯時可請 AI 助教提問引導（只給提示、不給答案）' : '關閉：只使用教材固定提示。正式實驗期間請固定此設定，不要中途切換'}</small></span>
          <button type="button" className={`switch-control ${aiMode === 'ai' ? 'enabled' : ''}`} role="switch" aria-label="AI 助教" aria-checked={aiMode === 'ai'} onClick={toggleAiMode} disabled={aiLocked}><span /></button>
        </div>
        <div className="settings-row">
          <span className="settings-icon"><UserRoundPlus size={19} /></span>
          <span className="settings-label"><strong>換一位學生／重新開始</strong><small>目前匿名代碼 {sessionCode}。共用電腦換人時按此清除進度並產生新代碼，避免紀錄混在一起</small></span>
          <button type="button" className="btn" onClick={() => setConfirmNewStudent(true)}><UserRoundPlus size={15} />換一位學生</button>
        </div>
        {sessionCodeWarning && <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid #fca5a5', background: 'var(--red-light)', color: 'var(--red)', fontSize: 13, fontWeight: 600 }}>{sessionCodeWarning}</div>}
        <div className="settings-row reset-row">
          <span className="settings-icon"><RotateCcw size={19} /></span>
          <span className="settings-label"><strong>重置目前場景</strong><small>{scene === 'factory' ? '工廠盤查' : '學校盤查'}・已通過 {done}/{total} 項；進度會自動保存在此瀏覽器</small></span>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}><RotateCcw size={15} />重置場景</button>
        </div>
      </div>
      {resetDoneNotice && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: '12px 14px', borderRadius: 10, border: '1px solid #86efac', background: 'var(--green-light)', fontSize: 13.5 }}>
          <span>{resetDoneNotice}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={() => navigate({ page: 'home' })}>回首頁</button>
            <button type="button" className="btn btn-primary" onClick={() => navigate({ page: 'scene', scene, tab: 'area' })}>返回{scene === 'factory' ? '工廠' : '學校'}盤查</button>
          </span>
        </div>
      )}
      {confirmNewStudent && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="new-student-title" onClick={() => setConfirmNewStudent(false)}>
        <div className="modal-card reset-confirm-card" ref={newStudentCardRef} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
          <div className="reset-confirm-title"><AlertTriangle size={22} /><h3 id="new-student-title">換一位學生？</h3></div>
          <p>將清除工廠與學校兩個場景及三章理論學習進度，並產生新的匿名代碼，上一位的作答不會留給下一位。</p>
          <div className="reset-confirm-actions"><button type="button" className="btn" onClick={() => setConfirmNewStudent(false)}>取消</button><button type="button" className="btn btn-danger" onClick={startNewStudent}>確認換人</button></div>
        </div>
      </div>}
      {confirmReset && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="reset-title" onClick={() => setConfirmReset(false)}>
        <div className="modal-card reset-confirm-card" ref={resetCardRef} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
          <div className="reset-confirm-title"><AlertTriangle size={22} /><h3 id="reset-title">確認重置場景？</h3></div>
          <p>將清除「{scene === 'factory' ? '工廠盤查' : '學校盤查'}」的調查與清冊進度。另一場景和三章理論學習不會受到影響。</p>
          <div className="reset-confirm-actions"><button type="button" className="btn" onClick={() => setConfirmReset(false)}>取消</button><button type="button" className="btn btn-danger" onClick={() => { resetScene(scene); setConfirmReset(false); setResetDoneNotice(`已重置${scene === 'factory' ? '工廠' : '學校'}場景進度。可以返回盤查重新開始，或回首頁。`); }}>確認重置</button></div>
        </div>
      </div>}
    </section>
  );
};
