/**
 * 摊牌结算
 */
import { GameState, WinnerInfo } from '../types/poker';
import { evaluateHand, compareEvaluations } from './evaluator';
import { calculateSidePots } from './potManager';

/**
 * 执行摊牌结算
 */
export function resolveShowdown(state: GameState): void {
  const activePlayers = state.players.filter(p => p.status !== 'folded');

  // 只剩一个玩家（其他都弃牌）
  if (activePlayers.length === 1) {
    activePlayers[0].chips += state.pot;
    state.winners = [
      {
        playerId: activePlayers[0].id,
        amount: state.pot,
        handEvaluation: { rank: 0, values: [], name: '对手弃牌' },
      },
    ];
    state.pot = 0;
    return;
  }

  // 计算边池
  const sidePots = calculateSidePots(state.players, state.pot);
  state.sidePots = sidePots;

  const winners: WinnerInfo[] = [];

  // 按边池逐一分配
  for (const pot of sidePots) {
    const eligibleActive = activePlayers.filter(p => pot.eligiblePlayerIds.includes(p.id));

    if (eligibleActive.length === 0) continue;

    // 只有一人竞争，直接获胜
    if (eligibleActive.length === 1) {
      winners.push({
        playerId: eligibleActive[0].id,
        amount: pot.amount,
        handEvaluation: evaluateHand(eligibleActive[0].hand, state.communityCards),
      });
      continue;
    }

    // 评估每个人的手牌
    const evaluations = eligibleActive.map(p => ({
      player: p,
      evaluation: evaluateHand(p.hand, state.communityCards),
    }));

    // 按手牌强度排序
    evaluations.sort((a, b) => compareEvaluations(b.evaluation, a.evaluation));

    const bestEval = evaluations[0].evaluation;
    const winnersInPot = evaluations.filter(
      e => compareEvaluations(e.evaluation, bestEval) === 0,
    );

    // 平均分配（余数给第一个赢家）
    const share = Math.floor(pot.amount / winnersInPot.length);
    const remainder = pot.amount - share * winnersInPot.length;

    winnersInPot.forEach((w, i) => {
      winners.push({
        playerId: w.player.id,
        amount: share + (i === 0 ? remainder : 0),
        handEvaluation: w.evaluation,
      });
    });
  }

  // 分配筹码给赢家
  for (const winner of winners) {
    const player = state.players.find(p => p.id === winner.playerId);
    if (player) {
      player.chips += winner.amount;
    }
  }

  state.winners = winners;
  state.pot = 0;
}

/**
 * 判断是否需要摊牌
 */
export function needsShowdown(state: GameState): boolean {
  const activePlayers = state.players.filter(p => p.status !== 'folded');
  return activePlayers.length > 1;
}