/**
 * 位置权重系统
 *
 * 翻前/翻后分阶段位置权重
 * 越后面的位置权重越高，表示位置优势越大
 *
 * v1.4: 添加中文位置名称函数，统一位置计算逻辑
 */
import { PositionName } from '../types/poker';

/**
 * 翻前位置权重
 * 后位优势更大，可以更激进地开牌和3-bet
 * 权重范围 [0.6, 1.4]
 */
const PREFLOP_WEIGHTS: Record<PositionName, number> = {
  UTG: 0.65,
  MP: 0.75,
  CO: 0.95,
  BTN: 1.3,
  SB: 0.7,
  BB: 0.6,
};

/**
 * 翻后位置权重
 * 后位优势依然存在但不如翻前明显
 * 权重范围 [0.8, 1.2]
 */
const POSTFLOP_WEIGHTS: Record<PositionName, number> = {
  UTG: 0.8,
  MP: 0.85,
  CO: 0.95,
  BTN: 1.15,
  SB: 0.9,
  BB: 0.85,
};

/**
 * 获取翻前位置权重
 * @param position 位置名称
 * @param numPlayers 当前玩家数量（影响位置意义）
 */
export function getPreflopWeight(position: PositionName, numPlayers: number): number {
  const baseWeight = PREFLOP_WEIGHTS[position] || 0.8;
  // 2人桌时位置意义减弱
  if (numPlayers <= 2) return 0.9 + (baseWeight - 0.9) * 0.3;
  return baseWeight;
}

/**
 * 获取翻后位置权重
 * @param position 位置名称
 * @param numPlayers 当前玩家数量
 */
export function getPostflopWeight(position: PositionName, numPlayers: number): number {
  const baseWeight = POSTFLOP_WEIGHTS[position] || 0.9;
  if (numPlayers <= 2) return 0.95 + (baseWeight - 0.95) * 0.3;
  return baseWeight;
}

/**
 * 根据座位索引、庄家索引和玩家数量计算位置名称（英文）
 * 适用于 2-6 人桌
 */
export function getPositionName(
  seatIndex: number,
  dealerIndex: number,
  numPlayers: number,
): PositionName {
  if (numPlayers <= 1) return 'BB';

  // 计算相对庄家的位置（从庄家逆时针：庄家→SB→BB→UTG→MP→CO）
  const relPos = (seatIndex - dealerIndex + numPlayers) % numPlayers;

  if (numPlayers === 2) {
    // Heads-up: 庄家=SB
    return relPos === 0 ? 'SB' : 'BB';
  }

  if (numPlayers === 3) {
    const map: Record<number, PositionName> = { 0: 'BTN', 1: 'SB', 2: 'BB' };
    return map[relPos] || 'BB';
  }

  if (numPlayers === 4) {
    const map: Record<number, PositionName> = { 0: 'BTN', 1: 'SB', 2: 'BB', 3: 'UTG' };
    return map[relPos] || 'BB';
  }

  if (numPlayers === 5) {
    const map: Record<number, PositionName> = { 0: 'BTN', 1: 'SB', 2: 'BB', 3: 'UTG', 4: 'CO' };
    return map[relPos] || 'BB';
  }

  // 6 人桌
  const map: Record<number, PositionName> = {
    0: 'BTN', 1: 'SB', 2: 'BB', 3: 'UTG', 4: 'MP', 5: 'CO',
  };
  return map[relPos] || 'BB';
}

/**
 * 获取中文位置名称（用于 UI 显示）
 *
 * v1.4: 统一位置名称计算，避免重复代码
 */
export function getPositionLabelChinese(
  seatIndex: number,
  dealerIndex: number,
  numPlayers: number,
): string {
  if (numPlayers === 2) return seatIndex === dealerIndex ? '庄/小盲' : '大盲';

  const relPos = (seatIndex - dealerIndex + numPlayers) % numPlayers;

  const labels: Record<number, Record<number, string>> = {
    3: { 0: '庄家', 1: '小盲', 2: '大盲' },
    4: { 0: '庄家', 1: '小盲', 2: '大盲', 3: '枪口' },
    5: { 0: '庄家', 1: '小盲', 2: '大盲', 3: '枪口', 4: '关煞' },
    6: { 0: '庄家', 1: '小盲', 2: '大盲', 3: '枪口', 4: '劫位', 5: '关煞' },
  };

  return labels[numPlayers]?.[relPos] || `位置${relPos}`;
}
