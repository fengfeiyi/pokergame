import React from 'react';
import { WinnerInfo, Player, Card as CardType } from '../types/poker';
import { useApp } from '../store/gameStore';
import CardComponent from './Card';

interface ResultModalProps {
  winners: WinnerInfo[];
  players: Player[];
  communityCards: CardType[];
  message: string;
}

export default function ResultModal({ winners, players, communityCards, message }: ResultModalProps) {
  const { dispatch } = useApp();

  const winnerIds = new Set(winners.map(w => w.playerId));

  // 赢家信息映射：playerId → handEvaluation
  const winnerEvalMap = new Map(winners.map(w => [w.playerId, w.handEvaluation]));
  // 赢家金额映射：playerId → amount
  const winnerAmountMap = new Map(winners.map(w => [w.playerId, w.amount]));

  // 计算每个玩家的筹码变化（需要知道起始筹码）
  // 从 gameState 中获取或从 message 解析
  // 简化：赢家显示赢的金额，输家显示投入的金额（负数）
  const getChipChange = (player: Player): number | null => {
    if (winnerIds.has(player.id)) {
      return winnerAmountMap.get(player.id) ?? null;
    }
    // 输家：显示本轮投入的筹码（作为损失）
    if (player.totalBetThisRound > 0) {
      return -player.totalBetThisRound;
    }
    return null;
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 fade-in">
      <div className="bg-gray-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl border border-yellow-600/30 max-h-[90vh] overflow-y-auto">
        <h2 className="text-2xl font-bold text-center text-yellow-400 mb-5">🏆 牌局结算</h2>

        {/* 公共牌 */}
        <div className="mb-5">
          <div className="text-sm text-gray-400 mb-2 text-center">公共牌</div>
          <div className="flex gap-2 items-center justify-center">
            {communityCards.map((card, i) => (
              <CardComponent key={i} card={card} />
            ))}
            {communityCards.length === 0 && (
              <div className="text-gray-500 text-sm">无公共牌</div>
            )}
          </div>
        </div>

        {/* 分隔线 */}
        <div className="border-t border-gray-600/50 my-4" />

        {/* 所有玩家手牌 */}
        <div className="space-y-3 mb-5">
          <div className="text-sm text-gray-400 text-center">玩家手牌</div>
          {players.map(player => {
            const isWinner = winnerIds.has(player.id);
            const isFolded = player.status === 'folded';
            const evalResult = winnerEvalMap.get(player.id);
            const chipChange = getChipChange(player);

            return (
              <div
                key={player.id}
                className={`
                  flex items-center gap-3 p-3 rounded-lg
                  ${isWinner ? 'bg-yellow-900/30 border border-yellow-500/40' : 'bg-gray-700/40'}
                  ${isFolded && !isWinner ? 'opacity-60' : ''}
                `}
              >
                {/* 手牌 - v1.2: 弃牌玩家也显示手牌 */}
                <div className="flex gap-1 shrink-0">
                  {player.hand.length > 0 ? (
                    <>
                      <CardComponent card={player.hand[0]} small highlighted={isWinner} />
                      <CardComponent card={player.hand[1]} small highlighted={isWinner} />
                    </>
                  ) : (
                    <>
                      <div className="w-[47px] h-[65px] rounded-lg bg-gray-600/40 border border-gray-500/30 flex items-center justify-center">
                        <span className="text-gray-500 text-xs">—</span>
                      </div>
                      <div className="w-[47px] h-[65px] rounded-lg bg-gray-600/40 border border-gray-500/30 flex items-center justify-center">
                        <span className="text-gray-500 text-xs">—</span>
                      </div>
                    </>
                  )}
                </div>

                {/* 玩家信息 */}
                <div className="flex-1 min-w-0">
                  <div className={`font-bold text-sm truncate ${isWinner ? 'text-yellow-300' : 'text-white'}`}>
                    {player.name}
                    {player.isHuman && <span className="text-green-400 ml-1 text-xs">(你)</span>}
                  </div>
                  {evalResult && (
                    <div className="text-xs text-gray-300">{evalResult.name}</div>
                  )}
                  {isFolded && (
                    <div className="text-xs text-red-400">已弃牌</div>
                  )}
                  {player.status === 'allin' && !isFolded && (
                    <div className="text-xs text-orange-400">ALL IN</div>
                  )}
                </div>

                {/* 筹码变化 - v1.2: 输家也显示损失 */}
                <div className="text-right shrink-0">
                  {chipChange !== null && (
                    <div className={`font-bold text-lg ${chipChange > 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                      {chipChange > 0 ? `+${chipChange}` : chipChange}
                    </div>
                  )}
                  <div className={`text-xs ${player.chips > 0 ? 'text-gray-400' : 'text-red-400'}`}>
                    {player.chips} 筹码
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 分隔线 */}
        <div className="border-t border-gray-600/50 my-4" />

        {/* 当前筹码总览 */}
        <div className="bg-gray-700/30 rounded-lg p-3 mb-5">
          <div className="text-sm text-gray-400 mb-1">筹码总览</div>
          <div className="space-y-1">
            {players
              .sort((a, b) => b.chips - a.chips)
              .map(p => (
                <div key={p.id} className="flex justify-between text-sm">
                  <span className={p.isHuman ? 'text-green-400 font-medium' : 'text-gray-300'}>
                    {p.name}
                  </span>
                  <span className={p.chips > 0 ? 'text-yellow-400' : 'text-red-400'}>
                    {p.chips}
                  </span>
                </div>
              ))}
          </div>
        </div>

        <button
          onClick={() => dispatch({ type: 'NEXT_HAND' })}
          className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors text-lg"
        >
          下一手
        </button>
      </div>
    </div>
  );
}
