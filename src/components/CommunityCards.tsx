import React from 'react';
import { Card as CardType } from '../types/poker';
import CardComponent from './Card';

interface CommunityCardsProps {
  cards: CardType[];
}

export default function CommunityCards({ cards }: CommunityCardsProps) {
  return (
    <div className="flex gap-2 items-center justify-center">
      {cards.length === 0 ? (
        <div className="text-green-800/50 text-sm">等待发牌</div>
      ) : (
        cards.map((card, i) => (
          <div key={i} className="deal-card" style={{ animationDelay: `${i * 0.1}s` }}>
            <CardComponent card={card} />
          </div>
        ))
      )}
      {/* 补齐空位 */}
      {Array.from({ length: Math.max(0, 5 - cards.length) }).map((_, i) => (
        <div key={`empty-${i}`} className="w-[56px] h-[80px] rounded-lg border-2 border-dashed border-green-700/30" />
      ))}
    </div>
  );
}
