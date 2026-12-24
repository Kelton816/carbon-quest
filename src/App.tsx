import React from 'react';
import { GameProvider, useGame } from './contexts/GameContext';
import { TopBar } from './components/navigation/TopBar';
import { SourceModal } from './components/common/SourceModal';
import { HomePage } from './pages/Home/HomePage';
import { TheoryPage } from './pages/Theory/TheoryPage';
import { ScenePage } from './pages/Scene/ScenePage';
import { SettingsPage } from './pages/Settings/SettingsPage';
import { SingleTabGate } from './components/common/SingleTabGate';

const AppShell: React.FC = () => {
  const { route, storageWarning } = useGame();

  // 切頁／切階段／切區後捲回頂部，不要停在上一頁的捲動位置。
  React.useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [route]);

  return (
    <div className="app-shell">
      <TopBar />
      {storageWarning && (
        <div role="alert" style={{ margin: '12px auto 0', maxWidth: 1200, padding: '10px 14px', borderRadius: 10, background: '#fef3c7', border: '1px solid #f59e0b', color: '#92400e', fontSize: 14 }}>
          ⚠ 進度存檔失敗（瀏覽器儲存空間不足或隱私模式）：目前作答只保留在這個分頁，重新整理或關閉分頁會遺失。請先不要關閉，並通知老師或清除瀏覽器空間後再繼續作答。
        </div>
      )}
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
    // 單分頁作答鎖在作答程式外：第二個分頁不掛載 GameProvider，
    // 不寫進度、不記事件、不交卷，只顯示「請只開一個分頁作答」。
    <SingleTabGate>
      <GameProvider>
        <AppShell />
      </GameProvider>
    </SingleTabGate>
  );
};

export default App;
