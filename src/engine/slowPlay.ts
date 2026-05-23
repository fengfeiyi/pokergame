/**
 * 慢打逻辑
 *
 * 超强牌过牌/跟注诱敌，让对手投入更多筹码
 * 主要由 tricky 型使用，其他性格概率较低
 */
import { ActionType, GamePhase } from '../types/poker';
import { PersonalityConfig } from './personalityConfig';

/**
 * 判断是否应该慢打
 *
 * @param handStrength 手牌强度 [0,1]
 * @param personality 性格配置
 * @param phase 当前游戏阶段
 * @returns 是否慢打
 */
export function shouldSlowPlay(
  handStrength: number,
  personality: PersonalityConfig,
  phase: GamePhase,
): boolean {
  // 只有非常强的牌才值得慢打（强度 >= 0.75）
  if (handStrength < 0.75) return false;

  // 使用性格配置的慢打概率
  let prob = personality.slowPlayProbability;

  // 河牌阶段不慢打（没有更多下注轮了）
  if (phase === 'river') {
    prob *= 0.2;
  }

  // 翻牌圈慢打最常见（还有两轮下注可以提取价值）
  if (phase === 'flop') {
    prob *= 1.2;
  }

  // 极强牌（>= 0.9）降低慢打概率，避免过度慢打导致价值流失
  if (handStrength >= 0.9) {
    prob *= 0.7;
  }

  prob = Math.max(0, Math.min(1, prob));

  return Math.random() < prob;
}

/**
 * 获取慢打时的行动
 * 慢打策略：优先 check，如果只能 call 则 call，避免 raise
 *
 * @param availableActions 当前可用的行动列表
 * @returns 慢打行动
 */
export function getSlowPlayAction(availableActions: ActionType[]): ActionType {
  // 优先过牌（看起来弱，诱敌下注）
  if (availableActions.includes('check')) {
    return 'check';
  }

  // 不能过牌时跟注（让对手觉得你没有强牌）
  if (availableActions.includes('call')) {
    return 'call';
  }

  // 极端情况：只有 raise/allin/fold（强牌不应该弃牌）
  // 加注虽然暴露了牌力，但好过弃牌
  if (availableActions.includes('raise')) {
    return 'raise';
  }

  if (availableActions.includes('allin')) {
    return 'allin';
  }

  return 'fold';
}
