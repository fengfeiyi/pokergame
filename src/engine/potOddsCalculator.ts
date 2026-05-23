/**
 * 底池赔率计算器
 *
 * Outs 计算 + 胜率估算 + 底池赔率对比
 */
import { Card, GamePhase } from '../types/poker';

/** 计算底池赔率（需要跟注的比例） */
export function calculatePotOdds(callAmount: number, potSize: number): number {
  if (callAmount <= 0 || potSize <= 0) return 0;
  return callAmount / (potSize + callAmount);
}

/**
 * 计算 Outs 数量
 * 基于手牌+公共牌，枚举所有可能的改善张
 * 注意：这是简化版，不做蒙特卡洛模拟
 */
export function calculateOuts(hand: Card[], community: Card[]): number {
  if (hand.length < 2 || community.length < 3) return 0;

  const allCards = [...hand, ...community];
  const knownRanks = new Set(allCards.map(c => `${c.suit}_${c.rank}`));

  // 统计当前已有的牌型信息
  const rankCounts: Map<number, number> = new Map();
  for (const c of allCards) {
    rankCounts.set(c.rank, (rankCounts.get(c.rank) || 0) + 1);
  }

  const suitCounts: Map<string, number> = new Map();
  for (const c of allCards) {
    suitCounts.set(c.suit, (suitCounts.get(c.suit) || 0) + 1);
  }

  let outs = 0;

  // 计算剩余未见的牌
  const remainingDeck: Card[] = [];
  const allSuits: Card['suit'][] = ['spades', 'hearts', 'diamonds', 'clubs'];
  for (let rank = 2; rank <= 14; rank++) {
    for (const suit of allSuits) {
      if (!knownRanks.has(`${suit}_${rank}`)) {
        remainingDeck.push({ suit, rank: rank as Card['rank'] });
      }
    }
  }

  // 1. 听对子改善（当前只有高牌，一张面值出现1次，再来一张变一对）
  for (const c of hand) {
    const count = rankCounts.get(c.rank) || 0;
    if (count === 1) {
      // 手牌中的一张，如果只有1次出现，还有3张可以凑对
      // 但这只是从高牌到一对的改善
      const remaining = 4 - count;
      outs += remaining;
    }
  }

  // 避免重复计算：如果两张手牌不同面值，各自对子outs
  // 但上面会重复计算公共牌中已出现的同面值
  // 修正：只计算真正能改善的outs

  // 重新用更准确的方式：
  outs = 0;

  // 听同花：4张同花
  for (const [suit, count] of suitCounts) {
    if (count === 4 && community.length >= 3 && community.length < 5) {
      // 还需要1张同花
      const suitCardsInHand = hand.filter(c => c.suit === suit).length;
      const suitCardsInCommunity = community.filter(c => c.suit === suit).length;
      const totalSuit = suitCardsInHand + suitCardsInCommunity;
      if (totalSuit === 4) {
        outs += 13 - totalSuit; // 剩余同花张
      }
    }
  }

  // 听顺子：用简化方式检测
  const allRanks = allCards.map(c => c.rank);
  const uniqueRanks = [...new Set(allRanks)].sort((a, b) => a - b);

  // 检查每个可能的顺子区间
  for (let high = 14; high >= 5; high--) {
    const low = high - 4;
    const range: number[] = [];
    for (let r = low; r <= high; r++) {
      range.push(r);
    }

    const missing = range.filter(r => !uniqueRanks.includes(r as Card['rank']));
    const present = range.filter(r => uniqueRanks.includes(r as Card['rank']));

    // 只差1张就是顺子
    if (missing.length === 1 && present.length === 4 && community.length < 5) {
      const missingRank = missing[0] as Card['rank'];
      // 计算missingRank还剩几张
      const usedCount = allCards.filter(c => c.rank === missingRank).length;
      outs += 4 - usedCount;
    }
  }

  // A-2-3-4-5 特殊顺子
  const wheelRanks = [14, 2, 3, 4, 5];
  const wheelMissing = wheelRanks.filter(r => !uniqueRanks.includes(r as Card['rank']));
  const wheelPresent = wheelRanks.filter(r => uniqueRanks.includes(r as Card['rank']));
  if (wheelMissing.length === 1 && wheelPresent.length === 4 && community.length < 5) {
    const missingRank = wheelMissing[0] as Card['rank'];
    const usedCount = allCards.filter(c => c.rank === missingRank).length;
    outs += 4 - usedCount;
  }

  // 听两对/三条（已有对子）
  for (const [rank, count] of rankCounts) {
    if (count === 2) {
      // 已有对子，再来一张变三条
      const remaining = 4 - count;
      if (community.length < 5) {
        outs += remaining;
      }
    }
    if (count === 3) {
      // 已有三条，再来一张变四条（罕见但算上）
      const remaining = 4 - count;
      if (community.length < 5) {
        outs += remaining;
      }
    }
  }

  // 上限为20（防止过度计算重叠outs）
  return Math.min(outs, 20);
}

/**
 * 根据 Outs 和当前阶段估算胜率
 * 使用经典的 "4x / 2x" 规则
 */
export function estimateWinRate(outs: number, phase: GamePhase): number {
  if (phase === 'flop') {
    // 翻牌圈：还有转牌和河牌两张牌，胜率 ≈ outs × 4%
    return Math.min(1, (outs * 4) / 100);
  }
  if (phase === 'turn') {
    // 转牌圈：还有河牌一张牌，胜率 ≈ outs × 2%
    return Math.min(1, (outs * 2) / 100);
  }
  // 其他阶段不适用
  return 0;
}

/**
 * 根据胜率和底池赔率判断是否应该跟注
 */
export function shouldCallByOdds(winRate: number, potOdds: number): boolean {
  return winRate > potOdds;
}
