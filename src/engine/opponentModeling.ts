/**
 * 对手建模模块 — v2.0 三层模型第三层
 *
 * 根据对手画像调整 AI 决策
 * - AI 对手：直接使用 personalityConfig
 * - 人类对手：实时计算 vpip/pfr/af
 * - 动态调整诈唬频率、跟注门槛、加注门槛
 */
import {
  OpponentProfile,
  OpponentAdjustment,
  OpponentType,
  AIPersonality,
  PositionName,
  ActionType,
  GamePhase,
  Player,
  GameState,
} from '../types/poker';
import { PersonalityConfig, personalityConfig, getPersonalityConfig } from './personalityConfig';

// ========== 对手画像获取 ==========

/** 从玩家信息构建对手画像 */
export function buildOpponentProfile(
  player: Player,
  recentActions: { action: ActionType; phase: GamePhase }[],
  handsPlayed: number,
): OpponentProfile {
  const isAI = !player.isHuman;

  // 计算 VPIP、PFR、AF
  const stats = calculateActionStats(recentActions);

  return {
    playerId: player.id,
    playerType: isAI ? 'ai' : 'human',
    personality: player.personality,
    recentActions,
    foldRate: stats.foldRate,
    raiseRate: stats.raiseRate,
    vpipRate: stats.vpipRate,
    pfrRate: stats.pfrRate,
    aggressionFactor: stats.aggressionFactor,
    chips: player.chips,
    position: getPositionFromSeat(player.seatIndex),
    handsPlayed,
  };
}

/** 从行动序列计算统计数据 */
function calculateActionStats(
  actions: { action: ActionType; phase: GamePhase }[],
): {
  foldRate: number;
  raiseRate: number;
  vpipRate: number;
  pfrRate: number;
  aggressionFactor: number;
} {
  if (actions.length === 0) {
    return {
      foldRate: 0.5,
      raiseRate: 0.2,
      vpipRate: 0.5,
      pfrRate: 0.15,
      aggressionFactor: 1,
    };
  }

  const foldCount = actions.filter(a => a.action === 'fold').length;
  const raiseCount = actions.filter(a =>
    a.action === 'raise' || a.action === 'allin'
  ).length;
  const callCount = actions.filter(a => a.action === 'call').length;

  // 翻前 VPIP 计算
  const preflopActions = actions.filter(a => a.phase === 'preflop');
  const preflopVpipActions = preflopActions.filter(a =>
    a.action === 'call' || a.action === 'raise' || a.action === 'allin'
  );
  const preflopPfrActions = preflopActions.filter(a =>
    a.action === 'raise' || a.action === 'allin'
  );

  const vpipRate = preflopActions.length > 0
    ? preflopVpipActions.length / preflopActions.length
    : 0.5;
  const pfrRate = preflopActions.length > 0
    ? preflopPfrActions.length / preflopActions.length
    : 0.15;

  // AF = (raise + bet) / call
  const aggressionFactor = callCount > 0
    ? raiseCount / callCount
    : raiseCount > 0 ? 5 : 1;

  return {
    foldRate: foldCount / actions.length,
    raiseRate: raiseCount / actions.length,
    vpipRate,
    pfrRate,
    aggressionFactor: Math.min(aggressionFactor, 5),
  };
}

/** 从座位索引推断位置（简化版）*/
function getPositionFromSeat(seatIndex: number): PositionName {
  // 假设 4 人桌，需要根据实际 dealerIndex 调整
  const positions: PositionName[] = ['SB', 'BB', 'UTG', 'BTN'];
  return positions[seatIndex % 4] || 'BB';
}

// ========== 对手画像调整计算 ==========

/** 根据对手画像计算调整系数 */
export function calculateOpponentAdjustment(
  opponent: OpponentProfile,
): OpponentAdjustment {
  const config = opponent.personality
    ? getPersonalityConfig(opponent.personality)
    : null;

  // AI 对手：直接使用性格配置
  if (opponent.playerType === 'ai' && config) {
    return getAdjustmentForAIPersonality(config);
  }

  // 人类对手：基于实时数据
  return getAdjustmentForHuman(opponent);
}

/** AI 对手的调整系数（基于性格）*/
function getAdjustmentForAIPersonality(config: PersonalityConfig): OpponentAdjustment {
  const personality = config.name;

  switch (personality) {
    case '紧凶':
      // 紧凶：弃牌适中，诈唬略有收益
      return {
        bluffMultiplier: 1.15,
        callThresholdAdjustment: 0,
        raiseThresholdAdjustment: 0.05,
        shouldBluff: true,
        strategyHint: '紧凶对手，适度诈唬，需强牌跟注',
      };

    case '松凶':
      // 松凶：弃牌率低，减少诈唬，需更强牌
      return {
        bluffMultiplier: 0.5,
        callThresholdAdjustment: 0.1,
        raiseThresholdAdjustment: -0.05,
        shouldBluff: false,
        strategyHint: '松凶对手，减少诈唬，需更强牌跟注',
      };

    case '紧弱':
      // 紧弱：弃牌率高，大幅增加诈唬
      return {
        bluffMultiplier: 1.3,
        callThresholdAdjustment: -0.05,
        raiseThresholdAdjustment: 0.1,
        shouldBluff: true,
        strategyHint: '紧弱对手，大量诈唬，轻松跟注',
      };

    case '跟注站':
      // 跟注站：几乎不弃牌，诈唬=0，只打价值
      return {
        bluffMultiplier: 0,
        callThresholdAdjustment: -0.1,
        raiseThresholdAdjustment: 0.15,
        shouldBluff: false,
        strategyHint: '跟注站，禁止诈唬，只打价值牌',
      };

    case '疯子':
      // 疯子：极端激进，等强牌反打
      return {
        bluffMultiplier: 0.3,
        callThresholdAdjustment: 0.15,
        raiseThresholdAdjustment: -0.1,
        shouldBluff: false,
        strategyHint: '疯子对手，等强牌反加注',
      };

    case '诡诈':
      // 诡诈：混合风格，保守应对
      return {
        bluffMultiplier: 0.8,
        callThresholdAdjustment: 0.05,
        raiseThresholdAdjustment: 0,
        shouldBluff: true,
        strategyHint: '诡诈对手，谨慎应对',
      };

    default:
      return getDefaultAdjustment();
  }
}

/** 人类对手的调整系数（基于实时数据）*/
function getAdjustmentForHuman(opponent: OpponentProfile): OpponentAdjustment {
  const { vpipRate, foldRate, aggressionFactor } = opponent;

  // 数据不足时保守处理
  if (opponent.handsPlayed < 5) {
    return getDefaultAdjustment();
  }

  // VPIP 判断松紧
  let bluffMultiplier = 1;
  let callThresholdAdjustment = 0;

  if (vpipRate < 0.3) {
    // 紧型玩家，增加诈唬
    bluffMultiplier = 1.25;
    callThresholdAdjustment = -0.05;
  } else if (vpipRate > 0.5) {
    // 松型玩家，减少诈唬
    bluffMultiplier = 0.7;
    callThresholdAdjustment = 0.05;
  }

  // 弃牌率判断
  if (foldRate > 0.6) {
    // 高弃牌率，大幅诈唬
    bluffMultiplier = Math.max(bluffMultiplier, 1.4);
  } else if (foldRate < 0.3) {
    // 低弃牌率（跟注站倾向）
    bluffMultiplier = Math.min(bluffMultiplier, 0.2);
  }

  // 激进度判断
  let raiseThresholdAdjustment = 0;
  if (aggressionFactor > 2) {
    // 激进对手，需更强牌
    callThresholdAdjustment += 0.05;
    bluffMultiplier *= 0.8;
  } else if (aggressionFactor < 0.5) {
    // 被动对手，增加诈唬
    bluffMultiplier *= 1.2;
    raiseThresholdAdjustment = 0.05;
  }

  const shouldBluff = bluffMultiplier > 0.5;

  let strategyHint = '';
  if (vpipRate < 0.3 && foldRate > 0.5) {
    strategyHint = '紧弱人类，大量诈唬';
  } else if (vpipRate > 0.5 && foldRate < 0.3) {
    strategyHint = '跟注站人类，禁止诈唬';
  } else if (aggressionFactor > 2) {
    strategyHint = '激进人类，需强牌应对';
  } else {
    strategyHint = '标准人类，谨慎应对';
  }

  return {
    bluffMultiplier: Math.max(0, Math.min(2, bluffMultiplier)),
    callThresholdAdjustment,
    raiseThresholdAdjustment,
    shouldBluff,
    strategyHint,
  };
}

/** 默认调整系数 */
function getDefaultAdjustment(): OpponentAdjustment {
  return {
    bluffMultiplier: 1,
    callThresholdAdjustment: 0,
    raiseThresholdAdjustment: 0,
    shouldBluff: true,
    strategyHint: '数据不足，保守应对',
  };
}

// ========== 多对手场景处理 ==========

/** 获取最危险对手 */
export function getMostDangerousOpponent(
  opponents: OpponentProfile[],
): OpponentProfile | null {
  if (opponents.length === 0) return null;
  if (opponents.length === 1) return opponents[0];

  // 综合评分：筹码 × 激进度 × 位置优势
  const scoredOpponents = opponents.map(opp => ({
    opponent: opp,
    dangerScore: calculateDangerScore(opp),
  }));

  // 返回最高危险评分的对手
  scoredOpponents.sort((a, b) => b.dangerScore - a.dangerScore);
  return scoredOpponents[0].opponent;
}

/** 计算对手危险评分 */
function calculateDangerScore(opponent: OpponentProfile): number {
  const chipsScore = opponent.chips / 1000; // 筹码因子
  const aggroScore = opponent.aggressionFactor; // 激进度因子
  const positionScore = getPositionScore(opponent.position);

  return chipsScore * 0.4 + aggroScore * 0.3 + positionScore * 0.3;
}

/** 位置评分（BTN 最高）*/
function getPositionScore(position: PositionName): number {
  const scores: Record<PositionName, number> = {
    BTN: 1.0,
    CO: 0.85,
    SB: 0.6,
    BB: 0.5,
    MP: 0.65,
    UTG: 0.45,
  };
  return scores[position] || 0.5;
}

/** 多对手综合调整 */
export function getMultiOpponentAdjustment(
  opponents: OpponentProfile[],
): OpponentAdjustment {
  const mostDangerous = getMostDangerousOpponent(opponents);
  if (!mostDangerous) return getDefaultAdjustment();

  // 基于最危险对手调整，但更保守
  const baseAdjustment = calculateOpponentAdjustment(mostDangerous);

  // 多对手时降低诈唬频率
  const opponentCount = opponents.length;
  const bluffReduction = Math.min(0.5, opponentCount * 0.1);

  return {
    ...baseAdjustment,
    bluffMultiplier: baseAdjustment.bluffMultiplier * (1 - bluffReduction),
    shouldBluff: baseAdjustment.bluffMultiplier * (1 - bluffReduction) > 0.5,
    strategyHint: `${baseAdjustment.strategyHint}（多人桌，更保守）`,
  };
}

// ========== 筹码深度策略 ==========

/** 计算筹码深度因子 */
export function getStackDepthFactor(
  chips: number,
  bigBlind: number,
): { type: 'short' | 'medium' | 'deep'; rangeAdjustment: number; isPushOrFold: boolean } {
  const bbCount = chips / bigBlind;

  if (bbCount < 15) {
    // 短筹码：全下/弃牌模式
    return {
      type: 'short',
      rangeAdjustment: 0.7, // 收紧范围
      isPushOrFold: true,
    };
  } else if (bbCount < 40) {
    // 中筹码：标准策略
    return {
      type: 'medium',
      rangeAdjustment: 1,
      isPushOrFold: false,
    };
  } else {
    // 深筹码：灵活策略
    return {
      type: 'deep',
      rangeAdjustment: 1.2, // 放宽范围
      isPushOrFold: false,
    };
  }
}

// ========== 整合函数 ==========

/** 获取所有活跃对手 */
export function getActiveOpponents(
  gameState: GameState,
  selfId: string,
): OpponentProfile[] {
  return gameState.players
    .filter(p => p.id !== selfId && p.status !== 'folded')
    .map(p => buildOpponentProfile(
      p,
      [], // recentActions 需从 opponentMemory 获取
      0,  // handsPlayed 需从历史数据获取
    ));
}

/** 最终决策调整（整合三层）*/
export function applyOpponentAdjustment(
  baseStrength: number,
  baseBluffFreq: number,
  opponents: OpponentProfile[],
): { adjustedStrength: number; adjustedBluffFreq: number; hint: string } {
  const adjustment = getMultiOpponentAdjustment(opponents);

  const adjustedStrength = baseStrength + adjustment.callThresholdAdjustment;
  const adjustedBluffFreq = baseBluffFreq * adjustment.bluffMultiplier;

  return {
    adjustedStrength: Math.max(0, Math.min(1, adjustedStrength)),
    adjustedBluffFreq: Math.max(0, Math.min(1, adjustedBluffFreq)),
    hint: adjustment.strategyHint,
  };
}