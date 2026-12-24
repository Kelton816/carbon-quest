import React from 'react';
import { AlertCircle, CheckCircle2, FileText, Info } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { SCOPE3_APPLICABILITY_PRINCIPLE, SCOPE3_CATEGORIES, SCOPE3_SCENE_FACTS } from '../../data/theory/theoryData';
import { SceneId } from '../../types';
import { isEntryPassed } from '../../engine/inventoryAudit/inventoryAuditor';
import { scoreScope3Assessments } from '../../engine/validation/exclusionScoring';

interface Props {
  sceneId: SceneId;
}

export const Scope3View: React.FC<Props> = ({ sceneId }) => {
  const {
    getSceneData,
    getEntry,
    openSurvey,
    sceneStates,
    setScope3Assessment,
    scope3Submissions,
    submitScope3Assessments,
    guideMode,
    openSourceModal,
  } = useGame();

  const { sources } = getSceneData(sceneId);
  const docSources = sources.filter((s) => !!s.documentRef);
  // 送出狀態存在 GameContext 並隨進度存 localStorage：離開分頁再回來不消失。
  // 未送出／改了未重新送出前不顯示對錯，避免逐格試答案；送出後只顯示對錯，
  // 不直接給正確判定照抄（答對的類別才附判定原因說明）。
  const submission = scope3Submissions[sceneId];
  const assessmentsSubmitted = submission.submitted && !submission.needsResubmit;
  const allAssessed = SCOPE3_CATEGORIES.every(
    (cat) => sceneStates[sceneId].selectedScope3Assessments[cat.number]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {guideMode && (
        <div className="guide-banner">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>GHG Protocol Scope 3（範疇三）單據與價值鏈調查：</strong>
            Scope 3 排放源不一定有對應的實體設備。請閱讀以下模擬採購單、運輸單據、差旅及廢棄物聯單，點擊開啟調查表填寫計算，並於下方檢視完整 15 類適用性判定（不強迫計算不適用之類別）。
          </div>
        </div>
      )}

      {/* 模擬單據卡片 */}
      <div className="card">
        <div className="scope3-doc-header">
          <h3 style={{ margin: 0, fontSize: 18 }}>組織單據資料調查（點擊開啟調查表）</h3>
          <button type="button" className="btn btn-sm" onClick={() => openSourceModal('ghg_protocol_scope3')}>
            查看 Scope 3 標準依據
          </button>
        </div>

        <div className="scope3-doc-grid">
          {docSources.map((src) => {
            const doc = src.documentRef!;
            const entry = getEntry(sceneId, src.id);
            return (
              <div
                key={src.id}
                className="scope3-doc-card"
                style={{
                  background: isEntryPassed(src, entry) ? '#f4fcf6' : 'var(--surface-alt)',
                }}
              >
                <div className="scope3-doc-card-head">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <span className="badge badge-s3">{doc.docType}</span>
                      <span className="badge badge-muted">{doc.docNo}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{doc.docTitle}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      日期：{doc.date} ｜ 單位／廠商：{doc.vendorOrUnit}
                    </div>
                  </div>
                  {isEntryPassed(src, entry) ? (
                    <span className="badge badge-ok"><CheckCircle2 size={12} /> 已通過</span>
                  ) : entry.status === 'error' && (entry.feedback?.issues.length ?? 0) > 0 ? (
                    <span className="badge badge-err"><AlertCircle size={12} /> 待修正</span>
                  ) : (
                    <span className="badge badge-muted">未完成</span>
                  )}
                </div>

                <div style={{ fontSize: 13 }}>{doc.summary}</div>

                <div className="scope3-doc-details">
                  {doc.details.map((d) => (
                    <div key={d.label} className="scope3-doc-detail-row">
                      <span>{d.label}</span>
                      <strong>{d.value}</strong>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openSurvey(src.id)}>
                    <FileText size={14} />
                    {isEntryPassed(src, entry) ? '檢視／修改調查表' : '開啟單據調查表'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 完整 15 類 Scope 3 適用性判定表 */}
      <div className="card">
        <h3 style={{ margin: '0 0 6px', fontSize: 18 }}>
          GHG Protocol Scope 3（範疇三）完整 15 類別適用性檢核（{sceneId === 'factory' ? '精密製造股份有限公司' : '國立X大學'}）
        </h3>
        <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-muted)' }}>
          請先閱讀每一類的「場景資料」，再依據組織實際活動與邊界區分「適用 / 不適用 / 尚待判斷」：{SCOPE3_APPLICABILITY_PRINCIPLE}
          全部判斷完按「送出適用性判斷」後才會顯示每一類對錯（不直接給正確判定）；首次送出成績會被記錄，送出後若修改答案，必須重新送出才會再顯示對錯。
          排除判斷也計分：15 類逐類判分，判「不適用」判對才得分；該適用卻判不適用（亂排除）會扣分，不能全部判不適用拿分。
          資本財（GHG Protocol 類別 2）於購置年度全額認列，不依使用年限折舊攤提。
        </p>
        {submission.firstScore !== null && (
          <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-muted)' }}>
            首次送出成績：{submission.firstScore} / 15
            {assessmentsSubmitted && submission.lastScore !== null ? `・本次送出：${submission.lastScore} / 15` : ''}
            {assessmentsSubmitted ? (() => {
              const s = scoreScope3Assessments(sceneId, sceneStates[sceneId].selectedScope3Assessments);
              return `・排除判斷 ${s.exclusionCorrect}/${s.exclusionTotal} 類正確・亂排除 ${s.wrongExclusions.length} 類（該適用判不適用，已扣分）・F1 ${s.f1.toFixed(2)}`;
            })() : ''}
            {submission.needsResubmit ? '・已修改答案，請重新送出' : ''}
          </p>
        )}

        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="sr-only">GHG Protocol Scope 3 完整 15 類別適用性檢核</caption>
            <thead>
              <tr>
                <th>類別</th>
                <th>名稱</th>
                <th>場景資料</th>
                <th>您的判斷</th>
                {assessmentsSubmitted && <th>結果</th>}
                {assessmentsSubmitted && <th>說明</th>}
              </tr>
            </thead>
            <tbody>
              {SCOPE3_CATEGORIES.map((cat) => {
                const suggested = sceneId === 'factory' ? cat.factoryStatus : cat.schoolStatus;
                const reason = sceneId === 'factory' ? cat.factoryReason : cat.schoolReason;
                const chosen = sceneStates[sceneId].selectedScope3Assessments[cat.number] ?? '';

                return (
                  <tr key={cat.number}>
                    <td><strong>GHG Protocol 類別 {cat.number}</strong></td>
                    <td>
                      <strong>{cat.nameZh}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cat.nameEn}</div>
                    </td>
                    <td style={{ fontSize: 13, lineHeight: 1.6 }}>
                      {sceneId === 'factory'
                        ? SCOPE3_SCENE_FACTS[cat.number]?.factory
                        : SCOPE3_SCENE_FACTS[cat.number]?.school}
                    </td>
                    <td>
                      <select
                        aria-label={`GHG Protocol 類別 ${cat.number} ${cat.nameZh} 適用性判斷`}
                        className="form-control scope3-assessment-select"
                        value={chosen}
                        onChange={(e) => {
                          setScope3Assessment(
                            sceneId,
                            cat.number,
                            e.target.value as '適用' | '不適用' | '尚待判斷' | ''
                          );
                        }}
                      >
                        <option value="">待選擇</option>
                        <option value="適用">適用</option>
                        <option value="不適用">不適用</option>
                        <option value="尚待判斷">尚待判斷</option>
                      </select>
                    </td>
                    {assessmentsSubmitted && (
                      <td>
                        {chosen === suggested ? (
                          <span className="badge badge-ok"><CheckCircle2 size={12} /> 正確</span>
                        ) : (
                          <span className="badge badge-err"><AlertCircle size={12} /> 需再想</span>
                        )}
                      </td>
                    )}
                    {assessmentsSubmitted && (
                      <td className="scope3-assessment-note">
                        {chosen === suggested
                          ? reason
                          : '這一類的判斷還不正確，請依組織實際活動與邊界再想想；修改後需重新送出，才會再顯示對錯。'}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!allAssessed || assessmentsSubmitted}
            onClick={() => submitScope3Assessments(sceneId)}
          >
            {assessmentsSubmitted
              ? `已送出（本次 ${submission.lastScore ?? 0} / 15）`
              : !allAssessed
                ? '15 類全部判斷後才能送出'
                : submission.needsResubmit || submission.submissionCount > 0
                  ? '重新送出適用性判斷'
                  : '送出適用性判斷'}
          </button>
        </div>
      </div>
    </div>
  );
};
