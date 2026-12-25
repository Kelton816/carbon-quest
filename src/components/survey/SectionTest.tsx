import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Lock, XCircle } from 'lucide-react';
import {
  SECTION_TEST_DRAW_COUNTS,
  SECTION_TEST_FIRST_SEEDS,
  SECTION_TEST_POOL_SIZES,
  buildSectionTest,
  nextSectionTestRecord,
  sanitizeSectionTestRecord,
  scoreSectionTest,
  sectionTestDraftKey,
  sectionTestStorageKey,
  sectionTestViewKey,
  type SectionTestRecord,
  type SectionTestSection,
} from '../../data/tests/sectionTests';
import { getSessionCode, logEvent } from '../../services/eventLogger';
import { getHintModeInfo } from '../../services/hintProvider';

const TITLES: Record<SectionTestSection, string> = {
  theory: '理論段測試',
  factory: '工廠段測試',
  school: '學校段測試',
};

function loadRecord(section: SectionTestSection, sessionCode: string): SectionTestRecord | null {
  try {
    const raw = localStorage.getItem(sectionTestStorageKey(section, sessionCode));
    if (!raw) return null;
    return sanitizeSectionTestRecord(JSON.parse(raw), section);
  } catch {
    // 損壞存檔（JSON 壞掉／隱私模式）當作還沒測過，不白屏。
    return null;
  }
}

function saveRecord(
  section: SectionTestSection,
  sessionCode: string,
  record: SectionTestRecord,
): boolean {
  try {
    localStorage.setItem(sectionTestStorageKey(section, sessionCode), JSON.stringify(record));
    return localStorage.getItem(sectionTestStorageKey(section, sessionCode)) === JSON.stringify(record);
  } catch {
    return false;
  }
}

/** 未送出答案草稿：切頁/重新整理不遺失（同學生、同段才還原）。 */
interface SectionTestDraft { seed: number; answers: Record<string, number>; }
function loadDraft(section: SectionTestSection, sessionCode: string): SectionTestDraft | null {
  try {
    const raw = localStorage.getItem(sectionTestDraftKey(section, sessionCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SectionTestDraft>;
    if (!Number.isInteger(parsed.seed) || (parsed.seed as number) < 0 || (parsed.seed as number) > 2147483647 || !parsed.answers || typeof parsed.answers !== 'object') return null;
    const answers: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed.answers)) {
      if (/^[A-Za-z0-9_-]{1,64}$/.test(k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 3) answers[k] = v as number;
    }
    return { seed: parsed.seed as number, answers };
  } catch { return null; }
}
function saveDraft(section: SectionTestSection, sessionCode: string, draft: SectionTestDraft | null): boolean {
  try {
    if (draft === null || Object.keys(draft.answers).length === 0) localStorage.removeItem(sectionTestDraftKey(section, sessionCode));
    else localStorage.setItem(sectionTestDraftKey(section, sessionCode), JSON.stringify(draft));
    return true;
  } catch { return false; }
}

function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000);
}

/** 還沒送出過（無紀錄）用固定 seed 首次題組；已送出過再測用隨機 seed。 */
function seedForRecord(section: SectionTestSection, record: SectionTestRecord | null): number {
  return record === null ? SECTION_TEST_FIRST_SEEDS[section] : randomSeed();
}

export interface SectionTestProps {
  section: SectionTestSection;
  /** 工廠/學校未完成盤查時由 ScenePage 傳入鎖定：不顯示題目、不能作答。 */
  locked?: boolean;
  /** 鎖定說明（完成條件與目前進度），locked 時顯示。 */
  lockReason?: string;
}

/**
 * 每段後測試（理論＋測試、工廠＋測試、學校＋測試）：
 * 首次作答固定題組（固定 seed，AI 組與固定提示組兩組同題、同題序、
 * 同選項順序、同數字），送出後再測才隨機換一組題；數字湊整。
 * 全部作答才能送出，送出前不顯示對錯與講解（不洩答案），送出後
 * 選項凍結不可改（答對綠色、答錯所選紅色、正確答案綠色標示），
 * 顯示分數與逐題講解。首次成績持久化保留、第一次計分，再測不改
 * 首次成績。紀錄存 localStorage 且 key 含 session 代碼：換一位學生
 * 自動是新紀錄，不串人。工廠/學校段未完成盤查前 locked，不可先測。
 */
export const SectionTest: React.FC<SectionTestProps> = ({ section, locked = false, lockReason }) => {
  const [sessionCode, setSessionCode] = useState<string>(() => getSessionCode());
  const [record, setRecord] = useState<SectionTestRecord | null>(
    () => loadRecord(section, getSessionCode()),
  );
  const [seed, setSeed] = useState<number>(() => {
    const code = getSessionCode();
    const rec = loadRecord(section, code);
    const draft = loadDraft(section, code);
    // 首次作答草稿 seed 必須是固定 seed 才還原（防竄改換題組）；
    // 已測過再測草稿用其隨機 seed 還原同一組題。
    if (draft && (rec !== null || draft.seed === SECTION_TEST_FIRST_SEEDS[section])) return draft.seed;
    return seedForRecord(section, rec);
  });
  const [answers, setAnswers] = useState<Record<string, number>>(() => {
    const code = getSessionCode();
    const rec = loadRecord(section, code);
    const draft = loadDraft(section, code);
    if (draft && (rec !== null || draft.seed === SECTION_TEST_FIRST_SEEDS[section])) return draft.answers;
    return {};
  });
  const [saveWarning, setSaveWarning] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [submitted, setSubmitted] = useState(false);
  // 送出當下凍結的答案快照：分數與紅綠標示只認快照，送出後任何
  // 狀態變動（連點、雙分頁、程式誤觸）都改不了已送出的分數。
  const [submittedAnswers, setSubmittedAnswers] = useState<Record<string, number> | null>(null);
  const [prevSection, setPrevSection] = useState(section);
  const submittedRef = useRef(false);
  const sessionCodeRef = useRef(sessionCode);
  // 段測曝光：題目第一次顯示就記 section_test_view（同學生同段同 seed
  // 只記一次），研究可分辨「先看題查完才送」與正常作答、算作答時長。
  const viewedKeyRef = useRef('');
  const viewedAtRef = useRef<number | null>(null);

  // 工廠/學校成果頁共用同一位置的元件，切換場景時 React 不卸載：
  // section 變了必須重置作答/送出狀態並換該段紀錄，否則上一段的
  // submitted 會讓這一段未作答就顯示講解（洩答案）且分數串場景。
  if (section !== prevSection) {
    const nextRecord = loadRecord(section, sessionCode);
    const draft = loadDraft(section, sessionCode);
    const draftOk = draft && (nextRecord !== null || draft.seed === SECTION_TEST_FIRST_SEEDS[section]);
    setPrevSection(section);
    setSeed(draftOk ? draft.seed : seedForRecord(section, nextRecord));
    setAnswers(draftOk ? draft.answers : {});
    setSubmitted(false);
    setSubmittedAnswers(null);
    submittedRef.current = false;
    setRecord(nextRecord);
  }

  const questions = useMemo(() => buildSectionTest(section, seed), [section, seed]);
  const displayAnswers = submittedAnswers ?? answers;
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const allAnswered = answeredCount === questions.length;
  const score = scoreSectionTest(questions, displayAnswers);

  // 換一位學生（本分頁設定頁換人後回來會重新掛載；另一分頁換人則靠
  // storage/focus 同步）：session 代碼變了就換紀錄、回到該學生自己的
  // 首次固定題組（或再測隨機題），不串人、舊成績不帶過來。
  const syncSession = useCallback(() => {
    const code = getSessionCode();
    if (sessionCodeRef.current === code) {
      // 同一位學生、另一分頁已送出段測：同步 record（首次成績/次數），
      // 本分頁未送出的答案不動；若本分頁還沒送出而對方已完成首次，
      // 顯示的首次成績即時更新，不再顯示「首次作答固定題組」舊文案。
      const stored = loadRecord(section, code);
      setRecord((prev) => {
        if (!stored) return prev;
        if (!prev || stored.attemptCount > prev.attemptCount) return stored;
        return prev;
      });
      return;
    }
    sessionCodeRef.current = code;
    setSessionCode(code);
    const nextRecord = loadRecord(section, code);
    const draft = loadDraft(section, code);
    const draftOk = draft && (nextRecord !== null || draft.seed === SECTION_TEST_FIRST_SEEDS[section]);
    setRecord(nextRecord);
    setSeed(draftOk ? draft.seed : seedForRecord(section, nextRecord));
    setAnswers(draftOk ? draft.answers : {});
    setSubmitted(false);
    setSubmittedAnswers(null);
    submittedRef.current = false;
  }, [section]);

  // 未送出答案即時存草稿：切頁、重新整理、誤關分頁後回來可續答；
  // 送出後清除草稿。存檔失敗顯示警告（不靜默遺失）。
  useEffect(() => {
    if (submitted) return;
    if (!saveDraft(section, sessionCode, { seed, answers })) setSaveWarning(true); else setSaveWarning(false);
  }, [section, sessionCode, seed, answers, submitted]);

  useEffect(() => {
    if (locked || submitted) return;
    // 曝光去重持久化：同學生同段同 seed 只記一次（切頁/重新整理/
    // 另一分頁送出同步 record 都不重記）；題卡捲入視窗才算曝光，
    // durationMs 自首次曝光起算（存 localStorage，重新整理不重置）。
    const key = `${sessionCode}:${section}:${seed}`;
    if (viewedKeyRef.current !== key) viewedAtRef.current = null;
    const storageKey = sectionTestViewKey(section, sessionCode, seed);
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const at = Number(stored);
        if (Number.isFinite(at) && at > 0) viewedAtRef.current = at;
        viewedKeyRef.current = key;
        return;
      }
    } catch { /* 儲存不可用退回記憶體去重 */ }
    if (viewedKeyRef.current === key) return;
    // 記曝光一次（同去重邏輯）：捲入視窗才記；瀏覽器沒有
    // IntersectionObserver 時備援為掛載即記，否則永遠不記
    // section_test_view、送出 durationMs 恆為 null。
    const markViewed = () => {
      if (viewedKeyRef.current === key) return;
      viewedKeyRef.current = key;
      const now = Date.now();
      viewedAtRef.current = now;
      try { localStorage.setItem(storageKey, String(now)); } catch { /* 記憶體標記仍擋本分頁重複 */ }
      const aiModeInfo = getHintModeInfo();
      logEvent('section_test_view', {
        section,
        seed,
        questionIds: questions.map((q) => q.id),
        isFirstAttempt: record === null,
        attemptCount: (record?.attemptCount ?? 0) + 1,
        aiMode: aiModeInfo.mode,
        aiModeSource: aiModeInfo.source,
        sessionCode,
      });
    };
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      markViewed();
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      markViewed();
    }, { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [locked, submitted, sessionCode, section, seed, record, questions]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === sectionTestStorageKey(section, sessionCodeRef.current) ||
          e.key?.startsWith('carbon-quest-session-code')) syncSession();
    };
    const onFocus = () => syncSession();
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
    };
  }, [syncSession]);

  const submit = () => {
    if (locked || submitted || submittedRef.current || !allAnswered) return;
    // 送出入口核對代碼：另一分頁已換學生而本分頁尚未同步時，
    // 不可把舊學生答案記到新代碼（或反之）；先同步清狀態再擋下。
    if (getSessionCode() !== sessionCodeRef.current) {
      syncSession();
      return;
    }
    submittedRef.current = true;
    const frozenAnswers = Object.fromEntries(questions.filter((q) => answers[q.id] !== undefined).map((q) => [q.id, answers[q.id]]));
    const frozenScore = scoreSectionTest(questions, frozenAnswers);
    const total = questions.length;
    // 送出前重讀持久化紀錄：另一分頁已先送出首次成績時以較多
    // 次數者為準，首次成績不被本分頁的舊狀態覆寫（第一次計分）。
    const stored = loadRecord(section, sessionCode);
    const base = stored && (!record || stored.attemptCount >= record.attemptCount)
      ? stored : record;
    const { record: nextRecord, isFirstSubmission, firstScore, attemptCount } =
      nextSectionTestRecord(base, frozenScore, total, seed);
    if (!saveRecord(section, sessionCode, nextRecord)) setSaveWarning(true);
    saveDraft(section, sessionCode, null);
    setRecord(nextRecord);
    setSubmittedAnswers(frozenAnswers);
    setSubmitted(true);
    const aiModeInfo = getHintModeInfo();
    logEvent('section_test_submit', {
      section,
      score: frozenScore,
      total,
      firstScore,
      isFirstSubmission,
      attemptCount,
      questionIds: questions.map((q) => q.id),
      answers: frozenAnswers,
      seed,
      durationMs: viewedAtRef.current === null ? null : Math.max(0, Date.now() - viewedAtRef.current),
      durationOver24h: viewedAtRef.current !== null && Date.now() - viewedAtRef.current > 86400000,
      aiMode: aiModeInfo.mode,
      aiModeSource: aiModeInfo.source,
      sessionCode,
    });
  };

  const retake = () => {
    if (locked) return;
    // 再測隨機 seed 換題：保證題目組合與上一組不同（不只是 seed
    // 不同），首次成績紀錄保留。首次固定題組只用於第一次作答。
    const currentIds = questions.map((q) => q.id).join(',');
    let next = randomSeed();
    for (let i = 0; i < 20; i++) {
      if (next !== seed &&
          buildSectionTest(section, next).map((q) => q.id).join(',') !== currentIds) break;
      next = randomSeed();
    }
    setSeed(next);
    setAnswers({});
    setSubmitted(false);
    setSubmittedAnswers(null);
    submittedRef.current = false;
    // 再測捲回段測卡片頂部（新題組從 Q1 開始看，不停在舊講解位置）。
    requestAnimationFrame(() => cardRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  if (locked) {
    return (
      <div className="card" style={{ marginTop: 18 }} ref={cardRef}>
        <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>{TITLES[section]}</h2>
        <div
          role="note"
          style={{
            display: 'flex', gap: 8, alignItems: 'flex-start',
            padding: '12px 14px', borderRadius: 8,
            background: 'var(--surface-alt)', border: '1px solid var(--border)',
            fontSize: 13.5, color: 'var(--text-muted)',
          }}
        >
          <Lock size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {lockReason ?? '完成本場景全部盤查項目並送出 Scope 3 適用性判斷後，才能作答段後測試。'}
            {record && (
              <> 首次成績：{record.firstScore} / {record.firstTotal}（已測 {record.attemptCount} 次），解鎖後可再測一次，首次成績不變。</>
            )}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginTop: 18 }} ref={cardRef}>
      <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>{TITLES[section]}</h2>
      <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-muted)' }}>
        學完這一段自己測一下：{record === null
          ? `首次作答是固定題組（共 ${SECTION_TEST_DRAW_COUNTS[section]} 題，大家同題），`
          : `從題庫隨機抽 ${SECTION_TEST_DRAW_COUNTS[section]} 題（題庫共 ${SECTION_TEST_POOL_SIZES[section]} 題），題序、選項順序與數字都會變，`}
        數字都是湊整的簡單數字。全部作答後按「送出」看分數與逐題講解；
        送出前不會顯示答案，未送出的答案會自動暫存在此瀏覽器（切頁回來可續答）；送出後答案凍結不能更改。首次成績會保留，
        再測一次換一組題、首次成績不變。
        {record && (
          <>
            {' '}首次成績：{record.firstScore} / {record.firstTotal}
            （已測 {record.attemptCount} 次）。
          </>
        )}
      </p>
      {saveWarning && (
        <div role="alert" style={{ margin: '0 0 12px', padding: '10px 14px', borderRadius: 8, background: '#fef3c7', border: '1px solid #f59e0b', color: '#92400e', fontSize: 13.5 }}>
          ⚠ 段測紀錄存檔失敗（瀏覽器儲存空間不足或隱私模式）：本次成績與未送出答案只保留在這個分頁，重新整理或關閉分頁會遺失。請先不要關閉，並通知老師或清除瀏覽器空間。
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {questions.map((q, idx) => {
          const chosen = displayAnswers[q.id];
          const isCorrect = submitted && chosen === q.correctIndex;
          return (
            <div
              key={q.id}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 10,
                padding: 14,
                background: 'var(--surface-alt)',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 10 }}>
                Q{idx + 1}. {q.prompt}
              </div>
              <div className="responsive-grid-2" style={{ gap: 8 }}>
                {q.options.map((option, optIdx) => {
                  const isChosen = chosen === optIdx;
                  const isAnswer = optIdx === q.correctIndex;
                  // 送出後紅綠標示：正確答案綠色、答錯所選紅色；
                  // 未選的錯誤選項維持中性。disabled 預設半透明，
                  // 送出後拉回不透明讓顏色看得清楚。
                  const submittedStyle: React.CSSProperties = submitted
                    ? isAnswer
                      ? {
                          background: 'var(--green-light)',
                          borderColor: 'var(--green)',
                          color: 'var(--green)',
                          opacity: 1,
                          fontWeight: 700,
                        }
                      : isChosen
                        ? {
                            background: 'var(--red-light)',
                            borderColor: 'var(--red)',
                            color: 'var(--red)',
                            opacity: 1,
                            fontWeight: 700,
                          }
                        : { opacity: 0.65 }
                    : {};
                  return (
                    <button
                      key={`${q.id}-${optIdx}`}
                      type="button"
                      aria-pressed={isChosen}
                      disabled={submitted}
                      className={`btn btn-sm ${!submitted && isChosen ? 'btn-primary' : ''}`}
                      style={{
                        justifyContent: 'flex-start', textAlign: 'left',
                        padding: '9px 12px', ...submittedStyle,
                      }}
                      onClick={() => {
                        if (submitted || submittedRef.current) return;
                        setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                      }}
                    >
                      {'ABCD'[optIdx]}. {option}
                      {submitted && isAnswer ? '（正確答案）' : ''}
                      {submitted && isChosen && !isAnswer ? '（你的答案）' : ''}
                    </button>
                  );
                })}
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
                  <span
                    style={{
                      color: isCorrect ? 'var(--green)' : 'var(--red)',
                      display: 'flex',
                      gap: 6,
                      alignItems: 'flex-start',
                    }}
                  >
                    {isCorrect ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                    <span>{isCorrect ? '正確！' : '答錯了。'}{q.explanation}</span>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {!submitted ? (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!allAnswered}
            onClick={submit}
          >
            送出（已答 {answeredCount} / {questions.length}）
          </button>
        ) : (
          <>
            <strong role="status" style={{ fontSize: 15 }}>
              本次得分：{score} / {questions.length}
              {record ? `・首次成績：${record.firstScore} / ${record.firstTotal}` : ''}
              {score === questions.length ? '，全部正確！' : '，看講解訂正後可再測一次。'}
            </strong>
            <button type="button" className="btn btn-sm" onClick={retake}>
              再測一次（換一組題）
            </button>
          </>
        )}
      </div>
    </div>
  );
};
