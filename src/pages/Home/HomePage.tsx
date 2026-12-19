import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  ClipboardCheck,
  GraduationCap,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { useGame } from '../../contexts/GameContext';

export const HomePage: React.FC = () => {
  const { navigate, sceneStates, getSceneData, openSourceModal } = useGame();

  const factoryTotal = getSceneData('factory').sources.length;
  const factoryDone = Object.values(sceneStates.factory.entries).filter((e) => e.status === 'passed').length;

  const schoolTotal = getSceneData('school').sources.length;
  const schoolDone = Object.values(sceneStates.school.entries).filter((e) => e.status === 'passed').length;

  return (
    <div>
      <section className="home-hero">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <span className="badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)' }}>
            大學課堂互動教學模擬
          </span>
          <span className="badge" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)' }}>
            台灣 2025 (114年) 基準資料
          </span>
        </div>
        <h2>溫室氣體盤查教育遊戲</h2>
        <p>
          扮演組織的溫室氣體盤查人員，從基礎理論、Scope 1/2/3 分類、組織與盤查邊界出發，
          進入 3D 模擬工廠與大學校園，辨識排放源、檢核單位換算、選用排放係數，最終完成整本組織溫室氣體盤查清冊。
        </p>
        <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            style={{ background: '#ffffff', color: '#0f766e', borderColor: '#ffffff' }}
            onClick={() => navigate({ page: 'scene', scene: 'factory', tab: 'map' })}
          >
            <Building2 size={16} />
            立即進入工廠盤查
          </button>
          <button
            type="button"
            className="btn"
            style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.4)' }}
            onClick={() => navigate({ page: 'theory', chapter: 1 })}
          >
            <BookOpen size={16} />
            從第一章理論開始
          </button>
          <button
            type="button"
            className="btn"
            style={{ background: 'rgba(255,255,255,0.12)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.3)' }}
            onClick={() => openSourceModal('tw_inventory_reg')}
          >
            <ShieldCheck size={16} />
            檢視法規資料依據
          </button>
        </div>
      </section>

      <div className="home-grid">
        {/* 1. 基礎理論教學 */}
        <div className="home-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="home-card-icon" style={{ background: 'var(--primary-light)', color: 'var(--primary)' }}>
              <BookOpen size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 19 }}>1. 基礎理論教學</h3>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>三個互動章節，全部自由開放</span>
            </div>
          </div>

          <button
            type="button"
            className="btn home-sub-btn"
            onClick={() => navigate({ page: 'theory', chapter: 1 })}
          >
            <span>
              <strong>第一章：氣候與溫室氣體基礎</strong>
              <br />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>溫室效應互動圖、七大氣體卡片、知識題</span>
            </span>
            <ArrowRight size={16} />
          </button>

          <button
            type="button"
            className="btn home-sub-btn"
            onClick={() => navigate({ page: 'theory', chapter: 2 })}
          >
            <span>
              <strong>第二章：Scope 1、2、3</strong>
              <br />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>完整 15 類價值鏈、拖曳分類互動練習</span>
            </span>
            <ArrowRight size={16} />
          </button>

          <button
            type="button"
            className="btn home-sub-btn"
            onClick={() => navigate({ page: 'theory', chapter: 3 })}
          >
            <span>
              <strong>第三章：組織邊界與排放源辨識</strong>
              <br />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>三種控制法切換、先活動後 Scope 原則</span>
            </span>
            <ArrowRight size={16} />
          </button>
        </div>

        {/* 2. 實際盤查操作 */}
        <div className="home-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="home-card-icon" style={{ background: 'var(--blue-light)', color: 'var(--blue)' }}>
              <ClipboardCheck size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 19 }}>2. 實際盤查操作</h3>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>兩個獨立 3D 場景，各一本完整清册</span>
            </div>
          </div>

          <button
            type="button"
            className="btn home-sub-btn"
            onClick={() => navigate({ page: 'scene', scene: 'factory', tab: 'map' })}
          >
            <span>
              <strong>一般工廠（翠綠精密製造・示範廠）</strong>
              <br />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                8 大區域・含鍋爐、冰水主機、單據、員工通勤（已完成 {factoryDone}/{factoryTotal}）
              </span>
            </span>
            <Building2 size={18} color="#0369a1" />
          </button>

          <button
            type="button"
            className="btn home-sub-btn"
            onClick={() => navigate({ page: 'scene', scene: 'school', tab: 'map' })}
          >
            <span>
              <strong>學校校園（明德示範大學）</strong>
              <br />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                9 大區域・含宿舍表燈非營業電表、教職員與學生通勤（已完成 {schoolDone}/{schoolTotal}）
              </span>
            </span>
            <GraduationCap size={18} color="#0f766e" />
          </button>

          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', background: 'var(--surface-alt)', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)' }}>
            提示：本遊戲採用純前端記憶體暫存。同一次開啟期間切換章節或場景，已填寫內容皆會保留；重新整理網頁即重新開始。
          </div>
        </div>

        {/* 3. 設定 */}
        <div className="home-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="home-card-icon" style={{ background: 'var(--amber-light)', color: 'var(--amber)' }}>
              <Settings size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 19 }}>3. 設定</h3>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>快速跳轉、引導開關與場景重置</span>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
            可隨時切換全局「教學引導模式」（課堂講解時開啟、隨堂測驗時關閉），亦可獨立重置工廠或學校的調查狀態而不影響另一場景。
          </p>

          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: 'auto' }}
            onClick={() => navigate({ page: 'settings' })}
          >
            <Settings size={16} />
            前往設定頁面
          </button>
        </div>
      </div>
    </div>
  );
};
