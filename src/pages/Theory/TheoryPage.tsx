import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  XCircle,
} from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import {
  CHAPTER1_QUIZ,
  ORG_BOUNDARY_UNITS,
  SCOPE3_CATEGORIES,
  TAIWAN_CATEGORIES,
  SCOPE_DRAG_ITEMS,
  SEVEN_GHGS,
  UNIT_CONVERSIONS,
  UNIT_PRACTICE,
} from '../../data/theory/theoryData';
import { ScopeType } from '../../types';
import { SectionTest } from '../../components/survey/SectionTest';
import { getSessionCode, SESSION_STORAGE_KEY } from '../../services/eventLogger';
import { sanitizeSectionTestRecord, sectionTestStorageKey } from '../../data/tests/sectionTests';

const GH_HOTSPOTS = [
  {
    id: 'sun',
    title: '太陽與太陽輻射',
    desc: '太陽發出的短波輻射穿過大氣層抵達地球表面，為地球提供主要能量來源。',
  },
  {
    id: 'earth',
    title: '地球表面與熱能釋放',
    desc: '地表吸收陽光後溫度上升，並向外釋放紅外線（長波熱輻射）。',
  },
  {
    id: 'atmo',
    title: '自然大氣層與溫室氣體',
    desc: '天然溫室效應使地球平均溫度維持在約 15°C，適合生命存在；若無大氣溫室氣體，地球將低於冰點。',
  },
  {
    id: 'human',
    title: '人為溫室氣體增加',
    desc: '燃燒化石燃料與工業活動增加 CO₂、CH₄、N₂O 等濃度，使更多長波熱能被留在大氣中，導致全球暖化。',
  },
];

const FACTORY_DIAG_NODES = [
  {
    id: 'boiler',
    label: '天然氣鍋爐',
    x: 90,
    y: 120,
    cat: '固定燃燒排放源',
    scope: 'Scope 1',
    detail: '場內直接燃燒天然氣產生蒸氣，屬組織控制範圍內之直接排放。',
  },
  {
    id: 'truck',
    label: '公司公務貨車',
    x: 270,
    y: 175,
    cat: '移動燃燒排放源',
    scope: 'Scope 1',
    detail: '組織自有或控制之車輛燃燒汽油／柴油。若是員工私家車則屬 Scope 3。',
  },
  {
    id: 'power',
    label: '變電站／外購電力',
    x: 455,
    y: 110,
    cat: '外購能源相關排放源',
    scope: 'Scope 2',
    detail: '購買台電電力驅動生產線與照明；發電端在場外，屬能源間接排放。',
  },
  {
    id: 'ac',
    label: '中央空調（同一設備）',
    x: 280,
    y: 65,
    cat: '電力 + 冷媒逸散（需拆分）',
    scope: 'Scope 2 + Scope 1',
    detail: '重要！用電屬 Scope 2；冷媒管路逸散屬 Scope 1。必須先辨識「排放活動」，再判斷 Scope！',
  },
  {
    id: 'waste',
    label: '委外廢棄物清運',
    x: 470,
    y: 195,
    cat: '其他間接排放活動',
    scope: 'Scope 3',
    detail: '交由第三方合格焚化廠處理，屬 GHG Protocol Scope 3 類別 5（營運產生的廢棄物）。',
  },
];

export const TheoryPage: React.FC = () => {
  const { route, navigate, guideMode, theoryState, setTheoryState, openSourceModal } = useGame();
  const chapter = route.page === 'theory' ? route.chapter : 1;

  const [expandedGas, setExpandedGas] = useState<string>('co2');
  const [ghHotspot, setGhHotspot] = useState<string>('sun');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverScope, setDragOverScope] = useState<ScopeType | null>(null);
  const [selectedDiagNode, setSelectedDiagNode] = useState<string>('ac');
  const [ch2CheckNotice, setCh2CheckNotice] = useState<string>('');
  const [unitAnswers, setUnitAnswers] = useState<Record<string, string>>({});
  const [unitSubmitted, setUnitSubmitted] = useState<Record<string, boolean>>({});

  // 理論局部狀態（單位練習/展開卡片等）換學生重置：本分頁或另一
  // 分頁換人後，上一位的練習答案與展開狀態不留給下一位。
  const theorySessionRef = useRef(getSessionCode());
  useEffect(() => {
    const resetLocal = () => {
      const code = getSessionCode();
      if (code === theorySessionRef.current) return;
      theorySessionRef.current = code;
      setExpandedGas('co2'); setGhHotspot('sun'); setDraggedId(null);
      setDragOverScope(null); setSelectedDiagNode('ac'); setCh2CheckNotice('');
      setUnitAnswers({}); setUnitSubmitted({});
    };
    const onStorage = (e: StorageEvent) => { if (e.key === SESSION_STORAGE_KEY || e.key === null) resetLocal(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', resetLocal);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('focus', resetLocal); };
  }, []);

  // 理論段測進度門檻（與工廠/學校段一致：未學完不能先測，
  // 首次固定題組不被未學狀態消耗）：只要求第一、二章——
  // 第一章知識檢核全部答對、第二章分類全部分類正確才解鎖，
  // 第三章不列門檻；已測過者（有紀錄）可再測。
  // 門檻要真的學會：檢核全對＋分類全對才解鎖（亂答/亂分檢查過不算，
  // 否則首次段測被未學狀態消耗、成績無意義）。
  const ch1Done = CHAPTER1_QUIZ.every((q) =>
    theoryState.ch1QuizSubmitted[q.id] && theoryState.ch1QuizAnswers[q.id] === q.correctOptionId);
  const ch2Done = theoryState.ch2DragChecked &&
    SCOPE_DRAG_ITEMS.every((it) => theoryState.ch2DragAssignments[it.id] === it.correctScope);
  const hasTheoryRecord = (() => {
    try {
      const raw = localStorage.getItem(sectionTestStorageKey('theory', getSessionCode()));
      return raw !== null && sanitizeSectionTestRecord(JSON.parse(raw), 'theory') !== null;
    } catch { return false; }
  })();
  const theoryTestLocked = !hasTheoryRecord && !(ch1Done && ch2Done);
  const theoryLockReason = `完成第一章知識檢核並全部答對（目前${ch1Done ? '已全對' : '尚未全部答對'}）與第二章 Scope 分類練習並全部分類正確（目前${ch2Done ? '已全對' : '尚未全部分類正確'}）後，才能作答理論段測試；未學完不能先測，首次成績才有意義。`;

  const activeHotspot = GH_HOTSPOTS.find((h) => h.id === ghHotspot) ?? GH_HOTSPOTS[0];
  const activeDiag = FACTORY_DIAG_NODES.find((n) => n.id === selectedDiagNode) ?? FACTORY_DIAG_NODES[0];
  const activeOrgUnit = ORG_BOUNDARY_UNITS.find((u) => u.id === theoryState.ch3SelectedOrgUnit) ?? ORG_BOUNDARY_UNITS[0];

  const assignScope = (itemId: string, scope: ScopeType | '') => {
    setCh2CheckNotice('');
    setTheoryState((prev) => ({
      ...prev,
      ch2DragAssignments: { ...prev.ch2DragAssignments, [itemId]: scope },
      ch2DragChecked: false,
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Chapter tabs */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${chapter === 1 ? 'btn-primary' : ''}`}
            onClick={() => navigate({ page: 'theory', chapter: 1 })} aria-current={chapter === 1 ? 'page' : undefined}
          >
            第一章：氣候與溫室氣體基礎
          </button>
          <button
            type="button"
            className={`btn ${chapter === 2 ? 'btn-primary' : ''}`}
            onClick={() => navigate({ page: 'theory', chapter: 2 })} aria-current={chapter === 2 ? 'page' : undefined}
          >
            第二章：Scope 1、2、3
          </button>
          <button
            type="button"
            className={`btn ${chapter === 3 ? 'btn-primary' : ''}`}
            onClick={() => navigate({ page: 'theory', chapter: 3 })} aria-current={chapter === 3 ? 'page' : undefined}
          >
            第三章：組織邊界與排放源辨識
          </button>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => navigate({ page: 'scene', scene: 'factory', tab: 'area' })}
        >
          前往實際盤查操作
          <ArrowRight size={15} />
        </button>
      </div>

      {/* === CHAPTER 1 === */}
      {chapter === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {guideMode && (
            <div className="guide-banner">
              <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>第一章學習重點：</strong>點擊溫室效應示意圖中的不同元素，展開下方七大溫室氣體卡片了解特性與 AR5 GWP，學完單位換算（差 1,000 倍的常見錯誤）並做小練習，最後完成知識檢核題。所有內容可隨時返回複習。
              </div>
            </div>
          )}

          {/* 單元一：認識氣候變遷 */}
          <div className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 20 }}>單元一：認識氣候變遷</h2>
            <div className="responsive-grid-4" style={{ gap: 12 }}>
              {[
                { t: '氣候變遷', d: '指全球或區域氣候模式（溫度、降雨、風場等）在數十年以上的長期顯著變化。' },
                { t: '全球暖化', d: '地表與海洋平均氣溫長期上升的現象，是氣候變遷最核心的趨勢。' },
                { t: '極端氣候', d: '熱浪、強降雨、乾旱與強烈颱風等極端事件發生頻率或強度增加。' },
                { t: '人類活動關聯', d: '工業化以來化石燃料燃燒、工業製程與土地利用改變，使大氣溫室氣體濃度快速攀升。' },
              ].map((item) => (
                <div key={item.t} style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
                  <div style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: 6 }}>{item.t}</div>
                  <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>{item.d}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 單元二：認識溫室效應（互動 SVG） */}
          <div className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 20 }}>單元二：認識溫室效應（點擊元素查看說明）</h2>
            <div className="responsive-split">
              <p className="theory-svg-hint">圖較寬時可左右滑動查看全圖。</p><div className="theory-svg-scroll"><svg viewBox="0 0 600 240" style={{ width: '100%', background: 'linear-gradient(180deg, #dff0fb 0%, #eef7f2 100%)', borderRadius: 12, border: '1px solid var(--border)' }}>
                {/* Sun */}
                <g onClick={() => setGhHotspot('sun')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setGhHotspot('sun'); } }} tabIndex={0} role="button" aria-label="太陽與太陽輻射" aria-pressed={ghHotspot === 'sun'} style={{ cursor: 'pointer' }}>
                  <circle cx="85" cy="68" r="36" fill="#fbbf24" stroke={ghHotspot === 'sun' ? '#b45309' : '#f59e0b'} strokeWidth={ghHotspot === 'sun' ? 4 : 2} />
                  <text x="85" y="73" textAnchor="middle" fontSize="13" fontWeight="700" fill="#78350f">太陽</text>
                  <line x1="125" y1="88" x2="275" y2="168" stroke="#f59e0b" strokeWidth="3.5" strokeDasharray="7 4" />
                  <text x="175" y="108" fontSize="12" fill="#b45309" fontWeight="600">短波太陽輻射</text>
                </g>

                {/* Atmosphere band */}
                <g onClick={() => setGhHotspot('atmo')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setGhHotspot('atmo'); } }} tabIndex={0} role="button" aria-label="自然大氣層與溫室氣體" aria-pressed={ghHotspot === 'atmo'} style={{ cursor: 'pointer' }}>
                  <path d="M 140 160 Q 350 75 560 160" fill="none" stroke={ghHotspot === 'atmo' ? '#0f766e' : '#38bdf8'} strokeWidth={ghHotspot === 'atmo' ? 18 : 14} opacity="0.45" />
                  <text x="355" y="96" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0369a1">大氣層（自然溫室氣體）</text>
                </g>

                {/* Human GHG particles */}
                <g onClick={() => setGhHotspot('human')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setGhHotspot('human'); } }} tabIndex={0} role="button" aria-label="人為溫室氣體增加" aria-pressed={ghHotspot === 'human'} style={{ cursor: 'pointer' }}>
                  <circle cx="290" cy="126" r="14" fill="#ef4444" opacity="0.85" stroke={ghHotspot === 'human' ? '#7f1d1d' : 'none'} strokeWidth="3" />
                  <text x="290" y="130" textAnchor="middle" fontSize="12" fill="#fff" fontWeight="700">CO₂</text>
                  <circle cx="365" cy="122" r="14" fill="#f97316" opacity="0.85" stroke={ghHotspot === 'human' ? '#7f1d1d' : 'none'} strokeWidth="3" />
                  <text x="365" y="126" textAnchor="middle" fontSize="12" fill="#fff" fontWeight="700">CH₄</text>
                  <circle cx="430" cy="134" r="14" fill="#8b5cf6" opacity="0.85" stroke={ghHotspot === 'human' ? '#7f1d1d' : 'none'} strokeWidth="3" />
                  <text x="430" y="138" textAnchor="middle" fontSize="12" fill="#fff" fontWeight="700">N₂O</text>
                  <text x="365" y="156" textAnchor="middle" fontSize="12" fill="#991b1b" fontWeight="600">人為排放增加 → 留住更多熱能</text>
                </g>

                {/* Earth surface */}
                <g onClick={() => setGhHotspot('earth')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setGhHotspot('earth'); } }} tabIndex={0} role="button" aria-label="地球表面與熱能釋放" aria-pressed={ghHotspot === 'earth'} style={{ cursor: 'pointer' }}>
                  <rect x="0" y="185" width="600" height="55" fill={ghHotspot === 'earth' ? '#15803d' : '#16a34a'} />
                  <text x="300" y="218" textAnchor="middle" fontSize="14" fontWeight="700" fill="#ffffff">地球表面（吸收太陽能量並釋放長波紅外線熱能）</text>
                </g>

                {/* Reflected heat arrow */}
                <line x1="330" y1="185" x2="330" y2="142" stroke="#dc2626" strokeWidth="3" />
                <polygon points="330,136 324,146 336,146" fill="#dc2626" />
              </svg></div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {GH_HOTSPOTS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      className={`btn btn-sm ${ghHotspot === h.id ? 'btn-primary' : ''}`}
                      onClick={() => setGhHotspot(h.id)}
                    >
                      {h.title}
                    </button>
                  ))}
                </div>
                <div style={{ background: 'var(--primary-light)', border: '1px solid #a7d7d0', borderRadius: 10, padding: 14 }}>
                  <h4 style={{ margin: '0 0 6px', color: 'var(--primary)' }}>{activeHotspot.title}</h4>
                  <p style={{ margin: 0, fontSize: 14 }}>{activeHotspot.desc}</p>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  <strong>自然 vs 人為差異：</strong>適度的自然溫室效應讓地球宜居；問題在於人為排放讓溫室氣體濃度過高，造成額外暖化。
                </div>
              </div>
            </div>
          </div>

          {/* 單元三：七大類溫室氣體 */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>單元三：七大類溫室氣體（點擊展開）</h2>
              <button type="button" className="btn btn-sm" onClick={() => openSourceModal('ipcc_ar5_gwp')}>
                查看 AR5 GWP 依據
              </button>
            </div>
            <div className="responsive-grid-2">
              {SEVEN_GHGS.map((gas) => {
                const isOpen = expandedGas === gas.id;
                return (
                  <div
                    key={gas.id}
                    style={{
                      border: `1px solid ${isOpen ? gas.color : 'var(--border)'}`,
                      borderRadius: 10,
                      overflow: 'hidden',
                      background: 'var(--surface)',
                    }}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedGas(isOpen ? '' : gas.id)}
                      style={{
                        width: '100%',
                        padding: '12px 14px',
                        border: 'none',
                        background: isOpen ? 'var(--surface-alt)' : 'var(--surface)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontWeight: 800, color: gas.color, fontSize: 16, minWidth: 52 }}>{gas.formula}</span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14.5 }}>{gas.nameZh}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{gas.nameEn}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="badge badge-muted">GWP: {gas.gwpAR5.split('（')[0]}</span>
                        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </button>
                    {isOpen && (
                      <div style={{ padding: '12px 14px', borderTop: '1px solid var(--border)', fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div><strong>AR5 GWP（100年）：</strong>{gas.gwpAR5}</div>
                        <div><strong>基本特性：</strong>{gas.properties}</div>
                        <div><strong>常見人為排放活動：</strong>{gas.sources}</div>
                        <div style={{ color: 'var(--primary)', fontWeight: 600 }}>盤查重點：{gas.inventoryNote}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 單元四：單位換算（盤查量級錯誤最常見來源） */}
          <div className="card">
            <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>單元四：單位換算——先搞懂單位，再算排放量</h2>
            <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--text-muted)' }}>
              盤查算錯最常見的原因不是公式，而是單位：數字沒錯、單位選錯，結果就差 1,000 倍。
              原則只有一句：<strong>活動數據的單位要和排放係數的單位對齊，換算方向先想清楚（大單位換小單位乘 1,000，小單位換大單位除以 1,000）</strong>。
              後面調查表的單位要你自己選，選錯系統會照你選的單位跑，結果差很多讓你自己看見。
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <caption className="sr-only">盤查常用單位換算對照表</caption>
                <thead>
                  <tr><th>量</th><th>換算關係</th><th>例子</th><th>盤查提醒</th></tr>
                </thead>
                <tbody>
                  {UNIT_CONVERSIONS.map((row) => (
                    <tr key={row.quantity}>
                      <td><strong>{row.quantity}</strong></td>
                      <td>{row.relation}</td>
                      <td>{row.example}</td>
                      <td>{row.inventoryNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="responsive-grid-2" style={{ gap: 12, marginTop: 14 }}>
              <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: 14, fontSize: 13.5 }}>
                <div style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: 6 }}>排放量公式兩行換算示範（電力）</div>
                <div>第一行算排放量：12,500 kWh × 0.500 kgCO₂e/kWh（示範係數） = 6,250 kgCO₂e</div>
                <div>第二行單獨換單位：單位換算：6,250 kgCO₂e ÷ 1,000 kg/t = 6.250 tCO₂e</div>
                <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>
                  本教材所有公式都這樣分兩行：第一行只算 kgCO₂e，第二行才換成 tCO₂e，每個數字都帶單位，換算方向一眼看得出來。
                </div>
              </div>
              <div style={{ background: 'var(--amber-light)', border: '1px solid #f59e0b', borderRadius: 10, padding: 14, fontSize: 13.5 }}>
                <div style={{ fontWeight: 700, color: '#92400e', marginBottom: 6 }}>常見錯誤：差 1,000 倍</div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>把 12,500 度選成 MWh：系統照 12,500 MWh 跑，排放量變 1,000 倍（6,250 tCO₂e）。</li>
                  <li>把 kgCO₂e 直接當 tCO₂e 寫進報告：總量放大 1,000 倍；反過來先除再乘係數則縮小 1,000 倍。</li>
                  <li>單據寫 kL 直接填進公升欄：燃料少算 1,000 倍。先乘 1,000 換成公升再填。</li>
                  <li>檢查方法：算完先看量級合不合理——一間學校/工廠年排放多在數百到數萬 tCO₂e，算出幾千萬或零點幾，先回頭查單位。</li>
                </ul>
              </div>
            </div>
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontWeight: 700 }}>小練習（選完按檢查答案）</div>
              {UNIT_PRACTICE.map((q, idx) => {
                const chosen = unitAnswers[q.id] ?? '';
                const submitted = unitSubmitted[q.id] ?? false;
                const isCorrect = submitted && chosen === q.correctOptionId;
                return (
                  <div key={q.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14, background: 'var(--surface-alt)' }}>
                    <div style={{ fontWeight: 700, marginBottom: 10 }}>練習 {idx + 1}. {q.question}</div>
                    <div className="responsive-grid-2" style={{ gap: 8 }}>
                      {q.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={chosen === opt.id}
                          className={`btn btn-sm ${chosen === opt.id ? 'btn-primary' : ''}`}
                          style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '9px 12px' }}
                          onClick={() => {
                            setUnitAnswers((prev) => ({ ...prev, [q.id]: opt.id }));
                            setUnitSubmitted((prev) => ({ ...prev, [q.id]: false }));
                          }}
                        >
                          {opt.id.toUpperCase()}. {opt.text}
                        </button>
                      ))}
                    </div>
                    <div style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!chosen}
                        onClick={() => setUnitSubmitted((prev) => ({ ...prev, [q.id]: true }))}
                      >
                        檢查答案
                      </button>
                    </div>
                    {submitted && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: '10px 12px',
                          borderRadius: 8,
                          background: isCorrect ? 'var(--green-light)' : 'var(--red-light)',
                          border: `1px solid ${isCorrect ? '#86efac' : '#fca5a5'}`,
                          fontSize: 13.5,
                        }}
                      >
                        <span style={{ color: isCorrect ? 'var(--green)' : 'var(--red)', display: 'flex', gap: 6, alignItems: 'center' }}>
                          {isCorrect ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                          {isCorrect ? '正確！' : '再想想換算方向。'}{q.explanation}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 單元五：知識檢核 */}
          <div className="card">
            <h2 style={{ margin: '0 0 12px', fontSize: 20 }}>單元五：為什麼要盤查？& 知識檢核題</h2>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--text-muted)' }}>
              溫室氣體盤查透過收集「活動數據」並搭配「排放係數」算出排放量，讓組織掌握排放熱點，才能擬定具體減碳管理策略。請完成以下檢核題：
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {CHAPTER1_QUIZ.map((q, idx) => {
                const chosen = theoryState.ch1QuizAnswers[q.id] ?? '';
                const submitted = theoryState.ch1QuizSubmitted[q.id] ?? false;
                const isCorrect = submitted && chosen === q.correctOptionId;
                return (
                  <div key={q.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14, background: 'var(--surface-alt)' }}>
                    <div style={{ fontWeight: 700, marginBottom: 10 }}>Q{idx + 1}. {q.question}</div>
                    <div className="responsive-grid-2" style={{ gap: 8 }}>
                      {q.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={chosen === opt.id}
                          className={`btn btn-sm ${chosen === opt.id ? 'btn-primary' : ''}`}
                          style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '9px 12px' }}
                          onClick={() =>
                            setTheoryState((prev) => ({
                              ...prev,
                              ch1QuizAnswers: { ...prev.ch1QuizAnswers, [q.id]: opt.id },
                              ch1QuizSubmitted: { ...prev.ch1QuizSubmitted, [q.id]: false },
                            }))
                          }
                        >
                          {opt.id.toUpperCase()}. {opt.text}
                        </button>
                      ))}
                    </div>
                    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!chosen}
                        onClick={() =>
                          setTheoryState((prev) => ({
                            ...prev,
                            ch1QuizSubmitted: { ...prev.ch1QuizSubmitted, [q.id]: true },
                          }))
                        }
                      >
                        檢查答案
                      </button>
                    </div>
                    {submitted && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: '10px 12px',
                          borderRadius: 8,
                          background: isCorrect ? 'var(--green-light)' : 'var(--red-light)',
                          border: `1px solid ${isCorrect ? '#86efac' : '#fca5a5'}`,
                          fontSize: 13.5,
                        }}
                      >
                        {isCorrect ? (
                          <span style={{ color: 'var(--green)', display: 'flex', gap: 6, alignItems: 'center' }}>
                            <CheckCircle2 size={16} />
                            {q.correctExplanation}
                          </span>
                        ) : (
                          <div style={{ color: 'var(--red)' }}>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 700 }}>
                              <XCircle size={16} />
                              答案有誤
                            </div>
                            <div style={{ marginTop: 4 }}>{q.wrongExplanation}</div>
                            <div style={{ marginTop: 4, color: 'var(--amber)' }}><strong>提示：</strong>{q.hint}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === CHAPTER 2 === */}
      {chapter === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>單元一：認識 Scope 1、2、3（範疇一、二、三）</h2>
          <div className="responsive-grid-3">
            <div className="card" style={{ borderTop: '4px solid #ea580c' }}>
              <span className="badge badge-s1">Scope 1（範疇一）</span>
              <h3 style={{ margin: '8px 0' }}>直接溫室氣體排放</h3>
              <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '0 0 8px' }}>
                來自組織擁有或控制之排放源所產生的直接排放（Direct GHG Emissions）。
              </p>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
                <li>固定燃燒（鍋爐、發電機、廚房爐具）</li>
                <li>移動燃燒（公司公務車、自有堆高機）</li>
                <li>製程排放（化學反應或煅燒過程）</li>
                <li>逸散排放（空調冷媒、化糞池、SF₆）</li>
              </ul>
            </div>

            <div className="card" style={{ borderTop: '4px solid #0284c7' }}>
              <span className="badge badge-s2">Scope 2（範疇二）</span>
              <h3 style={{ margin: '8px 0' }}>能源間接排放</h3>
              <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '0 0 8px' }}>
                能源在外部電廠／熱電廠產生，但由本組織外購使用的間接排放。
              </p>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
                <li>外購電力（台電高壓、表燈營業/非營業等）</li>
                <li>外購蒸汽</li>
                <li>外購熱能</li>
                <li>外購冷能</li>
              </ul>
            </div>

            <div className="card" style={{ borderTop: '4px solid #7c3aed' }}>
              <span className="badge badge-s3">Scope 3（範疇三）</span>
              <h3 style={{ margin: '8px 0' }}>其他間接／價值鏈排放</h3>
              <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '0 0 8px' }}>
                涵蓋組織上下游價值鏈中，非屬 Scope 1、2 的其他間接排放（GHG Protocol 共 15 類）。
              </p>
              <div style={{ fontSize: 13, color: 'var(--amber)', background: 'var(--amber-light)', padding: '8px 10px', borderRadius: 8 }}>
                <strong>法規提醒：</strong>台灣法定強制盤查並非對所有組織統一要求所有 GHG Protocol Scope 3 類別，應依組織實際活動與邊界判定適用性。
              </div>
            </div>
          </div>

          {/* ISO 14064-1 類別 1–6 與 Scope（範疇）對照 */}
          <div className="card">
            <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>單元一之二：ISO 14064-1 類別（台灣盤查類別 1–6）與 Scope（範疇）對照</h2>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--text-muted)' }}>
              台灣盤查同時用兩套分類：GHG Protocol 的 Scope（範疇一、二、三）與 ISO 14064-1 的類別 1–6（台灣盤查類別）。
              類別 1 對應範疇一、類別 2 對應範疇二；範疇三的價值鏈活動再依性質分入類別 3（運輸）、類別 4（組織使用產品）、
              類別 5（使用組織產品）或類別 6（其他）。調查表第 2 步判斷 Scope、第 3 步判斷 ISO 類別，兩者都要填。
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <caption className="sr-only">ISO 14064-1 類別 1–6 與 GHG Protocol Scope 對照表</caption>
                <thead>
                  <tr><th>ISO 14064-1 類別（台灣盤查類別）</th><th>對照 Scope（範疇）</th><th>定義</th></tr>
                </thead>
                <tbody>
                  {TAIWAN_CATEGORIES.map((c) => (
                    <tr key={c.number}>
                      <td><strong>類別 {c.number}：{c.nameZh}</strong></td>
                      <td>{c.number === 1 ? 'Scope 1（範疇一）' : c.number === 2 ? 'Scope 2（範疇二）' : 'Scope 3（範疇三）'}</td>
                      <td>{c.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="responsive-grid-2" style={{ gap: 12, marginTop: 14 }}>
              {[
                { t: '基準年（Base Year）', d: '選定一個具代表性的歷史年度作為比較基準，之後年度的排放增減都與基準年比較；組織邊界或計算方法重大改變時，須依準則重算基準年，不可直接拿不同口徑的數字相比。' },
                { t: '重大性（Materiality）', d: '判斷哪些排放源/類別重要到必須量化、哪些可簡化或排除：依排放量占比、成長趨勢與利害關係人關注程度評估，排除者須說明理由與門檻，不可把未檢視當成不重大。' },
                { t: '數據品質（Data Quality）', d: '活動數據與係數分等級：實測/供應商一級資料品質最高，支出金額推估等次級資料較低；盤查應記錄每筆數據來源、年份與不確定性，品質差的項目優先改善收集方式。' },
                { t: 'Scope 2（範疇二）雙軌申報', d: '外購電力同時以「地點基準」（電網平均係數，如台電電力排碳係數）與「市場基準」（綠電憑證、購電協議等契約工具反映的係數）兩種方法計算並分別申報；本教材使用地點基準，買綠電不直接把地點基準歸零。' },
              ].map((item) => (
                <div key={item.t} style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
                  <div style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: 6 }}>{item.t}</div>
                  <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>{item.d}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 拖曳分類互動練習 */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20 }}>單元二：Scope 拖曳分類互動練習</h2>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  將左側活動卡片拖曳至右側 Scope 1 / 2 / 3 區域（亦可使用卡片內快捷按鈕指派）
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setCh2CheckNotice('');
                    setTheoryState((prev) => ({
                      ...prev,
                      ch2DragAssignments: {},
                      ch2DragChecked: false,
                    }));
                  }}
                >
                  全部重設
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    const remaining = SCOPE_DRAG_ITEMS.filter((it) => !theoryState.ch2DragAssignments[it.id]);
                    if (remaining.length > 0) {
                      // 未分類完按檢查要有回饋：提示剩餘張數與名稱，不假裝檢查完成。
                      setCh2CheckNotice(`還有 ${remaining.length} 張未分類（已分類 ${SCOPE_DRAG_ITEMS.length - remaining.length} / ${SCOPE_DRAG_ITEMS.length}）：${remaining.map((it) => it.label).join('、')}。全部歸類後再按「檢查分類結果」。`);
                      return;
                    }
                    const correct = SCOPE_DRAG_ITEMS.filter((it) => theoryState.ch2DragAssignments[it.id] === it.correctScope).length;
                    setCh2CheckNotice(`檢查完成：答對 ${correct} / ${SCOPE_DRAG_ITEMS.length} 張。${correct === SCOPE_DRAG_ITEMS.length ? '全部正確！' : '紅色卡片請看提示再想想，可移回待分類重新歸類。'}`);
                    setTheoryState((prev) => ({ ...prev, ch2DragChecked: true }));
                  }}
                >
                  檢查分類結果
                </button>
              </div>
            </div>

            {ch2CheckNotice && (
              <div role="alert" aria-live="polite" style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--amber-light)', border: '1px solid #f59e0b', color: '#92400e', fontSize: 13.5 }}>
                {ch2CheckNotice}
              </div>
            )}
            <div className="drag-layout">
              {/* Unassigned pool */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>
                  待分類活動卡片（剩 {SCOPE_DRAG_ITEMS.filter((it) => !theoryState.ch2DragAssignments[it.id]).length} / {SCOPE_DRAG_ITEMS.length} 張）
                </div>
                {SCOPE_DRAG_ITEMS.filter((it) => !theoryState.ch2DragAssignments[it.id]).map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDraggedId(item.id)}
                    onDragEnd={() => setDraggedId(null)}
                    className="drag-chip"
                  >
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{item.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>{item.detail}</div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {(['Scope 1', 'Scope 2', 'Scope 3'] as ScopeType[]).map((s) => (
                        <button
                          key={s}
                          type="button"
                          className="btn btn-sm"
                          style={{ flex: '1 1 0', padding: '8px 4px' }}
                          onClick={() => assignScope(item.id, s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {SCOPE_DRAG_ITEMS.every((it) => !!theoryState.ch2DragAssignments[it.id]) && (
                  <div style={{ fontSize: 13, color: 'var(--green)', padding: 12, background: 'var(--green-light)', borderRadius: 8 }}>
                    所有卡片皆已分類！請點擊右上「檢查分類結果」。
                  </div>
                )}
              </div>

              {/* Drop zones */}
              <div className="responsive-grid-3" style={{ gap: 12 }}>
                {(['Scope 1', 'Scope 2', 'Scope 3'] as ScopeType[]).map((scope) => {
                  const items = SCOPE_DRAG_ITEMS.filter((it) => theoryState.ch2DragAssignments[it.id] === scope);
                  return (
                    <div
                      key={scope}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverScope(scope);
                      }}
                      onDragLeave={() => setDragOverScope(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverScope(null);
                        if (draggedId) assignScope(draggedId, scope);
                        setDraggedId(null);
                      }}
                      className={`scope-dropzone ${dragOverScope === scope ? 'drag-over' : ''}`}
                    >
                      <div style={{ marginBottom: 8 }}>
                        <span className={`badge ${scope === 'Scope 1' ? 'badge-s1' : scope === 'Scope 2' ? 'badge-s2' : 'badge-s3'}`}>
                          {scope}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {items.map((item) => {
                          const ok = item.correctScope === scope;
                          return (
                            <div
                              key={item.id}
                              draggable
                              onDragStart={() => setDraggedId(item.id)}
                              onDragEnd={() => setDraggedId(null)}
                              className="drag-chip"
                              style={{
                                borderColor: theoryState.ch2DragChecked
                                  ? ok
                                    ? '#4ade80'
                                    : '#f87171'
                                  : undefined,
                                background: theoryState.ch2DragChecked
                                  ? ok
                                    ? '#f0fdf4'
                                    : '#fef2f2'
                                  : undefined,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                                <strong style={{ fontSize: 13 }}>{item.label}</strong>
                                <button
                                  type="button"
                                  style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 12, color: 'var(--text-muted)', minWidth: 40, minHeight: 40 }}
                                  onClick={() => assignScope(item.id, '')}
                                  title="移回待分類"
                                >
                                  ✕
                                </button>
                              </div>
                              {theoryState.ch2DragChecked && (
                                <div style={{ marginTop: 6, fontSize: 12, color: ok ? 'var(--green)' : 'var(--red)' }}>
                                  {ok ? `✓ ${item.explanation}` : `✗ ${item.wrongHints[scope]}`}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 完整 Scope 3 15類 */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>單元三：GHG Protocol Scope 3 完整 15 類別</h2>
              <button type="button" className="btn btn-sm" onClick={() => openSourceModal('ghg_protocol_scope3')}>
                查看 GHG Protocol 依據
              </button>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <caption className="sr-only">GHG Protocol Scope 3 完整 15 類別</caption>
                <thead>
                  <tr>
                    <th>編號</th>
                    <th>方向</th>
                    <th>類別名稱（中／英）</th>
                    <th>說明</th>
                    <th>代表性案例</th>
                  </tr>
                </thead>
                <tbody>
                  {SCOPE3_CATEGORIES.map((cat) => (
                    <tr key={cat.number}>
                      <td><strong>類別 {cat.number}</strong></td>
                      <td>{cat.direction}</td>
                      <td>
                        <strong>{cat.nameZh}</strong>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cat.nameEn}</div>
                      </td>
                      <td>{cat.shortDesc}</td>
                      <td>{cat.example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* === CHAPTER 3 === */}
      {chapter === 3 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* 單元一：組織邊界 */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20 }}>單元一：組織邊界（Organizational Boundary）</h2>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>切換三種方法並點擊不同營運單位，觀察納入比例的變化</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {[
                  { id: 'equity' as const, label: '股權比例法 (Equity Share)' },
                  { id: 'financial' as const, label: '財務控制法 (Financial Control)' },
                  { id: 'operational' as const, label: '營運控制法 (Operational Control)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`btn btn-sm ${theoryState.ch3SelectedBoundaryApproach === m.id ? 'btn-primary' : ''}`}
                    aria-pressed={theoryState.ch3SelectedBoundaryApproach === m.id}
                    onClick={() =>
                      setTheoryState((prev) => ({ ...prev, ch3SelectedBoundaryApproach: m.id }))
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="responsive-grid-4" style={{ gap: 12, marginBottom: 14 }}>
              {ORG_BOUNDARY_UNITS.map((u) => {
                const approach = theoryState.ch3SelectedBoundaryApproach;
                const includedPct =
                  approach === 'equity'
                    ? u.ownershipPct
                    : approach === 'financial'
                    ? u.financialControl
                      ? 100
                      : 0
                    : u.operationalControl
                    ? 100
                    : 0;
                const selected = theoryState.ch3SelectedOrgUnit === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setTheoryState((prev) => ({ ...prev, ch3SelectedOrgUnit: u.id }))
                    }
                    style={{
                      border: `2px solid ${selected ? 'var(--primary)' : 'var(--border)'}`,
                      borderRadius: 12,
                      padding: 14,
                      background: includedPct > 0 ? '#f0fdf9' : '#f7f7f7',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>{u.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                      持股 {u.ownershipPct}%・財務{u.financialControl ? '✓' : '✗'}・營運{u.operationalControl ? '✓' : '✗'}
                    </div>
                    <span className={`badge ${includedPct === 100 ? 'badge-ok' : includedPct > 0 ? 'badge-warn' : 'badge-muted'}`}>
                      納入比例：{includedPct}%
                    </span>
                  </button>
                );
              })}
            </div>

            <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: 14, fontSize: 13.5 }}>
              <strong>{activeOrgUnit.name}：</strong>{activeOrgUnit.desc}
              <div style={{ marginTop: 4, color: 'var(--text-muted)' }}>常見排放與認列說明：{activeOrgUnit.examples}</div>
            </div>
          </div>

          {/* 單元二～四：盤查邊界 & 簡化工廠排放源辨識 */}
          <div className="card">
            <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>單元二～四：盤查邊界與「先活動，再判斷 Scope」</h2>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--text-muted)' }}>
              <strong>組織邊界</strong>決定「哪些公司／廠區／單位」要納入；<strong>盤查邊界（Reporting Boundary）</strong>決定「這些單位內的哪些排放活動（Scope 1/2/3）」要納入。
              切記：<strong>先辨識排放活動，再判斷 Scope，而不是看到設備名稱就直接認定 Scope！</strong>
            </p>

            <div className="responsive-split" style={{ gap: 16 }}>
              <p className="theory-svg-hint">圖較寬時可左右滑動查看全圖。</p><div className="theory-svg-scroll"><svg viewBox="0 0 580 250" style={{ width: '100%', background: '#f0f7f4', borderRadius: 12, border: '1px solid var(--border)' }}>
                <rect x="20" y="20" width="540" height="210" rx="14" fill="#ffffff" stroke="#94b8a8" strokeDasharray="6 4" strokeWidth="2" />
                <text x="36" y="42" fontSize="12" fill="#4b6155" fontWeight="700">點擊設施節點，辨識排放活動與 Scope</text>
                {FACTORY_DIAG_NODES.map((n) => {
                  const sel = selectedDiagNode === n.id;
                  return (
                    <g key={n.id} onClick={() => setSelectedDiagNode(n.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedDiagNode(n.id); } }} tabIndex={0} role="button" aria-label={`設施節點：${n.label}`} aria-pressed={sel} style={{ cursor: 'pointer' }}>
                      <rect
                        x={n.x - 62}
                        y={n.y - 24}
                        width="124"
                        height="48"
                        rx="10"
                        fill={sel ? '#0f766e' : '#e6f4f1'}
                        stroke={sel ? '#0f766e' : '#0d9488'}
                        strokeWidth="2"
                      />
                      <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill={sel ? '#ffffff' : '#134e4a'}>
                        {n.label}
                      </text>
                    </g>
                  );
                })}
              </svg></div>

              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }} aria-label="設施節點選擇（鍵盤替代）">
                  {FACTORY_DIAG_NODES.map((n) => (
                    <button key={n.id} type="button" className={`btn btn-sm ${selectedDiagNode === n.id ? 'btn-primary' : ''}`} aria-pressed={selectedDiagNode === n.id} onClick={() => setSelectedDiagNode(n.id)}>{n.label}</button>
                  ))}
                </div>
              <div style={{ background: 'var(--primary-light)', border: '1px solid #a7d7d0', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h4 style={{ margin: 0, fontSize: 16, color: 'var(--primary)' }}>{activeDiag.label}</h4>
                  <span className="badge badge-s2">{activeDiag.scope}</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 6 }}>排放源類別：{activeDiag.cat}</div>
                <p style={{ margin: 0, fontSize: 13.5 }}>{activeDiag.detail}</p>
              </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 理論段測試：完成第一、二章檢核後解鎖（首次固定題組、再測隨機） */}
      {chapter === 3 && <SectionTest section="theory" locked={theoryTestLocked} lockReason={theoryLockReason} />}
      {/* 章底下一步：讀完一章直接接下一章/前往盤查，不必回頂部找按鈕 */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
        {chapter < 3 ? (
          <button type="button" className="btn btn-primary" onClick={() => navigate({ page: 'theory', chapter: (chapter + 1) as 2 | 3 })}>
            下一章：{chapter === 1 ? '第二章 Scope 1、2、3（範疇一、二、三）' : '第三章 組織邊界與排放源辨識'}<ArrowRight size={15} />
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={() => navigate({ page: 'scene', scene: 'school', tab: 'area' })}>
              前往學校盤查<ArrowRight size={15} />
            </button>
            <button type="button" className="btn btn-primary" onClick={() => navigate({ page: 'scene', scene: 'factory', tab: 'area' })}>
              前往工廠盤查<ArrowRight size={15} />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
