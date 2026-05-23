/**
 * AI 短期记忆（session 内对手行为追踪） — v2.0 三层模型增强版
 *
 * 仅 session 内有效，不持久化，START_GAME 时 reset()
 * v1.5: 添加 profiles 数量上限，防止无限增长
 * v2.0: 增强画像数据，支持完整 OpponentProfile 类型
 */
import {
  ActionType,
  GamePhase,
  OpponentProfile,
  OpponentType,
  AIPersonality,
  PositionName,
  Player,
} from '../types/poker';

/** 记录行动的最大条数 */
const MAX_RECENT_ACTIONS = 20;

/** 画像数量上限（超出时删除最旧的） */
const MAX_PROFILES = 50;

/** 完整画像存储（包含更多字段） */
interface ExtendedProfile extends OpponentProfile {
  /** 记录的行动次数 */
  actionCount: number;
  /** 翻前加注次数 */
  pfrCount: number;
  /** 跟注次数 */
  callCount: number;
}

/**
 * 对手记忆管理器
 * 追踪每个对手的近期行动，计算弃牌率/加注率/入池率/激进度
 */
export class OpponentMemory {
  private profiles: Map<string, ExtendedProfile> = new Map();

  /**
   * 记录一个对手的行动
   */
  recordAction(
    playerId: string,
    action: ActionType,
    phase: GamePhase,
    playerData?: {
      chips?: number;
      position?: PositionName;
      personality?: AIPersonality;
      isHuman?: boolean;
    },
  ): void {
    let profile = this.profiles.get(playerId);
    if (!profile) {
      profile = this.createDefaultProfile(playerId, playerData);
      this.profiles.set(playerId, profile);

      // 超出上限时删除最旧的画像（LRU 风格）
      if (this.profiles.size > MAX_PROFILES) {
        const oldestKey = this.profiles.keys().next().value;
        if (oldestKey) {
          this.profiles.delete(oldestKey);
        }
      }
    }

    // 更新筹码和位置（可能变化）
    if (playerData) {
      profile.chips = playerData.chips || profile.chips;
      profile.position = playerData.position || profile.position;
    }

    // 添加行动
    profile.recentActions.push({ action, phase });
    profile.actionCount++;

    // 统计加注和跟注次数
    if (action === 'raise' || action === 'allin') {
      profile.pfrCount++;
    }
    if (action === 'call') {
      profile.callCount++;
    }

    // 限制长度
    if (profile.recentActions.length > MAX_RECENT_ACTIONS) {
      profile.recentActions = profile.recentActions.slice(-MAX_RECENT_ACTIONS);
    }

    // 重新计算统计数据
    this.recalculateProfile(profile);
  }

  /**
   * 创建默认画像
   */
  private createDefaultProfile(
    playerId: string,
    playerData?: {
      chips?: number;
      position?: PositionName;
      personality?: AIPersonality;
      isHuman?: boolean;
    },
  ): ExtendedProfile {
    return {
      playerId,
      playerType: playerData?.isHuman ? 'human' : 'ai',
      personality: playerData?.personality,
      recentActions: [],
      foldRate: 0.5,
      raiseRate: 0.2,
      vpipRate: 0.5,
      pfrRate: 0.15,
      aggressionFactor: 1,
      chips: playerData?.chips || 1000,
      position: playerData?.position || 'BB',
      handsPlayed: 0,
      actionCount: 0,
      pfrCount: 0,
      callCount: 0,
    };
  }

  /**
   * 获取对手画像（完整版）
   */
  getOpponentProfile(playerId: string): OpponentProfile {
    const profile = this.profiles.get(playerId);
    if (profile) {
      // 返回标准 OpponentProfile（去除内部字段）
      return {
        playerId: profile.playerId,
        playerType: profile.playerType,
        personality: profile.personality,
        recentActions: [...profile.recentActions],
        foldRate: profile.foldRate,
        raiseRate: profile.raiseRate,
        vpipRate: profile.vpipRate,
        pfrRate: profile.pfrRate,
        aggressionFactor: profile.aggressionFactor,
        chips: profile.chips,
        position: profile.position,
        handsPlayed: profile.handsPlayed,
      };
    }

    // 返回默认画像
    return {
      playerId,
      playerType: 'human',
      recentActions: [],
      foldRate: 0.5,
      raiseRate: 0.2,
      vpipRate: 0.5,
      pfrRate: 0.15,
      aggressionFactor: 1,
      chips: 1000,
      position: 'BB',
      handsPlayed: 0,
    };
  }

  /**
   * 获取所有对手画像
   */
  getAllProfiles(): OpponentProfile[] {
    return Array.from(this.profiles.values()).map(p => this.getOpponentProfile(p.playerId));
  }

  /**
   * 更新对手的手数统计
   */
  incrementHandsPlayed(playerId: string): void {
    const profile = this.profiles.get(playerId);
    if (profile) {
      profile.handsPlayed++;
    }
  }

  /**
   * 从 Player 对象更新画像基础信息
   */
  updateFromPlayer(player: Player): void {
    this.recordAction(player.id, player.lastAction || 'fold', 'preflop', {
      chips: player.chips,
      personality: player.personality,
      isHuman: player.isHuman,
    });
  }

  /**
   * 重置所有记忆（新 session 开始时调用）
   */
  reset(): void {
    this.profiles.clear();
  }

  /**
   * 根据对手画像调整诈唬频率（v2.0 增强）
   */
  getAdjustedBluffFrequency(baseFreq: number, opponentId: string): number {
    const profile = this.getOpponentProfile(opponentId);

    // 如果数据不足（少于5次行动），不做调整
    if (profile.recentActions.length < 5) return baseFreq;

    // 综合判断：弃牌率 + VPIP + 激进度
    let adjustment = 1;

    // 弃牌率越高，诈唬越有效
    if (profile.foldRate > 0.5) {
      adjustment *= 1.2;
    } else if (profile.foldRate < 0.3) {
      adjustment *= 0.6;
    }

    // VPIP 低（紧），增加诈唬
    if (profile.vpipRate < 0.3) {
      adjustment *= 1.15;
    } else if (profile.vpipRate > 0.5) {
      adjustment *= 0.85;
    }

    // 高激进度，减少诈唬
    if (profile.aggressionFactor > 2) {
      adjustment *= 0.8;
    }

    return Math.max(0, Math.min(1, baseFreq * adjustment));
  }

  /**
   * 重新计算对手画像的统计数据
   */
  private recalculateProfile(profile: ExtendedProfile): void {
    const actions = profile.recentActions;
    if (actions.length === 0) {
      profile.foldRate = 0.5;
      profile.raiseRate = 0.2;
      profile.vpipRate = 0.5;
      profile.pfrRate = 0.15;
      profile.aggressionFactor = 1;
      return;
    }

    const foldCount = actions.filter(a => a.action === 'fold').length;
    const raiseCount = actions.filter(a =>
      a.action === 'raise' || a.action === 'allin'
    ).length;
    const callCount = actions.filter(a => a.action === 'call').length;

    // VPIP：翻前非弃牌行动的比例
    const preflopActions = actions.filter(a => a.phase === 'preflop');
    const preflopVpip = preflopActions.filter(a =>
      a.action === 'call' || a.action === 'raise' || a.action === 'allin'
    ).length;
    const preflopPfr = preflopActions.filter(a =>
      a.action === 'raise' || a.action === 'allin'
    ).length;

    profile.foldRate = foldCount / actions.length;
    profile.raiseRate = raiseCount / actions.length;
    profile.vpipRate = preflopActions.length > 0
      ? preflopVpip / preflopActions.length
      : 0.5;
    profile.pfrRate = preflopActions.length > 0
      ? preflopPfr / preflopActions.length
      : 0.15;

    // AF = (raise + allin) / call
    profile.aggressionFactor = callCount > 0
      ? Math.min(5, raiseCount / callCount)
      : raiseCount > 0 ? 5 : 1;
  }
}

/** 全局单例（session 级别） */
export const opponentMemory = new OpponentMemory();
