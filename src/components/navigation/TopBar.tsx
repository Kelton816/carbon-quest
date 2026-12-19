import React from 'react';
import { BookOpen, Building2, GraduationCap, Leaf, Settings } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';

export const TopBar: React.FC = () => {
  const { route, navigate } = useGame();

  return (
    <header className="topbar">
      <button className="brand" onClick={() => navigate({ page: 'home' })} type="button" aria-label="返回遊戲首頁">
        <div className="brand-icon"><Leaf size={20} /></div>
        <div className="brand-text" style={{ textAlign: 'left' }}>
          <h1>溫室氣體盤查教育遊戲</h1>
          <span>Greenhouse Gas Inventory Learning Simulation</span>
        </div>
      </button>

      <nav className="nav-links" aria-label="遊戲主要導覽">
        <button type="button" className={`nav-btn ${route.page === 'theory' ? 'active' : ''}`} onClick={() => navigate({ page: 'theory', chapter: route.page === 'theory' ? route.chapter : 1 })}>
          <BookOpen size={16} />理論教學
        </button>
        <button type="button" className={`nav-btn ${route.page === 'scene' && route.scene === 'factory' ? 'active' : ''}`} onClick={() => navigate({ page: 'scene', scene: 'factory', tab: 'area' })}>
          <Building2 size={16} />工廠盤查
        </button>
        <button type="button" className={`nav-btn ${route.page === 'scene' && route.scene === 'school' ? 'active' : ''}`} onClick={() => navigate({ page: 'scene', scene: 'school', tab: 'area' })}>
          <GraduationCap size={16} />學校盤查
        </button>
      </nav>

      <div className="topbar-right">
        <button type="button" className={`settings-button ${route.page === 'settings' ? 'active' : ''}`} onClick={() => navigate({ page: 'settings', scene: route.page === 'scene' ? route.scene : 'factory' })} aria-label="遊戲設定" title="設定">
          <Settings size={19} /><span>設定</span>
        </button>
      </div>
    </header>
  );
};
