/**
 * AI 决策门面（Facade） — v2.0 三层模型
 *
 * 重构为调用 aiEngine，保持 makeAIDecision 接口签名不变
 * 返回格式: { action, raiseAmount?, debugReason? }
 * v2.0: 整合三层模型，记录对手行动到 opponentMemory
 */
import { GameState, ActionType, AIDecision } from '../types/poker';
import { aiDecisionEngine } from './aiEngine';
import { opponentMemory } from './opponentMemory';
import { getPositionName } from './positionWeight';

/** AI 决策：根据性格和局势做出下注决策 */
export function makeAIDecision(
  state: GameState,
  playerIndex: number,
): AIDecision {
  const decision = aiDecisionEngine.makeDecision(state, playerIndex);

  // 记录 AI 行动到对手记忆（供其他 AI 参考）
  const player = state.players[playerIndex];
  if (player && !player.isHuman && state.phase !== 'idle' && state.phase !== 'showdown') {
    const position = getPositionName(
      player.seatIndex,
      state.dealerIndex,
      state.players.filter(p => p.chips > 0 || p.status === 'active').length,
    );

    opponentMemory.recordAction(
      player.id,
      decision.action,
      state.phase,
      {
        chips: player.chips,
        position,
        personality: player.personality,
        isHuman: false,
      },
    );
  }

  return decision;
}

/** 导出：获取对手画像（供 UI 显示） */
export { opponentMemory };
