/** 花色 */
export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

/** 牌面值 2-14 (14=A) */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

/** 一张牌 */
export interface Card {
  suit: Suit;
  rank: Rank;
}

/** 牌型等级 */
export enum HandRank {
  HighCard = 0,
  OnePair = 1,
  TwoPair = 2,
  ThreeOfAKind = 3,
  Straight = 4,
  Flush = 5,
  FullHouse = 6,
  FourOfAKind = 7,
  StraightFlush = 8,
  RoyalFlush = 9,
}

/** 手牌评估结果 */
export interface HandEvaluation {
  rank: HandRank;
  values: number[]; // 用于同牌型比较的值序列
  name: string; // 中文牌型名
}

/** 下注操作类型 */
export type ActionType = 'fold' | 'check' | 'call' | 'raise' | 'allin';

/** 玩家的下注动作 */
export interface Action {
  type: ActionType;
  amount?: number; // raise/allin 时需要金额
}

/** 游戏阶段 */
export type GamePhase = 'idle' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

/** 位置名称（统一枚举） */
export type PositionName = 'BTN' | 'CO' | 'MP' | 'UTG' | 'SB' | 'BB';

/** AI 性格扩展至 6 种 */
export type AIPersonality =
  | 'tight-aggressive'
  | 'loose-aggressive'
  | 'tight-passive'
  | 'tricky'
  | 'calling-station'
  | 'maniac';

/** 玩家状态 */
export type PlayerStatus = 'waiting' | 'folded' | 'allin' | 'active';

/** 玩家信息 */
export interface Player {
  id: string;
  name: string;
  chips: number;
  hand: Card[];
  currentBet: number;
  totalBetThisRound: number;
  status: PlayerStatus;
  isHuman: boolean;
  personality?: AIPersonality;
  seatIndex: number;
  isDealer: boolean;
  isSB: boolean;
  isBB: boolean;
  lastAction?: ActionType;
}

/** 边池 */
export interface SidePot {
  amount: number;
  eligiblePlayerIds: string[];
}

/** 底池信息 */
export interface PotInfo {
  totalPot: number;
  sidePots: SidePot[];
}

/** 游戏状态 (v1.1 优化：使用普通对象替代 Map/Set) */
export interface GameState {
  players: Player[];
  communityCards: Card[];
  deck: Card[];
  phase: GamePhase;
  pot: number;
  sidePots: SidePot[];
  currentPlayerIndex: number;
  dealerIndex: number;
  sbIndex: number;
  bbIndex: number;
  currentBet: number;
  minRaise: number;
  bigBlind: number;
  smallBlind: number;
  /** v1.1: 使用 Record 替代 Map<string, number> */
  roundBets: Record<string, number>;
  /** v1.1: 使用 Record 替代 Set<string> */
  hasActedThisRound: Record<string, boolean>;
  winners: WinnerInfo[];
  isHandComplete: boolean;
}

/** 赢家信息 */
export interface WinnerInfo {
  playerId: string;
  amount: number;
  handEvaluation: HandEvaluation;
}

/** 用户存档数据 */
export interface UserData {
  username: string;
  chips: number;
  stats: GameStats;
  lastLogin: number;
}

/** 游戏统计 */
export interface GameStats {
  totalGames: number;
  wins: number;
  maxChips: number;
}

/** 应用状态屏幕 */
export type AppScreen = 'login' | 'start' | 'game' | 'result';

/** 单个阶段的行动记录 */
export interface PhaseAction {
  phase: GamePhase;
  action: ActionType;
  amount?: number; // raise/allin 的金额
}

/** 一手牌的完整对局记录 */
export interface HandRecord {
  /** 唯一 ID */
  id: string;
  /** 时间戳 */
  timestamp: number;
  /** 玩家数量 */
  numPlayers: number;
  /** 庄家索引 */
  dealerIndex: number;
  /** 玩家的座位索引 */
  seatIndex: number;
  /** 玩家的位置名称 */
  positionName: string;
  /** 起始筹码 */
  startChips: number;
  /** 结束筹码 */
  endChips: number;
  /** 筹码变化（正=赢，负=输） */
  chipChange: number;
  /** 是否入池（翻前主动投入，非盲注弃牌） */
  didVPip: boolean;
  /** 是否翻前加注 */
  didPFR: boolean;
  /** 是否进入摊牌 */
  wentToShowdown: boolean;
  /** 是否获胜 */
  didWin: boolean;
  /** 玩家行动序列 */
  actions: PhaseAction[];
  /** 手牌 */
  holeCards: Card[];
  /** 公共牌 */
  communityCards: Card[];
  /** 牌型名称 */
  handName: string;
  /** 是否全下 */
  didAllIn: boolean;

  // === 新增字段（全部 optional，兼容旧记录） ===
  /** 翻前是否面对加注 */
  preflopRaiseFaced?: boolean;
  /** 是否做了3-bet */
  did3Bet?: boolean;
  /** 是否做了持续下注（c-bet） */
  didCBet?: boolean;
  /** 是否弃牌于对手的持续下注 */
  didFoldToCBet?: boolean;
  /** 关键决策时的底池大小 */
  potSizeAtAction?: number;
  /** 对手数量（不含自己） */
  opponentCount?: number;
}

/** 对局统计数据 */
export interface HandStats {
  /** 总手数 */
  totalHands: number;
  /** 入池手数 */
  vpipHands: number;
  /** 翻前加注手数 */
  pfrHands: number;
  /** 进入摊牌的手数 */
  showdownHands: number;
  /** 获胜手数 */
  winHands: number;
  /** 总筹码变化 */
  totalChipChange: number;
  /** 全下手数 */
  allInHands: number;
  /** 每手牌的筹码变化列表 */
  chipChanges: number[];

  // === 新增字段 ===
  /** 加注次数（从 actions 序列统计） */
  raiseCount: number;
  /** 跟注次数（从 actions 序列统计） */
  callCount: number;
  /** 面对3-bet的手数 */
  threeBetHands: number;
  /** c-bet 手数 */
  cbetHands: number;
  /** c-bet 机会数 */
  cbetOpportunities: number;
  /** 弃牌于 c-bet 的手数 */
  foldToCBetHands: number;
  /** 弃牌于 c-bet 的机会数 */
  foldToCBetOpportunities: number;
  /** 摊牌手数（用于 W$SD） */
  wsdHands: number;
  /** 摊牌并获胜的手数 */
  wsdWinHands: number;
  /** 面对翻前加注的手数 */
  raiseFacedHands: number;
}

/** 计算得出的比率指标 */
export interface StatsRatios {
  /** 入池率 VPIP */
  vpip: number;
  /** 翻前加注率 PFR */
  pfr: number;
  /** 摊牌率 */
  showdownRate: number;
  /** 胜率 */
  winRate: number;
  /** 每手平均 EV（筹码变化） */
  avgEV: number;
  /** 激进度 AF = raiseCount / callCount */
  aggressionFactor: number;
  /** 全下率 */
  allInRate: number;
  /** 盈利手数 */
  profitHands: number;
  /** 亏损手数 */
  lossHands: number;
  /** 最大盈利 */
  maxWin: number;
  /** 最大亏损 */
  maxLoss: number;

  // === 新增比率字段 ===
  /** 摊牌率 WTSD = showdownHands / vpipHands */
  wtsd: number;
  /** 3-bet 百分比 */
  threeBetPct: number;
  /** c-bet 百分比 */
  cbetPct: number;
  /** 弃牌于 c-bet 百分比 */
  foldToCBetPct: number;
  /** 摊牌胜率 W$SD = wsdWinHands / wsdHands */
  wsdPct: number;
}

/** 行动概率分布 */
export interface ActionProbabilities {
  fold: number;
  check: number;
  call: number;
  raise: number;
  allin: number;
}

/** 阶段行动分布 */
export interface PhaseActionDistribution {
  foldCount: number;
  checkCount: number;
  callCount: number;
  raiseCount: number;
  allInCount: number;
  totalActions: number;
}

/** 位置统计 */
export interface PositionStats {
  byPosition: Map<PositionName, StatsRatios>;
}

/** 阶段统计 */
export interface PhaseStats {
  byPhase: Map<GamePhase, PhaseActionDistribution>;
}

/** 滚动平均数据（趋势图用） */
export interface RollingData {
  handNumbers: number[];
  vpipRolling: number[];
  pfrRolling: number[];
  chipRolling: number[];
}

/** 手牌分类 */
export type HandCategory =
  | 'premium-pair'
  | 'strong-pair'
  | 'medium-pair'
  | 'small-pair'
  | 'strong-aces'
  | 'medium-aces'
  | 'suited-connectors'
  | 'suited-aces'
  | 'offsuit-broadway'
  | 'trash';

// ========== GTO 基线策略类型 ==========

/** 手牌范围表示（如 "AKs", "QQ+", "54s+"） */
export interface CardRange {
  /** 范围描述（如 "AKs" 表示同花 AK） */
  notation: string;
  /** 该手牌在此范围内的权重 [0-1] */
  weight: number;
}

/** 翻前范围配置 */
export interface PreflopRangeConfig {
  /** 位置 */
  position: PositionName;
  /** 开池范围 */
  openRange: CardRange[];
  /** 对抗开池的跟注范围 */
  callRange: CardRange[];
  /** 对抗开池的 3-bet 范围 */
  threeBetRange: CardRange[];
  /** 开池频率百分比 */
  openFrequency: number;
}

/** 下注尺寸配置 */
export interface BetSizingConfig {
  /** 翻前开池尺寸（bb） */
  preflopOpenSize: number;
  /** 3-bet 乘数 */
  threeBetMultiplier: number;
  /** 翻后 c-bet 尺寸（底池比例） */
  cbetSize: number;
  /** 价值下注尺寸（底池比例） */
  valueBetSize: number;
  /** 诈唬下注尺寸（底池比例） */
  bluffBetSize: number;
}

/** 筹码深度类型 */
export type StackDepthType = 'short' | 'medium' | 'deep';

/** 筹码深度因子 */
export interface StackDepthFactor {
  type: StackDepthType;
  /** 范围调整系数 */
  rangeAdjustment: number;
  /** 是否进入全下/弃牌模式 */
  isPushOrFold: boolean;
  /** 最小跟注筹码要求 */
  minCallRequirement: number;
}

// ========== 对手画像增强类型 ==========

/** 对手类型 */
export type OpponentType = 'human' | 'ai';

/** 完整对手画像（v2.0 增强版） */
export interface OpponentProfile {
  /** 玩家 ID */
  playerId: string;
  /** 对手类型（人类/AI） */
  playerType: OpponentType;
  /** AI 性格（仅 AI 对手有） */
  personality?: AIPersonality;
  /** 近期行动序列 */
  recentActions: { action: ActionType; phase: GamePhase }[];
  /** 弃牌率 */
  foldRate: number;
  /** 加注率 */
  raiseRate: number;
  /** 入池率 */
  vpipRate: number;
  /** 翻前加注率 */
  pfrRate: number;
  /** 激进度 */
  aggressionFactor: number;
  /** 筹码量 */
  chips: number;
  /** 位置 */
  position: PositionName;
  /** 历史手数 */
  handsPlayed: number;
}

/** 对手画像调整系数 */
export interface OpponentAdjustment {
  /** 诈唬频率调整系数 */
  bluffMultiplier: number;
  /** 跟注门槛调整 */
  callThresholdAdjustment: number;
  /** 加注门槛调整 */
  raiseThresholdAdjustment: number;
  /** 是否应该诈唬 */
  shouldBluff: boolean;
  /** 针对策略建议 */
  strategyHint: string;
}

// ========== 原有类型 ==========

/** AI 决策结果 */
export interface AIDecision {
  action: ActionType;
  raiseAmount?: number;
  debugReason?: string;
}
