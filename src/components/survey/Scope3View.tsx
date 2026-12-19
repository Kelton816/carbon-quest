import React from 'react';
import { AlertCircle, CheckCircle2, FileText, Info } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { SCOPE3_CATEGORIES } from '../../data/theory/theoryData';
import { SceneId } from '../../types';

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
    guideMode,
    openSourceModal,
  } = useGame();

  const { sources } = getSceneData(sceneId);
  const docSources = sources.filter((s) => !!s.documentRef);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {guideMode && (
        <div className="guide-banner">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Scope 3 單據與價值鏈調查：</strong>
            Scope 3 排放源不一定有對應的 3D 設備。請閱讀以下模擬採購單、運輸單據、差旅及廢棄物聯單，點擊開啟調查表填寫計算，並於下方檢視完整 15 類適用性判定（不強迫計算不適用之類別）。
          </div>
        </div>
      )}

      {/* 模擬單據卡片 */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>組織單據資料調查（點擊開啟調查表）</h3>
          <button type="button" className="btn btn-sm" onClick={() => openSourceModal('ghg_protocol_scope3')}>
            查看 Scope 3 標準依據
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          {docSources.map((src) => {
            const doc = src.documentRef!;
            const entry = getEntry(sceneId, src.id);
            return (
              <div
                key={src.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 14,
                  background: entry.status === 'passed' ? '#f4fcf6' : 'var(--surface-alt)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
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
                  {entry.status === 'passed' ? (
                    <span className="badge badge-ok"><CheckCircle2 size={12} /> 已通過</span>
                  ) : entry.status === 'error' ? (
                    <span className="badge badge-err"><AlertCircle size={12} /> 待修正</span>
                  ) : (
                    <span className="badge badge-muted">未完成</span>
                  )}
                </div>

                <div style={{ fontSize: 13 }}>{doc.summary}</div>

                <div style={{ background: '#ffffff', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', fontSize: 12.5 }}>
                  {doc.details.map((d) => (
                    <div key={d.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ color: 'var(--text-muted)' }}>{d.label}</span>
                      <strong>{d.value}</strong>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openSurvey(src.id)}>
                    <FileText size={14} />
                    {entry.status === 'passed' ? '檢視／修改調查表' : '開啟單據調查表'}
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
          Scope 3 完整 15 類別適用性檢核（{sceneId === 'factory' ? '一般工廠' : '明德示範大學'}）
        </h3>
        <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-muted)' }}>
          依據組織實際活動與邊界區分「適用 / 不適用 / 尚待判斷」。不適用之類別不需強行編造排放量。
        </p>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>類別</th>
                <th>名稱</th>
                <th>建議判定</th>
                <th>您的判斷</th>
                <th>判定原因說明</th>
              </tr>
            </thead>
            <tbody>
              {SCOPE3_CATEGORIES.map((cat) => {
                const suggested = sceneId === 'factory' ? cat.factoryStatus : cat.schoolStatus;
                const reason = sceneId === 'factory' ? cat.factoryReason : cat.schoolReason;
                const chosen = sceneStates[sceneId].selectedScope3Assessments[cat.number] ?? '';

                return (
                  <tr key={cat.number}>
                    <td><strong>類別 {cat.number}</strong></td>
                    <td>
                      <strong>{cat.nameZh}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{cat.nameEn}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          suggested === '適用' ? 'badge-ok' : suggested === '尚待判斷' ? 'badge-warn' : 'badge-muted'
                        }`}
                      >
                        {suggested}
                      </span>
                    </td>
                    <td>
                      <select
                        className="form-control"
                        style={{ padding: '4px 8px', fontSize: 12.5, minWidth: 110 }}
                        value={chosen}
                        onChange={(e) =>
                          setScope3Assessment(
                            sceneId,
                            cat.number,
                            e.target.value as '適用' | '不適用' | '尚待判斷' | ''
                          )
                        }
                      >
                        <option value="">待選擇</option>
                        <option value="適用">適用</option>
                        <option value="不適用">不適用</option>
                        <option value="尚待判斷">尚待判斷</option>
                      </select>
                    </td>
                    <td style={{ fontSize: 12.5 }}>{reason}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
