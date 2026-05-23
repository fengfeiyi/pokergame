/**
 * 决策随机化器 — v2.0 三层模型增强版
 *
 * 概率决策替代硬阈值
 * 将手牌强度区间映射为概率分布，然后按概率采样行动
 * v1.5: 提取强度阈值为常量
 * v2.0: 添加对手调整参数，支持动态门槛调整
 */
import { ActionType, ActionProbabilities } from '../types/poker';
import { PersonalityConfig } from './personalityConfig';

// ========== 强度阈值常量 ==========

/** 超强牌阈值（超强牌区间） */
const STRENGTH_SUPER_STRONG = 0.85;

/** 强牌阈值 */
const STRENGTH_STRONG = 0.65;

/** 中等偏强阈值 */
const STRENGTH_MEDIUM_STRONG = 0.45;

/** 中等偏弱阈值 */
const STRENGTH_MEDIUM_WEAK = 0.3;

/** 弱牌阈值 */
const STRENGTH_WEAK = 0.15;

/** 激进度对加注概率的影响系数 */
const AGGRESSION_RAISE_BONUS = 0.15;

/**
 * 根据手牌强度和性格配置，计算各行动的概率分布
 *
 * @param strength 手牌强度 [0, 1]
 * @param personality 性格配置
 * @param thresholdAdjustment 对手调整阈值（可选）
 * @returns 各行动的概率（和为1）
 */
export function getActionProbabilities(
  strength: number,
  personality: PersonalityConfig,
  thresholdAdjustment?: number,
): ActionProbabilities {
  // 基于强度的基础概率
  let foldProb = 0;
  let checkProb = 0;
  let callProb = 0;
  let raiseProb = 0;
  let allinProb = 0;

  // 松紧度影响入池门槛
  const effectiveStrength = strength + (personality.looseness - 0.5) * 0.2;

  // v2.0: 对手调整阈值
  const adjustedStrength = thresholdAdjustment
    ? effectiveStrength + thresholdAdjustment
    : effectiveStrength;

  // 激进度影响加注倾向
  const aggroBonus = personality.aggression * AGGRESSION_RAISE_BONUS;

  if (adjustedStrength >= STRENGTH_SUPER_STRONG) {
    // 超强牌
    foldProb = 0;
    checkProb = 0;
    callProb = 0.1;
    raiseProb = 0.6 + aggroBonus * 0.3;
    allinProb = 0.3 - aggroBonus * 0.3;
  } else if (adjustedStrength >= STRENGTH_STRONG) {
    // 强牌
    foldProb = 0;
    checkProb = 0.05;
    callProb = 0.25 - aggroBonus * 0.2;
    raiseProb = 0.55 + aggroBonus * 0.2;
    allinProb = 0.15;
  } else if (adjustedStrength >= STRENGTH_MEDIUM_STRONG) {
    // 中等偏强
    foldProb = 0;
    checkProb = 0.1;
    callProb = 0.4 - aggroBonus * 0.3;
    raiseProb = 0.35 + aggroBonus * 0.3;
    allinProb = 0.15;
  } else if (adjustedStrength >= STRENGTH_MEDIUM_WEAK) {
    // 中等偏弱
    foldProb = 0.1 - (personality.looseness - 0.5) * 0.15;
    checkProb = 0.15;
    callProb = 0.45 + (1 - personality.aggression) * 0.1;
    raiseProb = 0.2 + aggroBonus * 0.25;
    allinProb = 0.1;
  } else if (adjustedStrength >= STRENGTH_WEAK) {
    // 弱牌
    foldProb = 0.2 - (personality.looseness - 0.5) * 0.3;
    checkProb = 0.2;
    callProb = 0.35 * personality.looseness;
    raiseProb = 0.15 * personality.aggression;
    allinProb = 0;
  } else {
    // 很弱
    foldProb = 0.35 - (personality.looseness - 0.5) * 0.4;
    checkProb = 0.25;
    callProb = 0.25 * personality.looseness;
    raiseProb = 0.1 * personality.aggression;
    allinProb = 0;
  }

  // 确保概率非负
  foldProb = Math.max(0, foldProb);
  checkProb = Math.max(0, checkProb);
  callProb = Math.max(0, callProb);
  raiseProb = Math.max(0, raiseProb);
  allinProb = Math.max(0, allinProb);

  // 归一化
  const total = foldProb + checkProb + callProb + raiseProb + allinProb;
  if (total === 0) {
    return { fold: 1, check: 0, call: 0, raise: 0, allin: 0 };
  }

  return {
    fold: foldProb / total,
    check: checkProb / total,
    call: callProb / total,
    raise: raiseProb / total,
    allin: allinProb / total,
  };
}

/**
 * 根据概率分布采样一个行动
 * 同时考虑当前可用的行动列表
 */
export function sampleAction(
  probabilities: ActionProbabilities,
  availableActions: ActionType[],
): ActionType {
  // 过滤出可用行动，并获取对应概率
  const actionMap: { action: ActionType; prob: number }[] = [];

  // check 和 call 互斥
  const canCheck = availableActions.includes('check');
  const canCall = availableActions.includes('call');

  if (availableActions.includes('fold')) {
    actionMap.push({ action: 'fold', prob: probabilities.fold });
  }

  if (canCheck) {
    // 如果可以 check，check 概率 = 原 check 概率 + 原 call 概率
    actionMap.push({ action: 'check', prob: probabilities.check + probabilities.call });
  } else if (canCall) {
    actionMap.push({ action: 'call', prob: probabilities.call });
  }

  if (availableActions.includes('raise')) {
    actionMap.push({ action: 'raise', prob: probabilities.raise });
  }

  if (availableActions.includes('allin')) {
    actionMap.push({ action: 'allin', prob: probabilities.allin });
  }

  // 如果没有可用行动，返回 fold
  if (actionMap.length === 0) return 'fold';

  // 归一化
  const total = actionMap.reduce((s, a) => s + a.prob, 0);
  if (total === 0) return 'fold';

  // 按概率采样
  const rand = Math.random() * total;
  let cumulative = 0;
  for (const item of actionMap) {
    cumulative += item.prob;
    if (rand <= cumulative) {
      return item.action;
    }
  }

  // 兜底返回最后一个
  return actionMap[actionMap.length - 1].action;
}
