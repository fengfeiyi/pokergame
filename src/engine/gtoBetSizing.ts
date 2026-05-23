/**
 * GTO 下注尺寸配置 — v2.0 三层模型基础层
 *
 * 标准下注尺寸：翻前开池、3-bet、翻后 c-bet 等
 * 提供理论最优尺寸基线，性格参数可在此基础上调整
 */
import { PositionName, BetSizingConfig, GamePhase } from '../types/poker';

// ========== 常量配置 ==========

/** 翻前开池基础尺寸（bb）*/
const PREFLOP_OPEN_BASE = 3;

/** BTN 开池特殊尺寸（更小）*/
const BTN_OPEN_SIZE = 2.2;

/** 3-bet 乘数（相对于开池尺寸）*/
const THREE_BET_MULTIPLIER = 3.5;

/** 对抗 BTN 的 3-bet 乘数（稍小）*/
const THREE_BET_VS_BTN_MULTIPLIER = 3;

/** 翻后 c-bet 尺寸范围 */
const CBET_SMALL = 0.33;  // 1/3 pot
const CBET_MEDIUM = 0.55; // 55% pot
const CBET_LARGE = 0.75;  // 3/4 pot

/** 价值下注尺寸 */
const VALUE_BET_SIZE = 0.67; // 2/3 pot

/** 诈唬下注尺寸 */
const BLUFF_BET_SIZE = 0.5; // 1/2 pot

// ========== 牌面干燥度分类 ==========

/** 牌面类型 */
export type BoardTexture = 'dry' | 'semi-dry' | 'wet' | 'very-wet';

/** 判断牌面干燥度 */
export function classifyBoardTexture(communityCards: { rank: number }[]): BoardTexture {
  if (communityCards.length < 3) return 'dry';

  const ranks = communityCards.map(c => c.rank);
  const uniqueRanks = new Set(ranks).size;
  const maxRank = Math.max(...ranks);
  const minRank = Math.min(...ranks);
  const spread = maxRank - minRank;

  // 检查是否有连牌可能性
  const hasConnectors = spread <= 4 && uniqueRanks >= 3;

  // 检查是否有同花可能性（简化判断）
  const flushDrawPossible = false; // 需要花色信息，这里简化

  if (hasConnectors || flushDrawPossible) {
    if (spread <= 3) return 'very-wet';
    return 'wet';
  }

  if (uniqueRanks === 3 && spread >= 4) return 'dry';
  return 'semi-dry';
}

// ========== 下注尺寸函数 ==========

/** 获取翻前开池尺寸 */
export function getPreflopOpenSize(position: PositionName): number {
  if (position === 'BTN') return BTN_OPEN_SIZE;
  return PREFLOP_OPEN_BASE;
}

/** 获取 3-bet 尺寸 */
export function getThreeBetSize(
  openSize: number,
  opponentPosition: PositionName,
): number {
  const multiplier = opponentPosition === 'BTN'
    ? THREE_BET_VS_BTN_MULTIPLIER
    : THREE_BET_MULTIPLIER;
  return openSize * multiplier;
}

/** 获取翻后 c-bet 尺寸（根据牌面干燥度）*/
export function getCbetSize(
  potSize: number,
  boardTexture: BoardTexture,
): number {
  let ratio: number;
  switch (boardTexture) {
    case 'dry':
      ratio = CBET_SMALL; // 干燥牌面小 c-bet
      break;
    case 'semi-dry':
      ratio = CBET_MEDIUM;
      break;
    case 'wet':
    case 'very-wet':
      ratio = CBET_LARGE; // 湿润牌面大 c-bet
      break;
    default:
      ratio = CBET_MEDIUM;
  }
  return Math.floor(potSize * ratio);
}

/** 获取价值下注尺寸 */
export function getValueBetSize(potSize: number): number {
  return Math.floor(potSize * VALUE_BET_SIZE);
}

/** 获取诈唬下注尺寸 */
export function getBluffBetSize(potSize: number): number {
  return Math.floor(potSize * BLUFF_BET_SIZE);
}

/** 获取性格调整后的下注尺寸 */
export function getAdjustedBetSize(
  baseSize: number,
  aggression: number,
): number {
  // 激进度 0-1，调整范围 -20% 到 +30%
  const adjustment = 1 + (aggression - 0.5) * 0.5;
  return Math.floor(baseSize * adjustment);
}

// ========== 完整配置获取 ==========

/** 获取某阶段的下注配置 */
export function getBetSizingConfig(
  phase: GamePhase,
  position: PositionName,
  potSize: number,
  boardTexture?: BoardTexture,
): BetSizingConfig {
  const preflopOpen = getPreflopOpenSize(position);

  return {
    preflopOpenSize: preflopOpen,
    threeBetMultiplier: THREE_BET_MULTIPLIER,
    cbetSize: phase !== 'preflop'
      ? getCbetSize(potSize, boardTexture || 'dry') / potSize
      : 0,
    valueBetSize: VALUE_BET_SIZE,
    bluffBetSize: BLUFF_BET_SIZE,
  };
}

// ========== 默认配置 ==========

/** 默认下注配置 */
export const DEFAULT_BET_SIZING: BetSizingConfig = {
  preflopOpenSize: PREFLOP_OPEN_BASE,
  threeBetMultiplier: THREE_BET_MULTIPLIER,
  cbetSize: CBET_MEDIUM,
  valueBetSize: VALUE_BET_SIZE,
  bluffBetSize: BLUFF_BET_SIZE,
};