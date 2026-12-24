import React from 'react';
import { ArrowUpRight, BookOpen, Building2, GraduationCap } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';

export const HomePage: React.FC = () => {
  const { navigate } = useGame();
  const entries = [
    { title: '理論教學', english: 'LEARN THE FUNDAMENTALS', description: '從溫室效應與氣體基礎，到 Scope 分類、組織邊界和排放源辨識。', icon: BookOpen, tone: 'theory', action: () => navigate({ page: 'theory', chapter: 1 }), detail: '三個互動章節' },
    { title: '工廠盤查', english: 'EXPLORE THE FACTORY', description: '走訪模擬製造廠區，調查能源、製程、運輸和價值鏈排放。', icon: Building2, tone: 'factory', action: () => navigate({ page: 'scene', scene: 'factory', tab: 'area' }), detail: '8 個調查區域（含通勤）' },
    { title: '學校盤查', english: 'EXPLORE THE CAMPUS', description: '探索教學、宿舍與餐飲設施，分別盤查教職員及學生通勤。', icon: GraduationCap, tone: 'school', action: () => navigate({ page: 'scene', scene: 'school', tab: 'area' }), detail: '9 個調查區域（含通勤）' },
  ];

  return (
    <div className="home-screen">
      <section className="home-intro">
        <div className="home-eyebrow"><span />互動式盤查模擬・台灣教學情境</div>
        <h2>看見排放，<em>理解氣候行動。</em></h2>
        <p>從概念學習開始，走進組織現場辨識排放源、收集活動數據，完成一份可追溯的溫室氣體清冊。</p>
      </section>
      <section className="home-entry-grid" aria-label="選擇教材內容">
        {entries.map(({ title, english, description, icon: Icon, tone, action, detail }, index) => (
          <button className={`home-entry ${tone}`} key={tone} onClick={action} type="button">
            <span className="home-entry-index">0{index + 1} <span>/{detail}</span></span>
            <span className="home-entry-art"><Icon size={42} strokeWidth={1.35} /></span>
            <span className="home-entry-copy">
              <span className="home-entry-english">{english}</span>
              <strong>{title}</strong>
              <span className="home-entry-description">{description}</span>
            </span>
            <span className="home-entry-action">進入探索 <ArrowUpRight size={18} /></span>
          </button>
        ))}
      </section>
      <p className="home-disclaimer">場景與活動數據均為教學模擬資料，非真實組織數據。各章節與場景可自由切換。</p>
    </div>
  );
};
