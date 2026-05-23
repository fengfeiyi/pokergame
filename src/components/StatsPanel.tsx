import React, { useMemo, useState } from 'react';
import { useApp } from '../store/gameStore';
import { getHandRecords, getHandSummary } from '../utils/storage';
import { calculateStats, calculateRatios, calculatePositionStats, calculateRollingAverages } from '../utils/statsCalculator';
import StatsOverview from './StatsOverview';
import StatsPosition from './StatsPosition';
import StatsTrend from './StatsTrend';

type TabKey = 'overview' | 'position' | 'trend';

export default function StatsPanel() {
  const { state, dispatch } = useApp();
  const username = state.currentUser?.username;
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  const { records, stats, ratios, positionStats, rollingData, summary } = useMemo(() => {
    if (!username) return { records: [], stats: null, ratios: null, positionStats: null, rollingData: null, summary: null };

    const allRecords = getHandRecords(username);
    const handSummary = getHandSummary(username);
    const allStats = calculateStats(allRecords, handSummary);
    const allRatios = calculateRatios(allStats);
    const posStats = calculatePositionStats(allRecords);
    const rolling = calculateRollingAverages(allRecords, 20);

    return { records: allRecords, stats: allStats, ratios: allRatios, positionStats: posStats, rollingData: rolling, summary: handSummary };
  }, [username]);

  if (!username || !stats || !ratios) return null;

  const totalHands = records.length;

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'overview', label: '总览' },
    { key: 'position', label: '位置分析' },
    { key: 'trend', label: '趋势' },
  ];

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 fade-in">
      <div className="bg-gray-800 rounded-2xl p-6 max-w-2xl w-full shadow-2xl border border-blue-600/30 max-h-[90vh] overflow-y-auto">
        <h2 className="text-2xl font-bold text-center text-blue-400 mb-2">
          📊 对局数据分析
        </h2>
        <p className="text-center text-gray-400 text-sm mb-4">
          {totalHands} 手牌记录{summary ? ` + ${summary.totalHands} 手历史摘要` : ''}
        </p>

        {/* Tab 切换 */}
        <div className="flex gap-1 mb-5 bg-gray-900/50 rounded-lg p-1">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all ${
                activeTab === tab.key
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-700/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 内容 */}
        {activeTab === 'overview' && (
          <StatsOverview records={records} stats={stats} ratios={ratios} />
        )}
        {activeTab === 'position' && positionStats && (
          <StatsPosition positionStats={positionStats} />
        )}
        {activeTab === 'trend' && rollingData && (
          <StatsTrend rollingData={rollingData} totalHands={totalHands} />
        )}

        {/* 操作按钮 */}
        <div className="flex gap-3 mt-5">
          <button
            onClick={() => dispatch({ type: 'HIDE_STATS_PANEL' })}
            className="flex-1 py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors"
          >
            继续游戏
          </button>
          <button
            onClick={() => dispatch({ type: 'BACK_TO_START' })}
            className="px-4 py-3 bg-gray-600 hover:bg-gray-500 text-gray-200 font-bold rounded-lg transition-colors"
          >
            离开牌桌
          </button>
        </div>
      </div>
    </div>
  );
}
