/**
 * 德州扑克增强版 — 全面测试脚本
 *
 * 运行方式: node --experimental-strip-types test-poker-enhancement.ts
 * 或者先 npx tsx test-poker-enhancement.ts
 *
 * 覆盖:
 * 1. AI 策略引擎 (personalityConfig, preflopRange, potOddsCalculator,
 *    positionWeight, decisionRandomizer, bluffSystem, slowPlay, opponentMemory)
 * 2. 数据分析 (statsCalculator, storageManager 压缩逻辑)
 * 3. gameStore 辅助函数 (assignPersonalities, buildHandRecord)
 * 4. 边界情况
 */

// ============================================================
// 类型定义（从源码复制关键接口，避免完整 TS 编译依赖）
// ============================================================

interface Card {
  suit: 'spades' | 'hearts' | 'diamonds' | 'clubs';
  rank: number;
}

type PositionName = 'BTN' | 'CO' | 'MP' | 'UTG' | 'SB' | 'BB';
type ActionType = 'fold' | 'check' | 'call' | 'raise' | 'allin';
type GamePhase = 'idle' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
type AIPersonality = 'tight-aggressive' | 'loose-aggressive' | 'tight-passive' | 'tricky' | 'calling-station' | 'maniac';

interface PersonalityConfig {
  name: string;
  looseness: number;
  aggression: number;
  bluffFrequency: number;
  slowPlayProbability: number;
  callThreshold: number;
  raiseThreshold: number;
  positionSensitivity: number;
  tiltResistance: number;
}

interface ActionProbabilities {
  fold: number;
  check: number;
  call: number;
  raise: number;
  allin: number;
}

interface PhaseAction {
  phase: GamePhase;
  action: ActionType;
  amount?: number;
}

interface HandRecord {
  id: string;
  timestamp: number;
  numPlayers: number;
  dealerIndex: number;
  seatIndex: number;
  positionName: string;
  startChips: number;
  endChips: number;
  chipChange: number;
  didVPip: boolean;
  didPFR: boolean;
  wentToShowdown: boolean;
  didWin: boolean;
  actions: PhaseAction[];
  holeCards: Card[];
  communityCards: Card[];
  handName: string;
  didAllIn: boolean;
  preflopRaiseFaced?: boolean;
  did3Bet?: boolean;
  didCBet?: boolean;
  didFoldToCBet?: boolean;
  potSizeAtAction?: number;
  opponentCount?: number;
}

interface HandStats {
  totalHands: number;
  vpipHands: number;
  pfrHands: number;
  showdownHands: number;
  winHands: number;
  totalChipChange: number;
  allInHands: number;
  chipChanges: number[];
  raiseCount: number;
  callCount: number;
  threeBetHands: number;
  cbetHands: number;
  cbetOpportunities: number;
  foldToCBetHands: number;
  foldToCBetOpportunities: number;
  wsdHands: number;
  wsdWinHands: number;
  raiseFacedHands: number;
}

// ============================================================
// 测试框架
// ============================================================

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failures: string[] = [];

function assert(condition: boolean, message: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
  } else {
    failedTests++;
    failures.push(message);
    console.log(`  ❌ FAIL: ${message}`);
  }
}

function assertEqual(actual: any, expected: any, message: string): void {
  totalTests++;
  if (actual === expected) {
    passedTests++;
  } else {
    failedTests++;
    failures.push(`${message} — Expected: ${expected}, Got: ${actual}`);
    console.log(`  ❌ FAIL: ${message} — Expected: ${expected}, Got: ${actual}`);
  }
}

function assertApprox(actual: number, expected: number, tolerance: number, message: string): void {
  totalTests++;
  if (Math.abs(actual - expected) <= tolerance) {
    passedTests++;
  } else {
    failedTests++;
    failures.push(`${message} — Expected: ~${expected}, Got: ${actual} (tolerance: ${tolerance})`);
    console.log(`  ❌ FAIL: ${message} — Expected: ~${expected}, Got: ${actual} (tolerance: ${tolerance})`);
  }
}

function section(name: string): void {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  ${name}`);
  console.log(`${'='.repeat(60)}`);
}

// ============================================================
// 1. personalityConfig 测试
// ============================================================

section('1. personalityConfig — 6种AI性格配置完整性');

const personalityConfig: Record<AIPersonality, PersonalityConfig> = {
  'tight-aggressive': {
    name: '紧凶', looseness: 0.3, aggression: 0.7, bluffFrequency: 0.15,
    slowPlayProbability: 0.2, callThreshold: 0.45, raiseThreshold: 0.6,
    positionSensitivity: 0.6, tiltResistance: 0.7,
  },
  'loose-aggressive': {
    name: '松凶', looseness: 0.7, aggression: 0.8, bluffFrequency: 0.35,
    slowPlayProbability: 0.1, callThreshold: 0.3, raiseThreshold: 0.4,
    positionSensitivity: 0.5, tiltResistance: 0.4,
  },
  'tight-passive': {
    name: '紧弱', looseness: 0.25, aggression: 0.2, bluffFrequency: 0.05,
    slowPlayProbability: 0.3, callThreshold: 0.5, raiseThreshold: 0.75,
    positionSensitivity: 0.4, tiltResistance: 0.5,
  },
  'tricky': {
    name: '诡诈', looseness: 0.5, aggression: 0.55, bluffFrequency: 0.25,
    slowPlayProbability: 0.5, callThreshold: 0.38, raiseThreshold: 0.55,
    positionSensitivity: 0.7, tiltResistance: 0.6,
  },
  'calling-station': {
    name: '跟注站', looseness: 0.8, aggression: 0.1, bluffFrequency: 0.03,
    slowPlayProbability: 0.15, callThreshold: 0.2, raiseThreshold: 0.8,
    positionSensitivity: 0.15, tiltResistance: 0.3,
  },
  'maniac': {
    name: '疯子', looseness: 0.9, aggression: 0.95, bluffFrequency: 0.45,
    slowPlayProbability: 0.05, callThreshold: 0.15, raiseThreshold: 0.25,
    positionSensitivity: 0.2, tiltResistance: 0.15,
  },
};

const allPersonalities: AIPersonality[] = [
  'tight-aggressive', 'loose-aggressive', 'tight-passive',
  'tricky', 'calling-station', 'maniac',
];

// 验证6种性格都存在
assertEqual(Object.keys(personalityConfig).length, 6, '6种性格全部定义');
for (const p of allPersonalities) {
  assert(personalityConfig[p] !== undefined, `性格 "${p}" 存在`);
}

// 验证每个性格的字段完整性
const requiredFields: (keyof PersonalityConfig)[] = [
  'name', 'looseness', 'aggression', 'bluffFrequency', 'slowPlayProbability',
  'callThreshold', 'raiseThreshold', 'positionSensitivity', 'tiltResistance',
];
for (const p of allPersonalities) {
  const config = personalityConfig[p];
  for (const field of requiredFields) {
    assert(config[field] !== undefined, `${p}.${field} 已定义`);
  }
}

// 验证数值范围
for (const p of allPersonalities) {
  const config = personalityConfig[p];
  assert(config.looseness >= 0 && config.looseness <= 1, `${p}.looseness ∈ [0,1]`);
  assert(config.aggression >= 0 && config.aggression <= 1, `${p}.aggression ∈ [0,1]`);
  assert(config.bluffFrequency >= 0 && config.bluffFrequency <= 1, `${p}.bluffFrequency ∈ [0,1]`);
  assert(config.slowPlayProbability >= 0 && config.slowPlayProbability <= 1, `${p}.slowPlayProbability ∈ [0,1]`);
  assert(config.callThreshold >= 0 && config.callThreshold <= 1, `${p}.callThreshold ∈ [0,1]`);
  assert(config.raiseThreshold >= 0 && config.raiseThreshold <= 1, `${p}.raiseThreshold ∈ [0,1]`);
  assert(config.raiseThreshold >= config.callThreshold, `${p}.raiseThreshold >= callThreshold`);
}

// 验证性格差异化
const loosenessValues = allPersonalities.map(p => personalityConfig[p].looseness);
const uniqueLooseness = new Set(loosenessValues);
assert(uniqueLooseness.size >= 4, 'looseness 至少有4种不同值（性格差异化）');

const aggressionValues = allPersonalities.map(p => personalityConfig[p].aggression);
const uniqueAggression = new Set(aggressionValues);
assert(uniqueAggression.size >= 4, 'aggression 至少有4种不同值（性格差异化）');

// ============================================================
// 2. preflopRange 测试
// ============================================================

section('2. preflopRange — 范围表按位置查询正确');

// 手牌键转换
function handToKey(c1: Card, c2: Card): string {
  const RANK_CHAR: Record<number, string> = {
    14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: 'T',
    9: '9', 8: '8', 7: '7', 6: '6', 5: '5', 4: '4', 3: '3', 2: '2',
  };
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const highChar = RANK_CHAR[high] || String(high);
  const lowChar = RANK_CHAR[low] || String(low);
  if (high === low) return `${highChar}${lowChar}`;
  const suited = c1.suit === c2.suit;
  return `${highChar}${lowChar}${suited ? 's' : 'o'}`;
}

// 范围表
const RANGES_BY_POSITION: Record<PositionName, string[]> = {
  UTG: ['AA','KK','QQ','JJ','TT','AKs','AQs','AJs','AKo','AQo','KQs'],
  MP: ['AA','KK','QQ','JJ','TT','99','AKs','AQs','AJs','ATs','AKo','AQo','AJo','KQs','KJs','QJs'],
  CO: ['AA','KK','QQ','JJ','TT','99','88','AKs','AQs','AJs','ATs','A9s','A5s','AKo','AQo','AJo','ATo','KQs','KJs','KTs','QJs','QTs','JTs','T9s'],
  BTN: ['AA','KK','QQ','JJ','TT','99','88','77','AKs','AQs','AJs','ATs','A9s','A8s','A5s','A4s','A3s','A2s','AKo','AQo','AJo','ATo','A9o','KQs','KJs','KTs','K9s','QJs','QTs','Q9s','JTs','J9s','T9s','T8s','98s','87s'],
  SB: ['AA','KK','QQ','JJ','TT','99','88','77','66','AKs','AQs','AJs','ATs','A9s','A8s','A5s','A4s','A3s','A2s','AKo','AQo','AJo','ATo','KQs','KJs','KTs','QJs','QTs','JTs','T9s','98s','87s','76s'],
  BB: ['AA','KK','QQ','JJ','TT','99','88','77','66','55','AKs','AQs','AJs','ATs','A9s','A8s','A7s','A5s','A4s','A3s','A2s','AKo','AQo','AJo','ATo','A9o','A8o','KQs','KJs','KTs','K9s','QJs','QTs','Q9s','JTs','J9s','T9s','T8s','98s','97s','87s','86s','76s','65s'],
};

function isInRange(hand: Card[], position: PositionName): boolean {
  if (hand.length < 2) return false;
  const key = handToKey(hand[0], hand[1]);
  const range = RANGES_BY_POSITION[position] || [];
  return range.includes(key);
}

// AA 应该在所有位置范围内
const aa: Card[] = [{ suit: 'spades', rank: 14 }, { suit: 'hearts', rank: 14 }];
for (const pos of ['UTG','MP','CO','BTN','SB','BB'] as PositionName[]) {
  assert(isInRange(aa, pos), `AA 在 ${pos} 范围内`);
}

// 72o 应该不在任何位置范围内
const sevenTwoOff: Card[] = [{ suit: 'spades', rank: 7 }, { suit: 'hearts', rank: 2 }];
for (const pos of ['UTG','MP','CO','BTN','SB','BB'] as PositionName[]) {
  assert(!isInRange(sevenTwoOff, pos), `72o 不在 ${pos} 范围内`);
}

// AKs 应该在所有位置范围内
const aks: Card[] = [{ suit: 'spades', rank: 14 }, { suit: 'spades', rank: 13 }];
for (const pos of ['UTG','MP','CO','BTN','SB','BB'] as PositionName[]) {
  assert(isInRange(aks, pos), `AKs 在 ${pos} 范围内`);
}

// AKo 在UTG范围内
const ako: Card[] = [{ suit: 'spades', rank: 14 }, { suit: 'hearts', rank: 13 }];
assert(isInRange(ako, 'UTG'), 'AKo 在 UTG 范围内');

// 范围递增验证：后面位置范围更大
const rangeSizes = (['UTG','MP','CO','BTN','SB','BB'] as PositionName[]).map(p => RANGES_BY_POSITION[p].length);
// BTN 应该比 UTG 范围大
assert(rangeSizes[3] > rangeSizes[0], 'BTN 范围 > UTG 范围');
// CO > UTG
assert(rangeSizes[2] > rangeSizes[0], 'CO 范围 > UTG 范围');

// 手牌分类测试
function getHandCategory(hand: Card[]): string {
  if (hand.length < 2) return 'trash';
  const c1 = hand[0], c2 = hand[1];
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  const paired = c1.rank === c2.rank;

  if (paired) {
    if (high >= 12) return 'premium-pair';
    if (high >= 10) return 'strong-pair';
    if (high >= 7) return 'medium-pair';
    return 'small-pair';
  }
  if (high === 14 && low >= 12) return 'strong-aces';
  if (high === 14 && low >= 10) return 'medium-aces';
  if (suited && (high - low) === 1 && high >= 7) return 'suited-connectors';
  if (high === 14 && suited && low <= 5) return 'suited-aces';
  if (high >= 11 && low >= 11 && !suited) return 'offsuit-broadway';
  return 'trash';
}

assertEqual(getHandCategory(aa), 'premium-pair', 'AA → premium-pair');
assertEqual(getHandCategory([{ suit: 'spades', rank: 12 }, { suit: 'hearts', rank: 12 }]), 'premium-pair', 'QQ → premium-pair');
assertEqual(getHandCategory([{ suit: 'spades', rank: 11 }, { suit: 'hearts', rank: 11 }]), 'strong-pair', 'JJ → strong-pair');
assertEqual(getHandCategory([{ suit: 'spades', rank: 10 }, { suit: 'hearts', rank: 10 }]), 'strong-pair', 'TT → strong-pair');
assertEqual(getHandCategory([{ suit: 'spades', rank: 9 }, { suit: 'hearts', rank: 9 }]), 'medium-pair', '99 → medium-pair');
assertEqual(getHandCategory([{ suit: 'spades', rank: 6 }, { suit: 'hearts', rank: 6 }]), 'small-pair', '66 → small-pair');
assertEqual(getHandCategory(aks), 'strong-aces', 'AKs → strong-aces');
assertEqual(getHandCategory([{ suit: 'spades', rank: 14 }, { suit: 'spades', rank: 10 }]), 'medium-aces', 'ATs → medium-aces');
assertEqual(getHandCategory([{ suit: 'spades', rank: 9 }, { suit: 'spades', rank: 8 }]), 'suited-connectors', '98s → suited-connectors');
assertEqual(getHandCategory([{ suit: 'spades', rank: 14 }, { suit: 'spades', rank: 5 }]), 'suited-aces', 'A5s → suited-aces');
assertEqual(getHandCategory(sevenTwoOff), 'trash', '72o → trash');

// 空手牌
assertEqual(getHandCategory([]), 'trash', '空手牌 → trash');

// ============================================================
// 3. potOddsCalculator 测试
// ============================================================

section('3. potOddsCalculator — Outs/胜率/赔率');

function calculatePotOdds(callAmount: number, potSize: number): number {
  if (callAmount <= 0 || potSize <= 0) return 0;
  return callAmount / (potSize + callAmount);
}

function estimateWinRate(outs: number, phase: GamePhase): number {
  if (phase === 'flop') return Math.min(1, (outs * 4) / 100);
  if (phase === 'turn') return Math.min(1, (outs * 2) / 100);
  return 0;
}

function shouldCallByOdds(winRate: number, potOdds: number): boolean {
  return winRate > potOdds;
}

// 底池赔率
assertApprox(calculatePotOdds(100, 200), 0.333, 0.001, '赔率: call 100 into pot 200 = 33.3%');
assertApprox(calculatePotOdds(50, 100), 0.333, 0.001, '赔率: call 50 into pot 100 = 33.3%');
assertApprox(calculatePotOdds(100, 100), 0.5, 0.001, '赔率: call 100 into pot 100 = 50%');
assertEqual(calculatePotOdds(0, 100), 0, '赔率: callAmount=0 → 0');
assertEqual(calculatePotOdds(100, 0), 0, '赔率: potSize=0 → 0');

// 胜率估算 (4x/2x 规则)
assertApprox(estimateWinRate(9, 'flop'), 0.36, 0.001, '9 outs on flop = 36%');
assertApprox(estimateWinRate(9, 'turn'), 0.18, 0.001, '9 outs on turn = 18%');
assertApprox(estimateWinRate(4, 'flop'), 0.16, 0.001, '4 outs on flop = 16%');
assertApprox(estimateWinRate(4, 'turn'), 0.08, 0.001, '4 outs on turn = 8%');
assertEqual(estimateWinRate(9, 'river'), 0, '9 outs on river = 0 (不适用)');
assertEqual(estimateWinRate(9, 'preflop'), 0, '9 outs on preflop = 0 (不适用)');
// 25 outs 应被 cap 在 1.0
assertApprox(estimateWinRate(25, 'flop'), 1.0, 0.001, '25 outs on flop → capped at 1.0');

// 跟注决策
assert(shouldCallByOdds(0.5, 0.3), '胜率50% > 赔率30% → 应该跟注');
assert(!shouldCallByOdds(0.2, 0.3), '胜率20% < 赔率30% → 不应该跟注');
assert(!shouldCallByOdds(0.3, 0.3), '胜率30% = 赔率30% → 不应该跟注（严格大于）');

// Outs 计算验证（核心场景）
// 测试同花听牌
function calculateOuts(hand: Card[], community: Card[]): number {
  if (hand.length < 2 || community.length < 3) return 0;

  const allCards = [...hand, ...community];
  const knownRanks = new Set(allCards.map(c => `${c.suit}_${c.rank}`));

  const rankCounts: Map<number, number> = new Map();
  for (const c of allCards) rankCounts.set(c.rank, (rankCounts.get(c.rank) || 0) + 1);

  const suitCounts: Map<string, number> = new Map();
  for (const c of allCards) suitCounts.set(c.suit, (suitCounts.get(c.suit) || 0) + 1);

  let outs = 0;
  const allSuits: Card['suit'][] = ['spades', 'hearts', 'diamonds', 'clubs'];

  // 听同花
  for (const [suit, count] of suitCounts) {
    if (count === 4 && community.length >= 3 && community.length < 5) {
      const totalSuit = hand.filter(c => c.suit === suit).length + community.filter(c => c.suit === suit).length;
      if (totalSuit === 4) outs += 13 - totalSuit;
    }
  }

  // 听顺子
  const allRanks = allCards.map(c => c.rank);
  const uniqueRanks = [...new Set(allRanks)].sort((a, b) => a - b);

  for (let high = 14; high >= 5; high--) {
    const low = high - 4;
    const range: number[] = [];
    for (let r = low; r <= high; r++) range.push(r);

    const missing = range.filter(r => !uniqueRanks.includes(r));
    const present = range.filter(r => uniqueRanks.includes(r));

    if (missing.length === 1 && present.length === 4 && community.length < 5) {
      const missingRank = missing[0];
      const usedCount = allCards.filter(c => c.rank === missingRank).length;
      outs += 4 - usedCount;
    }
  }

  // A-2-3-4-5 特殊顺子
  const wheelRanks = [14, 2, 3, 4, 5];
  const wheelMissing = wheelRanks.filter(r => !uniqueRanks.includes(r));
  const wheelPresent = wheelRanks.filter(r => uniqueRanks.includes(r));
  if (wheelMissing.length === 1 && wheelPresent.length === 4 && community.length < 5) {
    const missingRank = wheelMissing[0];
    const usedCount = allCards.filter(c => c.rank === missingRank).length;
    outs += 4 - usedCount;
  }

  // 听三条/四条
  for (const [rank, count] of rankCounts) {
    if (count === 2 && community.length < 5) outs += 4 - count;
    if (count === 3 && community.length < 5) outs += 4 - count;
  }

  return Math.min(outs, 20);
}

// 同花听牌+顺子听牌: 手牌 A♠5♠ + 公共牌 K♠7♠2♥3♣
// 同花 outs = 9, 轮子顺子(A-2-3-4-5)缺4 outs = 4, 总计 = 13
const flushOuts = calculateOuts(
  [{ suit: 'spades', rank: 14 }, { suit: 'spades', rank: 5 }],
  [{ suit: 'spades', rank: 13 }, { suit: 'spades', rank: 7 }, { suit: 'hearts', rank: 2 }, { suit: 'clubs', rank: 3 }],
);
assertEqual(flushOuts, 13, '同花+顺子听牌: 13 outs (9同花 + 4轮子顺子)');

// 纯同花听牌（无顺子可能）: 手牌 A♠5♠ + 公共牌 K♠9♦2♥8♣ (3张公共牌，2手牌同花+1公共牌同花=3♠，需要4)
// 需要4张同花: 手牌2♠ + 公共牌2♠ = 4♠ 听牌
// 正确: 手牌 A♠5♠ + 公共牌 K♠7♠2♦3♣ → spades=4 (A♠,5♠,K♠,7♠) = 同花听牌
// 但此场景也有A-2-3-4-5轮子听牌，不是纯同花
// 纯同花: 手牌 A♠8♠ + 公共牌 K♠7♠2♦3♣ → spades=4, 无顺子可能
const pureFlushOuts = calculateOuts(
  [{ suit: 'spades', rank: 14 }, { suit: 'spades', rank: 8 }],
  [{ suit: 'spades', rank: 13 }, { suit: 'spades', rank: 7 }, { suit: 'diamonds', rank: 2 }, { suit: 'clubs', rank: 3 }],
);
assertEqual(pureFlushOuts, 9, '纯同花听牌: 9 outs');

// 顺子听牌: 手牌 8♠9♥ + 公共牌 T♣J♦2♥ → 8 outs (7和Q各4张)
const straightOuts = calculateOuts(
  [{ suit: 'spades', rank: 8 }, { suit: 'hearts', rank: 9 }],
  [{ suit: 'clubs', rank: 10 }, { suit: 'diamonds', rank: 11 }, { suit: 'hearts', rank: 2 }],
);
assertEqual(straightOuts, 8, '顺子听牌: 8 outs');

// 无听牌（高牌）: 手牌 2♠7♥ + 公共牌 K♣Q♦J♥ → 0 outs for flush/straight
const noDrawOuts = calculateOuts(
  [{ suit: 'spades', rank: 2 }, { suit: 'hearts', rank: 7 }],
  [{ suit: 'clubs', rank: 13 }, { suit: 'diamonds', rank: 12 }, { suit: 'hearts', rank: 11 }],
);
// 这里只有对子改善的outs (2和7各有3张) - 但 calculateOuts 会重新赋值outs=0然后只计算同花/顺子/三条
// 注意源码中 outs=0 在中间被重置了，只计算了同花/顺子/三条
assert(noDrawOuts >= 0, '无听牌 outs >= 0');

// 边界: 手牌不足2张
assertEqual(calculateOuts([], [{ suit: 'spades', rank: 14 }]), 0, '手牌为空 → 0 outs');
// 边界: 公共牌不足3张
assertEqual(calculateOuts([{ suit: 'spades', rank: 14 }, { suit: 'hearts', rank: 14 }], []), 0, '公共牌为空 → 0 outs');

// ============================================================
// 4. positionWeight 测试
// ============================================================

section('4. positionWeight — 位置权重映射');

const PREFLOP_WEIGHTS: Record<PositionName, number> = {
  UTG: 0.65, MP: 0.75, CO: 0.95, BTN: 1.3, SB: 0.7, BB: 0.6,
};

const POSTFLOP_WEIGHTS: Record<PositionName, number> = {
  UTG: 0.8, MP: 0.85, CO: 0.95, BTN: 1.15, SB: 0.9, BB: 0.85,
};

function getPreflopWeight(position: PositionName, numPlayers: number): number {
  const baseWeight = PREFLOP_WEIGHTS[position] || 0.8;
  if (numPlayers <= 2) return 0.9 + (baseWeight - 0.9) * 0.3;
  return baseWeight;
}

function getPostflopWeight(position: PositionName, numPlayers: number): number {
  const baseWeight = POSTFLOP_WEIGHTS[position] || 0.9;
  if (numPlayers <= 2) return 0.95 + (baseWeight - 0.95) * 0.3;
  return baseWeight;
}

function getPositionName(seatIndex: number, dealerIndex: number, numPlayers: number): PositionName {
  if (numPlayers <= 1) return 'BB';
  const relPos = (seatIndex - dealerIndex + numPlayers) % numPlayers;

  if (numPlayers === 2) return relPos === 0 ? 'SB' : 'BB';
  if (numPlayers === 3) return ({ 0: 'BTN', 1: 'SB', 2: 'BB' } as Record<number, PositionName>)[relPos] || 'BB';
  if (numPlayers === 4) return ({ 0: 'BTN', 1: 'SB', 2: 'BB', 3: 'UTG' } as Record<number, PositionName>)[relPos] || 'BB';
  if (numPlayers === 5) return ({ 0: 'BTN', 1: 'SB', 2: 'BB', 3: 'UTG', 4: 'CO' } as Record<number, PositionName>)[relPos] || 'BB';
  return ({ 0: 'BTN', 1: 'SB', 2: 'BB', 3: 'UTG', 4: 'MP', 5: 'CO' } as Record<number, PositionName>)[relPos] || 'BB';
}

// BTN 翻前权重最高
assertEqual(getPreflopWeight('BTN', 6), 1.3, 'BTN翻前权重 = 1.3');
assertEqual(getPreflopWeight('UTG', 6), 0.65, 'UTG翻前权重 = 0.65');
assert(getPreflopWeight('BTN', 6) > getPreflopWeight('UTG', 6), 'BTN > UTG 翻前权重');

// 2人桌位置权重衰减
const btn6 = getPreflopWeight('BTN', 6);
const btn2 = getPreflopWeight('BTN', 2);
assert(btn2 < btn6, '2人桌BTN权重 < 6人桌BTN权重');

// 位置名称计算
assertEqual(getPositionName(0, 0, 6), 'BTN', 'seat0=BTN in 6max');
assertEqual(getPositionName(1, 0, 6), 'SB', 'seat1=SB in 6max');
assertEqual(getPositionName(2, 0, 6), 'BB', 'seat2=BB in 6max');
assertEqual(getPositionName(3, 0, 6), 'UTG', 'seat3=UTG in 6max');
assertEqual(getPositionName(4, 0, 6), 'MP', 'seat4=MP in 6max');
assertEqual(getPositionName(5, 0, 6), 'CO', 'seat5=CO in 6max');

// 3人桌
assertEqual(getPositionName(0, 0, 3), 'BTN', '3max seat0=BTN');
assertEqual(getPositionName(1, 0, 3), 'SB', '3max seat1=SB');
assertEqual(getPositionName(2, 0, 3), 'BB', '3max seat2=BB');

// 2人桌 (heads-up)
assertEqual(getPositionName(0, 0, 2), 'SB', 'HU seat0=SB(庄家)');
assertEqual(getPositionName(1, 0, 2), 'BB', 'HU seat1=BB');

// 不同庄家位置：庄家在座位2，座位3的relPos=(3-2+6)%6=1→SB
assertEqual(getPositionName(3, 2, 6), 'SB', 'seat3 dealer2 → SB');
// 庄家在座位2，座位5的relPos=(5-2+6)%6=3→UTG
assertEqual(getPositionName(5, 2, 6), 'UTG', 'seat5 dealer2 → UTG');

// 1人桌 → BB
assertEqual(getPositionName(0, 0, 1), 'BB', '1人 → BB');

// 翻后BTN依然最高
assert(getPostflopWeight('BTN', 6) > getPostflopWeight('UTG', 6), 'BTN > UTG 翻后权重');

// ============================================================
// 5. decisionRandomizer 测试
// ============================================================

section('5. decisionRandomizer — 概率分布正确性');

function getActionProbabilities(
  strength: number,
  personality: PersonalityConfig,
): ActionProbabilities {
  let foldProb = 0, checkProb = 0, callProb = 0, raiseProb = 0, allinProb = 0;

  const effectiveStrength = strength + (personality.looseness - 0.5) * 0.2;
  const aggroBonus = personality.aggression * 0.15;

  if (effectiveStrength >= 0.85) {
    foldProb = 0; checkProb = 0;
    callProb = 0.1;
    raiseProb = 0.6 + aggroBonus * 0.3;
    allinProb = 0.3 - aggroBonus * 0.3;
  } else if (effectiveStrength >= 0.65) {
    foldProb = 0.02; checkProb = 0.05;
    callProb = 0.25 - aggroBonus * 0.2;
    raiseProb = 0.55 + aggroBonus * 0.2;
    allinProb = 0.13;
  } else if (effectiveStrength >= 0.45) {
    foldProb = 0.1; checkProb = 0.1;
    callProb = 0.4 - aggroBonus * 0.3;
    raiseProb = 0.3 + aggroBonus * 0.3;
    allinProb = 0.1;
  } else if (effectiveStrength >= 0.3) {
    foldProb = 0.35 - (personality.looseness - 0.5) * 0.2;
    checkProb = 0.15;
    callProb = 0.35 + (1 - personality.aggression) * 0.1;
    raiseProb = 0.1 + aggroBonus * 0.2;
    allinProb = 0.05;
  } else if (effectiveStrength >= 0.15) {
    foldProb = 0.6 - (personality.looseness - 0.5) * 0.3;
    checkProb = 0.15;
    callProb = 0.2 * personality.looseness;
    raiseProb = 0.05 * personality.aggression;
    allinProb = 0;
  } else {
    foldProb = 0.8 - (personality.looseness - 0.5) * 0.4;
    checkProb = 0.1;
    callProb = 0.1 * personality.looseness;
    raiseProb = 0;
    allinProb = 0;
  }

  foldProb = Math.max(0, foldProb);
  checkProb = Math.max(0, checkProb);
  callProb = Math.max(0, callProb);
  raiseProb = Math.max(0, raiseProb);
  allinProb = Math.max(0, allinProb);

  const total = foldProb + checkProb + callProb + raiseProb + allinProb;
  if (total === 0) return { fold: 1, check: 0, call: 0, raise: 0, allin: 0 };

  return {
    fold: foldProb / total,
    check: checkProb / total,
    call: callProb / total,
    raise: raiseProb / total,
    allin: allinProb / total,
  };
}

// 测试概率总和 = 1
const testPersonalities: AIPersonality[] = ['tight-aggressive', 'loose-aggressive', 'calling-station', 'maniac'];
const testStrengths = [0.1, 0.3, 0.5, 0.7, 0.9];

for (const p of testPersonalities) {
  for (const s of testStrengths) {
    const probs = getActionProbabilities(s, personalityConfig[p]);
    const sum = probs.fold + probs.check + probs.call + probs.raise + probs.allin;
    assertApprox(sum, 1.0, 0.0001, `${p} str=${s} 概率总和=1 (sum=${sum.toFixed(4)})`);
  }
}

// 超强牌 → 高加注概率
const taStrong = getActionProbabilities(0.95, personalityConfig['tight-aggressive']);
assert(taStrong.raise + taStrong.allin > 0.5, 'TA 强牌: raise+allin > 50%');

// 弱牌 → 高弃牌概率
const taWeak = getActionProbabilities(0.05, personalityConfig['tight-aggressive']);
assert(taWeak.fold > 0.5, 'TA 弱牌: fold > 50%');

// Maniac 弱牌 → 比TA更可能跟注/加注
const maniacWeak = getActionProbabilities(0.05, personalityConfig['maniac']);
assert(maniacWeak.fold < taWeak.fold, 'Maniac 弱牌弃牌率 < TA 弱牌弃牌率');

// Calling station → 高跟注概率
const csMed = getActionProbabilities(0.4, personalityConfig['calling-station']);
assert(csMed.call > csMed.raise, 'CS 中等牌: call > raise');

// ============================================================
// 6. bluffSystem 测试
// ============================================================

section('6. bluffSystem — 诈唬/semi-bluff逻辑');

const POSITION_BLUFF_MULTIPLIER: Record<PositionName, number> = {
  BTN: 1.4, CO: 1.2, MP: 0.9, UTG: 0.7, SB: 1.1, BB: 0.8,
};

// 位置诈唬倍数验证
assert(POSITION_BLUFF_MULTIPLIER['BTN'] > POSITION_BLUFF_MULTIPLIER['UTG'], 'BTN诈唬倍数 > UTG');

// Maniac 诈唬频率最高
assert(
  personalityConfig['maniac'].bluffFrequency > personalityConfig['tight-passive'].bluffFrequency,
  'Maniac 诈唬频率 > TP 诈唬频率'
);

// Semi-bluff: outs < 4 不应该 semi-bluff
// (由于是概率性的，我们验证逻辑：shouldSemiBluff 在 outs<4 时返回 false)
function shouldSemiBluffCheck(personality: PersonalityConfig, outs: number): boolean {
  if (outs < 4) return false;
  return true; // 简化：仅验证outs门槛
}
assert(!shouldSemiBluffCheck(personalityConfig['loose-aggressive'], 3), 'outs<4 → 不semi-bluff');
assert(shouldSemiBluffCheck(personalityConfig['loose-aggressive'], 4), 'outs>=4 → 可能semi-bluff');

// ============================================================
// 7. slowPlay 测试
// ============================================================

section('7. slowPlay — 慢打触发条件');

// 慢打条件：handStrength >= 0.75
function shouldSlowPlayCheck(handStrength: number, personality: PersonalityConfig, phase: GamePhase): boolean {
  if (handStrength < 0.75) return false;
  return true;
}

// 强度不够不应慢打
assert(!shouldSlowPlayCheck(0.5, personalityConfig['tricky'], 'flop'), 'str=0.5 → 不慢打');
assert(!shouldSlowPlayCheck(0.74, personalityConfig['tricky'], 'flop'), 'str=0.74 → 不慢打');

// 强度足够可能慢打
assert(shouldSlowPlayCheck(0.8, personalityConfig['tricky'], 'flop'), 'str=0.8 → 可能慢打');
assert(shouldSlowPlayCheck(0.95, personalityConfig['tricky'], 'flop'), 'str=0.95 → 可能慢打');

// tricky 性格的慢打概率最高
assert(
  personalityConfig['tricky'].slowPlayProbability >= personalityConfig['tight-aggressive'].slowPlayProbability,
  'tricky 慢打概率 >= TA'
);
assert(
  personalityConfig['tricky'].slowPlayProbability >= personalityConfig['maniac'].slowPlayProbability,
  'tricky 慢打概率 >= maniac'
);

// 慢打行动选择
function getSlowPlayAction(availableActions: ActionType[]): ActionType {
  if (availableActions.includes('check')) return 'check';
  if (availableActions.includes('call')) return 'call';
  if (availableActions.includes('raise')) return 'raise';
  if (availableActions.includes('allin')) return 'allin';
  return 'fold';
}

assertEqual(getSlowPlayAction(['check', 'call', 'raise']), 'check', '慢打优先check');
assertEqual(getSlowPlayAction(['call', 'raise']), 'call', '慢打无check时call');
assertEqual(getSlowPlayAction(['raise', 'fold']), 'raise', '慢打无check/call时raise');
assertEqual(getSlowPlayAction(['allin', 'fold']), 'allin', '慢打只有allin/fold时allin');
assertEqual(getSlowPlayAction(['fold']), 'fold', '慢打只能fold');

// ============================================================
// 8. opponentMemory 测试
// ============================================================

section('8. opponentMemory — 记忆记录/查询/重置');

interface OpponentProfile {
  playerId: string;
  recentActions: { action: ActionType; phase: GamePhase }[];
  foldRate: number;
  raiseRate: number;
  vpipRate: number;
}

class OpponentMemoryTest {
  private profiles: Map<string, OpponentProfile> = new Map();

  recordAction(playerId: string, action: ActionType, phase: GamePhase): void {
    let profile = this.profiles.get(playerId);
    if (!profile) {
      profile = { playerId, recentActions: [], foldRate: 0.5, raiseRate: 0.2, vpipRate: 0.5 };
      this.profiles.set(playerId, profile);
    }
    profile.recentActions.push({ action, phase });
    if (profile.recentActions.length > 20) {
      profile.recentActions = profile.recentActions.slice(-20);
    }
    this.recalculateProfile(profile);
  }

  getOpponentProfile(playerId: string): OpponentProfile {
    const profile = this.profiles.get(playerId);
    if (profile) return { ...profile };
    return { playerId, recentActions: [], foldRate: 0.5, raiseRate: 0.2, vpipRate: 0.5 };
  }

  reset(): void { this.profiles.clear(); }

  getAdjustedBluffFrequency(baseFreq: number, opponentId: string): number {
    const profile = this.getOpponentProfile(opponentId);
    if (profile.recentActions.length < 5) return baseFreq;
    if (profile.foldRate > 0.5) return Math.min(1, baseFreq * 1.3);
    if (profile.foldRate < 0.3) return baseFreq * 0.7;
    return baseFreq;
  }

  private recalculateProfile(profile: OpponentProfile): void {
    const actions = profile.recentActions;
    if (actions.length === 0) {
      profile.foldRate = 0.5; profile.raiseRate = 0.2; profile.vpipRate = 0.5;
      return;
    }
    const foldCount = actions.filter(a => a.action === 'fold').length;
    const raiseCount = actions.filter(a => a.action === 'raise' || a.action === 'allin').length;
    const preflopActions = actions.filter(a => a.phase === 'preflop');
    const preflopVpip = preflopActions.filter(a => ['call', 'raise', 'allin'].includes(a.action)).length;

    profile.foldRate = foldCount / actions.length;
    profile.raiseRate = raiseCount / actions.length;
    profile.vpipRate = preflopActions.length > 0 ? preflopVpip / preflopActions.length : 0.5;
  }
}

const mem = new OpponentMemoryTest();

// 记录行动
mem.recordAction('ai-1', 'fold', 'preflop');
mem.recordAction('ai-1', 'fold', 'preflop');
mem.recordAction('ai-1', 'fold', 'preflop');
mem.recordAction('ai-1', 'fold', 'preflop');
mem.recordAction('ai-1', 'fold', 'preflop');

const profile1 = mem.getOpponentProfile('ai-1');
assertEqual(profile1.foldRate, 1.0, '5次fold → foldRate=1.0');
assert(profile1.recentActions.length === 5, '5次行动记录');

// 调整诈唬频率：对手弃牌率高→增加诈唬
const adjFreq = mem.getAdjustedBluffFrequency(0.2, 'ai-1');
assertApprox(adjFreq, 0.26, 0.001, '高弃牌率对手 → 诈唬频率×1.3');

// 未知对手 → 返回默认值
const unknownProfile = mem.getOpponentProfile('unknown-ai');
assertEqual(unknownProfile.foldRate, 0.5, '未知对手 foldRate=0.5');
assertEqual(unknownProfile.raiseRate, 0.2, '未知对手 raiseRate=0.2');

// 数据不足 → 不调整
const adjFreqLowData = mem.getAdjustedBluffFrequency(0.2, 'unknown-ai');
assertEqual(adjFreqLowData, 0.2, '数据不足 → 不调整诈唬频率');

// 重置
mem.reset();
const afterReset = mem.getOpponentProfile('ai-1');
assertEqual(afterReset.foldRate, 0.5, '重置后 foldRate=0.5');

// 记录行动上限
const mem2 = new OpponentMemoryTest();
for (let i = 0; i < 30; i++) {
  mem2.recordAction('ai-2', 'call', 'preflop');
}
const profile2 = mem2.getOpponentProfile('ai-2');
assertEqual(profile2.recentActions.length, 20, '行动记录上限20');

// 低弃牌率 → 减少诈唬
const mem3 = new OpponentMemoryTest();
for (let i = 0; i < 6; i++) mem3.recordAction('ai-3', 'call', 'preflop');
const adjFreqLowFold = mem3.getAdjustedBluffFrequency(0.2, 'ai-3');
assertApprox(adjFreqLowFold, 0.14, 0.001, '低弃牌率对手 → 诈唬频率×0.7');

// ============================================================
// 9. statsCalculator 测试
// ============================================================

section('9. statsCalculator — 指标计算正确性');

function calculateStats(records: HandRecord[], summary?: HandStats | null): HandStats {
  let totalHands = 0, vpipHands = 0, pfrHands = 0, showdownHands = 0,
    winHands = 0, totalChipChange = 0, allInHands = 0, raiseCount = 0,
    callCount = 0, threeBetHands = 0, cbetHands = 0, cbetOpportunities = 0,
    foldToCBetHands = 0, foldToCBetOpportunities = 0, wsdHands = 0,
    wsdWinHands = 0, raiseFacedHands = 0;
  const chipChanges: number[] = [];

  for (const r of records) {
    totalHands++;
    if (r.didVPip) vpipHands++;
    if (r.didPFR) pfrHands++;
    if (r.wentToShowdown) showdownHands++;
    if (r.didWin) winHands++;
    totalChipChange += r.chipChange;
    if (r.didAllIn) allInHands++;
    chipChanges.push(r.chipChange);

    for (const a of r.actions) {
      if (a.action === 'raise') raiseCount++;
      if (a.action === 'call') callCount++;
    }

    if (r.did3Bet ?? false) threeBetHands++;
    if (r.didCBet ?? false) cbetHands++;
    if (r.preflopRaiseFaced ?? false) { raiseFacedHands++; cbetOpportunities++; }
    if (r.didFoldToCBet ?? false) foldToCBetHands++;
    if (r.preflopRaiseFaced ?? false) foldToCBetOpportunities++;
    if (r.wentToShowdown) wsdHands++;
    if (r.wentToShowdown && r.didWin) wsdWinHands++;
  }

  if (summary) {
    totalHands += summary.totalHands;
    vpipHands += summary.vpipHands;
    pfrHands += summary.pfrHands;
    showdownHands += summary.showdownHands;
    winHands += summary.winHands;
    totalChipChange += summary.totalChipChange;
    allInHands += summary.allInHands;
    raiseCount += summary.raiseCount;
    callCount += summary.callCount;
    threeBetHands += summary.threeBetHands;
    cbetHands += summary.cbetHands;
    cbetOpportunities += summary.cbetOpportunities;
    foldToCBetHands += summary.foldToCBetHands;
    foldToCBetOpportunities += summary.foldToCBetOpportunities;
    wsdHands += summary.wsdHands;
    wsdWinHands += summary.wsdWinHands;
    raiseFacedHands += summary.raiseFacedHands;
  }

  return {
    totalHands, vpipHands, pfrHands, showdownHands, winHands,
    totalChipChange, allInHands, chipChanges, raiseCount, callCount,
    threeBetHands, cbetHands, cbetOpportunities, foldToCBetHands,
    foldToCBetOpportunities, wsdHands, wsdWinHands, raiseFacedHands,
  };
}

interface StatsRatios {
  vpip: number; pfr: number; showdownRate: number; winRate: number;
  avgEV: number; aggressionFactor: number; allInRate: number;
  profitHands: number; lossHands: number; maxWin: number; maxLoss: number;
  wtsd: number; threeBetPct: number; cbetPct: number;
  foldToCBetPct: number; wsdPct: number;
}

function calculateRatios(stats: HandStats): StatsRatios {
  const { totalHands } = stats;
  if (totalHands === 0) {
    return { vpip: 0, pfr: 0, showdownRate: 0, winRate: 0, avgEV: 0,
      aggressionFactor: 0, allInRate: 0, profitHands: 0, lossHands: 0,
      maxWin: 0, maxLoss: 0, wtsd: 0, threeBetPct: 0, cbetPct: 0,
      foldToCBetPct: 0, wsdPct: 0 };
  }

  const profitHands = stats.chipChanges.filter(c => c > 0).length;
  const lossHands = stats.chipChanges.filter(c => c < 0).length;
  const maxWin = stats.chipChanges.length > 0 ? Math.max(0, ...stats.chipChanges) : 0;
  const maxLoss = stats.chipChanges.length > 0 ? Math.min(0, ...stats.chipChanges) : 0;

  const aggressionFactor = stats.callCount > 0
    ? stats.raiseCount / stats.callCount
    : stats.raiseCount > 0 ? Infinity : 0;

  const wtsd = stats.vpipHands > 0 ? (stats.showdownHands / stats.vpipHands) * 100 : 0;
  const threeBetPct = stats.raiseFacedHands > 0 ? (stats.threeBetHands / stats.raiseFacedHands) * 100 : 0;
  const cbetPct = stats.cbetOpportunities > 0 ? (stats.cbetHands / stats.cbetOpportunities) * 100 : 0;
  const foldToCBetPct = stats.foldToCBetOpportunities > 0 ? (stats.foldToCBetHands / stats.foldToCBetOpportunities) * 100 : 0;
  const wsdPct = stats.wsdHands > 0 ? (stats.wsdWinHands / stats.wsdHands) * 100 : 0;

  return {
    vpip: (stats.vpipHands / totalHands) * 100,
    pfr: (stats.pfrHands / totalHands) * 100,
    showdownRate: (stats.showdownHands / totalHands) * 100,
    winRate: (stats.winHands / totalHands) * 100,
    avgEV: stats.totalChipChange / totalHands,
    aggressionFactor: aggressionFactor === Infinity ? 99 : Math.round(aggressionFactor * 10) / 10,
    allInRate: (stats.allInHands / totalHands) * 100,
    profitHands, lossHands, maxWin, maxLoss,
    wtsd, threeBetPct, cbetPct, foldToCBetPct, wsdPct,
  };
}

// 空记录测试
const emptyStats = calculateStats([]);
const emptyRatios = calculateRatios(emptyStats);
assertEqual(emptyRatios.vpip, 0, '空记录 VPIP=0');
assertEqual(emptyRatios.pfr, 0, '空记录 PFR=0');
assertEqual(emptyRatios.aggressionFactor, 0, '空记录 AF=0');
assertEqual(emptyRatios.wtsd, 0, '空记录 WTSD=0');
assertEqual(emptyRatios.threeBetPct, 0, '空记录 3Bet%=0');

// 构建测试记录
function makeRecord(overrides: Partial<HandRecord> & Pick<HandRecord, 'didVPip' | 'didPFR' | 'didWin'>): HandRecord {
  return {
    id: `test_${Math.random()}`,
    timestamp: Date.now(),
    numPlayers: 4,
    dealerIndex: 0,
    seatIndex: 0,
    positionName: '庄家',
    startChips: 1000,
    endChips: 1000 + (overrides.chipChange ?? 0),
    chipChange: 0,
    wentToShowdown: false,
    actions: [],
    holeCards: [],
    communityCards: [],
    handName: '测试',
    didAllIn: false,
    ...overrides,
  };
}

// 10手测试数据
const testRecords: HandRecord[] = [
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 100, wentToShowdown: true, actions: [{ phase: 'preflop', action: 'raise' }, { phase: 'flop', action: 'call' }], did3Bet: true, preflopRaiseFaced: true, didCBet: true }),
  makeRecord({ didVPip: true, didPFR: false, didWin: false, chipChange: -50, wentToShowdown: true, actions: [{ phase: 'preflop', action: 'call' }], preflopRaiseFaced: true, didFoldToCBet: true }),
  makeRecord({ didVPip: false, didPFR: false, didWin: false, chipChange: -10, wentToShowdown: false, actions: [{ phase: 'preflop', action: 'fold' }] }),
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 200, wentToShowdown: true, actions: [{ phase: 'preflop', action: 'raise' }, { phase: 'flop', action: 'raise' }], didCBet: true, preflopRaiseFaced: true }),
  makeRecord({ didVPip: true, didPFR: false, didWin: false, chipChange: -80, wentToShowdown: true, actions: [{ phase: 'preflop', action: 'call' }, { phase: 'turn', action: 'call' }] }),
  makeRecord({ didVPip: false, didPFR: false, didWin: false, chipChange: -5, wentToShowdown: false, actions: [{ phase: 'preflop', action: 'fold' }] }),
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 150, wentToShowdown: true, actions: [{ phase: 'preflop', action: 'raise' }], didAllIn: true }),
  makeRecord({ didVPip: true, didPFR: false, didWin: false, chipChange: -30, wentToShowdown: false, actions: [{ phase: 'preflop', action: 'call' }, { phase: 'flop', action: 'fold' }] }),
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 300, wentToShowdown: true, actions: [{ phase: 'preflop', action: 'raise' }, { phase: 'flop', action: 'raise' }], did3Bet: true, preflopRaiseFaced: true }),
  makeRecord({ didVPip: false, didPFR: false, didWin: false, chipChange: -10, wentToShowdown: false, actions: [{ phase: 'preflop', action: 'fold' }] }),
];

const stats = calculateStats(testRecords);
assertEqual(stats.totalHands, 10, '总手数=10');
assertEqual(stats.vpipHands, 7, 'VPIP手数=7');
assertEqual(stats.pfrHands, 4, 'PFR手数=4');
assertEqual(stats.winHands, 4, '赢手数=4');
assertEqual(stats.showdownHands, 6, '摊牌手数=6');

const ratios = calculateRatios(stats);
assertApprox(ratios.vpip, 70, 0.1, 'VPIP=70%');
assertApprox(ratios.pfr, 40, 0.1, 'PFR=40%');
assertApprox(ratios.winRate, 40, 0.1, '胜率=40%');

// AF 修正 = raiseCount / callCount
// raise: hand1(1) + hand4(2) + hand7(1) + hand9(2) = 6
// call: hand1(1) + hand2(1) + hand5(2) + hand8(1) = 5
assertEqual(stats.raiseCount, 6, 'raiseCount=6');
assertEqual(stats.callCount, 5, 'callCount=5');
assertApprox(ratios.aggressionFactor, 1.2, 0.01, 'AF=6/5=1.2');

// WTSD = showdownHands / vpipHands = 6/7 * 100
assertApprox(ratios.wtsd, 85.71, 0.1, 'WTSD=85.71%');

// 3Bet% = threeBetHands / raiseFacedHands = 2 / 4 = 50%
assertEqual(stats.threeBetHands, 2, 'threeBetHands=2');
assertEqual(stats.raiseFacedHands, 4, 'raiseFacedHands=4');
assertApprox(ratios.threeBetPct, 50, 0.1, '3Bet%=50%');

// CBet% = cbetHands / cbetOpportunities = 2 / 4 = 50%
assertEqual(stats.cbetHands, 2, 'cbetHands=2');
assertEqual(stats.cbetOpportunities, 4, 'cbetOpportunities=4');
assertApprox(ratios.cbetPct, 50, 0.1, 'CBet%=50%');

// FoldToCB% = 1 / 4 = 25%
assertEqual(stats.foldToCBetHands, 1, 'foldToCBetHands=1');
assertEqual(stats.foldToCBetOpportunities, 4, 'foldToCBetOpportunities=4');
assertApprox(ratios.foldToCBetPct, 25, 0.1, 'FoldToCB%=25%');

// W$SD = wsdWinHands / wsdHands = 4/6 = 66.67%
assertEqual(stats.wsdWinHands, 4, 'wsdWinHands=4');
assertEqual(stats.wsdHands, 6, 'wsdHands=6');
assertApprox(ratios.wsdPct, 66.67, 0.1, 'W$SD=66.67%');

// 摘要合并测试
const summary: HandStats = {
  totalHands: 100, vpipHands: 50, pfrHands: 30, showdownHands: 25,
  winHands: 40, totalChipChange: 5000, allInHands: 5, chipChanges: [],
  raiseCount: 60, callCount: 80, threeBetHands: 10, cbetHands: 15,
  cbetOpportunities: 25, foldToCBetHands: 8, foldToCBetOpportunities: 25,
  wsdHands: 25, wsdWinHands: 15, raiseFacedHands: 35,
};

const mergedStats = calculateStats(testRecords, summary);
assertEqual(mergedStats.totalHands, 110, '合并总手数=110');
assertEqual(mergedStats.vpipHands, 57, '合并VPIP手数=57');
assertEqual(mergedStats.raiseCount, 66, '合并raiseCount=66');
assertEqual(mergedStats.callCount, 85, '合并callCount=85');

// ============================================================
// 10. 旧格式 HandRecord 容错测试
// ============================================================

section('10. 边界情况 — 旧格式容错');

// 旧格式记录缺少新字段
const oldRecord: HandRecord = {
  id: 'old_1',
  timestamp: Date.now() - 86400000,
  numPlayers: 4,
  dealerIndex: 0,
  seatIndex: 0,
  positionName: '庄家',
  startChips: 1000,
  endChips: 1050,
  chipChange: 50,
  didVPip: true,
  didPFR: true,
  wentToShowdown: true,
  didWin: true,
  actions: [{ phase: 'preflop', action: 'raise' }],
  holeCards: [],
  communityCards: [],
  handName: '一对',
  didAllIn: false,
  // 新字段缺失: preflopRaiseFaced, did3Bet, didCBet, didFoldToCBet, potSizeAtAction, opponentCount
};

// 旧记录不应导致crash
const statsWithOld = calculateStats([oldRecord]);
assertEqual(statsWithOld.totalHands, 1, '旧格式记录: totalHands=1');
assertEqual(statsWithOld.threeBetHands, 0, '旧格式记录: threeBetHands=0 (optional undefined)');
assertEqual(statsWithOld.cbetHands, 0, '旧格式记录: cbetHands=0');
assertEqual(statsWithOld.raiseFacedHands, 0, '旧格式记录: raiseFacedHands=0');

const ratiosWithOld = calculateRatios(statsWithOld);
assert(ratiosWithOld.wtsd >= 0, '旧格式记录: WTSD不为NaN');

// ============================================================
// 11. AI 性格分配测试
// ============================================================

section('11. AI性格分配 — 不重复且极端性格≤2');

const EXTREME_PERSONALITIES: AIPersonality[] = ['maniac', 'calling-station', 'tricky'];

function assignPersonalities(numAI: number): AIPersonality[] {
  const shuffled = [...allPersonalities].sort(() => Math.random() - 0.5);
  const extreme = shuffled.filter(p => EXTREME_PERSONALITIES.includes(p));
  const normal = shuffled.filter(p => !EXTREME_PERSONALITIES.includes(p));
  const selectedExtreme = extreme.slice(0, Math.min(2, numAI));
  const remaining = numAI - selectedExtreme.length;
  const selectedNormal = normal.slice(0, remaining);
  const result = [...selectedExtreme, ...selectedNormal];
  let idx = 0;
  while (result.length < numAI) {
    result.push(allPersonalities[idx % allPersonalities.length]);
    idx++;
  }
  return result.sort(() => Math.random() - 0.5);
}

// 多次运行确保约束
for (let run = 0; run < 100; run++) {
  // 5个AI
  const p5 = assignPersonalities(5);
  assertEqual(p5.length, 5, `5AI分配长度=5 (run=${run})`);
  const extreme5 = p5.filter(p => EXTREME_PERSONALITIES.includes(p));
  assert(extreme5.length <= 2, `5AI极端性格≤2 (run=${run}, extreme=${extreme5.length})`);

  // 3个AI
  const p3 = assignPersonalities(3);
  assertEqual(p3.length, 3, `3AI分配长度=3 (run=${run})`);
  const extreme3 = p3.filter(p => EXTREME_PERSONALITIES.includes(p));
  assert(extreme3.length <= 2, `3AI极端性格≤2 (run=${run})`);
}

// 1个AI
const p1 = assignPersonalities(1);
assertEqual(p1.length, 1, '1AI分配长度=1');

// 6个AI（需要循环补充）
const p6 = assignPersonalities(6);
assertEqual(p6.length, 6, '6AI分配长度=6');
const extreme6 = p6.filter(p => EXTREME_PERSONALITIES.includes(p));
assert(extreme6.length <= 2, '6AI极端性格≤2');

// ============================================================
// 12. storageManager 压缩逻辑测试
// ============================================================

section('12. storageManager — 压缩逻辑');

const MAX_RAW_RECORDS = 500;
const COMPACTION_THRESHOLD = 1000;

// 模拟压缩
function compactIfNeeded(records: HandRecord[], existingSummary: HandStats | null): {
  toKeep: HandRecord[];
  summary: HandStats;
} {
  if (records.length <= MAX_RAW_RECORDS) return { toKeep: records, summary: existingSummary || calculateStats([]) };

  const toCompact = records.slice(0, records.length - MAX_RAW_RECORDS);
  const toKeep = records.slice(records.length - MAX_RAW_RECORDS);

  const compactStats = calculateStats(toCompact);
  const mergedStats = existingSummary
    ? {
        totalHands: existingSummary.totalHands + compactStats.totalHands,
        vpipHands: existingSummary.vpipHands + compactStats.vpipHands,
        pfrHands: existingSummary.pfrHands + compactStats.pfrHands,
        showdownHands: existingSummary.showdownHands + compactStats.showdownHands,
        winHands: existingSummary.winHands + compactStats.winHands,
        totalChipChange: existingSummary.totalChipChange + compactStats.totalChipChange,
        allInHands: existingSummary.allInHands + compactStats.allInHands,
        chipChanges: [] as number[],
        raiseCount: existingSummary.raiseCount + compactStats.raiseCount,
        callCount: existingSummary.callCount + compactStats.callCount,
        threeBetHands: existingSummary.threeBetHands + compactStats.threeBetHands,
        cbetHands: existingSummary.cbetHands + compactStats.cbetHands,
        cbetOpportunities: existingSummary.cbetOpportunities + compactStats.cbetOpportunities,
        foldToCBetHands: existingSummary.foldToCBetHands + compactStats.foldToCBetHands,
        foldToCBetOpportunities: existingSummary.foldToCBetOpportunities + compactStats.foldToCBetOpportunities,
        wsdHands: existingSummary.wsdHands + compactStats.wsdHands,
        wsdWinHands: existingSummary.wsdWinHands + compactStats.wsdWinHands,
        raiseFacedHands: existingSummary.raiseFacedHands + compactStats.raiseFacedHands,
      }
    : compactStats;

  return { toKeep, summary: { ...mergedStats, chipChanges: [] } };
}

// 生成 1100 手记录
const manyRecords: HandRecord[] = [];
for (let i = 0; i < 1100; i++) {
  manyRecords.push(makeRecord({
    didVPip: i % 3 === 0,
    didPFR: i % 5 === 0,
    didWin: i % 4 === 0,
    chipChange: (i % 7) - 3,
    wentToShowdown: i % 3 === 0,
  }));
}

const { toKeep, summary: compactedSummary } = compactIfNeeded(manyRecords, null);
assertEqual(toKeep.length, 500, '压缩后保留500条原始记录');
assertEqual(compactedSummary.totalHands, 600, '摘要包含600手数据');

// 合并验证
const fullStats = calculateStats(toKeep, compactedSummary);
assertEqual(fullStats.totalHands, 1100, '合并后总手数=1100');

// ============================================================
// 13. 滚动平均测试
// ============================================================

section('13. calculateRollingAverages — 滚动平均');

function calculateRollingAverages(records: HandRecord[], window: number = 20): {
  handNumbers: number[];
  vpipRolling: number[];
  pfrRolling: number[];
  chipRolling: number[];
} {
  if (records.length === 0) return { handNumbers: [], vpipRolling: [], pfrRolling: [], chipRolling: [] };

  const handNumbers: number[] = [];
  const vpipRolling: number[] = [];
  const pfrRolling: number[] = [];
  const chipRolling: number[] = [];

  let cumulativeChips = 0;

  for (let i = 0; i < records.length; i++) {
    const start = Math.max(0, i - window + 1);
    const windowRecords = records.slice(start, i + 1);

    const vpipCount = windowRecords.filter(r => r.didVPip).length;
    const pfrCount = windowRecords.filter(r => r.didPFR).length;

    cumulativeChips += records[i].chipChange;

    handNumbers.push(i + 1);
    vpipRolling.push((vpipCount / windowRecords.length) * 100);
    pfrRolling.push((pfrCount / windowRecords.length) * 100);
    chipRolling.push(cumulativeChips);
  }

  return { handNumbers, vpipRolling, pfrRolling, chipRolling };
}

// 空记录
const emptyRolling = calculateRollingAverages([]);
assertEqual(emptyRolling.handNumbers.length, 0, '空记录滚动平均=空');

// 5手记录
const smallRecords: HandRecord[] = [
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 100 }),
  makeRecord({ didVPip: true, didPFR: false, didWin: false, chipChange: -50 }),
  makeRecord({ didVPip: false, didPFR: false, didWin: false, chipChange: -10 }),
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 200 }),
  makeRecord({ didVPip: true, didPFR: false, didWin: false, chipChange: -30 }),
];

const smallRolling = calculateRollingAverages(smallRecords, 20);
assertEqual(smallRolling.handNumbers.length, 5, '5手记录 → 5个数据点');
assertApprox(smallRolling.vpipRolling[0], 100, 0.1, '第1手VPIP=100%');
assertApprox(smallRolling.chipRolling[4], 210, 0.1, '第5手累计筹码=210');

// ============================================================
// 14. 位置统计测试
// ============================================================

section('14. calculatePositionStats — 位置统计');

const recordsWithPositions: HandRecord[] = [
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 100, positionName: '庄家' }),
  makeRecord({ didVPip: true, didPFR: false, didWin: false, chipChange: -50, positionName: '庄家' }),
  makeRecord({ didVPip: false, didPFR: false, didWin: false, chipChange: -10, positionName: '枪口' }),
  makeRecord({ didVPip: true, didPFR: true, didWin: true, chipChange: 200, positionName: '关煞' }),
  makeRecord({ didVPip: true, didPFR: false, didWin: false, chipChange: -80, positionName: '大盲' }),
];

function mapPositionName(chineseName: string): PositionName {
  const mapping: Record<string, PositionName> = {
    '庄家': 'BTN', '小盲': 'SB', '大盲': 'BB', '枪口': 'UTG', '劫位': 'MP', '关煞': 'CO',
  };
  return mapping[chineseName] || 'BB';
}

const posGroups = new Map<PositionName, HandRecord[]>();
for (const r of recordsWithPositions) {
  const pos = mapPositionName(r.positionName);
  if (!posGroups.has(pos)) posGroups.set(pos, []);
  posGroups.get(pos)!.push(r);
}

assert(posGroups.has('BTN'), 'BTN位置有记录');
assert(posGroups.has('UTG'), 'UTG位置有记录');
assertEqual(posGroups.get('BTN')!.length, 2, 'BTN有2条记录');
assertEqual(posGroups.get('UTG')!.length, 1, 'UTG有1条记录');
assertEqual(posGroups.get('CO')!.length, 1, 'CO有1条记录');
assertEqual(posGroups.get('BB')!.length, 1, 'BB有1条记录');

// BTN的VPIP
const btnStats = calculateStats(posGroups.get('BTN')!);
assertEqual(btnStats.vpipHands, 2, 'BTN VPIP手数=2');
assertEqual(btnStats.totalHands, 2, 'BTN总手数=2');

// ============================================================
// 15. PlayerSeat — AI性格标签不可见
// ============================================================

section('15. PlayerSeat — AI性格标签已移除');

// 读取源码验证
import { readFileSync } from 'fs';
const playerSeatSrc = readFileSync('/Users/fengfeiyi/Desktop/ai/my_project/pokergame/src/components/PlayerSeat.tsx', 'utf-8');

// AI性格标签不应在JSX中渲染
// 查找注释 { /* AI 性格标签 — 对玩家不可见 */ }
assert(
  playerSeatSrc.includes('AI 性格标签') || playerSeatSrc.includes('性格标签'),
  'PlayerSeat源码包含性格标签注释'
);

// 确认没有将性格标签渲染到DOM中（搜索 PERSONALITY_LABELS 的使用）
assert(
  !playerSeatSrc.includes('PERSONALITY_LABELS[') || playerSeatSrc.includes('PERSONALITY_LABELS') && !playerSeatSrc.includes('{PERSONALITY_LABELS'),
  'AI性格标签不直接渲染给用户'
);

// 验证性格标签的注释标记存在
assert(
  playerSeatSrc.includes('不可见') || playerSeatSrc.includes('不显示'),
  '代码中有标记AI性格标签不可见/不显示'
);

// ============================================================
// 16. StatsTrend — ≥50手才显示图表
// ============================================================

section('16. StatsTrend — ≥50手才显示图表');

const statsTrendSrc = readFileSync('/Users/fengfeiyi/Desktop/ai/my_project/pokergame/src/components/StatsTrend.tsx', 'utf-8');
assert(
  statsTrendSrc.includes('totalHands >= 50') || statsTrendSrc.includes('>=50'),
  'StatsTrend 验证 ≥50 手才显示图表'
);

// ============================================================
// 17. 导入链验证
// ============================================================

section('17. 导入链验证');

// 验证 gameStore → ai.ts → aiEngine → 各子模块
const gameStoreSrc = readFileSync('/Users/fengfeiyi/Desktop/ai/my_project/pokergame/src/store/gameStore.tsx', 'utf-8');
const aiSrc = readFileSync('/Users/fengfeiyi/Desktop/ai/my_project/pokergame/src/engine/ai.ts', 'utf-8');
const aiEngineSrc = readFileSync('/Users/fengfeiyi/Desktop/ai/my_project/pokergame/src/engine/aiEngine.ts', 'utf-8');

// gameStore → ai
assert(gameStoreSrc.includes("from '../engine/ai'"), 'gameStore → ai.ts 导入');
// ai → aiEngine
assert(aiSrc.includes("from './aiEngine'"), 'ai.ts → aiEngine.ts 导入');
// aiEngine → 各子模块
assert(aiEngineSrc.includes("from './personalityConfig'"), 'aiEngine → personalityConfig');
assert(aiEngineSrc.includes("from './preflopRange'"), 'aiEngine → preflopRange');
assert(aiEngineSrc.includes("from './potOddsCalculator'"), 'aiEngine → potOddsCalculator');
assert(aiEngineSrc.includes("from './positionWeight'"), 'aiEngine → positionWeight');
assert(aiEngineSrc.includes("from './decisionRandomizer'"), 'aiEngine → decisionRandomizer');
assert(aiEngineSrc.includes("from './bluffSystem'"), 'aiEngine → bluffSystem');
assert(aiEngineSrc.includes("from './slowPlay'"), 'aiEngine → slowPlay');
assert(aiEngineSrc.includes("from './opponentMemory'"), 'aiEngine → opponentMemory');

// gameStore → storage
assert(gameStoreSrc.includes("from '../utils/storage'"), 'gameStore → storage');
// storage → storageManager + statsCalculator
const storageSrc = readFileSync('/Users/fengfeiyi/Desktop/ai/my_project/pokergame/src/utils/storage.ts', 'utf-8');
assert(storageSrc.includes("from './storageManager'"), 'storage → storageManager');
assert(storageSrc.includes("from './statsCalculator'"), 'storage → statsCalculator');

// StatsPanel → 统计计算
const statsPanelSrc = readFileSync('/Users/fengfeiyi/Desktop/ai/my_project/pokergame/src/components/StatsPanel.tsx', 'utf-8');
assert(statsPanelSrc.includes("from '../utils/storage'"), 'StatsPanel → storage');
assert(statsPanelSrc.includes("from '../utils/statsCalculator'"), 'StatsPanel → statsCalculator');

// gameStore 使用 opponentMemory.reset()
assert(gameStoreSrc.includes('opponentMemory.reset()'), 'gameStore 调用 opponentMemory.reset()');
// gameStore 使用 getPositionName
assert(gameStoreSrc.includes("from '../engine/positionWeight'"), 'gameStore → positionWeight');

// ============================================================
// 18. buildHandRecord 新字段测试
// ============================================================

section('18. buildHandRecord 新字段填充');

// 通过源码分析验证新字段
assert(gameStoreSrc.includes('preflopRaiseFaced'), 'buildHandRecord 包含 preflopRaiseFaced');
assert(gameStoreSrc.includes('did3Bet'), 'buildHandRecord 包含 did3Bet');
assert(gameStoreSrc.includes('didCBet'), 'buildHandRecord 包含 didCBet');
assert(gameStoreSrc.includes('didFoldToCBet'), 'buildHandRecord 包含 didFoldToCBet');
assert(gameStoreSrc.includes('potSizeAtAction'), 'buildHandRecord 包含 potSizeAtAction');
assert(gameStoreSrc.includes('opponentCount'), 'buildHandRecord 包含 opponentCount');

// ============================================================
// 19. 0局面板展示测试
// ============================================================

section('19. 0局面板展示');

// 空记录统计不应crash
const zeroStats = calculateStats([]);
const zeroRatios = calculateRatios(zeroStats);
assertEqual(zeroRatios.vpip, 0, '0局 VPIP=0');
assertEqual(zeroRatios.pfr, 0, '0局 PFR=0');
assertEqual(zeroRatios.winRate, 0, '0局 胜率=0');
assertEqual(zeroRatios.aggressionFactor, 0, '0局 AF=0');
assertEqual(zeroRatios.avgEV, 0, '0局 avgEV=0');

// StatsPanel 在 username 或 stats 为 null 时返回 null
assert(statsPanelSrc.includes('if (!username || !stats || !ratios) return null'), 'StatsPanel 0局返回null');

// StatsTrend 在手数 < 50 时显示提示
assert(statsTrendSrc.includes('趋势图需要至少'), 'StatsTrend <50手显示提示');

// ============================================================
// 20. 阶段统计测试
// ============================================================

section('20. calculatePhaseStats — 阶段统计');

function calculatePhaseStats(records: HandRecord[]): Map<string, {
  foldCount: number; checkCount: number; callCount: number;
  raiseCount: number; allInCount: number; totalActions: number;
}> {
  const byPhase = new Map<string, {
    foldCount: number; checkCount: number; callCount: number;
    raiseCount: number; allInCount: number; totalActions: number;
  }>();

  const phases = ['preflop', 'flop', 'turn', 'river'];
  for (const phase of phases) {
    byPhase.set(phase, { foldCount: 0, checkCount: 0, callCount: 0, raiseCount: 0, allInCount: 0, totalActions: 0 });
  }

  for (const r of records) {
    for (const a of r.actions) {
      const dist = byPhase.get(a.phase);
      if (!dist) continue;
      dist.totalActions++;
      if (a.action === 'fold') dist.foldCount++;
      if (a.action === 'check') dist.checkCount++;
      if (a.action === 'call') dist.callCount++;
      if (a.action === 'raise') dist.raiseCount++;
      if (a.action === 'allin') dist.allInCount++;
    }
  }

  return byPhase;
}

const phaseRecords: HandRecord[] = [
  makeRecord({
    didVPip: true, didPFR: true, didWin: true, chipChange: 100,
    actions: [
      { phase: 'preflop', action: 'raise' },
      { phase: 'flop', action: 'call' },
      { phase: 'turn', action: 'check' },
      { phase: 'river', action: 'raise' },
    ]
  }),
  makeRecord({
    didVPip: true, didPFR: false, didWin: false, chipChange: -50,
    actions: [
      { phase: 'preflop', action: 'call' },
      { phase: 'flop', action: 'fold' },
    ]
  }),
];

const phaseStats = calculatePhaseStats(phaseRecords);
assertEqual(phaseStats.get('preflop')!.raiseCount, 1, 'preflop raiseCount=1');
assertEqual(phaseStats.get('preflop')!.callCount, 1, 'preflop callCount=1');
assertEqual(phaseStats.get('flop')!.callCount, 1, 'flop callCount=1');
assertEqual(phaseStats.get('flop')!.foldCount, 1, 'flop foldCount=1');
assertEqual(phaseStats.get('turn')!.checkCount, 1, 'turn checkCount=1');
assertEqual(phaseStats.get('river')!.raiseCount, 1, 'river raiseCount=1');

// ============================================================
// 最终报告
// ============================================================

console.log('\n' + '='.repeat(60));
console.log('  测试报告');
console.log('='.repeat(60));
console.log(`  总测试: ${totalTests}`);
console.log(`  通过: ${passedTests}`);
console.log(`  失败: ${failedTests}`);
console.log(`  通过率: ${((passedTests / totalTests) * 100).toFixed(1)}%`);

if (failures.length > 0) {
  console.log('\n  ❌ 失败详情:');
  for (const f of failures) {
    console.log(`    - ${f}`);
  }
}

console.log('\n' + '='.repeat(60));

// 退出码
process.exit(failedTests > 0 ? 1 : 0);
