import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import {
  SECTION_TEST_DRAW_COUNTS,
  SECTION_TEST_POOL_SIZES,
  buildSectionTest,
  nextSectionTestRecord,
  sanitizeSectionTestRecord,
  scoreSectionTest,
  sectionTestStorageKey,
  type SectionTestRecord,
  type SectionTestSection,
} from '../../data/tests/sectionTests';
import { getSessionCode, logEvent } from '../../services/eventLogger';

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
): void {
  try {
    localStorage.setItem(sectionTestStorageKey(section, sessionCode), JSON.stringify(record));
  } catch {
    // 存不進去（容量滿／隱私模式）不擋作答，畫面仍顯示本次與首次成績。
  }
}

function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000);
}

/**
 * 每段後測試（理論＋測試、工廠＋測試、學校＋測試）：
 * 隨機抽題、數字湊整；全部作答才能送出，送出前不顯示對錯與講解
 * （不洩答案），送出後顯示分數與逐題講解，可再測一次換一組題。
 * 首次成績保留顯示，存 localStorage 且 key 含 session 代碼：
 * 換一位學生自動是新紀錄，不串人。
 */
export const SectionTest: React.FC<{ section: SectionTestSection }> = ({ section }) => {
  const [sessionCode, setSessionCode] = useState<string>(() => getSessionCode());
  const [seed, setSeed] = useState<number>(() => randomSeed());
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [record, setRecord] = useState<SectionTestRecord | null>(
    () => loadRecord(section, getSessionCode()),
  );
  const [prevSection, setPrevSection] = useState(section);
  const submittedRef = useRef(false);
  const sessionCodeRef = useRef(sessionCode);

  // 工廠/學校成果頁共用同一位置的元件，切換場景時 React 不卸載：
  // section 變了必須重置作答/送出狀態並換該段紀錄，否則上一段的
  // submitted 會讓這一段未作答就顯示講解（洩答案）且分數串場景。
  if (section !== prevSection) {
    setPrevSection(section);
    setSeed(randomSeed());
    setAnswers({});
    setSubmitted(false);
    submittedRef.current = false;
    setRecord(loadRecord(section, sessionCode));
  }

  const questions = useMemo(() => buildSectionTest(section, seed), [section, seed]);
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const allAnswered = answeredCount === questions.length;
  const score = scoreSectionTest(questions, answers);

  // 換一位學生（本分頁設定頁換人後回來會重新掛載；另一分頁換人則靠
  // storage/focus 同步）：session 代碼變了就換紀錄、換一組題，不串人。
  const syncSession = useCallback(() => {
    const code = getSessionCode();
    if (sessionCodeRef.current === code) return;
    sessionCodeRef.current = code;
    setSessionCode(code);
    setRecord(loadRecord(section, code));
    setSeed(randomSeed());
    setAnswers({});
    setSubmitted(false);
    submittedRef.current = false;
  }, [section]);

  useEffect(() => {
    const onStorage = () => syncSession();
    const onFocus = () => syncSession();
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
    };
  }, [syncSession]);

  const submit = () => {
    if (submitted || submittedRef.current || !allAnswered) return;
    submittedRef.current = true;
    const total = questions.length;
    const { record: nextRecord, isFirstSubmission, firstScore, attemptCount } =
      nextSectionTestRecord(record, score, total);
    saveRecord(section, sessionCode, nextRecord);
    setRecord(nextRecord);
    setSubmitted(true);
    logEvent('section_test_submit', {
      section,
      score,
      total,
      firstScore,
      isFirstSubmission,
      attemptCount,
      questionIds: questions.map((q) => q.id),
    });
  };

  const retake = () => {
    // 新 seed 換題：保證題目組合與上一組不同（不只是 seed 不同），
    // 首次成績紀錄保留。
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
    submittedRef.current = false;
  };

  return (
    <div className="card" style={{ marginTop: 18 }}>
      <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>{TITLES[section]}</h2>
      <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-muted)' }}>
        學完這一段自己測一下：從題庫隨機抽 {SECTION_TEST_DRAW_COUNTS[section]} 題
        （題庫共 {SECTION_TEST_POOL_SIZES[section]} 題），題序、選項順序與數字都會變，
        數字都是湊整的簡單數字。全部作答後按「送出」看分數與逐題講解；
        送出前不會顯示答案。首次成績會保留，再測一次換一組題、首次成績不變。
        {record && (
          <>
            {' '}首次成績：{record.firstScore} / {record.firstTotal}
            （已測 {record.attemptCount} 次）。
          </>
        )}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {questions.map((q, idx) => {
          const chosen = answers[q.id];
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
                {q.options.map((option, optIdx) => (
                  <button
                    key={`${q.id}-${optIdx}`}
                    type="button"
                    aria-pressed={chosen === optIdx}
                    disabled={submitted}
                    className={`btn btn-sm ${chosen === optIdx ? 'btn-primary' : ''}`}
                    style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '9px 12px' }}
                    onClick={() => {
                      if (submitted) return;
                      setAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                    }}
                  >
                    {'ABCD'[optIdx]}. {option}
                    {submitted && optIdx === q.correctIndex ? '（正確答案）' : ''}
                  </button>
                ))}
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
            <strong style={{ fontSize: 15 }}>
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
