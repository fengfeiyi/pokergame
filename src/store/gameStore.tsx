/**
 * Game Store — v1.5 代码清理版
 *
 * 使用 clone.ts 的克隆函数，删除重复代码
 * v1.5: 提取魔法数字为常量
 */
import React, { createContext, useContext, useReducer, useEffect, useRef, useCallback } from 'react';
import {
  AppScreen,
  GameState,
  Player,
  UserData,
  ActionType,
  WinnerInfo,
  PhaseAction,
  HandRecord,
  GamePhase,
} from '../types/poker';
import {
  startNewHand,
  processAction,
  getAvailableActions,
  getCallAmount,
  getMinRaiseTo,
  getMaxRaiseTo,
  isPlayerTurn,
  getNextDealerIndex,
  createPlayer,
  skipNonActablePlayer,
} from '../engine/game';
import { makeAIDecision } from '../engine/ai';
import {
  getUser,
  createUser,
  updateUserChips,
  updateGameStats,
  setCurrentUsername,
  getCurrentUsername,
  clearCurrentUser,
  saveHandRecord,
  getHandRecords,
  checkAndCleanupStorage,
} from '../utils/storage';
import { opponentMemory } from '../engine/opponentMemory';
import { getSeatPosition } from '../utils/seatPositions';
import { cloneGameState } from './clone';
import { getPositionLabelChinese } from '../engine/positionWeight';
import { assignPersonalities } from './playerSetup';

// ========== 常量配置 ==========

/** AI 思考延迟范围（毫秒） */
const AI_THINK_DELAY_MIN = 4000;
const AI_THINK_DELAY_MAX = 6000;

/** 统计面板弹出间隔（每 N 局） */
const STATS_POPUP_INTERVAL = 10;

interface ChipAnimation {
  id: string;
  type: 'bet' | 'collect';
  from: { x: string; y: string };
  to: { x: string; y: string };
  amount: number;
}

interface AppState {
  screen: AppScreen;
  currentUser: UserData | null;
  gameState: GameState | null;
  numPlayers: number;
  smallBlind: number;
  bigBlind: number;
  startingChips: number;
  dealerIndex: number;
  isProcessing: boolean;
  resultMessage: string;
  lastWinners: WinnerInfo[];
  turnTimeLeft: number;
  showResultModal: boolean;
  showStatsPanel: boolean;
  currentHandActions: PhaseAction[];
  handStartChips: number;
  handRecordSaved: boolean;
  chipAnimations: ChipAnimation[];
}

const TURN_TIMEOUT = 30;

const initialState: AppState = {
  screen: 'login',
  currentUser: null,
  gameState: null,
  numPlayers: 4,
  smallBlind: 5,
  bigBlind: 10,
  startingChips: 1000,
  dealerIndex: 0,
  isProcessing: false,
  resultMessage: '',
  lastWinners: [],
  turnTimeLeft: TURN_TIMEOUT,
  showResultModal: false,
  showStatsPanel: false,
  currentHandActions: [],
  handStartChips: 0,
  handRecordSaved: false,
  chipAnimations: [],
};

// ========== Actions ==========

type AppAction =
  | { type: 'LOGIN'; username: string }
  | { type: 'LOGOUT' }
  | { type: 'SET_NUM_PLAYERS'; num: number }
  | { type: 'SET_BLINDS'; smallBlind: number; bigBlind: number }
  | { type: 'SET_STARTING_CHIPS'; chips: number }
  | { type: 'START_GAME' }
  | { type: 'SET_GAME_STATE'; gameState: GameState }
  | { type: 'PLAYER_ACTION'; playerAction: ActionType; raiseAmount?: number }
  | { type: 'SET_PROCESSING'; isProcessing: boolean }
  | { type: 'NEXT_HAND' }
  | { type: 'BACK_TO_START' }
  | { type: 'SET_RESULT'; message: string; winners: WinnerInfo[] }
  | { type: 'SHOW_RESULT_MODAL' }
  | { type: 'CONTINUE_FROM_RESULT' }
  | { type: 'TICK_TIMER' }
  | { type: 'RESET_TIMER' }
  | { type: 'SHOW_STATS_PANEL' }
  | { type: 'HIDE_STATS_PANEL' }
  | { type: 'SET_HAND_RECORD_SAVED' }
  | { type: 'RECORD_PLAYER_ACTION'; phase: GamePhase; action: ActionType; amount?: number }
  | { type: 'ADD_CHIP_ANIMATION'; animation: ChipAnimation }
  | { type: 'CLEAR_CHIP_ANIMATIONS' };

// ========== Reducer ==========

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'LOGIN': {
      const username = action.username.trim();
      if (!username) return state;
      let user = getUser(username);
      if (!user) user = createUser(username);
      setCurrentUsername(username);

      // 检查并清理旧记录（防止 localStorage 无限制增长）
      const cleanupResult = checkAndCleanupStorage(username);
      if (cleanupResult.cleaned) {
        console.log(`已清理 ${cleanupResult.removedHands} 局旧记录，当前 ${cleanupResult.currentHands} 局`);
      }

      return { ...state, currentUser: user, screen: 'start' };
    }

    case 'LOGOUT': {
      clearCurrentUser();
      return { ...initialState };
    }

    case 'SET_NUM_PLAYERS':
      return { ...state, numPlayers: action.num };

    case 'SET_BLINDS':
      return { ...state, smallBlind: action.smallBlind, bigBlind: action.bigBlind };

    case 'SET_STARTING_CHIPS':
      return { ...state, startingChips: action.chips };

    case 'START_GAME': {
      if (!state.currentUser) return state;

      const minChips = state.startingChips;
      const playerStartingChips = Math.max(state.currentUser.chips, minChips);
      if (state.currentUser.chips < minChips) {
        updateUserChips(state.currentUser!.username, minChips);
        const updatedUser = getUser(state.currentUser!.username);
        if (updatedUser) state = { ...state, currentUser: updatedUser };
      }

      const playerNames = ['Alice', 'Bob', 'Charlie', 'Diana', 'Eve'];
      const numAI = state.numPlayers - 1;
      const personalities = assignPersonalities(numAI);

      const players: Player[] = [];
      players.push(createPlayer('human', state.currentUser!.username, playerStartingChips, true, 0));

      for (let i = 1; i < state.numPlayers; i++) {
        players.push(createPlayer(`ai-${i}`, playerNames[i - 1], state.startingChips, false, i, personalities[i - 1]));
      }

      opponentMemory.reset();

      const gameState = startNewHand(players, 0, state.smallBlind, state.bigBlind);

      return {
        ...state,
        gameState,
        dealerIndex: 0,
        screen: 'game',
        isProcessing: false,
        resultMessage: '',
        lastWinners: [],
        turnTimeLeft: TURN_TIMEOUT,
        showResultModal: false,
        showStatsPanel: false,
        currentHandActions: [],
        handStartChips: playerStartingChips,
        handRecordSaved: false,
      };
    }

    case 'SET_GAME_STATE': {
      const prevPlayerIndex = state.gameState?.currentPlayerIndex;
      const newPlayerIndex = action.gameState.currentPlayerIndex;
      const shouldResetTimer = prevPlayerIndex !== newPlayerIndex;
      return {
        ...state,
        gameState: action.gameState,
        turnTimeLeft: shouldResetTimer ? TURN_TIMEOUT : state.turnTimeLeft,
      };
    }

    case 'PLAYER_ACTION': {
      if (!state.gameState || state.isProcessing) return state;

      const gs = cloneGameState(state.gameState);
      const playerIndex = gs.currentPlayerIndex;
      const player = gs.players[playerIndex];

      if (!player.isHuman) return state;

      const currentPhase = gs.phase;
      const prevBet = gs.roundBets[player.id] || 0;
      const newGS = processAction(gs, action.playerAction, action.raiseAmount);

      const updatedActions = [
        ...state.currentHandActions,
        { phase: currentPhase, action: action.playerAction, amount: action.raiseAmount } as PhaseAction,
      ];

      // 创建筹码动画（下注时）
      let chipAnimations = state.chipAnimations;
      if (['call', 'raise', 'allin', 'bet'].includes(action.playerAction)) {
        const betAmount = action.playerAction === 'call'
          ? (newGS.roundBets[player.id] || 0) - prevBet
          : (action.raiseAmount || player.chips);
        if (betAmount > 0) {
          chipAnimations = [...chipAnimations, createBetAnimation(playerIndex, state.numPlayers, betAmount)];
        }
      }

      let resultMessage = state.resultMessage;
      let lastWinners = state.lastWinners;
      if (newGS.isHandComplete && newGS.winners.length > 0) {
        lastWinners = newGS.winners;
        resultMessage = buildResultMessage(newGS);
        // 创建筹码收集动画（赢家收集筹码）
        for (const winner of newGS.winners) {
          const winnerPlayer = newGS.players.find(p => p.id === winner.playerId);
          if (winnerPlayer) {
            const winnerIndex = newGS.players.indexOf(winnerPlayer);
            chipAnimations = [...chipAnimations, createCollectAnimation(winnerIndex, state.numPlayers, winner.amount)];
          }
        }
      }

      return {
        ...state,
        gameState: newGS,
        resultMessage,
        lastWinners,
        turnTimeLeft: TURN_TIMEOUT,
        currentHandActions: updatedActions,
        chipAnimations,
      };
    }

    case 'SET_PROCESSING':
      return { ...state, isProcessing: action.isProcessing };

    case 'NEXT_HAND': {
      if (!state.gameState || !state.currentUser) return state;

      const gs = state.gameState;
      const humanPlayer = gs.players.find(p => p.isHuman);

      if (humanPlayer) {
        updateUserChips(state.currentUser.username, humanPlayer.chips);
        const updatedUser = getUser(state.currentUser.username);
        if (updatedUser) state = { ...state, currentUser: updatedUser };
      }

      if (humanPlayer && !state.handRecordSaved) {
        const record = buildHandRecord(gs, state.currentHandActions, state.handStartChips, humanPlayer.chips, state.numPlayers);
        saveHandRecord(state.currentUser.username, record);
        updateGameStats(state.currentUser.username, record.didWin);
        const updatedUserAfterStats = getUser(state.currentUser.username);
        if (updatedUserAfterStats) state = { ...state, currentUser: updatedUserAfterStats };
      }

      const playersWithChips = gs.players.filter(p => p.chips > 0);
      if (playersWithChips.length <= 1) {
        const winner = playersWithChips[0];
        const isHumanWin = winner?.isHuman || false;
        const currentUser = state.currentUser;
        if (!currentUser) return state;
        const updatedUser2 = getUser(currentUser.username);
        return {
          ...state,
          currentUser: updatedUser2 || currentUser,
          screen: 'result',
          resultMessage: isHumanWin ? `恭喜你赢得了所有筹码！最终筹码: ${winner?.chips || 0}` : winner ? `${winner.name} 赢得了所有筹码！你的筹码已耗尽。` : '游戏结束',
          lastWinners: [],
        };
      }

      const totalHands = getHandRecords(state.currentUser.username).length;
      const showStats = totalHands > 0 && totalHands % STATS_POPUP_INTERVAL === 0;

      const nextDealer = getNextDealerIndex(gs.players, state.dealerIndex);
      const newGS = startNewHand(gs.players, nextDealer, state.smallBlind, state.bigBlind);

      const newHumanPlayer = newGS.players.find(p => p.isHuman);
      const newStartChips = newHumanPlayer?.chips || 0;

      return {
        ...state,
        gameState: newGS,
        dealerIndex: nextDealer,
        resultMessage: '',
        lastWinners: [],
        isProcessing: false,
        turnTimeLeft: TURN_TIMEOUT,
        showResultModal: false,
        showStatsPanel: showStats,
        currentHandActions: [],
        handStartChips: newStartChips,
        handRecordSaved: false,
        chipAnimations: [],
      };
    }

    case 'BACK_TO_START': {
      if (state.currentUser) {
        const updatedUser = getUser(state.currentUser.username);
        if (updatedUser) return { ...state, currentUser: updatedUser, screen: 'start', gameState: null };
      }
      return { ...state, screen: 'start', gameState: null };
    }

    case 'SET_RESULT':
      return { ...state, resultMessage: action.message, lastWinners: action.winners };

    case 'SHOW_RESULT_MODAL':
      return { ...state, showResultModal: true };

    case 'CONTINUE_FROM_RESULT':
      return { ...state, screen: 'game', showResultModal: false };

    case 'TICK_TIMER': {
      if (!state.gameState || state.gameState.isHandComplete) return state;
      const newTimeLeft = Math.max(0, state.turnTimeLeft - 1);

      if (newTimeLeft === 0 && state.gameState.players[state.gameState.currentPlayerIndex]?.isHuman) {
        const gs = cloneGameState(state.gameState);
        const newGS = processAction(gs, 'fold');
        let resultMessage = state.resultMessage;
        let lastWinners = state.lastWinners;
        if (newGS.isHandComplete && newGS.winners.length > 0) {
          lastWinners = newGS.winners;
          resultMessage = buildResultMessage(newGS);
        }
        return {
          ...state,
          gameState: newGS,
          resultMessage,
          lastWinners,
          turnTimeLeft: TURN_TIMEOUT,
          currentHandActions: [...state.currentHandActions, { phase: state.gameState.phase, action: 'fold' as ActionType }],
        };
      }

      return { ...state, turnTimeLeft: newTimeLeft };
    }

    case 'RESET_TIMER':
      return { ...state, turnTimeLeft: TURN_TIMEOUT };

    case 'SHOW_STATS_PANEL':
      return { ...state, showStatsPanel: true };

    case 'HIDE_STATS_PANEL':
      return { ...state, showStatsPanel: false };

    case 'SET_HAND_RECORD_SAVED':
      return { ...state, handRecordSaved: true };

    case 'RECORD_PLAYER_ACTION':
      return {
        ...state,
        currentHandActions: [...state.currentHandActions, { phase: action.phase, action: action.action, amount: action.amount }],
      };

    case 'ADD_CHIP_ANIMATION':
      return {
        ...state,
        chipAnimations: [...state.chipAnimations, action.animation],
      };

    case 'CLEAR_CHIP_ANIMATIONS':
      return { ...state, chipAnimations: [] };

    default:
      return state;
  }
}

// ========== 辅助函数 ==========

function buildResultMessage(gs: GameState): string {
  return gs.winners.map(w => {
    const p = gs.players.find(pl => pl.id === w.playerId);
    return p ? `${p.name} (${w.handEvaluation.name}) +${w.amount}` : '';
  }).filter(Boolean).join(', ');
}

function buildHandRecord(gs: GameState, actions: PhaseAction[], startChips: number, endChips: number, numPlayers: number): HandRecord {
  const humanPlayer = gs.players.find(p => p.isHuman)!;
  const isWinner = gs.winners.some(w => w.playerId === humanPlayer.id);
  const winnerEval = gs.winners.find(w => w.playerId === humanPlayer.id)?.handEvaluation;

  const preflopActions = actions.filter(a => a.phase === 'preflop');
  const preflopFold = preflopActions.length === 1 && preflopActions[0].action === 'fold';
  const didVPip = !preflopFold;
  const didPFR = preflopActions.some(a => a.action === 'raise' || a.action === 'allin');
  const wentToShowdown = humanPlayer.status !== 'folded' && gs.phase === 'showdown';
  const didAllIn = actions.some(a => a.action === 'allin') || humanPlayer.status === 'allin';

  const positionNameDisplay = getPositionLabelChinese(humanPlayer.seatIndex, gs.dealerIndex, numPlayers);

  const preflopRaiseFaced = preflopActions.some(a => a.action === 'call' || a.action === 'raise') && preflopActions.some(a => a.action === 'call');
  const did3Bet = preflopActions.filter(a => a.action === 'raise').length >= 1 && preflopRaiseFaced;

  const postflopActions = actions.filter(a => a.phase === 'flop');
  const didCBet = didPFR && postflopActions.some(a => a.action === 'raise');
  const didFoldToCBet = postflopActions.length === 1 && postflopActions[0].action === 'fold' && !didPFR;

  const potSizeAtAction = gs.pot;
  const opponentCount = gs.players.filter(p => !p.isHuman && p.id !== humanPlayer.id && p.status !== 'folded').length;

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
    handName: winnerEval?.name || (humanPlayer.status === 'folded' ? '弃牌' : '未摊牌'),
    didAllIn,
    preflopRaiseFaced,
    did3Bet,
    didCBet,
    didFoldToCBet,
    potSizeAtAction,
    opponentCount,
  };
}

function createBetAnimation(playerIndex: number, numPlayers: number, amount: number): ChipAnimation {
  const fromPos = getSeatPosition(numPlayers, playerIndex);
  return {
    id: `bet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'bet',
    from: { x: fromPos.x, y: fromPos.y },
    to: { x: '50%', y: '50%' },
    amount,
  };
}

function createCollectAnimation(playerIndex: number, numPlayers: number, amount: number): ChipAnimation {
  const toPos = getSeatPosition(numPlayers, playerIndex);
  return {
    id: `collect_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'collect',
    from: { x: '50%', y: '50%' },
    to: { x: toPos.x, y: toPos.y },
    amount,
  };
}

// ========== Context ==========

interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  doPlayerAction: (action: ActionType, raiseAmount?: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const username = getCurrentUsername();
    if (username && !state.currentUser) {
      const user = getUser(username);
      if (user) dispatch({ type: 'LOGIN', username });
    }
  }, []);

  const doPlayerAction = useCallback((playerAction: ActionType, raiseAmount?: number) => {
    dispatch({ type: 'PLAYER_ACTION', playerAction, raiseAmount });
  }, []);

  const value: AppContextValue = { state, dispatch, doPlayerAction };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

export { TURN_TIMEOUT };

// ========== AI 处理 Hook ==========

export function useAIProcessor() {
  const { state, dispatch } = useApp();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const gs = state.gameState;
    if (!gs || gs.isHandComplete) return;

    // 如果正在处理中，不重复启动
    if (state.isProcessing) return;

    const currentPlayer = gs.players[gs.currentPlayerIndex];

    // 只处理 AI 玩家
    if (!currentPlayer || currentPlayer.isHuman) return;

    // 处理不可行动玩家（allin / folded）
    if (currentPlayer.status !== 'active') {
      const newGS = skipNonActablePlayer(cloneGameState(gs));
      dispatch({ type: 'SET_GAME_STATE', gameState: newGS });
      return;
    }

    // 清除旧计时器
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // 设置处理状态
    dispatch({ type: 'SET_PROCESSING', isProcessing: true });

    // AI 思考延迟
    const thinkDelay = AI_THINK_DELAY_MIN + Math.random() * (AI_THINK_DELAY_MAX - AI_THINK_DELAY_MIN);

    timerRef.current = setTimeout(() => {
      // 获取最新状态
      const latestGS = stateRef.current.gameState;
      if (!latestGS || latestGS.isHandComplete) {
        dispatch({ type: 'SET_PROCESSING', isProcessing: false });
        return;
      }

      const currentIdx = latestGS.currentPlayerIndex;
      const playerInTimer = latestGS.players[currentIdx];

      // 确保仍是 AI 玩家且可行动
      if (!playerInTimer || playerInTimer.isHuman) {
        dispatch({ type: 'SET_PROCESSING', isProcessing: false });
        return;
      }

      if (playerInTimer.status !== 'active') {
        const newGS = skipNonActablePlayer(cloneGameState(latestGS));
        dispatch({ type: 'SET_GAME_STATE', gameState: newGS });
        dispatch({ type: 'SET_PROCESSING', isProcessing: false });
        return;
      }

      // 执行 AI 决策
      const decision = makeAIDecision(latestGS, currentIdx);
      const prevBet = latestGS.roundBets[playerInTimer.id] || 0;
      const newGS = processAction(cloneGameState(latestGS), decision.action, decision.raiseAmount);

      // 创建筹码动画（AI 下注时）
      if (['call', 'raise', 'allin', 'bet'].includes(decision.action)) {
        const betAmount = decision.action === 'call'
          ? (newGS.roundBets[playerInTimer.id] || 0) - prevBet
          : (decision.raiseAmount || playerInTimer.chips);
        if (betAmount > 0) {
          dispatch({
            type: 'ADD_CHIP_ANIMATION',
            animation: createBetAnimation(currentIdx, stateRef.current.numPlayers, betAmount),
          });
        }
      }

      // 处理结果
      if (newGS.isHandComplete && newGS.winners.length > 0) {
        const resultMessage = buildResultMessage(newGS);
        dispatch({ type: 'SET_GAME_STATE', gameState: newGS });
        dispatch({ type: 'SET_RESULT', message: resultMessage, winners: newGS.winners });

        // 创建筹码收集动画（赢家收集筹码）
        for (const winner of newGS.winners) {
          const winnerPlayer = newGS.players.find(p => p.id === winner.playerId);
          if (winnerPlayer) {
            const winnerIndex = newGS.players.indexOf(winnerPlayer);
            dispatch({
              type: 'ADD_CHIP_ANIMATION',
              animation: createCollectAnimation(winnerIndex, stateRef.current.numPlayers, winner.amount),
            });
          }
        }

        // 保存记录
        const latestAppState = stateRef.current;
        if (latestAppState.currentUser) {
          const humanPlayer = newGS.players.find(p => p.isHuman);
          if (humanPlayer) {
            const record = buildHandRecord(newGS, latestAppState.currentHandActions, latestAppState.handStartChips, humanPlayer.chips, latestAppState.numPlayers);
            saveHandRecord(latestAppState.currentUser.username, record);
            dispatch({ type: 'SET_HAND_RECORD_SAVED' });
            updateGameStats(latestAppState.currentUser.username, record.didWin);
          }
        }
      } else {
        dispatch({ type: 'SET_GAME_STATE', gameState: newGS });
      }

      dispatch({ type: 'SET_PROCESSING', isProcessing: false });
    }, thinkDelay);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [state.gameState, state.gameState?.currentPlayerIndex, state.gameState?.phase, state.gameState?.isHandComplete, state.isProcessing]);
}

// ========== 计时器 Hook ==========

export function useTurnTimer() {
  const { state, dispatch } = useApp();

  useEffect(() => {
    const gs = state.gameState;
    if (!gs || gs.isHandComplete) return;

    const currentPlayer = gs.players[gs.currentPlayerIndex];
    if (!currentPlayer?.isHuman) return;

    const timer = setInterval(() => {
      dispatch({ type: 'TICK_TIMER' });
    }, 1000);

    return () => clearInterval(timer);
  }, [state.gameState, state.gameState?.currentPlayerIndex, state.gameState?.isHandComplete]);
}

// ========== 导出 ==========

export { getAvailableActions, getCallAmount, getMinRaiseTo, getMaxRaiseTo, isPlayerTurn };