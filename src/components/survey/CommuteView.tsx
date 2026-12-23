import React, { useState } from 'react';
import {
  Bike,
  Bus,
  Car,
  CheckCircle2,
  Footprints,
  Info,
  TrainFront,
  AlertCircle,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { useGame } from '../../contexts/GameContext';
import { EmissionSourceDefinition, SceneId } from '../../types';
import { isEntryPassed } from '../../engine/inventoryAudit/inventoryAuditor';

interface Props {
  sceneId: SceneId;
}

const MotorcycleIcon = React.forwardRef<SVGSVGElement, LucideProps>((props, ref) => (
  <svg ref={ref} viewBox="0 0 24 24" width={props.size ?? 24} height={props.size ?? 24} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" />
    <path d="M9 17h4l2-5h-4l-2-3H6m9 3 2-2h2l1 2m-7-3h-2" />
  </svg>
));

const MODE_ORDER: Array<{
  mode: NonNullable<EmissionSourceDefinition['commuteMode']>;
  label: string;
  Icon: LucideIcon;
}> = [
  { mode: 'walk', label: '步行', Icon: Footprints },
  { mode: 'bike', label: '自行車', Icon: Bike },
  { mode: 'motorcycle', label: '機車', Icon: MotorcycleIcon },
  { mode: 'car', label: '汽車', Icon: Car },
  { mode: 'bus', label: '公車', Icon: Bus },
  { mode: 'mrt', label: '捷運', Icon: TrainFront },
];

export const CommuteView: React.FC<Props> = ({ sceneId }) => {
  const { getSceneData, getEntry, openSurvey, guideMode } = useGame();
  const { sources } = getSceneData(sceneId);
  const [hoverId, setHoverId] = useState<string | null>(null);

  const empItems = sources.filter((s) => s.commuteGroup === 'employee');
  const stuItems = sources.filter((s) => s.commuteGroup === 'student');

  const renderRow = (title: string, desc: string, items: EmissionSourceDefinition[]) => (
    <div className="card">
      <div style={{ marginBottom: 12 }}>
        <h3 style={{ margin: '0 0 4px', fontSize: 18 }}>{title}</h3>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{desc}</span>
      </div>
      <div className="commute-row">
        {MODE_ORDER.map(({ mode, label, Icon }, modeIndex) => {
          const item = items.find((i) => i.commuteMode === mode);
          if (!item) return null;
          const entry = getEntry(sceneId, item.id);
          const isHover = hoverId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              className={`commute-card ${isEntryPassed(item, entry) ? 'passed' : entry.status === 'error' && (entry.feedback?.issues.length ?? 0) > 0 ? 'error' : ''}`}
              onClick={() => openSurvey(item.id)}
              onMouseEnter={() => setHoverId(item.id)}
              onMouseLeave={() => setHoverId(null)}
              onFocus={() => setHoverId(item.id)}
              onBlur={() => setHoverId(null)}
              aria-describedby={isHover ? `commute-tip-${item.id}` : undefined}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 14,
                  background: mode === 'walk' || mode === 'bike' ? 'var(--green-light)' : 'var(--blue-light)',
                  color: mode === 'walk' || mode === 'bike' ? 'var(--green)' : 'var(--blue)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={26} />
              </div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{label}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {item.commuteMeta?.headcount ?? 0} 人・單程 {item.commuteMeta?.oneWayKm ?? 0} km
              </div>
              {isEntryPassed(item, entry) ? (
                <span className="badge badge-ok">
                  <CheckCircle2 size={12} /> 已通過
                </span>
              ) : entry.status === 'error' && (entry.feedback?.issues.length ?? 0) > 0 ? (
                <span className="badge badge-err">
                  <AlertCircle size={12} /> 待修正
                </span>
              ) : (
                <span className="badge badge-muted">點擊調查</span>
              )}

              {isHover && (
                <div
                  id={`commute-tip-${item.id}`}
                  role="tooltip"
                  style={{
                    position: 'absolute',
                    bottom: 'calc(100% + 6px)',
                    // 邊緣卡片提示靠邊對齊，不超出畫面被裁切；中間卡片置中。
                    ...(modeIndex === 0
                      ? { left: 0, transform: 'none' }
                      : modeIndex === MODE_ORDER.length - 1
                        ? { right: 0, transform: 'none' }
                        : { left: '50%', transform: 'translateX(-50%)' }),
                    width: 'min(210px, calc(50vw - 28px))',
                    maxWidth: 'calc(100vw - 48px)',
                    background: 'rgba(18,32,26,0.94)',
                    color: '#fff',
                    padding: '8px 10px',
                    borderRadius: 8,
                    fontSize: 12,
                    textAlign: 'left',
                    zIndex: 60,
                    pointerEvents: 'none',
                  }}
                >
                  <div>人數：{item.commuteMeta?.headcount} 人</div>
                  <div>單程：{item.commuteMeta?.oneWayKm} km（年 {item.commuteMeta?.daysPerYear} 天）</div>
                  <div>能源／燃料：{item.commuteMeta?.fuelType}</div>
                  {item.commuteMeta?.vehicleCount !== undefined && (
                    <div>車輛數：{item.commuteMeta.vehicleCount} 輛</div>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {guideMode && (
        <div className="guide-banner">
          <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>通勤調查重點：</strong>
            懸停或鍵盤聚焦查看模擬問卷摘要，點擊交通方式填寫人數、距離與年度通勤天數；系統會計算延人公里和排放量。步行與自行車雖是零排放，也要記錄人數與里程並完成判分（排放量 0），清冊才完整。
            {sceneId === 'school' && ' 學校場景已將「教職員工通勤」與「學生通勤」明確分開，不可混併統計！'}
          </div>
        </div>
      )}

      {renderRow(
        sceneId === 'school' ? '教職員工通勤' : '員工通勤',
        '橫向六種交通方式；請以年度「延人公里 (p-km) = 人數 (人) × 單程距離 (km/單程) × 2（來回） × 年度通勤天數 (天)」計算。',
        empItems
      )}

      {sceneId === 'school' &&
        renderRow(
          '學生通勤（與教職員工分開統計）',
          '獨立記錄學生日常往返校園的六種交通方式，便於辨識校園減碳策略重點。',
          stuItems
        )}
    </div>
  );
};
