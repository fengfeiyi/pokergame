import { Card, Suit, Rank } from '../types/poker';

/** 所有花色 */
const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

/** 创建一副标准52张牌 */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ suit, rank: rank as Rank });
    }
  }
  return deck;
}

/** Fisher-Yates 洗牌算法 */
export function shuffleDeck(deck: Card[]): Card[] {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/** 从牌堆顶部发一张牌 */
export function dealCard(deck: Card[]): { card: Card; remainingDeck: Card[] } {
  const card = deck[0];
  const remainingDeck = deck.slice(1);
  return { card, remainingDeck };
}

/** 发多张牌 */
export function dealCards(deck: Card[], count: number): { cards: Card[]; remainingDeck: Card[] } {
  const cards = deck.slice(0, count);
  const remainingDeck = deck.slice(count);
  return { cards, remainingDeck };
}

/** 获取花色的 Unicode 符号 */
export function getSuitSymbol(suit: Suit): string {
  const symbols: Record<Suit, string> = {
    spades: '♠',
    hearts: '♥',
    diamonds: '♦',
    clubs: '♣',
  };
  return symbols[suit];
}

/** 获取花色是否为红色 */
export function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

/** 获取牌面值的显示文字 */
export function getRankDisplay(rank: Rank): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return rank.toString();
}

/** 获取牌的显示文字 (如 "A♠") */
export function getCardDisplay(card: Card): string {
  return `${getRankDisplay(card.rank)}${getSuitSymbol(card.suit)}`;
}
