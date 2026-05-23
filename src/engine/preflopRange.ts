/**
 * 翻前手牌范围表（6 人桌 Sklansky 简化版）
 *
 * 按位置分组：UTG / MP / CO / BTN / SB / BB
 * 每个位置定义可开牌（open-raise）的手牌组合。
 * 手牌用标准表示法：AKs=同花，AKo=杂色，JJ+=对子
 */
import { Card, PositionName, HandCategory } from '../types/poker';

/** 手牌键：排序后的高-低 + s/o 后缀，或对子表示 */
type HandKey = string;

/**
 * 6 人桌各位置的开牌范围（Sklansky 简化版）
 * 越后面的位置范围越宽
 */
const RANGES_BY_POSITION: Record<PositionName, HandKey[]> = {
  UTG: [
    'AA', 'KK', 'QQ', 'JJ', 'TT',
    'AKs', 'AQs', 'AJs',
    'AKo', 'AQo',
    'KQs',
  ],
  MP: [
    'AA', 'KK', 'QQ', 'JJ', 'TT', '99',
    'AKs', 'AQs', 'AJs', 'ATs',
    'AKo', 'AQo', 'AJo',
    'KQs', 'KJs',
    'QJs',
  ],
  CO: [
    'AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88',
    'AKs', 'AQs', 'AJs', 'ATs', 'A9s', 'A5s',
    'AKo', 'AQo', 'AJo', 'ATo',
    'KQs', 'KJs', 'KTs',
    'QJs', 'QTs',
    'JTs',
    'T9s',
  ],
  BTN: [
    'AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77',
    'AKs', 'AQs', 'AJs', 'ATs', 'A9s', 'A8s', 'A5s', 'A4s', 'A3s', 'A2s',
    'AKo', 'AQo', 'AJo', 'ATo', 'A9o',
    'KQs', 'KJs', 'KTs', 'K9s',
    'QJs', 'QTs', 'Q9s',
    'JTs', 'J9s',
    'T9s', 'T8s',
    '98s',
    '87s',
  ],
  SB: [
    'AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77', '66',
    'AKs', 'AQs', 'AJs', 'ATs', 'A9s', 'A8s', 'A5s', 'A4s', 'A3s', 'A2s',
    'AKo', 'AQo', 'AJo', 'ATo',
    'KQs', 'KJs', 'KTs',
    'QJs', 'QTs',
    'JTs',
    'T9s',
    '98s',
    '87s',
    '76s',
  ],
  BB: [
    // BB 通常是防守位，不主动开牌但跟注范围很宽
    'AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77', '66', '55',
    'AKs', 'AQs', 'AJs', 'ATs', 'A9s', 'A8s', 'A7s', 'A5s', 'A4s', 'A3s', 'A2s',
    'AKo', 'AQo', 'AJo', 'ATo', 'A9o', 'A8o',
    'KQs', 'KJs', 'KTs', 'K9s',
    'QJs', 'QTs', 'Q9s',
    'JTs', 'J9s',
    'T9s', 'T8s',
    '98s', '97s',
    '87s', '86s',
    '76s',
    '65s',
  ],
};

/** 面值到字符的映射 */
const RANK_CHAR: Record<number, string> = {
  14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: 'T',
  9: '9', 8: '8', 7: '7', 6: '6', 5: '5',
  4: '4', 3: '3', 2: '2',
};

/**
 * 将两张手牌转换为标准表示法键
 * 返回格式：高牌字符 + 低牌字符 + s/o，或对子无后缀
 */
function handToKey(c1: Card, c2: Card): HandKey {
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const highChar = RANK_CHAR[high] || String(high);
  const lowChar = RANK_CHAR[low] || String(low);

  if (high === low) {
    // 对子
    return `${highChar}${lowChar}`;
  }

  const suited = c1.suit === c2.suit;
  return `${highChar}${lowChar}${suited ? 's' : 'o'}`;
}

/**
 * 判断手牌是否在指定位置的开牌范围内
 */
export function isInRange(hand: Card[], position: PositionName): boolean {
  if (hand.length < 2) return false;
  const key = handToKey(hand[0], hand[1]);
  const range = RANGES_BY_POSITION[position] || [];
  return range.includes(key);
}

/**
 * 获取手牌的分类
 */
export function getHandCategory(hand: Card[]): HandCategory {
  if (hand.length < 2) return 'trash';

  const c1 = hand[0];
  const c2 = hand[1];
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const suited = c1.suit === c2.suit;
  const paired = c1.rank === c2.rank;

  // 对子分类
  if (paired) {
    if (high >= 12) return 'premium-pair';   // QQ+
    if (high >= 10) return 'strong-pair';    // JJ-TT
    if (high >= 7) return 'medium-pair';     // 99-77
    return 'small-pair';                     // 66-22
  }

  // AK / AQ
  if (high === 14 && low >= 12) return 'strong-aces';
  // AJ / AT
  if (high === 14 && low >= 10) return 'medium-aces';

  // 同花连牌
  if (suited && (high - low) === 1 && high >= 7) return 'suited-connectors';

  // 同花 A
  if (high === 14 && suited && low <= 5) return 'suited-aces';

  // 杂色花牌
  if (high >= 11 && low >= 11 && !suited) return 'offsuit-broadway';

  return 'trash';
}

/**
 * 获取指定位置的开牌范围（供外部调试/展示用）
 */
export function getPositionRange(position: PositionName): HandKey[] {
  return [...(RANGES_BY_POSITION[position] || [])];
}
