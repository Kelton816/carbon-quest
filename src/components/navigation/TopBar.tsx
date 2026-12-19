import React from 'react';
import { BookOpen, Building2, GraduationCap, Home, Leaf, Settings, Compass } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';

export const TopBar: React.FC = () => {
  const { route, navigate, guideMode, toggleGuideMode } = useGame();

  return (
    <header className="topbar">
      <button className="brand" onClick={() => navigate({ page: 'home' })} type="button">
        <div className="brand-icon">
          <Leaf size={20} />
        </div>
        <div className="brand-text" style={{ textAlign: 'left' }}>
          <h1>溫室氣體盤查教育遊戲</h1>
          <span>Greenhouse Gas Inventory Learning Simulation</span>
        </div>
      </button>

      <nav className="nav-links" aria-label="主導覽列">
        <button
          type="button"
          className={`nav-btn ${route.page === 'home' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'home' })}
        >
          <Home size={16} />
          主畫面
        </button>
        <button
          type="button"
          className={`nav-btn ${route.page === 'theory' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'theory', chapter: route.page === 'theory' ? route.chapter : 1 })}
        >
          <BookOpen size={16} />
          基礎理論教學
        </button>
        <button
          type="button"
          className={`nav-btn ${route.page === 'scene' && route.scene === 'factory' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'scene', scene: 'factory', tab: 'map' })}
        >
          <Building2 size={16} />
          一般工廠
        </button>
        <button
          type="button"
          className={`nav-btn ${route.page === 'scene' && route.scene === 'school' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'scene', scene: 'school', tab: 'map' })}
        >
          <GraduationCap size={16} />
          學校校園
        </button>
        <button
          type="button"
          className={`nav-btn ${route.page === 'settings' ? 'active' : ''}`}
          onClick={() => navigate({ page: 'settings' })}
        >
          <Settings size={16} />
          設定
        </button>
      </nav>

      <div className="topbar-right">
        <button
          type="button"
          className={`guide-pill ${guideMode ? 'on' : ''}`}
          onClick={toggleGuideMode}
          title="切換教學引導模式（不影響既有填寫資料）"
        >
          <Compass size={15} />
          教學引導：{guideMode ? '開啟' : '關閉'}
        </button>
      </div>
    </header>
  );
};
