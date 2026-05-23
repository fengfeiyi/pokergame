/**
 * 手牌初始化 — 发牌、盲注、阶段推进
 */
import { GameState, Player, GamePhase, Card } from '../types/poker';
import { createDeck, shuffleDeck, dealCards } from './deck';
import { resetPlayerForNewHand } from './playerFactory';
import { calculateSidePots } from './potManager';
import { resolveShowdown } from './showdown';

/**
 * 创建新一手牌的游戏状态
 */
export function startNewHand(
  players: Player[],
  dealerIndex: number,
  smallBlind: number,
  bigBlind: number,
): GameState {
  // 过滤有筹码的玩家
  const activePlayers = players.filter(p => p.chips > 0);
  if (activePlayers.length < 2) {
    return createTerminalState();
  }

  // 创建并洗牌
  const deck = shuffleDeck(createDeck());

  // 重置所有玩家状态
  const resetPlayers = players.map(p => resetPlayerForNewHand(p));

  // 计算盲注位置
  const numActive = activePlayers.length;
  let sbIndex: number;
  let bbIndex: number;

  // 2人时庄家是小盲（heads-up 规则）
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
    bbIndex = (sbIndex + 1) % players.length;

    while (resetPlayers[sbIndex].status === 'folded') {
      sbIndex = (sbIndex + 1) % players.length;
    }
    while (resetPlayers[bbIndex].status === 'folded' || bbIndex === sbIndex) {
      bbIndex = (bbIndex + 1) % players.length;
    }
  }

  // 设置庄家/盲注标记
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

  // 翻前第一个行动者（大盲左边）
  let firstToAct = (bbIndex + 1) % players.length;
  while (resetPlayers[firstToAct].status !== 'active' || resetPlayers[firstToAct].chips <= 0) {
    firstToAct = (firstToAct + 1) % players.length;
    if (firstToAct === bbIndex) break;
  }

  const pot = sbAmount + bbAmount;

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
    roundBets: {},
    hasActedThisRound: {},
    winners: [],
    isHandComplete: false,
  };
}

/**
 * 创建终局状态（游戏结束）
 */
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

/**
 * 推进到下一游戏阶段
 */
export function advancePhase(state: GameState): GameState {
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
      // 翻牌
      {
        const { cards, remainingDeck } = dealCards(state.deck, 3);
        state.communityCards = cards;
        state.deck = remainingDeck;
        state.phase = 'flop';
      }
      break;

    case 'flop':
      // 转牌
      {
        const { cards, remainingDeck } = dealCards(state.deck, 1);
        state.communityCards = [...state.communityCards, ...cards];
        state.deck = remainingDeck;
        state.phase = 'turn';
      }
      break;

    case 'turn':
      // 河牌
      {
        const { cards, remainingDeck } = dealCards(state.deck, 1);
        state.communityCards = [...state.communityCards, ...cards];
        state.deck = remainingDeck;
        state.phase = 'river';
      }
      break;

    case 'river':
      // 摊牌
      state.phase = 'showdown';
      state.isHandComplete = true;
      resolveShowdown(state);
      return state;

    default:
      break;
  }

  // 如果只有一个可行动玩家，快速推进到摊牌
  const actableCount = countActablePlayers(state.players);
  if (actableCount <= 1) {
    return fastForwardToShowdown(state);
  }

  // 设置第一个行动者
  state.currentPlayerIndex = findFirstToAct(state);

  return state;
}

/**
 * 快速推进到摊牌（无人可行动时）
 */
function fastForwardToShowdown(state: GameState): GameState {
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

/**
 * 查找第一个行动者（庄家左边第一个活跃玩家）
 */
function findFirstToAct(state: GameState): number {
  let firstToAct = (state.dealerIndex + 1) % state.players.length;

  while (
    state.players[firstToAct].status === 'folded' ||
    state.players[firstToAct].status === 'allin' ||
    state.players[firstToAct].chips <= 0
  ) {
    firstToAct = (firstToAct + 1) % state.players.length;
    if (firstToAct === state.dealerIndex) break;
  }

  return firstToAct;
}

/**
 * 计算可行动玩家数量
 */
function countActablePlayers(players: Player[]): number {
  return players.filter(p => p.status === 'active' && p.chips > 0).length;
}

/**
 * 获取下一个庄家位置
 */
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