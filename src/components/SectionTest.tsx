import React, { useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import {
  pickSectionTest, scoreSectionTest, SectionTestId,
} from '../data/sectionTests';

const TITLES: Record<SectionTestId, string> = {
  theory: '理論段測試（隨機抽 5 題）',
  factory: '工廠段測試（隨機抽 5 題）',
  school: '學校段測試（隨機抽 5 題）',
};

/**
 * Per-section 測試（理論＋測試、工廠＋測試、學校＋測試）：
 * 本地狀態、不持久化，選完按檢查看分數與解析，可換一組題目重練。
 */
export const SectionTest: React.FC<{ section: SectionTestId }> = ({ section }) => {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000_000));
  const questions = useMemo(() => pickSectionTest(section, seed), [section, seed]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const answered = questions.filter((item) => answers[item.id]).length;
  const score = scoreSectionTest(questions, answers);

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 20 }}>{TITLES[section]}</h2>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            setSeed(Math.floor(Math.random() * 1_000_000_000));
            setAnswers({});
            setChecked(false);
          }}
        >
          換一組題目
        </button>
      </div>
      <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--text-muted)' }}>
        學完這一段自己測一下：5 題隨機抽、數字都是簡單整數。全部選完按「檢查答案」看分數，錯的看解析再想想。
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {questions.map((item, idx) => {
          const chosen = answers[item.id] ?? '';
          const isCorrect = checked && chosen === item.correctOptionId;
          return (
            <div key={item.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14, background: 'var(--surface-alt)' }}>
              <div style={{ fontWeight: 700, marginBottom: 10 }}>Q{idx + 1}. {item.question}</div>
              <div className="responsive-grid-2" style={{ gap: 8 }}>
                {item.options.map((opt, optIdx) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={chosen === opt.id}
                    className={`btn btn-sm ${chosen === opt.id ? 'btn-primary' : ''}`}
                    style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '9px 12px' }}
                    onClick={() => {
                      setAnswers((prev) => ({ ...prev, [item.id]: opt.id }));
                      setChecked(false);
                    }}
                  >
                    {'ABCD'[optIdx]}. {opt.text}
                  </button>
                ))}
              </div>
              {checked && (
                <div
                  style={{
                    marginTop: 10, padding: '10px 12px', borderRadius: 8,
                    background: isCorrect ? 'var(--green-light)' : 'var(--red-light)',
                    border: `1px solid ${isCorrect ? '#86efac' : '#fca5a5'}`,
                    fontSize: 13.5,
                  }}
                >
                  <span style={{ color: isCorrect ? 'var(--green)' : 'var(--red)', display: 'flex', gap: 6, alignItems: 'center' }}>
                    {isCorrect ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                    {isCorrect ? '正確！' : '答錯了。'}{item.explanation}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={answered < questions.length}
          onClick={() => setChecked(true)}
        >
          檢查答案（已答 {answered} / {questions.length}）
        </button>
        {checked && (
          <strong style={{ fontSize: 15 }}>
            本段測試得分：{score} / {questions.length}
            {score === questions.length ? '，全部正確！' : '，看解析訂正後可換一組再練。'}
          </strong>
        )}
      </div>
    </div>
  );
};
