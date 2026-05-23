/**
 * 游戏核心逻辑 — v1.5 代码清理版
 *
 * 整合拆分后的模块：
 * - playerFactory: 玩家创建
 * - potManager: 边池管理
 * - handSetup: 手牌初始化
 * - showdown: 摊牌结算
 *
 * v1.5: 删除 actionProcessor.ts，动作处理统一在本文件
 */
import {
  Card,
  GameState,
  Player,
  PlayerStatus,
  WinnerInfo,
  ActionType,
} from '../types/poker';
import { createDeck, shuffleDeck, dealCards } from './deck';
import { evaluateHand, compareEvaluations } from './evaluator';
import { calculateSidePots } from './potManager';
import { cloneGameState } from '../store/clone';

// ========== 重新导出模块 ==========

export { createPlayer } from './playerFactory';
export { calculateSidePots } from './potManager';

// ========== 初始化新一手牌 ==========

/** 初始化新一手牌 */
export function startNewHand(
  players: Player[],
  dealerIndex: number,
  smallBlind: number,
  bigBlind: number,
): GameState {
  // 过滤掉没筹码的玩家
  const activePlayers = players.filter(p => p.chips > 0);
  if (activePlayers.length < 2) {
    return createTerminalState();
  }

  // 创建并洗牌
  const deck = shuffleDeck(createDeck());

  // 重置玩家状态
  const resetPlayers: Player[] = players.map(p => ({
    ...p,
    hand: [] as Card[],
    currentBet: 0,
    totalBetThisRound: 0,
    status: p.chips <= 0 ? ('folded' as PlayerStatus) : ('active' as PlayerStatus),
    isDealer: false,
    isSB: false,
    isBB: false,
    lastAction: undefined,
  }));

  // 计算庄家位置
  const numActive = activePlayers.length;
  let sbIndex: number;
  let bbIndex: number;

  // 2人时庄家是小盲（heads-up规则）
  if (numActive === 2) {
    sbIndex = dealerIndex % players.length;
    while (resetPlayers[sbIndex].status === 'folded') {
      sbIndex = (sbIndex + 1) % players.length;
    }
    bbIndex = (sbIndex + 1) % players.length;
    while (resetPlayers[bbIndex].status === 'folded' || bbIndex === sbIndex) {
      bbIndex = (bbIndex + 1) % players.length;
    }
  } else {
    sbIndex = (dealerIndex + 1) % players.length;
    bbIndex = (dealerIndex + 2) % players.length;

    while (resetPlayers[sbIndex].status === 'folded') {
      sbIndex = (sbIndex + 1) % players.length;
    }
    while (resetPlayers[bbIndex].status === 'folded' || bbIndex === sbIndex) {
      bbIndex = (bbIndex + 1) % players.length;
    }
  }

  resetPlayers[dealerIndex % players.length].isDealer = true;
  resetPlayers[sbIndex].isSB = true;
  resetPlayers[bbIndex].isBB = true;

  // 发手牌
  let currentDeck = deck;
  for (let i = 0; i < resetPlayers.length; i++) {
    if (resetPlayers[i].status === 'active') {
      const { cards, remainingDeck } = dealCards(currentDeck, 2);
      resetPlayers[i] = { ...resetPlayers[i], hand: cards };
      currentDeck = remainingDeck;
    }
  }

  // 下盲注
  const sbPlayer = resetPlayers[sbIndex];
  const bbPlayer = resetPlayers[bbIndex];

  const sbAmount = Math.min(smallBlind, sbPlayer.chips);
  resetPlayers[sbIndex] = {
    ...sbPlayer,
    chips: sbPlayer.chips - sbAmount,
    currentBet: sbAmount,
    totalBetThisRound: sbAmount,
    status: sbPlayer.chips <= smallBlind ? 'allin' : sbPlayer.status,
  };

  const bbAmount = Math.min(bigBlind, bbPlayer.chips);
  resetPlayers[bbIndex] = {
    ...bbPlayer,
    chips: bbPlayer.chips - bbAmount,
    currentBet: bbAmount,
    totalBetThisRound: bbAmount,
    status: bbPlayer.chips <= bigBlind ? 'allin' : bbPlayer.status,
  };

  // 翻前第一个行动者是大盲注左边
  let firstToAct = (bbIndex + 1) % players.length;
  while (resetPlayers[firstToAct].status !== 'active' || resetPlayers[firstToAct].chips <= 0) {
    firstToAct = (firstToAct + 1) % players.length;
    if (firstToAct === bbIndex) break;
  }

  const pot = sbAmount + bbAmount;

  // v1.1: 使用空对象替代 new Map() 和 new Set()
  const roundBets: Record<string, number> = {};
  const hasActedThisRound: Record<string, boolean> = {};

  return {
    players: resetPlayers,
    communityCards: [],
    deck: currentDeck,
    phase: 'preflop',
    pot,
    sidePots: [],
    currentPlayerIndex: firstToAct,
    dealerIndex: dealerIndex % players.length,
    sbIndex,
    bbIndex,
    currentBet: bbAmount,
    minRaise: bigBlind,
    bigBlind,
    smallBlind,
    roundBets,
    hasActedThisRound,
    winners: [],
    isHandComplete: false,
  };
}

/** 创建终局状态 */
function createTerminalState(): GameState {
  return {
    players: [],
    communityCards: [],
    deck: [],
    phase: 'idle',
    pot: 0,
    sidePots: [],
    currentPlayerIndex: -1,
    dealerIndex: -1,
    sbIndex: -1,
    bbIndex: -1,
    currentBet: 0,
    minRaise: 0,
    bigBlind: 10,
    smallBlind: 5,
    roundBets: {},
    hasActedThisRound: {},
    winners: [],
    isHandComplete: true,
  };
}

// ========== 辅助函数 ==========

/** 找到下一个可行动的玩家 */
function findNextActivePlayer(players: Player[], fromIndex: number): number {
  const n = players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (fromIndex + i) % n;
    if (players[idx].status === 'active' && players[idx].chips > 0) {
      return idx;
    }
  }
  return -1;
}

/** 计算活跃（未弃牌）玩家数量 */
function countActivePlayers(players: Player[]): number {
  return players.filter(p => p.status !== 'folded').length;
}

/** 计算可行动（未弃牌且未all-in）的玩家数量 */
function countActablePlayers(players: Player[]): number {
  return players.filter(p => p.status === 'active' && p.chips > 0).length;
}

// ========== 处理玩家动作 ==========

/** 处理玩家动作，返回新状态 */
export function processAction(state: GameState, action: ActionType, raiseAmount?: number): GameState {
  const newState = cloneGameState(state);
  const player = newState.players[newState.currentPlayerIndex];

  if (player.status !== 'active') {
    return newState;
  }

  switch (action) {
    case 'fold':
      return handleFold(newState, player);

    case 'check':
      return handleCheck(newState, player);

    case 'call':
      return handleCall(newState, player);

    case 'raise':
      return handleRaise(newState, player, raiseAmount || 0);

    case 'allin':
      return handleAllIn(newState, player);

    default:
      return newState;
  }
}

/** 处理弃牌（内联版本，避免模块循环依赖） */
function handleFold(state: GameState, player: Player): GameState {
  player.status = 'folded';
  player.lastAction = 'fold';
  state.hasActedThisRound[player.id] = true;

  // 如果只剩一个未弃牌玩家，直接赢
  if (countActivePlayers(state.players) === 1) {
    const winner = state.players.find(p => p.status !== 'folded');
    if (winner) {
      winner.chips += state.pot;
      winner.lastAction = undefined;
      state.winners = [{
        playerId: winner.id,
        amount: state.pot,
        handEvaluation: { rank: 0, values: [], name: '对手弃牌' },
      }];
      state.pot = 0;
      state.isHandComplete = true;
      state.phase = 'showdown';
    }
    return state;
  }

  return advanceToNextPlayer(state);
}

/** 处理过牌 */
function handleCheck(state: GameState, player: Player): GameState {
  player.lastAction = 'check';
  state.hasActedThisRound[player.id] = true;
  return advanceToNextPlayer(state);
}

/** 处理跟注 */
function handleCall(state: GameState, player: Player): GameState {
  const callAmount = Math.min(state.currentBet - player.currentBet, player.chips);
  player.chips -= callAmount;
  player.currentBet += callAmount;
  player.totalBetThisRound += callAmount;
  state.pot += callAmount;
  player.lastAction = 'call';

  if (player.chips === 0) {
    player.status = 'allin';
  }

  state.hasActedThisRound[player.id] = true;
  return advanceToNextPlayer(state);
}

/** 处理加注 */
function handleRaise(state: GameState, player: Player, totalBetAmount: number): GameState {
  const additionalAmount = Math.min(totalBetAmount - player.currentBet, player.chips);
  const actualTotalBet = player.currentBet + additionalAmount;

  state.pot += additionalAmount;
  player.chips -= additionalAmount;
  player.currentBet = actualTotalBet;
  player.totalBetThisRound += additionalAmount;

  const raiseBy = actualTotalBet - state.currentBet;
  state.minRaise = raiseBy;
  state.currentBet = actualTotalBet;

  player.lastAction = 'raise';

  if (player.chips === 0) {
    player.status = 'allin';
  }

  // 加注后，其他玩家需要重新行动
  state.hasActedThisRound = {};
  state.hasActedThisRound[player.id] = true;

  return advanceToNextPlayer(state);
}

/** 处理全下 */
function handleAllIn(state: GameState, player: Player): GameState {
  const allInAmount = player.chips;
  const newBet = player.currentBet + allInAmount;

  state.pot += allInAmount;
  player.chips = 0;
  player.currentBet = newBet;
  player.totalBetThisRound += allInAmount;
  player.status = 'allin';
  player.lastAction = 'allin';

  if (newBet > state.currentBet) {
    const raiseBy = newBet - state.currentBet;
    state.minRaise = raiseBy;
    state.currentBet = newBet;
    // 全下加注，其他人需要重新行动
    state.hasActedThisRound = {};
  }

  state.hasActedThisRound[player.id] = true;
  return advanceToNextPlayer(state);
}

// ========== 推进游戏 ==========

/** 推进到下一个需要行动的玩家或下一阶段 */
function advanceToNextPlayer(state: GameState): GameState {
  const actablePlayers = countActablePlayers(state.players);

  // 如果只有0或1个可行动玩家，且所有人都已行动
  if (actablePlayers <= 1 && isBettingRoundComplete(state)) {
    return advancePhase(state);
  }

  // 检查下注轮是否完成
  if (isBettingRoundComplete(state)) {
    return advancePhase(state);
  }

  // 找下一个可行动的玩家
  const nextIndex = findNextActivePlayer(state.players, state.currentPlayerIndex);
  if (nextIndex === -1 || nextIndex === state.currentPlayerIndex) {
    return advancePhase(state);
  }

  state.currentPlayerIndex = nextIndex;
  return state;
}

/** 检查当前下注轮是否完成 */
function isBettingRoundComplete(state: GameState): boolean {
  const activePlayers = state.players.filter(p => p.status !== 'folded');

  for (const player of activePlayers) {
    // 未行动
    if (!state.hasActedThisRound[player.id]) {
      if (player.status === 'active' && player.chips > 0) {
        return false;
      }
    }
    // 已行动但下注不够（有人加注了）
    if (state.hasActedThisRound[player.id] && player.status === 'active' && player.chips > 0) {
      if (player.currentBet < state.currentBet) {
        return false;
      }
    }
  }

  return true;
}

/** 推进到下一个游戏阶段 */
function advancePhase(state: GameState): GameState {
  // 重置本轮下注
  for (const player of state.players) {
    player.currentBet = 0;
  }
  state.currentBet = 0;
  state.minRaise = state.bigBlind;
  state.hasActedThisRound = {};

  // 计算边池
  state.sidePots = calculateSidePots(state.players, state.pot);

  switch (state.phase) {
    case 'preflop':
      {
        const { cards, remainingDeck } = dealCards(state.deck, 3);
        state.communityCards = cards;
        state.deck = remainingDeck;
        state.phase = 'flop';
      }
      break;

    case 'flop':
      {
        const { cards, remainingDeck } = dealCards(state.deck, 1);
        state.communityCards = [...state.communityCards, ...cards];
        state.deck = remainingDeck;
        state.phase = 'turn';
      }
      break;

    case 'turn':
      {
        const { cards, remainingDeck } = dealCards(state.deck, 1);
        state.communityCards = [...state.communityCards, ...cards];
        state.deck = remainingDeck;
        state.phase = 'river';
      }
      break;

    case 'river':
      state.phase = 'showdown';
      state.isHandComplete = true;
      resolveShowdown(state);
      return state;

    default:
      break;
  }

  // 如果只有一个可行动玩家，跳过剩余下注轮
  if (countActablePlayers(state.players) <= 1) {
    while (state.phase !== 'showdown') {
      switch (state.phase) {
        case 'flop':
          {
            const { cards, remainingDeck } = dealCards(state.deck, 1);
            state.communityCards = [...state.communityCards, ...cards];
            state.deck = remainingDeck;
            state.phase = 'turn';
          }
          break;
        case 'turn':
          {
            const { cards, remainingDeck } = dealCards(state.deck, 1);
            state.communityCards = [...state.communityCards, ...cards];
            state.deck = remainingDeck;
            state.phase = 'river';
          }
          break;
        case 'river':
          state.phase = 'showdown';
          break;
      }
    }
    state.isHandComplete = true;
    resolveShowdown(state);
    return state;
  }

  // 设置第一个行动者
  let firstToAct = (state.dealerIndex + 1) % state.players.length;
  while (
    state.players[firstToAct].status === 'folded' ||
    state.players[firstToAct].status === 'allin' ||
    (state.players[firstToAct].status === 'active' && state.players[firstToAct].chips <= 0)
  ) {
    firstToAct = (firstToAct + 1) % state.players.length;
    if (firstToAct === state.dealerIndex) break;
  }

  state.currentPlayerIndex = firstToAct;

  return state;
}

/** 摊牌结算 */
function resolveShowdown(state: GameState): void {
  const activePlayers = state.players.filter(p => p.status !== 'folded');

  if (activePlayers.length === 1) {
    activePlayers[0].chips += state.pot;
    state.winners = [{
      playerId: activePlayers[0].id,
      amount: state.pot,
      handEvaluation: { rank: 0, values: [], name: '对手弃牌' },
    }];
    state.pot = 0;
    return;
  }

  const sidePots = calculateSidePots(state.players, state.pot);
  state.sidePots = sidePots;

  const winners: WinnerInfo[] = [];

  for (const pot of sidePots) {
    const eligibleActive = activePlayers.filter(p => pot.eligiblePlayerIds.includes(p.id));

    if (eligibleActive.length === 0) continue;

    if (eligibleActive.length === 1) {
      winners.push({
        playerId: eligibleActive[0].id,
        amount: pot.amount,
        handEvaluation: evaluateHand(eligibleActive[0].hand, state.communityCards),
      });
      continue;
    }

    const evaluations = eligibleActive.map(p => ({
      player: p,
      evaluation: evaluateHand(p.hand, state.communityCards),
    }));

    evaluations.sort((a, b) => compareEvaluations(b.evaluation, a.evaluation));

    const bestEval = evaluations[0].evaluation;
    const winnersInPot = evaluations.filter(e => compareEvaluations(e.evaluation, bestEval) === 0);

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

  for (const winner of winners) {
    const player = state.players.find(p => p.id === winner.playerId);
    if (player) {
      player.chips += winner.amount;
    }
  }

  state.winners = winners;
  state.pot = 0;
}

// ========== 查询函数 ==========

/** 获取可用的操作列表 */
export function getAvailableActions(state: GameState, playerIndex: number): ActionType[] {
  const player = state.players[playerIndex];
  if (player.status !== 'active' || player.chips <= 0) {
    return [];
  }

  const actions: ActionType[] = ['fold'];

  if (player.currentBet >= state.currentBet) {
    actions.push('check');
  } else {
    actions.push('call');
  }

  if (player.chips > state.currentBet - player.currentBet) {
    actions.push('raise');
  }

  actions.push('allin');

  return actions;
}

/** 获取跟注金额 */
export function getCallAmount(state: GameState, playerIndex: number): number {
  const player = state.players[playerIndex];
  return Math.min(state.currentBet - player.currentBet, player.chips);
}

/** 获取最小加注额（加注到的总额） */
export function getMinRaiseTo(state: GameState): number {
  return state.currentBet + state.minRaise;
}

/** 获取最大加注额（全下到的总额） */
export function getMaxRaiseTo(state: GameState, playerIndex: number): number {
  const player = state.players[playerIndex];
  return player.currentBet + player.chips;
}

/** 判断某个玩家是否为当前行动者 */
export function isPlayerTurn(state: GameState, playerIndex: number): boolean {
  return state.currentPlayerIndex === playerIndex && !state.isHandComplete;
}

/** 移动庄家位到下一个活跃玩家 */
export function getNextDealerIndex(players: Player[], currentDealerIndex: number): number {
  const n = players.length;
  let next = (currentDealerIndex + 1) % n;
  let count = 0;
  while (players[next].chips <= 0 && count < n) {
    next = (next + 1) % n;
    count++;
  }
  return next;
}

/** 跳过不可行动的玩家 */
export function skipNonActablePlayer(gs: GameState): GameState {
  const currentPlayer = gs.players[gs.currentPlayerIndex];
  if (currentPlayer && currentPlayer.status !== 'active') {
    gs.hasActedThisRound[currentPlayer.id] = true;
  }

  if (isBettingRoundComplete(gs)) {
    return advancePhase(gs);
  }

  const nextIndex = findNextActivePlayer(gs.players, gs.currentPlayerIndex);
  if (nextIndex === -1) {
    return advancePhase(gs);
  }

  gs.currentPlayerIndex = nextIndex;
  return gs;
}