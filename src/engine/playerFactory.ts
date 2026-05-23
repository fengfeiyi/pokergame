/**
 * 玩家创建与初始化
 */
import { Player, AIPersonality } from '../types/poker';

/**
 * 创建初始玩家对象
 */
export function createPlayer(
  id: string,
  name: string,
  chips: number,
  isHuman: boolean,
  seatIndex: number,
  personality?: AIPersonality,
): Player {
  return {
    id,
    name,
    chips,
    hand: [],
    currentBet: 0,
    totalBetThisRound: 0,
    status: 'active',
    isHuman,
    personality,
    seatIndex,
    isDealer: false,
    isSB: false,
    isBB: false,
    lastAction: undefined,
  };
}

/**
 * 重置玩家状态（用于新一手牌）
 */
export function resetPlayerForNewHand(player: Player): Player {
  return {
    ...player,
    hand: [],
    currentBet: 0,
    totalBetThisRound: 0,
    status: player.chips <= 0 ? 'folded' : 'active',
    isDealer: false,
    isSB: false,
    isBB: false,
    lastAction: undefined,
  };
}