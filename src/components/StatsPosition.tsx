import React from 'react';
import { PositionStats, PositionName, StatsRatios } from '../types/poker';

interface StatsPositionProps {
  positionStats: PositionStats;
}

/** 位置名称的中文映射 */
const POSITION_LABELS: Record<PositionName, string> = {
  BTN: '庄家(BTN)',
  CO: '关煞(CO)',
  MP: '劫位(MP)',
  UTG: '枪口(UTG)',
  SB: '小盲(SB)',
  BB: '大盲(BB)',
};

/** 位置显示顺序 */
const POSITION_ORDER: PositionName[] = ['BTN', 'CO', 'MP', 'UTG', 'SB', 'BB'];

/** 要展示的指标列表 */
const METRICS: { key: keyof StatsRatios; label: string; format: 'pct' | 'num' }[] = [
  { key: 'vpip', label: 'VPIP', format: 'pct' },
  { key: 'pfr', label: 'PFR', format: 'pct' },
  { key: 'winRate', label: '胜率', format: 'pct' },
  { key: 'aggressionFactor', label: 'AF', format: 'num' },
  { key: 'wtsd', label: 'WTSD', format: 'pct' },
  { key: 'threeBetPct', label: '3-Bet%', format: 'pct' },
  { key: 'cbetPct', label: 'C-Bet%', format: 'pct' },
  { key: 'wsdPct', label: 'W$SD', format: 'pct' },
];

/** 位置分析 Tab：按位置拆分的指标表格 */
export default function StatsPosition({ positionStats }: StatsPositionProps) {
  // 将 Map 转为普通对象以便访问
  const positionData: Record<string, StatsRatios> = {};
  for (const [pos, ratios] of positionStats.byPosition) {
    positionData[pos] = ratios;
  }

  const availablePositions = POSITION_ORDER.filter(p => positionData[p]);

  if (availablePositions.length === 0) {
    return (
      <div className="text-center text-gray-400 py-8">
        暂无位置数据，需要更多手牌记录
      </div>
    );
  }

  return (
    <div>
      <div className="text-sm text-gray-400 mb-3">各位置的指标对比</div>

      {/* 表格 */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-600/50">
              <th className="text-left text-gray-400 py-2 px-2 font-medium">指标</th>
              {availablePositions.map(pos => (
                <th key={pos} className="text-center text-gray-300 py-2 px-2 font-medium">
                  {POSITION_LABELS[pos]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METRICS.map(metric => (
              <tr key={metric.key} className="border-b border-gray-700/30 hover:bg-gray-700/20">
                <td className="text-gray-400 py-2 px-2">{metric.label}</td>
                {availablePositions.map(pos => {
                  const ratios = positionData[pos];
                  const value = ratios[metric.key];
                  const displayValue = metric.format === 'pct'
                    ? `${(value as number).toFixed(1)}%`
                    : (value as number).toFixed(1);

                  return (
                    <td key={pos} className="text-center py-2 px-2">
                      <span className={getValueColor(metric.key, value as number)}>
                        {displayValue}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 位置说明 */}
      <div className="mt-4 bg-gray-700/30 rounded-lg p-3">
        <div className="text-xs text-gray-500">
          💡 位置越靠后（BTN/CO），信息优势越大，通常 VPIP 和 PFR 更高。
          好的位置意识是盈利的关键。
        </div>
      </div>
    </div>
  );
}

/** 根据指标类型和值返回颜色 */
function getValueColor(metricKey: string, value: number): string {
  if (metricKey === 'vpip' || metricKey === 'pfr' || metricKey === 'winRate') {
    if (value >= 30) return 'text-green-400';
    if (value >= 15) return 'text-yellow-400';
    return 'text-red-400';
  }
  if (metricKey === 'aggressionFactor') {
    if (value >= 2) return 'text-green-400';
    if (value >= 1) return 'text-yellow-400';
    return 'text-red-400';
  }
  if (metricKey === 'wsdPct') {
    if (value >= 55) return 'text-green-400';
    if (value >= 45) return 'text-yellow-400';
    return 'text-red-400';
  }
  return 'text-gray-200';
}
