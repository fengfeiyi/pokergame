/**
 * 诈唬系统 — v2.0 三层模型增强版
 *
 * 诈唬频率 + semi-bluff + 时机判断
 * 诈唬决策受性格配置、位置、底池大小、对手数量、对手画像影响
 * v1.5: 提取阈值为常量
 * v2.0: 添加对手画像参数，支持动态调整
 */
import { PositionName, OpponentProfile, OpponentAdjustment } from '../types/poker';
import { PersonalityConfig } from './personalityConfig';

// ========== 诈唬阈值常量 ==========

/** 多人底池对手数量阈值（超出则降低诈唬频率） */
const MULTIPLE_OPPONENTS_THRESHOLD = 3;

/** 两人底池阈值 */
const TWO_OPPONENTS_THRESHOLD = 2;

/** 大底池阈值（超出则略微提高诈唬收益） */
const LARGE_POT_THRESHOLD = 100;

/** 多人底池诈唬频率乘数 */
const MULTIPLE_OPPONENTS_BLUFF_MULTIPLIER = 0.6;

/** 两人底池诈唬频率乘数 */
const TWO_OPPONENTS_BLUFF_MULTIPLIER = 0.8;

/** 大底池诈唬频率乘数 */
const LARGE_POT_BLUFF_MULTIPLIER = 1.1;

/** 位置诈唬加成因子：后位诈唬更有效 */
const POSITION_BLUFF_MULTIPLIER: Record<PositionName, number> = {
  BTN: 1.4,
  CO: 1.2,
  MP: 0.9,
  UTG: 0.7,
  SB: 1.1,
  BB: 0.8,
};

/**
 * 判断是否应该诈唬
 *
 * @param personality 性格配置
 * @param position 当前位置
 * @param potSize 底池大小
 * @param opponentCount 对手数量
 * @returns 是否诈唬
 */
export function shouldBluff(
  personality: PersonalityConfig,
  position: PositionName,
  potSize: number,
  opponentCount: number,
  opponentAdjustment?: OpponentAdjustment,
): boolean {
  let freq = personality.bluffFrequency;

  // 位置加成
  const posMultiplier = POSITION_BLUFF_MULTIPLIER[position] || 1.0;
  freq *= posMultiplier;

  // 对手越多诈唬越难成功，降低频率（但降幅减小）
  if (opponentCount >= MULTIPLE_OPPONENTS_THRESHOLD) {
    freq *= MULTIPLE_OPPONENTS_BLUFF_MULTIPLIER;
  } else if (opponentCount === TWO_OPPONENTS_THRESHOLD) {
    freq *= TWO_OPPONENTS_BLUFF_MULTIPLIER;
  }

  // 底池越大，诈唬收益越高，略微提升
  if (potSize > LARGE_POT_THRESHOLD) {
    freq *= LARGE_POT_BLUFF_MULTIPLIER;
  }

  // v2.0: 对手画像调整
  if (opponentAdjustment) {
    freq *= opponentAdjustment.bluffMultiplier;
    // 如果对手画像明确不建议诈唬
    if (!opponentAdjustment.shouldBluff) {
      freq *= 0.3; // 大幅降低但仍留有小概率
    }
  }

  // 限制在 [0, 1]
  freq = Math.max(0, Math.min(1, freq));

  return Math.random() < freq;
}

/**
 * 判断是否应该 semi-bluff（半诈唬）
 * Semi-bluff 是在有 outs 改善的情况下加注，既有诈唬成分也有成牌期望
 *
 * @param personality 性格配置
 * @param outs 改善 outs 数量
 * @param position 当前位置
 * @returns 是否 semi-bluff
 */
export function shouldSemiBluff(
  personality: PersonalityConfig,
  outs: number,
  position: PositionName,
): boolean {
  // Outs 越多，semi-bluff 越合理（降低门槛到3 outs）
  if (outs < 3) return false;

  // Semi-bluff 频率 = 基础诈唬频率 × outs 加成
  let semiBluffFreq = personality.bluffFrequency * 0.8;

  // outs 加成：8+ outs 频率翻倍
  if (outs >= 8) {
    semiBluffFreq *= 2.0;
  } else if (outs >= 6) {
    semiBluffFreq *= 1.5;
  }

  // 位置加成
  const posMultiplier = POSITION_BLUFF_MULTIPLIER[position] || 1.0;
  semiBluffFreq *= posMultiplier;

  // 激进度加成
  semiBluffFreq *= (0.5 + personality.aggression * 0.5);

  semiBluffFreq = Math.max(0, Math.min(1, semiBluffFreq));

  return Math.random() < semiBluffFreq;
}

/**
 * 计算诈唬加注金额
 *
 * @param potSize 底池大小
 * @param personality 性格配置
 * @returns 加注到的总金额
 */
export function getBluffRaiseAmount(potSize: number, personality: PersonalityConfig): number {
  // 诈唬加注通常在 50%-100% 底池
  const baseMultiplier = 0.5 + personality.aggression * 0.5;
  const multiplier = baseMultiplier + (Math.random() - 0.5) * 0.2;
  return Math.floor(potSize * Math.max(0.5, multiplier));
}
