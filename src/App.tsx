import React from 'react';
import { GameProvider, useGame } from './contexts/GameContext';
import { TopBar } from './components/navigation/TopBar';
import { SourceModal } from './components/common/SourceModal';
import { HomePage } from './pages/Home/HomePage';
import { TheoryPage } from './pages/Theory/TheoryPage';
import { ScenePage } from './pages/Scene/ScenePage';
import { SettingsPage } from './pages/Settings/SettingsPage';

const AppShell: React.FC = () => {
  const { route } = useGame();

  // 切頁／切階段／切區後捲回頂部，不要停在上一頁的捲動位置。
  React.useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [route]);

  return (
    <div className="app-shell">
      <TopBar />
      <main className="main-container">
        {route.page === 'home' && <HomePage />}
        {route.page === 'theory' && <TheoryPage />}
        {route.page === 'scene' && <ScenePage sceneId={route.scene} />}
        {route.page === 'settings' && <SettingsPage />}
      </main>
      <footer className="footer-note">
        <span>溫室氣體盤查互動式教學教材｜教學模擬資料，非真實企業或學校數據。</span>
        <span>資料基準日期：2026 年 12 月 19 日（預設採用已公告之 114 年度／2025 年電力排碳係數）</span>
      </footer>
      <SourceModal />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <GameProvider>
      <AppShell />
    </GameProvider>
  );
};

export default App;
