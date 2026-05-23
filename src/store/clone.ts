/**
 * 状态克隆工具 — 性能优化版
 *
 * 针对 GameState 结构的专用克隆函数
 * 比通用 JSON.parse(JSON.stringify) 更高效
 */
import { GameState, Player, SidePot, WinnerInfo } from '../types/poker';

/** 克隆玩家对象 */
export function clonePlayer(player: Player): Player {
  return {
    ...player,
    hand: [...player.hand],
  };
}

/** 克隆玩家数组 */
export function clonePlayers(players: Player[]): Player[] {
  return players.map(clonePlayer);
}

/** 克隆边池 */
export function cloneSidePots(sidePots: SidePot[]): SidePot[] {
  return sidePots.map(sp => ({ ...sp }));
}

/** 克隆赢家信息 */
export function cloneWinners(winners: WinnerInfo[]): WinnerInfo[] {
  return winners.map(w => ({
    ...w,
    handEvaluation: { ...w.handEvaluation },
  }));
}

/**
 * 克隆完整的 GameState — 专用优化版本 (v1.1)
 *
 * 性能对比（相对于 JSON.parse(JSON.stringify）：
 * - 专用克隆：约 3-5x 更快
 * - 避免了序列化/反序列化的开销
 * - v1.1: 使用普通对象替代 Map/Set，更易序列化
 */
export function cloneGameState(gs: GameState): GameState {
  return {
    ...gs,
    players: clonePlayers(gs.players),
    communityCards: [...gs.communityCards],
    deck: [...gs.deck],
    sidePots: cloneSidePots(gs.sidePots),
    roundBets: { ...gs.roundBets },
    hasActedThisRound: { ...gs.hasActedThisRound },
    winners: cloneWinners(gs.winners),
  };
}

/**
 * 轻量级克隆 — 用于不需要完整克隆的场景
 * 只克隆会在当前操作中发生变化的部分
 */
export function lightCloneGameState(gs: GameState): GameState {
  return {
    ...gs,
    players: gs.players.map(p => ({
      ...p,
      hand: [...p.hand],
    })),
    communityCards: [...gs.communityCards],
    deck: [...gs.deck],
  };
}

/**
 * 选择性克隆 — 根据操作类型选择克隆策略 (v1.1)
 *
 * @param actionType 玩家操作类型
 * @param gs 游戏状态
 */
export function selectiveClone(actionType: string, gs: GameState): GameState {
  // fold/check 只需要克隆当前玩家的基本属性
  if (actionType === 'fold' || actionType === 'check') {
    return {
      ...gs,
      players: gs.players.map(p => ({ ...p, hand: [...p.hand] })),
      hasActedThisRound: { ...gs.hasActedThisRound },
    };
  }

  // call/raise/allin 需要完整克隆（涉及筹码、底池变化）
  return cloneGameState(gs);
}