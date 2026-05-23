/**
 * 手牌记录构建器 — v1.4 代码清理版
 *
 * 使用统一的位置计算函数
 */
import { GameState, HandRecord, PhaseAction } from '../types/poker';
import { getPositionName, getPositionLabelChinese } from '../engine/positionWeight';

/**
 * 构建结果消息（用于显示）
 */
export function buildResultMessage(gs: GameState): string {
  return gs.winners
    .map(w => {
      const player = gs.players.find(p => p.id === w.playerId);
      return player ? `${player.name} (${w.handEvaluation.name}) +${w.amount}` : '';
    })
    .filter(Boolean)
    .join(', ');
}

/**
 * 构建一手牌的对局记录
 */
export function buildHandRecord(
  gs: GameState,
  actions: PhaseAction[],
  startChips: number,
  endChips: number,
  numPlayers: number,
): HandRecord {
  const humanPlayer = gs.players.find(p => p.isHuman);
  if (!humanPlayer) {
    throw new Error('No human player found');
  }

  const isWinner = gs.winners.some(w => w.playerId === humanPlayer.id);
  const winnerEval = gs.winners.find(w => w.playerId === humanPlayer.id)?.handEvaluation;

  // VPIP 判断
  const preflopActions = actions.filter(a => a.phase === 'preflop');
  const preflopFold = preflopActions.length === 1 && preflopActions[0].action === 'fold';
  const didVPip = !preflopFold;

  // PFR 判断
  const didPFR = preflopActions.some(a => a.action === 'raise' || a.action === 'allin');

  // 摊牌判断
  const wentToShowdown = humanPlayer.status !== 'folded' && gs.phase === 'showdown';

  // 全下判断
  const didAllIn = actions.some(a => a.action === 'allin') || humanPlayer.status === 'allin';

  // 位置名称
  const activePlayerCount = gs.players.filter(p => p.chips > 0 || p.status === 'active').length;
  const positionNameStr = getPositionName(humanPlayer.seatIndex, gs.dealerIndex, activePlayerCount);

  // 中文位置名（用于显示）
  const positionNameDisplay = getPositionLabelChinese(
    humanPlayer.seatIndex,
    gs.dealerIndex,
    numPlayers,
  );

  // === 新增字段 ===

  // 翻前是否面对加注（简化判断）
  const preflopRaiseFaced = preflopActions.some(a => a.action === 'call' || a.action === 'raise')
    && preflopActions.some(a => a.action === 'call');

  // 是否 3-bet
  const did3Bet = preflopActions.filter(a => a.action === 'raise').length >= 1 && preflopRaiseFaced;

  // 是否 c-bet（翻前加注后，翻牌圈第一个下注）
  const flopActions = actions.filter(a => a.phase === 'flop');
  const didCBet = didPFR && flopActions.some(a => a.action === 'raise');

  // 是否弃牌于 c-bet
  const didFoldToCBet = flopActions.length === 1 && flopActions[0].action === 'fold' && !didPFR;

  // 关键决策时的底池大小
  const potSizeAtAction = gs.pot;

  // 对手数量（未弃牌的非人类玩家）
  const opponentCount = gs.players.filter(
    p => !p.isHuman && p.status !== 'folded',
  ).length;

  return {
    id: `hand_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    numPlayers,
    dealerIndex: gs.dealerIndex,
    seatIndex: humanPlayer.seatIndex,
    positionName: positionNameDisplay,
    startChips,
    endChips,
    chipChange: endChips - startChips,
    didVPip,
    didPFR,
    wentToShowdown,
    didWin: isWinner,
    actions,
    holeCards: [...humanPlayer.hand],
    communityCards: [...gs.communityCards],
    handName: winnerEval?.name ?? (humanPlayer.status === 'folded' ? '弃牌' : '未摊牌'),
    didAllIn,
    preflopRaiseFaced,
    did3Bet,
    didCBet,
    didFoldToCBet,
    potSizeAtAction,
    opponentCount,
  };
}