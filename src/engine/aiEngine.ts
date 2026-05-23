/**
 * AI 决策引擎 — v2.0 三层模型统一调度管道
 *
 * 整合所有子模块，按管道顺序执行决策：
 * 第1层：GTO 基线（gtoRanges + gtoBetSizing）
 * 第2层：性格参数（personalityConfig）
 * 第3层：对手建模（opponentModeling + opponentMemory）
 *
 * PreflopRange → PotOdds → PositionWeight → Bluff → SlowPlay → DecisionRandomizer
 */
import {
  GameState,
  ActionType,
  AIPersonality,
  AIDecision,
  PositionName,
  HandCategory,
  OpponentProfile,
  StackDepthType,
} from '../types/poker';
import { getPersonalityConfig, PersonalityConfig } from './personalityConfig';
import { isInRange, getHandCategory } from './preflopRange';
import { getOpenRange, getThreeBetRange, isHandInRange } from './gtoRanges';
import {
  getPreflopOpenSize,
  getThreeBetSize,
  getCbetSize,
  getValueBetSize,
  getBluffBetSize,
  getAdjustedBetSize,
  classifyBoardTexture,
  BoardTexture,
} from './gtoBetSizing';
import { getPositionName, getPreflopWeight, getPostflopWeight } from './positionWeight';
import {
  calculatePotOdds,
  calculateOuts,
  estimateWinRate,
  shouldCallByOdds,
} from './potOddsCalculator';
import { getActionProbabilities, sampleAction } from './decisionRandomizer';
import { shouldBluff, shouldSemiBluff, getBluffRaiseAmount } from './bluffSystem';
import { shouldSlowPlay, getSlowPlayAction } from './slowPlay';
import { opponentMemory } from './opponentMemory';
import {
  getOpponentProfile,
  calculateOpponentAdjustment,
  getMostDangerousOpponent,
  getMultiOpponentAdjustment,
  getStackDepthFactor,
  applyOpponentAdjustment,
  getActiveOpponents,
} from './opponentModeling';
import { getHandStrength } from './evaluator';
import { getCallAmount, getAvailableActions } from './game';

/** 翻前评估结果 */
interface PreflopEval {
  inRange: boolean;
  category: HandCategory;
  position: PositionName;
  strength: number;
}

/** 翻后评估结果 */
interface PostflopEval {
  outs: number;
  winRate: number;
  potOdds: number;
  shouldCall: boolean;
  position: PositionName;
  positionWeight: number;
  strength: number;
}

/**
 * AI 决策引擎
 * 核心入口：makeDecision(state, playerIndex) → AIDecision
 * v2.0: 整合三层模型（GTO基线 + 性格参数 + 对手建模）
 */
export class AIDecisionEngine {
  /**
   * 统一决策入口
   */
  makeDecision(state: GameState, playerIndex: number): AIDecision {
    const player = state.players[playerIndex];
    const availableActions = getAvailableActions(state, playerIndex);

    if (availableActions.length === 0) {
      return { action: 'fold', debugReason: '无可用行动' };
    }

    // 第2层：获取性格配置
    const personality = getPersonalityConfig(
      (player.personality || 'tight-aggressive') as AIPersonality,
    );

    // 第3层：获取对手画像并计算调整
    const opponentProfiles = this.collectOpponentProfiles(state, player.id);
    const opponentAdjustment = getMultiOpponentAdjustment(opponentProfiles);

    // 第3层：筹码深度因子
    const stackFactor = getStackDepthFactor(player.chips, state.bigBlind);

    // 筹码深度：短筹码进入全下/弃牌模式
    if (stackFactor.isPushOrFold && state.phase === 'preflop') {
      return this.evaluatePushOrFold(state, playerIndex, personality, availableActions);
    }

    if (state.phase === 'preflop') {
      return this.evaluatePreflop(
        state, playerIndex, personality, availableActions, opponentAdjustment,
      );
    }

    // 翻后阶段
    return this.evaluatePostflop(
      state, playerIndex, personality, availableActions, opponentAdjustment,
    );
  }

  /**
   * 收集所有活跃对手画像
   */
  private collectOpponentProfiles(state: GameState, selfId: string): OpponentProfile[] {
    const profiles: OpponentProfile[] = [];

    for (const p of state.players) {
      if (p.id === selfId || p.status === 'folded') continue;

      // 从 opponentMemory 获取画像
      const profile = opponentMemory.getOpponentProfile(p.id);

      // 更新实时数据
      profile.chips = p.chips;
      profile.personality = p.personality;
      profile.playerType = p.isHuman ? 'human' : 'ai';

      profiles.push(profile);
    }

    return profiles;
  }

  /**
   * 短筹码全下/弃牌模式（第1层 GTO + 第3层对手建模）
   */
  private evaluatePushOrFold(
    state: GameState,
    playerIndex: number,
    personality: PersonalityConfig,
    availableActions: ActionType[],
  ): AIDecision {
    const player = state.players[playerIndex];
    const position = getPositionName(
      player.seatIndex,
      state.dealerIndex,
      state.players.filter(p => p.chips > 0 || p.status === 'active').length,
    );

    // 第1层：GTO 全下范围（短筹码简化版）
    const pushRange = this.getShortStackPushRange(position, player.chips / state.bigBlind);
    const handNotation = this.getHandNotation(player.hand);
    const shouldPush = isHandInRange(handNotation, pushRange);

    if (shouldPush && availableActions.includes('allin')) {
      return { action: 'allin', debugReason: `短筹码全下（GTO范围）` };
    }

    // 可以 check 就 check
    if (availableActions.includes('check')) {
      return { action: 'check', debugReason: '短筹码过牌' };
    }

    return { action: 'fold', debugReason: '短筹码弃牌（GTO范围外）' };
  }

  /**
   * 获取短筹码全下范围（简化版）
   */
  private getShortStackPushRange(position: PositionName, bbCount: number): { notation: string; weight: number }[] {
    // 极短筹码（<10bb）全下更宽
    if (bbCount < 10) {
      return [
        { notation: 'AA', weight: 1 }, { notation: 'KK', weight: 1 },
        { notation: 'QQ', weight: 1 }, { notation: 'JJ', weight: 1 },
        { notation: 'AK', weight: 1 }, { notation: 'AQ', weight: 0.8 },
      ];
    }

    // 根据位置调整
    const baseRange = [
      { notation: 'AA', weight: 1 }, { notation: 'KK', weight: 1 },
      { notation: 'QQ', weight: 0.9 }, { notation: 'AK', weight: 0.9 },
    ];

    // BTN 全下更宽
    if (position === 'BTN') {
      baseRange.push({ notation: 'JJ', weight: 0.8 });
      baseRange.push({ notation: 'AQ', weight: 0.7 });
    }

    return baseRange;
  }

  /**
   * 将手牌转换为字符串表示
   */
  private getHandNotation(hand: { suit: string; rank: number }[]): string {
    if (hand.length < 2) return '';
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
    const r1 = ranks[hand[0].rank - 2];
    const r2 = ranks[hand[1].rank - 2];
    const suited = hand[0].suit === hand[1].suit ? 's' : 'o';
    const high = hand[0].rank > hand[1].rank ? r1 : r2;
    const low = hand[0].rank > hand[1].rank ? r2 : r1;

    // 对子
    if (r1 === r2) return r1 + r2;
    return high + low + suited;
  }

  /**
   * 翻前评估（v2.0 整合三层模型）
   */
  private evaluatePreflop(
    state: GameState,
    playerIndex: number,
    personality: PersonalityConfig,
    availableActions: ActionType[],
    opponentAdjustment: { bluffMultiplier: number; callThresholdAdjustment: number; strategyHint: string },
  ): AIDecision {
    const player = state.players[playerIndex];
    const handStrength = getHandStrength(player.hand, []);
    const position = getPositionName(
      player.seatIndex,
      state.dealerIndex,
      state.players.filter(p => p.chips > 0 || p.status === 'active').length,
    );

    // 第1层：GTO 范围检查
    const inRange = isInRange(player.hand, position);
    const category = getHandCategory(player.hand);
    const gtoOpenRange = getOpenRange(position, personality.looseness);

    // 第2层：底池赔率
    const callAmount = getCallAmount(state, playerIndex);
    const potOdds = calculatePotOdds(callAmount, state.pot);

    // 第2层：位置权重
    const positionWeight = getPreflopWeight(position, state.players.length);

    // 第3层：对手建模调整
    const adjustedStrength = handStrength + opponentAdjustment.callThresholdAdjustment;
    const adjustedBluffFreq = personality.bluffFrequency * opponentAdjustment.bluffMultiplier;

    // 如果不在范围内，根据性格和对手调整决定是否入池
    if (!inRange) {
      // 性格越松 + 对手越弱（可诈唬），越可能玩
      const playProb = personality.looseness * 0.95 * (opponentAdjustment.bluffMultiplier > 1 ? 1.1 : 1);
      if (Math.random() > playProb) {
        if (availableActions.includes('check')) {
          return { action: 'check', debugReason: `范围外过牌 (${category})` };
        }
        return { action: 'fold', debugReason: `范围外弃牌 (${category})` };
      }
    }

    // 第3层：诈唬检查（对手调整）
    const activeOpponents = state.players.filter(p => p.id !== player.id && p.status !== 'folded').length;

    // 对手画像调整后决定是否诈唬
    if (opponentAdjustment.bluffMultiplier > 0.5 && shouldBluff(personality, position, state.pot, activeOpponents)) {
      // 调整诈唬频率
      if (Math.random() < adjustedBluffFreq && availableActions.includes('raise')) {
        const bluffRaise = getBluffRaiseAmount(state.pot, personality);
        const minRaiseTo = state.currentBet + state.minRaise;
        const maxRaiseTo = player.currentBet + player.chips;
        const raiseAmount = Math.max(minRaiseTo, Math.min(bluffRaise + state.currentBet, maxRaiseTo));
        return {
          action: 'raise',
          raiseAmount,
          debugReason: `翻前诈唬 (${category}) ${opponentAdjustment.strategyHint}`,
        };
      }
    }

    // 第2层：调整强度（位置权重 + 性格 + 对手）
    const finalStrength = Math.max(0, Math.min(1,
      adjustedStrength * positionWeight + (personality.looseness - 0.5) * 0.15,
    ));

    // 第2层：概率决策
    const probabilities = getActionProbabilities(finalStrength, personality);
    const action = sampleAction(probabilities, availableActions);

    // 第1层：GTO 下注尺寸
    if (action === 'raise') {
      const gtoSize = getPreflopOpenSize(position);
      const raiseAmount = this.calculateGtoRaise(state, playerIndex, finalStrength, personality, gtoSize);
      return {
        action: 'raise',
        raiseAmount,
        debugReason: `翻前加注 str=${finalStrength.toFixed(2)} (${category}) ${opponentAdjustment.strategyHint}`,
      };
    }

    if (action === 'allin') {
      return { action: 'allin', debugReason: `翻前全下 str=${finalStrength.toFixed(2)} (${category})` };
    }

    return { action, debugReason: `翻前${action} pos=${position} (${category})` };
  }

  /**
   * 翻后评估（v2.0 整合三层模型）
   */
  private evaluatePostflop(
    state: GameState,
    playerIndex: number,
    personality: PersonalityConfig,
    availableActions: ActionType[],
    opponentAdjustment: { bluffMultiplier: number; callThresholdAdjustment: number; strategyHint: string },
  ): AIDecision {
    const player = state.players[playerIndex];
    const handStrength = getHandStrength(player.hand, state.communityCards);
    const position = getPositionName(
      player.seatIndex,
      state.dealerIndex,
      state.players.filter(p => p.chips > 0 || p.status === 'active').length,
    );

    // 第1层：牌面干燥度（GTO c-bet 频率）
    const boardTexture = classifyBoardTexture(state.communityCards);

    // 第2层：Outs 和胜率估算
    const outs = calculateOuts(player.hand, state.communityCards);
    const winRate = estimateWinRate(outs, state.phase as 'flop' | 'turn');

    // 第2层：底池赔率
    const callAmount = getCallAmount(state, playerIndex);
    const potOdds = calculatePotOdds(callAmount, state.pot);
    const shouldCallResult = shouldCallByOdds(winRate, potOdds);

    // 第2层：位置权重
    const positionWeight = getPostflopWeight(position, state.players.length);

    // 第3层：对手建模调整
    const adjustedStrength = handStrength + opponentAdjustment.callThresholdAdjustment;
    const adjustedBluffFreq = personality.bluffFrequency * opponentAdjustment.bluffMultiplier;

    // 第2层：慢打检查（强牌）
    if (shouldSlowPlay(handStrength, personality, state.phase)) {
      const slowPlayAction = getSlowPlayAction(availableActions);
      return { action: slowPlayAction, debugReason: `慢打 str=${handStrength.toFixed(2)} outs=${outs}` };
    }

    // 第3层：诈唬 / semi-bluff（对手调整）
    const activeOpponents = state.players.filter(p => p.id !== player.id && p.status !== 'folded').length;

    if (handStrength < 0.55) {
      // 对手画像允许诈唬
      if (opponentAdjustment.bluffMultiplier > 0.3) {
        if (shouldSemiBluff(personality, outs, position) && availableActions.includes('raise')) {
          const raiseAmount = this.calculateGtoRaise(state, playerIndex, handStrength, personality, getBluffBetSize(state.pot));
          return { action: 'raise', raiseAmount, debugReason: `Semi-bluff outs=${outs} ${opponentAdjustment.strategyHint}` };
        }

        if (Math.random() < adjustedBluffFreq && shouldBluff(personality, position, state.pot, activeOpponents)) {
          if (availableActions.includes('raise')) {
            const bluffRaise = getBluffBetSize(state.pot);
            const minRaiseTo = state.currentBet + state.minRaise;
            const maxRaiseTo = player.currentBet + player.chips;
            const raiseAmount = Math.max(minRaiseTo, Math.min(bluffRaise + state.currentBet, maxRaiseTo));
            return { action: 'raise', raiseAmount, debugReason: `翻后诈唬 ${opponentAdjustment.strategyHint}` };
          }
        }
      }
    }

    // 第2层：底池赔率指导
    if (!shouldCallResult && handStrength < 0.25) {
      // 赔率不划算且牌很弱
      if (availableActions.includes('check')) {
        return { action: 'check', debugReason: '赔率不划算过牌' };
      }
      if (callAmount > player.chips * 0.3) {
        const foldProb = 0.4 + (1 - personality.looseness) * 0.3;
        if (Math.random() < foldProb) {
          return { action: 'fold', debugReason: '赔率不划算弃牌' };
        }
      }
    }

    // 第2层：调整强度
    const finalStrength = Math.max(0, Math.min(1,
      adjustedStrength * positionWeight + (personality.looseness - 0.5) * 0.1,
    ));

    // 第2层：概率决策
    const probabilities = getActionProbabilities(finalStrength, personality);
    const action = sampleAction(probabilities, availableActions);

    // 第1层：GTO 下注尺寸
    if (action === 'raise') {
      const baseSize = handStrength > 0.7 ? getValueBetSize(state.pot) : getCbetSize(state.pot, boardTexture);
      const raiseAmount = this.calculateGtoRaise(state, playerIndex, finalStrength, personality, baseSize);
      return {
        action: 'raise',
        raiseAmount,
        debugReason: `翻后加注 str=${finalStrength.toFixed(2)} outs=${outs} ${opponentAdjustment.strategyHint}`,
      };
    }

    if (action === 'allin') {
      return { action: 'allin', debugReason: `翻后全下 str=${finalStrength.toFixed(2)}` };
    }

    return { action, debugReason: `翻后${action} str=${finalStrength.toFixed(2)} potOdds=${potOdds.toFixed(2)} ${opponentAdjustment.strategyHint}` };
  }

  /**
   * 计算加注金额（GTO 基线 + 性格调整）
   */
  private calculateGtoRaise(
    state: GameState,
    playerIndex: number,
    strength: number,
    personality: PersonalityConfig,
    baseSize: number,
  ): number {
    const player = state.players[playerIndex];
    const minRaiseTo = state.currentBet + state.minRaise;
    const maxRaiseTo = player.currentBet + player.chips;

    // 第1层：GTO 基础尺寸
    let targetRaise = baseSize + state.currentBet;

    // 第2层：性格调整
    targetRaise = getAdjustedBetSize(targetRaise, personality.aggression);

    // 第2层：强度加成
    targetRaise *= (0.8 + strength * 0.4);

    // 边界限制
    targetRaise = Math.max(targetRaise, minRaiseTo);
    targetRaise = Math.min(targetRaise, maxRaiseTo);

    // 确保是 bigBlind 的整数倍
    const rounded = Math.ceil(targetRaise / state.bigBlind) * state.bigBlind;
    return Math.min(rounded, maxRaiseTo);
  }
}

/** 全局引擎单例 */
export const aiDecisionEngine = new AIDecisionEngine();
