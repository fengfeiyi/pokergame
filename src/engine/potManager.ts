/**
 * 边池计算与管理
 */
import { Player, SidePot } from '../types/poker';

/**
 * 计算边池
 *
 * 当有玩家全下时，需要计算边池：
 * - 主池：所有玩家都能参与竞争的池
 * - 边池：只有投入超过主池的玩家才能竞争
 */
export function calculateSidePots(players: Player[], totalPot: number): SidePot[] {
  // 找出所有有投入且未弃牌的玩家
  const contributingPlayers = players
    .filter(p => p.totalBetThisRound > 0 || p.status === 'allin')
    .sort((a, b) => a.totalBetThisRound - b.totalBetThisRound);

  if (contributingPlayers.length === 0) {
    return [
      {
        amount: totalPot,
        eligiblePlayerIds: players.filter(p => p.status !== 'folded').map(p => p.id),
      },
    ];
  }

  const sidePots: SidePot[] = [];
  let previousBet = 0;

  for (let i = 0; i < contributingPlayers.length; i++) {
    const currentBet = contributingPlayers[i].totalBetThisRound;

    if (currentBet <= previousBet) continue;

    // 计算这个级别的边池金额
    let potForThisLevel = 0;
    for (const p of players) {
      if (p.totalBetThisRound > previousBet) {
        potForThisLevel += Math.min(currentBet, p.totalBetThisRound) - previousBet;
      }
    }

    // 找出可以竞争这个边池的玩家
    const eligibleIds = players
      .filter(p => p.status !== 'folded' && p.totalBetThisRound >= currentBet)
      .map(p => p.id);

    if (potForThisLevel > 0 && eligibleIds.length > 0) {
      sidePots.push({
        amount: potForThisLevel,
        eligiblePlayerIds: eligibleIds,
      });
    }

    previousBet = currentBet;
  }

  // 如果没有边池（没人 all-in），整个底池是一个主池
  if (sidePots.length === 0) {
    sidePots.push({
      amount: totalPot,
      eligiblePlayerIds: players.filter(p => p.status !== 'folded').map(p => p.id),
    });
  }

  return sidePots;
}

/**
 * 获取玩家在特定边池中的最大贡献
 */
export function getPlayerContribution(player: Player, potLevel: number): number {
  return Math.min(potLevel, player.totalBetThisRound);
}

/**
 * 计算主池金额
 */
export function getMainPotAmount(players: Player[]): number {
  const minBet = Math.min(
    ...players.filter(p => p.totalBetThisRound > 0).map(p => p.totalBetThisRound),
  );

  let mainPot = 0;
  for (const p of players) {
    mainPot += Math.min(minBet, p.totalBetThisRound);
  }

  return mainPot;
}