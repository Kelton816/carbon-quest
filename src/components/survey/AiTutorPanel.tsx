import React from 'react';
import { Sparkles } from 'lucide-react';
import { answerFingerprint, useGame } from '../../contexts/GameContext';
import { useHintMode } from './useHintMode';
import type { EmissionSourceDefinition, SceneId } from '../../types';
import { isEntryPassed } from '../../engine/inventoryAudit/inventoryAuditor';

interface Props {
  sceneId: SceneId;
  source: EmissionSourceDefinition | null;
}

/**
 * AI 助教面板：放在調查表左欄（已知調查資料下方），右欄專心填表。
 * 回覆針對學生實際錯的每一題逐項引導，內容完整顯示、可捲動。
 */
export const AiTutorPanel: React.FC<Props> = ({ sceneId, source }) => {
  const { aiTutor, askAiTutor, getEntry } = useGame();
  // hooks 一律在 early return 前呼叫：source 由 null 變有值（或反之）
  // 時 hooks 數量不可改變，否則 React 會報錯/狀態錯位。
  const aiOn = useHintMode() === 'ai';
  if (!source) return null;
  const entry = getEntry(sceneId, source.id);
  const issueCount = entry.feedback && !entry.feedback.passed ? entry.feedback.issues.length : 0;
  // 只顯示對應目前答案的回覆：改答案或切題後，舊回覆不顯示在新答案上。
  // 以純答案指紋比對：同答案重送（attempts 改變）回覆仍顯示、按鈕仍標
  // 再問扣次，不讓學生以為沒問過而被默默再扣。
  const mine = aiTutor && aiTutor.sceneId === sceneId && aiTutor.sourceId === source.id &&
    (aiTutor.answerFingerprint ?? aiTutor.fingerprint) === answerFingerprint(entry, source) ? aiTutor : null;
  const passed = isEntryPassed(source, entry);

  return (
    <section className="ai-tutor-panel" aria-label="AI 助教">
      <div className="ai-tutor-header">
        <Sparkles size={16} />
        <h4>{aiOn ? 'AI 助教' : '固定提示'}</h4>
        {issueCount > 0 && <span className="ai-tutor-badge">這次有 {issueCount} 項要修正</span>}
      </div>
      <p className="ai-tutor-intro">
        {passed
          ? '這一題已通過檢查，不需要再問助教；想複習可看調查表下方的計算／解題步驟。'
          : issueCount > 0
          ? '按下方按鈕，助教會針對你這次錯的每一題逐項引導，不直接給答案。'
          : entry.feedback
            ? '卡住時按下方按鈕，助教會依你目前的作答給引導提示，不直接給答案。'
            : '先填完並點「提交並檢查此項目」，之後才能問助教；助教會針對錯的題目逐項引導，不直接給答案。'}
      </p>
      <button
        type="button"
        className="btn btn-primary ai-tutor-ask"
        onClick={() => void askAiTutor(sceneId, source)}
        disabled={mine?.loading || passed}
      >
        <Sparkles size={15} />
        {passed
          ? '已通過，不需再問'
          : mine?.loading
          ? (mine.aiPending ? 'AI 助教等待中…' : '思考中…')
          : mine && mine.label === 'AI 助教' && mine.text
            ? '同一答案已回覆，再問一次（會再扣 1 次）'
            : issueCount > 0 ? `針對這 ${issueCount} 項問${aiOn ? ' AI 助教' : '提示'}` : `問${aiOn ? ' AI 助教' : '提示'}`}
      </button>
      {mine && mine.text && (
        <div className="ai-tutor-reply" aria-live="polite">
          <strong>{mine.label}：</strong>
          <div style={{ whiteSpace: 'pre-line' }}>{mine.text}</div>
        </div>
      )}
      {mine?.loading && !mine.text && <div className="ai-tutor-reply" aria-live="polite">助教思考中…</div>}
    </section>
  );
};
