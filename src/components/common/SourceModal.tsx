import React from 'react';
import { ExternalLink, FileCheck2, X } from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { EF_BY_ID } from '../../data/emission_factors/factors';
import { SOURCE_REGISTRY } from '../../data/source_registry/sources';
import { FACTORY_SOURCES } from '../../data/scenarios/factoryScenario';
import { SCHOOL_SOURCES } from '../../data/scenarios/schoolScenario';
import { factorOptionsForSource } from '../../engine/validation/factorOptions';
import { useDialogA11y } from './useDialogA11y';
import { formatFactorUnit } from '../../engine/unitConversion/unitConverter';

export const SourceModal: React.FC = () => {
  const { activeFactorSourceId, closeSourceModal } = useGame();
  const cardRef = React.useRef<HTMLDivElement>(null);
  useDialogA11y(Boolean(activeFactorSourceId), closeSourceModal, cardRef);
  if (!activeFactorSourceId) return null;

  // compare:<sourceId>：未選係數也能看全部選項的依據並排比較適用條件。
  const compareSource = activeFactorSourceId.startsWith('compare:')
    ? [...FACTORY_SOURCES, ...SCHOOL_SOURCES].find((item) => item.id === activeFactorSourceId.slice(8))
    : undefined;
  const compareFactors = compareSource
    ? factorOptionsForSource(compareSource).map((id) => EF_BY_ID[id]).filter(Boolean)
    : [];
  const factor = compareSource ? undefined : EF_BY_ID[activeFactorSourceId];
  const source = factor
    ? SOURCE_REGISTRY[factor.sourceId]
    : compareSource ? undefined : SOURCE_REGISTRY[activeFactorSourceId];

  if (!source && !factor && compareFactors.length === 0) return null;
  // 教學示例不稱官方：標題/連結依狀態如實標示，不冒充官方係數來源。
  const isTeachingExample = (factor?.status ?? source?.status) === '教學示例';

  const statusClass =
    (factor?.status ?? source?.status) === '已核實'
      ? 'badge-ok'
      : (factor?.status ?? source?.status) === '教學示例'
      ? 'badge-s3'
      : 'badge-warn';

  return (
    <div className="modal-backdrop" onClick={closeSourceModal} role="dialog" aria-modal="true">
      <div className="modal-card" ref={cardRef} tabIndex={-1} aria-label={compareSource ? "全部係數資料依據比較" : isTeachingExample ? "資料依據（教學示例，非官方係數）" : "資料依據與官方來源"} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <FileCheck2 size={20} color="#0f766e" />
              <h3 style={{ margin: 0, fontSize: 18 }}>{compareSource ? '全部係數資料依據比較' : isTeachingExample ? '資料依據（教學示例，非官方係數）' : '資料依據與官方來源'}</h3>
              {!compareSource && <span className={`badge ${statusClass}`}>{factor?.status ?? source?.status}</span>}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
{compareSource
                ? '本題全部係數選項並排比較：先看適用條件與單位，再決定選哪一個（尚未選擇也可以看）'
                : isTeachingExample
                  ? '此為教學示例係數，供課堂練習計算與判斷，不是官方公告係數；實務盤查請改用官方係數或供應商資料'
                  : '供教師與學生核對排放係數、法規版本、公告日期與適用範圍'}
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={closeSourceModal} aria-label="關閉視窗">
            <X size={16} />
          </button>
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '14px 0' }} />

        {compareFactors.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
            {compareFactors.map((f) => {
              const reg = SOURCE_REGISTRY[f.sourceId];
              return (
                <div key={f.id} style={{ background: 'var(--surface-alt)', padding: 12, borderRadius: 10, border: '1px solid var(--border)', fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{f.name}</strong>
                    <span className={`badge ${f.status === '已核實' ? 'badge-ok' : f.status === '教學示例' ? 'badge-s3' : 'badge-warn'}`}>{f.status}</span>
                  </div>
                  <div style={{ marginTop: 4 }}>{f.value} {formatFactorUnit(f.unit)}｜適用年度：{f.applicableYear}｜版本：{f.version}</div>
                  {f.tariffCondition && <div style={{ marginTop: 4, color: 'var(--blue)' }}><strong>適用條件：</strong>{f.tariffCondition}</div>}
                  <div style={{ marginTop: 4, color: 'var(--text-muted)' }}><strong>備註：</strong>{f.note}</div>
                  <div style={{ marginTop: 4, color: 'var(--text-muted)' }}>
                    來源：{reg ? `${reg.name}（${reg.issuer}，狀態：${reg.status}）` : f.sourceName}
                    {f.status === '教學示例' ? '——教學示例，非官方係數' : f.status === '待核實' ? '——待核實，實務使用前請再核對官方公告' : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {factor && (
          <div style={{ marginBottom: 16, background: 'var(--surface-alt)', padding: 14, borderRadius: 10, border: '1px solid var(--border)' }}>
            <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 15 }}>{factor.name}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, fontSize: 13, overflowWrap: 'anywhere' }}>
              <div><strong>數值：</strong>{factor.value} {formatFactorUnit(factor.unit)}</div>
              <div><strong>適用年度：</strong>{factor.applicableYear}</div>
              <div><strong>公告日期：</strong>{factor.announcementDate}</div>
              <div><strong>生效日期：</strong>{factor.effectiveDate}</div>
              <div><strong>版本：</strong>{factor.version}</div>
              <div><strong>GWP 依據：</strong>{factor.gwpVersion ?? '—'}</div>
              <div><strong>氣體類型：</strong>{factor.gasType}</div>
              <div><strong>最後核對：</strong>{factor.lastChecked}</div>
            </div>
            {factor.tariffCondition && (
              <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--blue)', background: 'var(--blue-light)', padding: '6px 10px', borderRadius: 6 }}>
                <strong>適用條件：</strong>{factor.tariffCondition}
              </div>
            )}
            <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--text-muted)' }}>
              <strong>備註：</strong>{factor.note}
            </div>
          </div>
        )}

        {source && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
            <div><strong>{source.status === '教學示例' ? '資料名稱（教學示例）：' : '官方文件名稱：'}</strong>{source.name}</div>
            <div><strong>來源核驗狀態：</strong>{source.status}{factor && factor.status !== source.status ? `（係數本身狀態：${factor.status}，以係數狀態為準）` : ''}</div>
            <div><strong>發布機關：</strong>{source.issuer}</div>
            <div><strong>資料類型：</strong>{source.type}</div>
            <div><strong>公告／修訂日期：</strong>{source.announcementDate}</div>
            <div><strong>版本說明：</strong>{source.version}</div>
            <div><strong>最後核對日期：</strong>{source.lastChecked}</div>
            <div style={{ background: '#f4f7f5', padding: 10, borderRadius: 8, fontSize: 13 }}>
              {source.notes}
            </div>
            <div style={{ marginTop: 8 }}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={15} />
                {source.status === '教學示例' ? '開啟參考網頁（非本係數官方來源）' : '開啟官方來源網頁'}
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
