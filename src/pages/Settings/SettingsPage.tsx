import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Compass,
  GraduationCap,
  RotateCcw,
} from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { SceneId } from '../../types';

export const SettingsPage: React.FC = () => {
  const { navigate, guideMode, toggleGuideMode, resetScene, sceneStates, getSceneData } = useGame();
  const [confirmReset, setConfirmReset] = useState<SceneId | null>(null);

  const factoryDone = Object.values(sceneStates.factory.entries).filter((e) => e.status === 'passed').length;
  const factoryTotal = getSceneData('factory').sources.length;
  const schoolDone = Object.values(sceneStates.school.entries).filter((e) => e.status === 'passed').length;
  const schoolTotal = getSceneData('school').sources.length;

  const handleConfirmReset = () => {
    if (confirmReset) {
      resetScene(confirmReset);
      setConfirmReset(null);
    }
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h2 style={{ margin: '0 0 6px' }}>設定</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>
          提供章節與場景快速跳轉、全局教學引導模式開關，以及個別場景重置功能。
        </p>
      </div>

      {/* 教學引導模式 */}
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div style={{ padding: 10, borderRadius: 10, background: guideMode ? 'var(--green-light)' : '#eef2ef', color: guideMode ? 'var(--green)' : 'var(--text-muted)' }}>
            <Compass size={22} />
          </div>
          <div>
            <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>教學引導模式（全局開關）</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)', maxWidth: 580 }}>
              開啟時會顯示操作說明、觀察重點、問題提示與錯誤解釋；關閉時不主動提供提示，但設備資訊、調查表、公式、計算與清冊功能皆保持完整。隨時切換，不需重新開始。
            </p>
          </div>
        </div>
        <button
          type="button"
          className={`btn ${guideMode ? 'btn-primary' : ''}`}
          onClick={toggleGuideMode}
        >
          {guideMode ? '目前已開啟（點擊關閉）' : '目前已關閉（點擊開啟）'}
        </button>
      </div>

      {/* 章節選擇 */}
      <div className="card">
        <h3 style={{ margin: '0 0 12px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <BookOpen size={18} color="#0f766e" />
          章節選擇（可直接跳轉）
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
          <button type="button" className="btn" onClick={() => navigate({ page: 'theory', chapter: 1 })}>
            第一章：氣候與溫室氣體
          </button>
          <button type="button" className="btn" onClick={() => navigate({ page: 'theory', chapter: 2 })}>
            第二章：Scope 1、2、3
          </button>
          <button type="button" className="btn" onClick={() => navigate({ page: 'theory', chapter: 3 })}>
            第三章：邊界與排放源辨識
          </button>
        </div>
      </div>

      {/* 場景選擇 */}
      <div className="card">
        <h3 style={{ margin: '0 0 12px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Building2 size={18} color="#0369a1" />
          場景選擇（兩個獨立場景）
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <button type="button" className="btn" style={{ justifyContent: 'space-between', padding: '14px 16px' }} onClick={() => navigate({ page: 'scene', scene: 'factory', tab: 'map' })}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={18} />
              一般工廠（示範廠）
            </span>
            <span className="badge badge-muted">{factoryDone} / {factoryTotal}</span>
          </button>
          <button type="button" className="btn" style={{ justifyContent: 'space-between', padding: '14px 16px' }} onClick={() => navigate({ page: 'scene', scene: 'school', tab: 'map' })}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <GraduationCap size={18} />
              學校校園（明德示範大學）
            </span>
            <span className="badge badge-muted">{schoolDone} / {schoolTotal}</span>
          </button>
        </div>
      </div>

      {/* 重置場景 */}
      <div className="card" style={{ borderColor: '#fca5a5' }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 16, color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <RotateCcw size={18} />
          重置場景
        </h3>
        <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-muted)' }}>
          僅會清除所選場景的調查數據與清冊狀態，恢復初始狀態。<strong>不會影響另一場景，也不會影響基礎理論章節。</strong>
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn" style={{ borderColor: '#fca5a5', color: 'var(--red)' }} onClick={() => setConfirmReset('factory')}>
            <RotateCcw size={15} />
            重置「一般工廠」場景
          </button>
          <button type="button" className="btn" style={{ borderColor: '#fca5a5', color: 'var(--red)' }} onClick={() => setConfirmReset('school')}>
            <RotateCcw size={15} />
            重置「學校校園」場景
          </button>
        </div>
      </div>

      {confirmReset && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--red)', marginBottom: 10 }}>
              <AlertTriangle size={22} />
              <h3 style={{ margin: 0 }}>確認重置場景？</h3>
            </div>
            <p style={{ fontSize: 14, color: 'var(--text)', margin: '0 0 16px' }}>
              您確定要重置「<strong>{confirmReset === 'factory' ? '一般工廠' : '學校校園'}</strong>」的所有調查資料、計算結果與清冊檢查狀態嗎？此操作無法復原（不會影響另一場景與理論章節）。
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn" onClick={() => setConfirmReset(null)}>
                取消
              </button>
              <button type="button" className="btn btn-danger" onClick={handleConfirmReset}>
                確認重置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
