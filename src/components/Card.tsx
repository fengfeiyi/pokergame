import React from 'react';
import { Card as CardType, Suit } from '../types/poker';
import { getSuitSymbol, getRankDisplay, isRedSuit } from '../engine/deck';

interface CardProps {
  card: CardType;
  faceDown?: boolean;
  highlighted?: boolean;
  small?: boolean;
}

export default function Card({ card, faceDown = false, highlighted = false, small = false }: CardProps) {
  if (faceDown) {
    return (
      <div className={`${small ? 'w-[47px] h-[65px]' : 'w-[56px] h-[80px]'} rounded-lg bg-gradient-to-br from-blue-800 to-blue-900 border-2 border-blue-700 shadow-md flex items-center justify-center`}>
        <div className={`${small ? 'w-[26px] h-[40px]' : 'w-[36px] h-[56px]'} rounded border border-blue-600/50 flex items-center justify-center`}>
          <span className={`${small ? 'text-xs' : 'text-base'} text-blue-400/60`}>♠</span>
        </div>
      </div>
    );
  }

  const isRed = isRedSuit(card.suit);
  const symbol = getSuitSymbol(card.suit);
  const rankStr = getRankDisplay(card.rank);

  return (
    <div
      className={`
        ${small ? 'w-[47px] h-[65px]' : 'w-[56px] h-[80px]'} rounded-lg bg-white border-2 shadow-md
        flex flex-col items-center justify-center
        ${highlighted ? 'border-yellow-400 shadow-yellow-400/50 shadow-lg win-glow' : 'border-gray-300'}
        transition-all duration-300
      `}
    >
      <span className={`${small ? 'text-[20px]' : 'text-base'} font-bold leading-none ${isRed ? 'text-red-600' : 'text-gray-900'}`}>
        {rankStr}
      </span>
      <span className={`${small ? 'text-[18px]' : 'text-lg'} leading-none ${isRed ? 'text-red-600' : 'text-gray-900'}`}>
        {symbol}
      </span>
    </div>
  );
}
