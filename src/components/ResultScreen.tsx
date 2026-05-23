import React from 'react';
import { useApp } from '../store/gameStore';

export default function ResultScreen() {
  const { state, dispatch } = useApp();
  const user = state.currentUser;

  if (!user) return null;

  const winRate = user.stats.totalGames > 0
    ? ((user.stats.wins / user.stats.totalGames) * 100).toFixed(1)
    : '0.0';

  return (
    <div className="flex items-center justify-center h-screen bg-gradient-to-br from-gray-900 via-green-950 to-gray-900">
      <div className="bg-gray-800/80 backdrop-blur-sm rounded-2xl p-10 shadow-2xl border border-yellow-600/30 w-[440px] text-center">
        <div className="text-6xl mb-4">🏆</div>
        <h1 className="text-2xl font-bold text-yellow-400 mb-4">游戏结束</h1>

        <p className="text-gray-300 mb-6">{state.resultMessage}</p>

        {/* 统计 */}
        <div className="bg-gray-700/50 rounded-lg p-4 mb-6">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="text-yellow-400 text-xl font-bold">{user.chips}</div>
              <div className="text-gray-400 text-xs">最终筹码</div>
            </div>
            <div>
              <div className="text-blue-400 text-xl font-bold">{user.stats.totalGames}</div>
              <div className="text-gray-400 text-xs">总场次</div>
            </div>
            <div>
              <div className="text-green-400 text-xl font-bold">{winRate}%</div>
              <div className="text-gray-400 text-xs">胜率</div>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-600/50">
            <span className="text-gray-400 text-sm">历史最高筹码: </span>
            <span className="text-yellow-400 font-bold">{user.stats.maxChips}</span>
          </div>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => {
              // 重置筹码并开始新游戏
              dispatch({ type: 'START_GAME' });
            }}
            className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors text-lg"
          >
            再来一局
          </button>

          <button
            onClick={() => dispatch({ type: 'BACK_TO_START' })}
            className="w-full py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg transition-colors"
          >
            返回大厅
          </button>
        </div>
      </div>
    </div>
  );
}
