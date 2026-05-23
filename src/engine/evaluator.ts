/**
 * 牌型评估器 — 性能优化版 (v1.1)
 *
 * 优化点：
 * 1. 预计算 7选5 组合索引（C(7,5)=21种），避免每次递归
 * 2. 缓存评估结果（相同牌组合）
 * 3. 优化排序和比较逻辑
 */
import { Card, HandEvaluation, HandRank, GamePhase } from '../types/poker';

// ========== 常量与映射 ==========

/** 牌型中文名映射 */
const HAND_RANK_NAMES: Record<HandRank, string> = {
  [HandRank.HighCard]: '高牌',
  [HandRank.OnePair]: '一对',
  [HandRank.TwoPair]: '两对',
  [HandRank.ThreeOfAKind]: '三条',
  [HandRank.Straight]: '顺子',
  [HandRank.Flush]: '同花',
  [HandRank.FullHouse]: '葫芦',
  [HandRank.FourOfAKind]: '四条',
  [HandRank.StraightFlush]: '同花顺',
  [HandRank.RoyalFlush]: '皇家同花顺',
};

/** 预计算：从7张牌中选5张的所有索引组合（C(7,5)=21种） */
const COMBINATIONS_7_5: number[][] = [
  [0, 1, 2, 3, 4],
  [0, 1, 2, 3, 5],
  [0, 1, 2, 3, 6],
  [0, 1, 2, 4, 5],
  [0, 1, 2, 4, 6],
  [0, 1, 2, 5, 6],
  [0, 1, 3, 4, 5],
  [0, 1, 3, 4, 6],
  [0, 1, 3, 5, 6],
  [0, 1, 4, 5, 6],
  [0, 2, 3, 4, 5],
  [0, 2, 3, 4, 6],
  [0, 2, 3, 5, 6],
  [0, 2, 4, 5, 6],
  [0, 3, 4, 5, 6],
  [1, 2, 3, 4, 5],
  [1, 2, 3, 4, 6],
  [1, 2, 3, 5, 6],
  [1, 2, 4, 5, 6],
  [1, 3, 4, 5, 6],
  [2, 3, 4, 5, 6],
];

/** 评估缓存（LRU风格，最多缓存1000条） */
const evaluationCache = new Map<string, HandEvaluation>();
const MAX_CACHE_SIZE = 1000;

// ========== 工具函数 ==========

/** 创建评估结果 */
function makeEvaluation(rank: HandRank, values: number[]): HandEvaluation {
  return {
    rank,
    values,
    name: HAND_RANK_NAMES[rank],
  };
}

/** 生成牌的唯一标识（用于缓存键） */
function generateCardKey(cards: Card[]): string {
  // 按花色和面值排序后生成键
  const sorted = [...cards].sort((a, b) => {
    if (a.suit !== b.suit) return a.suit.localeCompare(b.suit);
    return b.rank - a.rank;
  });
  return sorted.map(c => `${c.suit}_${c.rank}`).join('|');
}

/** 添加到缓存（带大小限制） */
function addToCache(key: string, evaluation: HandEvaluation): void {
  if (evaluationCache.size >= MAX_CACHE_SIZE) {
    // 删除最早的条目
    const firstKey = evaluationCache.keys().next().value;
    if (firstKey) {
      evaluationCache.delete(firstKey);
    }
  }
  evaluationCache.set(key, evaluation);
}

// ========== 核心评估逻辑 ==========

/**
 * 评估5张牌的牌型
 */
function evaluate5Cards(cards: Card[]): HandEvaluation {
  const ranks = cards.map(c => c.rank).sort((a, b) => b - a);
  const suits = cards.map(c => c.suit);

  // 判断同花
  const isFlush = suits.every(s => s === suits[0]);

  // 判断顺子
  let isStraight = false;
  let straightHigh = 0;

  // 正常顺子
  if (ranks[0] - ranks[4] === 4 && new Set(ranks).size === 5) {
    isStraight = true;
    straightHigh = ranks[0];
  }
  // A-2-3-4-5 (轮子)
  if (ranks[0] === 14 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2) {
    isStraight = true;
    straightHigh = 5;
  }

  // 统计各面值出现次数
  const rankCounts: Map<number, number> = new Map();
  for (const r of ranks) {
    rankCounts.set(r, (rankCounts.get(r) || 0) + 1);
  }

  const countEntries = Array.from(rankCounts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  const counts = countEntries.map(e => e[1]);
  const valuesByCount = countEntries.map(e => e[0]);

  // 牌型判断（从高到低）
  if (isFlush && isStraight && straightHigh === 14) {
    return makeEvaluation(HandRank.RoyalFlush, [14]);
  }

  if (isFlush && isStraight) {
    return makeEvaluation(HandRank.StraightFlush, [straightHigh]);
  }

  if (counts[0] === 4) {
    return makeEvaluation(HandRank.FourOfAKind, valuesByCount);
  }

  if (counts[0] === 3 && counts[1] === 2) {
    return makeEvaluation(HandRank.FullHouse, valuesByCount);
  }

  if (isFlush) {
    return makeEvaluation(HandRank.Flush, ranks);
  }

  if (isStraight) {
    return makeEvaluation(HandRank.Straight, [straightHigh]);
  }

  if (counts[0] === 3) {
    return makeEvaluation(HandRank.ThreeOfAKind, valuesByCount);
  }

  if (counts[0] === 2 && counts[1] === 2) {
    return makeEvaluation(HandRank.TwoPair, valuesByCount);
  }

  if (counts[0] === 2) {
    return makeEvaluation(HandRank.OnePair, valuesByCount);
  }

  return makeEvaluation(HandRank.HighCard, ranks);
}

/**
 * 从7张牌中选出最佳5张组合并评估
 *
 * 性能优化：使用预计算的索引组合，避免递归
 */
export function evaluateHand(holeCards: Card[], communityCards: Card[]): HandEvaluation {
  const allCards = [...holeCards, ...communityCards];

  // 少于5张牌时直接评估
  if (allCards.length < 5) {
    return makeEvaluation(
      HandRank.HighCard,
      allCards.map(c => c.rank).sort((a, b) => b - a),
    );
  }

  if (allCards.length === 5) {
    return evaluate5Cards(allCards);
  }

  // 检查缓存
  const cacheKey = generateCardKey(allCards);
  const cached = evaluationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  // 从7张牌中选5张的最佳组合（使用预计算索引）
  // 初始化为最低牌型（高牌），确保始终有返回值
  let bestEval: HandEvaluation = { rank: 0, values: [], name: '高牌' };

  for (const indices of COMBINATIONS_7_5) {
    const combo = indices.map(i => allCards[i]);
    const evalResult = evaluate5Cards(combo);

    if (compareEvaluations(evalResult, bestEval) > 0) {
      bestEval = evalResult;
    }
  }

  // 存入缓存
  addToCache(cacheKey, bestEval);

  return bestEval;
}

/**
 * 比较两个评估结果
 * @returns >0 表示 a 更好，<0 表示 b 更好，0 表示平局
 */
export function compareEvaluations(a: HandEvaluation, b: HandEvaluation): number {
  if (a.rank !== b.rank) {
    return a.rank - b.rank;
  }

  // 同牌型，比较 values
  for (let i = 0; i < Math.min(a.values.length, b.values.length); i++) {
    if (a.values[i] !== b.values[i]) {
      return a.values[i] - b.values[i];
    }
  }

  return 0;
}

// ========== AI 辅助函数 ==========

/**
 * 获取手牌强度百分比 (0-1)
 */
export function getHandStrength(holeCards: Card[], communityCards: Card[]): number {
  if (communityCards.length === 0) {
    return getPreflopStrength(holeCards);
  }

  const evaluation = evaluateHand(holeCards, communityCards);

  // 基于牌型等级映射强度
  const baseStrength = evaluation.rank / HandRank.RoyalFlush;

  // 同牌型内微调
  const valueBonus = evaluation.values[0] / 14 * 0.05;

  return Math.min(1, baseStrength + valueBonus);
}

/**
 * 翻前手牌强度估算（基于 Chen 公式思路）
 */
function getPreflopStrength(holeCards: Card[]): number {
  const [c1, c2] = holeCards;
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  const paired = c1.rank === c2.rank;

  let score = 0;

  // 高牌加分
  if (high === 14) score += 10;
  else if (high === 13) score += 8;
  else if (high === 12) score += 7;
  else if (high === 11) score += 6;
  else score += high / 2;

  // 对子加分
  if (paired) {
    score += 5;
    if (high >= 11) score += 5;
  }

  // 同花加分
  if (suited) score += 2;

  // 连牌加分
  const gap = high - low;
  if (!paired) {
    if (gap === 1) score += 1;
    else if (gap === 2) score += 0;
    else if (gap === 3) score -= 1;
    else score -= 2;
  }

  // A-2 同花特殊
  if (high === 14 && low === 2 && suited) score += 1;

  // 归一化到 0-1
  return Math.max(0.05, Math.min(0.95, score / 22));
}

/**
 * 基于 Outs 计算的手牌强度估算（翻后用）
 */
export function calculateOutsStrength(
  holeCards: Card[],
  communityCards: Card[],
  phase: GamePhase,
): number {
  if (communityCards.length === 0) {
    return getPreflopStrength(holeCards);
  }

  const baseStrength = getHandStrength(holeCards, communityCards);

  // 强牌不需要 outs 加成
  if (baseStrength >= 0.7) return baseStrength;

  const outs = calculateOuts(holeCards, communityCards);

  // Outs 加成
  let bonus = 0;
  if (phase === 'flop') {
    bonus = outs * 0.04;
  } else if (phase === 'turn') {
    bonus = outs * 0.02;
  }

  return Math.min(1, baseStrength + bonus);
}

/**
 * 计算 Outs 数量
 */
export function calculateOuts(hand: Card[], community: Card[]): number {
  if (hand.length < 2 || community.length < 3) return 0;

  const allCards = [...hand, ...community];

  // 统计当前信息
  const rankCounts: Map<number, number> = new Map();
  for (const c of allCards) {
    rankCounts.set(c.rank, (rankCounts.get(c.rank) || 0) + 1);
  }

  const suitCounts: Map<string, number> = new Map();
  for (const c of allCards) {
    suitCounts.set(c.suit, (suitCounts.get(c.suit) || 0) + 1);
  }

  let outs = 0;

  // 1. 听同花
  if (community.length < 5) {
    for (const [suit, count] of suitCounts) {
      if (count === 4) {
        let suitUsed = 0;
        for (const c of allCards) {
          if (c.suit === suit) suitUsed++;
        }
        outs += 13 - suitUsed;
      }
    }
  }

  // 2. 听顺子
  const uniqueRanks = [...new Set(allCards.map(c => c.rank))].sort((a, b) => a - b);
  if (community.length < 5) {
    for (let high = 14; high >= 5; high--) {
      const low = high - 4;
      const range: number[] = [];
      for (let r = low; r <= high; r++) range.push(r);

      const missing = range.filter(r => !uniqueRanks.includes(r as Card['rank']));
      const present = range.filter(r => uniqueRanks.includes(r as Card['rank']));

      if (missing.length === 1 && present.length === 4) {
        const missingRank = missing[0] as Card['rank'];
        const usedCount = allCards.filter(c => c.rank === missingRank).length;
        outs += 4 - usedCount;
      }
    }

    // A-2-3-4-5 特殊
    const wheelRanks = [14, 2, 3, 4, 5];
    const wheelMissing = wheelRanks.filter(r => !uniqueRanks.includes(r as Card['rank']));
    const wheelPresent = wheelRanks.filter(r => uniqueRanks.includes(r as Card['rank']));
    if (wheelMissing.length === 1 && wheelPresent.length === 4) {
      const missingRank = wheelMissing[0] as Card['rank'];
      const usedCount = allCards.filter(c => c.rank === missingRank).length;
      outs += 4 - usedCount;
    }
  }

  // 3. 听对子改善
  if (community.length < 5) {
    for (const c of hand) {
      const count = rankCounts.get(c.rank) || 0;
      if (count === 1) {
        outs += 3;
      } else if (count === 2) {
        outs += 2;
      }
    }
  }

  return Math.min(outs, 20);
}

/**
 * 清空评估缓存（用于测试或特殊场景）
 */
export function clearEvaluationCache(): void {
  evaluationCache.clear();
}