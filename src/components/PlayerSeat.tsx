import React from 'react';
import { Player, GamePhase } from '../types/poker';
import CardComponent from './Card';

interface PlayerSeatProps {
  player: Player;
  isCurrentTurn: boolean;
  isHuman: boolean;
  isWinner: boolean;
  phase: GamePhase;
  showCards: boolean;
  position: { x: string; y: string };
  positionLabel?: string;
}

const PERSONALITY_LABELS: Record<string, string> = {
  'tight-aggressive': '紧凶',
  'loose-aggressive': '松凶',
  'tight-passive': '紧弱',
  'tricky': '诡诈',
  'calling-station': '跟注站',
  'maniac': '疯子',
};

const PERSONALITY_COLORS: Record<string, string> = {
  'tight-aggressive': 'text-red-400',
  'loose-aggressive': 'text-orange-400',
  'tight-passive': 'text-blue-400',
  'tricky': 'text-purple-400',
  'calling-station': 'text-cyan-400',
  'maniac': 'text-pink-400',
};

/** 中文位置标签对应的颜色样式 */
const POSITION_STYLES: Record<string, string> = {
  '庄家': 'bg-yellow-500/90 text-black',
  '庄/小盲': 'bg-yellow-500/90 text-black',
  '小盲': 'bg-blue-500/90 text-white',
  '大盲': 'bg-red-500/90 text-white',
  '枪口': 'bg-purple-500/90 text-white',
  '劫位': 'bg-orange-500/90 text-white',
  '关煞': 'bg-teal-500/90 text-white',
};

export default function PlayerSeat({
  player,
  isCurrentTurn,
  isHuman,
  isWinner,
  phase,
  showCards,
  position,
  positionLabel,
}: PlayerSeatProps) {
  const isFolded = player.status === 'folded';
  const isAllIn = player.status === 'allin';

  return (
    <div
      className="absolute flex items-center gap-2"
      style={{ left: position.x, top: position.y, transform: 'translate(-50%, -50%)' }}
    >
      {/* 左侧位置标签（牌桌外侧） */}
      {positionLabel && (
        <span className={`text-[10px] font-bold px-2 py-1 rounded-lg whitespace-nowrap shadow-md ${POSITION_STYLES[positionLabel] || 'bg-gray-600/80 text-gray-200'}`}>
          {positionLabel}
        </span>
      )}

      {/* 玩家主体（手牌 + 信息卡，垂直排列） */}
      <div className="flex flex-col items-center">
        {/* 手牌 */}
        <div className="flex gap-1 mb-1">
          {player.hand.length > 0 && !isFolded ? (
            <>
              <CardComponent
                card={player.hand[0]}
                faceDown={!showCards && !isHuman}
                small
                highlighted={isWinner}
              />
              <CardComponent
                card={player.hand[1]}
                faceDown={!showCards && !isHuman}
                small
                highlighted={isWinner}
              />
            </>
          ) : isFolded ? null : (
            <>
              <div className="w-[47px] h-[65px] rounded-lg bg-gradient-to-br from-blue-800 to-blue-900 border-2 border-blue-700 shadow-md flex items-center justify-center">
                <div className="w-[26px] h-[40px] rounded border border-blue-600/50 flex items-center justify-center">
                  <span className="text-xs text-blue-400/60">♠</span>
                </div>
              </div>
              <div className="w-[47px] h-[65px] rounded-lg bg-gradient-to-br from-blue-800 to-blue-900 border-2 border-blue-700 shadow-md flex items-center justify-center">
                <div className="w-[26px] h-[40px] rounded border border-blue-600/50 flex items-center justify-center">
                  <span className="text-xs text-blue-400/60">♠</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* 玩家信息卡 */}
        <div
          className={`
            rounded-xl px-3 py-2 min-w-[100px] text-center transition-all duration-300
            ${isFolded ? 'bg-gray-800/50 opacity-50' : ''}
            ${isCurrentTurn && !isFolded ? 'bg-gray-800/90 ring-2 ring-green-400 shadow-lg shadow-green-500/20' : 'bg-gray-800/70'}
            ${isWinner ? 'ring-2 ring-yellow-400 win-glow' : ''}
            ${isAllIn && !isFolded ? 'ring-2 ring-red-400' : ''}
          `}
        >
          {/* 用户名 */}
          <div className={`text-sm font-bold truncate ${isFolded ? 'text-gray-500 line-through' : 'text-white'}`}>
            {player.name}
          </div>

          {/* AI 性格标签 — 对玩家不可见 */}

          {/* 筹码 */}
          <div className={`text-xs font-medium ${player.chips > 0 ? 'text-yellow-400' : 'text-red-400'}`}>
            {player.chips} 筹码
          </div>

          {/* 当前下注 */}
          {player.currentBet > 0 && (
            <div className="text-xs text-green-300 font-medium mt-0.5">
              下注: {player.currentBet}
            </div>
          )}

          {/* 状态 */}
          {isAllIn && !isFolded && (
            <div className="text-xs text-red-400 font-bold">ALL IN</div>
          )}

          {/* 最后动作 */}
          {player.lastAction && !isFolded && (
            <div className="text-xs text-gray-400 mt-0.5">
              {getActionLabel(player.lastAction)}
            </div>
          )}

          {isFolded && (
            <div className="text-xs text-red-400/60">已弃牌</div>
          )}
        </div>
      </div>
    </div>
  );
}

function getActionLabel(action: string): string {
  const labels: Record<string, string> = {
    fold: '弃牌',
    check: '过牌',
    call: '跟注',
    raise: '加注',
    allin: '全下',
  };
  return labels[action] || action;
}
