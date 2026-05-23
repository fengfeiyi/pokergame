import React, { useMemo } from 'react';
import { HandRecord, HandStats, StatsRatios } from '../types/poker';

interface StatsOverviewProps {
  records: HandRecord[];
  stats: HandStats;
  ratios: StatsRatios;
}

/** 总览 Tab：展示所有进阶指标 */
export default function StatsOverview({ records, stats, ratios }: StatsOverviewProps) {
  const { recent10Stats, recent10Ratios } = useMemo(() => {
    const last10 = records.slice(-10);
    if (last10.length === 0) {
      return { recent10Stats: null, recent10Ratios: null };
    }

    // 动态导入避免循环，这里直接内联简单计算
    const r10Vpip = last10.filter(r => r.didVPip).length;
    const r10Pfr = last10.filter(r => r.didPFR).length;
    const r10Showdown = last10.filter(r => r.wentToShowdown).length;
    const r10Win = last10.filter(r => r.didWin).length;
    const r10ChipChange = last10.reduce((s, r) => s + r.chipChange, 0);
    const r10AllIn = last10.filter(r => r.didAllIn).length;
    const r10RaiseCount = last10.reduce((s, r) => s + r.actions.filter(a => a.action === 'raise').length, 0);
    const r10CallCount = last10.reduce((s, r) => s + r.actions.filter(a => a.action === 'call').length, 0);
    const r10ChipChanges = last10.map(r => r.chipChange);

    const r10Stats: HandStats = {
      totalHands: last10.length,
      vpipHands: r10Vpip,
      pfrHands: r10Pfr,
      showdownHands: r10Showdown,
      winHands: r10Win,
      totalChipChange: r10ChipChange,
      allInHands: r10AllIn,
      chipChanges: r10ChipChanges,
      raiseCount: r10RaiseCount,
      callCount: r10CallCount,
      threeBetHands: last10.filter(r => r.did3Bet ?? false).length,
      cbetHands: last10.filter(r => r.didCBet ?? false).length,
      cbetOpportunities: last10.filter(r => r.preflopRaiseFaced ?? false).length,
      foldToCBetHands: last10.filter(r => r.didFoldToCBet ?? false).length,
      foldToCBetOpportunities: last10.filter(r => r.preflopRaiseFaced ?? false).length,
      wsdHands: r10Showdown,
      wsdWinHands: last10.filter(r => r.wentToShowdown && r.didWin).length,
      raiseFacedHands: last10.filter(r => r.preflopRaiseFaced ?? false).length,
    };

    const n = last10.length;
    const profitHands = r10ChipChanges.filter(c => c > 0).length;
    const lossHands = r10ChipChanges.filter(c => c < 0).length;
    const maxWin = Math.max(0, ...r10ChipChanges);
    const maxLoss = Math.min(0, ...r10ChipChanges);
    const af = r10CallCount > 0 ? Math.round((r10RaiseCount / r10CallCount) * 10) / 10 : 0;

    const r10Ratios: StatsRatios = {
      vpip: (r10Vpip / n) * 100,
      pfr: (r10Pfr / n) * 100,
      showdownRate: (r10Showdown / n) * 100,
      winRate: (r10Win / n) * 100,
      avgEV: r10ChipChange / n,
      aggressionFactor: af,
      allInRate: (r10AllIn / n) * 100,
      profitHands,
      lossHands,
      maxWin,
      maxLoss,
      wtsd: r10Vpip > 0 ? (r10Showdown / r10Vpip) * 100 : 0,
      threeBetPct: r10Stats.raiseFacedHands > 0 ? (r10Stats.threeBetHands / r10Stats.raiseFacedHands) * 100 : 0,
      cbetPct: r10Stats.cbetOpportunities > 0 ? (r10Stats.cbetHands / r10Stats.cbetOpportunities) * 100 : 0,
      foldToCBetPct: r10Stats.foldToCBetOpportunities > 0 ? (r10Stats.foldToCBetHands / r10Stats.foldToCBetOpportunities) * 100 : 0,
      wsdPct: r10Showdown > 0 ? (r10Stats.wsdWinHands / r10Showdown) * 100 : 0,
    };

    return { recent10Stats: r10Stats, recent10Ratios: r10Ratios };
  }, [records]);

  const totalHands = records.length;

  return (
    <div>
      {/* 核心指标 */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <StatCard label="入池率 VPIP" value={`${ratios.vpip.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.vpip.toFixed(1)}%` : ''} color="blue" />
        <StatCard label="翻前加注率 PFR" value={`${ratios.pfr.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.pfr.toFixed(1)}%` : ''} color="purple" />
        <StatCard label="胜率" value={`${ratios.winRate.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.winRate.toFixed(1)}%` : ''} color="green" />
      </div>

      {/* 进阶指标 */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <StatCard label="激进度 AF" value={`${ratios.aggressionFactor.toFixed(1)}`} sub={recent10Ratios ? `近10手 ${recent10Ratios.aggressionFactor.toFixed(1)}` : ''} color="orange" />
        <StatCard label="摊牌率 WTSD" value={`${ratios.wtsd.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.wtsd.toFixed(1)}%` : ''} color="yellow" />
        <StatCard label="3-Bet%" value={`${ratios.threeBetPct.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.threeBetPct.toFixed(1)}%` : ''} color="red" />
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <StatCard label="C-Bet%" value={`${ratios.cbetPct.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.cbetPct.toFixed(1)}%` : ''} color="cyan" />
        <StatCard label="FoldToCB%" value={`${ratios.foldToCBetPct.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.foldToCBetPct.toFixed(1)}%` : ''} color="pink" />
        <StatCard label="W$SD" value={`${ratios.wsdPct.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.wsdPct.toFixed(1)}%` : ''} color="emerald" />
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <StatCard label="每手平均 EV" value={`${ratios.avgEV >= 0 ? '+' : ''}${ratios.avgEV.toFixed(1)}`} sub={recent10Ratios ? `近10手 ${recent10Ratios.avgEV >= 0 ? '+' : ''}${recent10Ratios.avgEV.toFixed(1)}` : ''} color={ratios.avgEV >= 0 ? 'green' : 'red'} />
        <StatCard label="全下率" value={`${ratios.allInRate.toFixed(1)}%`} sub={recent10Ratios ? `近10手 ${recent10Ratios.allInRate.toFixed(1)}%` : ''} color="red" />
        <StatCard label="盈亏手数" value={`${ratios.profitHands}/${ratios.lossHands}`} sub={`最大赢 +${ratios.maxWin} / 最大亏 ${ratios.maxLoss}`} color="gray" />
      </div>

      {/* 分隔线 */}
      <div className="border-t border-gray-600/50 my-4" />

      {/* 最近10手明细 */}
      <div>
        <div className="text-sm text-gray-400 mb-2">最近 10 手牌明细</div>
        <div className="space-y-1">
          {records.slice(-10).map((r, i) => (
            <div
              key={r.id}
              className={`flex items-center justify-between text-sm px-3 py-2 rounded-lg ${
                r.chipChange > 0 ? 'bg-green-900/20' : r.chipChange < 0 ? 'bg-red-900/20' : 'bg-gray-700/30'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-gray-500 text-xs w-6">#{totalHands - 9 + i}</span>
                <span className="text-gray-300">{r.positionName}</span>
                <span className="text-xs text-gray-500">{r.handName}</span>
              </div>
              <div className="flex items-center gap-3">
                {r.didVPip && <span className="text-blue-400 text-xs">入池</span>}
                {r.wentToShowdown && <span className="text-yellow-400 text-xs">摊牌</span>}
                <span className={`font-bold ${r.chipChange > 0 ? 'text-green-400' : r.chipChange < 0 ? 'text-red-400' : 'text-gray-400'}`}>
                  {r.chipChange > 0 ? '+' : ''}{r.chipChange}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 单个指标卡片 */
function StatCard({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  const colorMap: Record<string, string> = {
    blue: 'text-blue-400',
    purple: 'text-purple-400',
    green: 'text-green-400',
    yellow: 'text-yellow-400',
    red: 'text-red-400',
    orange: 'text-orange-400',
    cyan: 'text-cyan-400',
    pink: 'text-pink-400',
    emerald: 'text-emerald-400',
    gray: 'text-gray-300',
  };
  const textColor = colorMap[color] || 'text-white';

  return (
    <div className="bg-gray-700/40 rounded-lg p-3 text-center">
      <div className="text-gray-400 text-xs mb-1">{label}</div>
      <div className={`text-lg font-bold ${textColor}`}>{value}</div>
      {sub && <div className="text-gray-500 text-xs">{sub}</div>}
    </div>
  );
}
