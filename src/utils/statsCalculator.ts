/**
 * 统计计算器 — v1.5 缓存优化版
 *
 * 进阶指标计算 + 位置统计 + 阶段统计 + 滚动平均
 * v1.5: 添加缓存机制，避免重复计算
 */
import {
  HandRecord,
  HandStats,
  StatsRatios,
  PositionStats,
  PhaseStats,
  PhaseActionDistribution,
  RollingData,
  PositionName,
  GamePhase,
} from '../types/poker';

// ========== 缓存机制 ==========

interface CacheEntry {
  recordCount: number;
  lastTimestamp: number;
  stats: HandStats;
  ratios: StatsRatios;
}

let statsCache: CacheEntry | null = null;

/** 清除缓存（当有新记录添加时调用） */
export function invalidateStatsCache(): void {
  statsCache = null;
}

/** 检查缓存是否有效 */
function isCacheValid(records: HandRecord[]): boolean {
  if (!statsCache) return false;
  if (records.length !== statsCache.recordCount) return false;
  // 检查最新记录的时间戳
  const latestTimestamp = records.length > 0 ? records[records.length - 1].timestamp : 0;
  return latestTimestamp === statsCache.lastTimestamp;
}

// ========== 统计计算 ==========

/**
 * 计算统计数据（含摘要合并）— 使用缓存
 */
export function calculateStats(records: HandRecord[], summary?: HandStats | null): HandStats {
  // 如果只是计算 records（无 summary），检查缓存
  if (!summary && isCacheValid(records)) {
    return statsCache!.stats;
  }

  let totalHands = 0;
  let vpipHands = 0;
  let pfrHands = 0;
  let showdownHands = 0;
  let winHands = 0;
  let totalChipChange = 0;
  let allInHands = 0;
  const chipChanges: number[] = [];
  let raiseCount = 0;
  let callCount = 0;
  let threeBetHands = 0;
  let cbetHands = 0;
  let cbetOpportunities = 0;
  let foldToCBetHands = 0;
  let foldToCBetOpportunities = 0;
  let wsdHands = 0;
  let wsdWinHands = 0;
  let raiseFacedHands = 0;

  for (const r of records) {
    totalHands++;
    if (r.didVPip) vpipHands++;
    if (r.didPFR) pfrHands++;
    if (r.wentToShowdown) showdownHands++;
    if (r.didWin) winHands++;
    totalChipChange += r.chipChange;
    if (r.didAllIn) allInHands++;
    chipChanges.push(r.chipChange);

    // 从 actions 序列统计 raise/call
    for (const a of r.actions) {
      if (a.action === 'raise') raiseCount++;
      if (a.action === 'call') callCount++;
    }

    // 新增字段（optional 容错）
    if (r.did3Bet ?? false) threeBetHands++;
    if (r.didCBet ?? false) cbetHands++;
    if (r.preflopRaiseFaced ?? false) {
      raiseFacedHands++;
      cbetOpportunities++;
    }
    if (r.didFoldToCBet ?? false) foldToCBetHands++;
    if (r.preflopRaiseFaced ?? false) foldToCBetOpportunities++;
    if (r.wentToShowdown) wsdHands++;
    if (r.wentToShowdown && r.didWin) wsdWinHands++;
  }

  // 合并摘要
  if (summary) {
    totalHands += summary.totalHands;
    vpipHands += summary.vpipHands;
    pfrHands += summary.pfrHands;
    showdownHands += summary.showdownHands;
    winHands += summary.winHands;
    totalChipChange += summary.totalChipChange;
    allInHands += summary.allInHands;
    raiseCount += summary.raiseCount;
    callCount += summary.callCount;
    threeBetHands += summary.threeBetHands;
    cbetHands += summary.cbetHands;
    cbetOpportunities += summary.cbetOpportunities;
    foldToCBetHands += summary.foldToCBetHands;
    foldToCBetOpportunities += summary.foldToCBetOpportunities;
    wsdHands += summary.wsdHands;
    wsdWinHands += summary.wsdWinHands;
    raiseFacedHands += summary.raiseFacedHands;
  }

  const result = {
    totalHands,
    vpipHands,
    pfrHands,
    showdownHands,
    winHands,
    totalChipChange,
    allInHands,
    chipChanges,
    raiseCount,
    callCount,
    threeBetHands,
    cbetHands,
    cbetOpportunities,
    foldToCBetHands,
    foldToCBetOpportunities,
    wsdHands,
    wsdWinHands,
    raiseFacedHands,
  };

  // 缓存结果（无 summary 时）
  if (!summary && records.length > 0) {
    statsCache = {
      recordCount: records.length,
      lastTimestamp: records[records.length - 1].timestamp,
      stats: result,
      ratios: calculateRatiosInternal(result),
    };
  }

  return result;
}

/**
 * 计算比率指标（使用缓存）
 */
export function calculateRatios(stats: HandStats): StatsRatios {
  // 如果缓存有效且 stats 是缓存的结果，直接返回缓存的 ratios
  if (statsCache && statsCache.stats === stats) {
    return statsCache.ratios;
  }
  return calculateRatiosInternal(stats);
}

/**
 * 内部比率计算函数
 */
function calculateRatiosInternal(stats: HandStats): StatsRatios {
  const { totalHands } = stats;
  if (totalHands === 0) {
    return {
      vpip: 0, pfr: 0, showdownRate: 0, winRate: 0,
      avgEV: 0, aggressionFactor: 0, allInRate: 0,
      profitHands: 0, lossHands: 0, maxWin: 0, maxLoss: 0,
      wtsd: 0, threeBetPct: 0, cbetPct: 0, foldToCBetPct: 0, wsdPct: 0,
    };
  }

  const profitHands = stats.chipChanges.filter(c => c > 0).length;
  const lossHands = stats.chipChanges.filter(c => c < 0).length;
  const maxWin = stats.chipChanges.length > 0 ? Math.max(0, ...stats.chipChanges) : 0;
  const maxLoss = stats.chipChanges.length > 0 ? Math.min(0, ...stats.chipChanges) : 0;

  // AF 修正 = raiseCount / callCount
  const aggressionFactor = stats.callCount > 0
    ? stats.raiseCount / stats.callCount
    : stats.raiseCount > 0 ? Infinity : 0;

  // WTSD = showdownHands / vpipHands
  const wtsd = stats.vpipHands > 0
    ? (stats.showdownHands / stats.vpipHands) * 100
    : 0;

  // 3Bet% = threeBetHands / raiseFacedHands
  const threeBetPct = stats.raiseFacedHands > 0
    ? (stats.threeBetHands / stats.raiseFacedHands) * 100
    : 0;

  // CB% = cbetHands / cbetOpportunities
  const cbetPct = stats.cbetOpportunities > 0
    ? (stats.cbetHands / stats.cbetOpportunities) * 100
    : 0;

  // FoldToCB% = foldToCBetHands / foldToCBetOpportunities
  const foldToCBetPct = stats.foldToCBetOpportunities > 0
    ? (stats.foldToCBetHands / stats.foldToCBetOpportunities) * 100
    : 0;

  // W$SD = wsdWinHands / wsdHands
  const wsdPct = stats.wsdHands > 0
    ? (stats.wsdWinHands / stats.wsdHands) * 100
    : 0;

  return {
    vpip: (stats.vpipHands / totalHands) * 100,
    pfr: (stats.pfrHands / totalHands) * 100,
    showdownRate: (stats.showdownHands / totalHands) * 100,
    winRate: (stats.winHands / totalHands) * 100,
    avgEV: stats.totalChipChange / totalHands,
    aggressionFactor: aggressionFactor === Infinity ? 99 : Math.round(aggressionFactor * 10) / 10,
    allInRate: (stats.allInHands / totalHands) * 100,
    profitHands,
    lossHands,
    maxWin,
    maxLoss,
    wtsd,
    threeBetPct,
    cbetPct,
    foldToCBetPct,
    wsdPct,
  };
}

/**
 * 按位置计算统计数据
 */
export function calculatePositionStats(records: HandRecord[]): PositionStats {
  const byPosition = new Map<PositionName, StatsRatios>();

  // 按位置名分组
  const groups: Map<string, HandRecord[]> = new Map();
  for (const r of records) {
    const posName = mapPositionName(r.positionName);
    if (!groups.has(posName)) {
      groups.set(posName, []);
    }
    groups.get(posName)!.push(r);
  }

  // 为每个位置计算比率
  for (const [posName, posRecords] of groups) {
    const stats = calculateStats(posRecords);
    const ratios = calculateRatios(stats);
    byPosition.set(posName as PositionName, ratios);
  }

  return { byPosition };
}

/**
 * 按阶段计算统计数据
 */
export function calculatePhaseStats(records: HandRecord[]): PhaseStats {
  const byPhase = new Map<GamePhase, PhaseActionDistribution>();

  // 初始化所有阶段
  const phases: GamePhase[] = ['preflop', 'flop', 'turn', 'river'];
  for (const phase of phases) {
    byPhase.set(phase, {
      foldCount: 0,
      checkCount: 0,
      callCount: 0,
      raiseCount: 0,
      allInCount: 0,
      totalActions: 0,
    });
  }

  // 统计每个阶段的行动分布
  for (const r of records) {
    for (const a of r.actions) {
      const dist = byPhase.get(a.phase);
      if (!dist) continue;

      dist.totalActions++;
      switch (a.action) {
        case 'fold': dist.foldCount++; break;
        case 'check': dist.checkCount++; break;
        case 'call': dist.callCount++; break;
        case 'raise': dist.raiseCount++; break;
        case 'allin': dist.allInCount++; break;
      }
    }
  }

  return { byPhase };
}

/**
 * 计算滚动平均数据（趋势图用）
 * 窗口大小 = window 手
 */
export function calculateRollingAverages(
  records: HandRecord[],
  window: number = 20,
): RollingData {
  if (records.length === 0) {
    return { handNumbers: [], vpipRolling: [], pfrRolling: [], chipRolling: [] };
  }

  const handNumbers: number[] = [];
  const vpipRolling: number[] = [];
  const pfrRolling: number[] = [];
  const chipRolling: number[] = [];

  let cumulativeChips = 0;

  for (let i = 0; i < records.length; i++) {
    const start = Math.max(0, i - window + 1);
    const windowRecords = records.slice(start, i + 1);

    const vpipCount = windowRecords.filter(r => r.didVPip).length;
    const pfrCount = windowRecords.filter(r => r.didPFR).length;
    const avgChipChange = windowRecords.reduce((s, r) => s + r.chipChange, 0) / windowRecords.length;

    cumulativeChips += records[i].chipChange;

    handNumbers.push(i + 1);
    vpipRolling.push((vpipCount / windowRecords.length) * 100);
    pfrRolling.push((pfrCount / windowRecords.length) * 100);
    chipRolling.push(cumulativeChips);
  }

  return { handNumbers, vpipRolling, pfrRolling, chipRolling };
}

/**
 * 将中文位置名称映射为 PositionName
 */
function mapPositionName(chineseName: string): PositionName {
  const mapping: Record<string, PositionName> = {
    '庄家': 'BTN',
    '小盲': 'SB',
    '大盲': 'BB',
    '枪口': 'UTG',
    '劫位': 'MP',
    '关煞': 'CO',
    '庄/小盲': 'SB',
    'BTN': 'BTN',
    'CO': 'CO',
    'MP': 'MP',
    'UTG': 'UTG',
    'SB': 'SB',
    'BB': 'BB',
  };
  return mapping[chineseName] || 'BB';
}
