/**
 * GTO 翻前范围表 — v2.0 三层模型基础层
 *
 * 基于 6-max GTO Opening Ranges
 * 提供各位置的标准开池、跟注、3-bet 范围
 */
import { PositionName, CardRange, PreflopRangeConfig } from '../types/poker';

// ========== 辅助函数 ==========

/** 创建范围条目 */
function createRange(notation: string, weight: number = 1): CardRange {
  return { notation, weight };
}

/** 创建对子范围（如 "QQ+" 表示 QQ, KK, AA） */
function createPairRange(minRank: number, weight: number = 1): CardRange[] {
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
  const result: CardRange[] = [];
  for (let i = minRank; i <= 14; i++) {
    const rankChar = ranks[i - 2];
    result.push(createRange(`${rankChar}${rankChar}`, weight));
  }
  return result;
}

/** 创建同花高牌范围 */
function createSuitedAceRange(minKicker: number, weight: number = 1): CardRange[] {
  const kickers = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
  const result: CardRange[] = [];
  for (let i = minKicker - 2; i < kickers.length; i++) {
    result.push(createRange(`A${kickers[i]}s`, weight));
  }
  return result;
}

// ========== 位置开池范围 ==========

/** UTG 开池范围（15%）*/
const UTG_OPEN: CardRange[] = [
  // 超强对子
  ...createPairRange(7), // AA-77
  // 同花高牌
  ...createSuitedAceRange(11), // AKs-AJs
  // 异花高牌
  createRange('AKo'), createRange('AQo'), createRange('AJo'), createRange('ATo'),
  // 其他强牌
  createRange('KQs'),
];

/** MP 开池范围（18%）*/
const MP_OPEN: CardRange[] = [
  ...UTG_OPEN,
  // 扩展对子
  ...createPairRange(5), // 66-55
  // 扩展同花
  createRange('KJs'), createRange('QJs'), createRange('JTs'),
  createRange('KTs'), createRange('QTs'),
];

/** CO 开池范围（25%）*/
const CO_OPEN: CardRange[] = [
  ...MP_OPEN,
  // 扩展对子
  ...createPairRange(2), // 44-22
  // 扩展同花 A
  ...createSuitedAceRange(2), // A9s-A2s
  // 扩展同花连牌
  createRange('K9s'), createRange('T9s'), createRange('98s'),
  createRange('Q9s'), createRange('J9s'),
  // 部分异花
  createRange('KQo'), createRange('KJo'),
];

/** BTN 开池范围（40%）*/
const BTN_OPEN: CardRange[] = [
  ...CO_OPEN,
  // 扩展同花连牌
  createRange('87s'), createRange('76s'), createRange('65s'),
  createRange('54s', 0.5), createRange('43s', 0.3),
  // 扩展异花
  createRange('A9o'), createRange('A8o'), createRange('A7o'),
  createRange('KTo'), createRange('QTo'), createRange('JTo'),
  // 边缘牌
  createRange('T8s', 0.5), createRange('97s', 0.5),
];

/** SB 开池范围（35%）*/
const SB_OPEN: CardRange[] = [
  ...BTN_OPEN.slice(0, -5), // 类 BTN 但略紧
  // SB 特定防守牌
  createRange('A5s', 0.5), createRange('A4s', 0.5),
];

/** BB 防守范围（对抗不同位置）*/
const BB_DEFEND_UTG: CardRange[] = [
  ...createPairRange(5), // AA-55
  ...createSuitedAceRange(10), // AKs-ATs
  createRange('AKo'), createRange('AQo'),
];

const BB_DEFEND_BTN: CardRange[] = [
  ...createPairRange(2), // AA-22
  ...createSuitedAceRange(2), // AKs-A2s
  // 部分连牌
  createRange('KJs', 0.5), createRange('QJs', 0.5),
  createRange('JTs', 0.5), createRange('T9s', 0.5),
];

// ========== 3-bet 范围 ==========

/** 对抗 UTG 开池的 3-bet 范围（5%）*/
const THREE_BET_VS_UTG: CardRange[] = [
  ...createPairRange(12), // AA-QQ
  createRange('AKs'),
];

/** 对抗 MP 开池的 3-bet 范围（8%）*/
const THREE_BET_VS_MP: CardRange[] = [
  ...createPairRange(11), // AA-JJ
  ...createSuitedAceRange(12), // AKs-AQs
];

/** 对抗 CO 开池的 3-bet 范围（12%）*/
const THREE_BET_VS_CO: CardRange[] = [
  ...createPairRange(10), // AA-TT
  ...createSuitedAceRange(10), // AKs-ATs
  createRange('KQs'),
];

/** 对抗 BTN 开池的 3-bet 范围（15%）*/
const THREE_BET_VS_BTN: CardRange[] = [
  ...createPairRange(7), // AA-77
  ...createSuitedAceRange(2), // AKs-A2s
  // 合适连牌（诈唬 3-bet）
  createRange('KQs', 0.5), createRange('QJs', 0.5),
  createRange('JTs', 0.5), createRange('T9s', 0.3),
];

// ========== 范围配置表 ==========

/** 各位置完整范围配置 */
export const GTO_RANGES: Record<PositionName, PreflopRangeConfig> = {
  UTG: {
    position: 'UTG',
    openRange: UTG_OPEN,
    callRange: BB_DEFEND_UTG,
    threeBetRange: THREE_BET_VS_UTG,
    openFrequency: 15,
  },
  MP: {
    position: 'MP',
    openRange: MP_OPEN,
    callRange: BB_DEFEND_UTG,
    threeBetRange: THREE_BET_VS_MP,
    openFrequency: 18,
  },
  CO: {
    position: 'CO',
    openRange: CO_OPEN,
    callRange: BB_DEFEND_BTN,
    threeBetRange: THREE_BET_VS_CO,
    openFrequency: 25,
  },
  BTN: {
    position: 'BTN',
    openRange: BTN_OPEN,
    callRange: BB_DEFEND_BTN,
    threeBetRange: THREE_BET_VS_BTN,
    openFrequency: 40,
  },
  SB: {
    position: 'SB',
    openRange: SB_OPEN,
    callRange: BB_DEFEND_BTN,
    threeBetRange: THREE_BET_VS_BTN,
    openFrequency: 35,
  },
  BB: {
    position: 'BB',
    openRange: [], // BB 不主动开池
    callRange: BB_DEFEND_UTG,
    threeBetRange: THREE_BET_VS_UTG,
    openFrequency: 0,
  },
};

// ========== 位置权重 ==========

/** 位置开池权重（用于范围调整）*/
export const POSITION_OPEN_WEIGHT: Record<PositionName, number> = {
  BTN: 1.0,
  CO: 0.85,
  MP: 0.65,
  UTG: 0.45,
  SB: 0.70,
  BB: 0.75,
};

// ========== 范围检查函数 ==========

/** 检查手牌是否在范围内 */
export function isHandInRange(
  handNotation: string,
  range: CardRange[],
): boolean {
  return range.some(r => {
    if (r.notation === handNotation) return r.weight > 0;
    // 处理 "+" 范围（如 "QQ+"）
    if (r.notation.endsWith('+')) {
      const base = r.notation.slice(0, -1);
      return handNotation.startsWith(base) || isBetterPair(handNotation, base);
    }
    return false;
  });
}

/** 判断是否是更好的对子 */
function isBetterPair(hand: string, base: string): boolean {
  const ranks: Record<string, number> = {
    '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
    '9': 9, 'T': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14,
  };
  if (hand.length !== 2 || base.length !== 2) return false;
  const handRank = ranks[hand[0]] || 0;
  const baseRank = ranks[base[0]] || 0;
  return handRank > baseRank && hand[0] === hand[1];
}

/** 获取某位置的开池范围（带性格调整）*/
export function getOpenRange(
  position: PositionName,
  looseness: number,
): CardRange[] {
  const baseRange = GTO_RANGES[position]?.openRange || [];
  const weight = POSITION_OPEN_WEIGHT[position] || 0.5;

  // 性格调整：looseness 调整范围权重
  const adjustedRange = baseRange.map(r => ({
    ...r,
    weight: r.weight * weight * looseness,
  }));

  // 过滤掉权重过低的牌
  return adjustedRange.filter(r => r.weight >= 0.3);
}

/** 获取对抗某位置的 3-bet 范围 */
export function getThreeBetRange(opponentPosition: PositionName): CardRange[] {
  switch (opponentPosition) {
    case 'UTG': return THREE_BET_VS_UTG;
    case 'MP': return THREE_BET_VS_MP;
    case 'CO': return THREE_BET_VS_CO;
    case 'BTN': return THREE_BET_VS_BTN;
    default: return THREE_BET_VS_CO; // 默认中等范围
  }
}

/** 获取某位置的完整配置 */
export function getPreflopConfig(position: PositionName): PreflopRangeConfig {
  return GTO_RANGES[position] || GTO_RANGES['BB'];
}