import React, { useState, useEffect, useMemo } from 'react';
import { ActionType } from '../types/poker';
import { useApp, getAvailableActions, getCallAmount, getMinRaiseTo, getMaxRaiseTo } from '../store/gameStore';

interface ActionBarProps {
  disabled?: boolean;
}

export default function ActionBar({ disabled = false }: ActionBarProps) {
  const { state, doPlayerAction } = useApp();
  const gs = state.gameState;

  const [raiseSlider, setRaiseSlider] = useState(0);

  // 当玩家轮次改变时重置滑块
  useEffect(() => {
    setRaiseSlider(0);
  }, [gs?.currentPlayerIndex, gs?.phase]);

  if (!gs || gs.isHandComplete) return null;

  const currentPlayer = gs.players[gs.currentPlayerIndex];
  if (!currentPlayer?.isHuman) return null;

  // 即使 isProcessing 为 true，只要是玩家回合就显示操作面板（按钮可 disabled）
  const playerIndex = gs.currentPlayerIndex;
  const availableActions = getAvailableActions(gs, playerIndex);
  const callAmount = getCallAmount(gs, playerIndex);
  const minRaiseTo = getMinRaiseTo(gs);
  const maxRaiseTo = getMaxRaiseTo(gs, playerIndex);

  // 初始化滑块值
  const effectiveMin = minRaiseTo;
  const effectiveMax = maxRaiseTo;
  const sliderValue = raiseSlider || effectiveMin;

  const canFold = availableActions.includes('fold');
  const canCheck = availableActions.includes('check');
  const canCall = availableActions.includes('call');
  const canRaise = availableActions.includes('raise');
  const canAllIn = availableActions.includes('allin');

  const phaseNames: Record<string, string> = {
    preflop: '翻前',
    flop: '翻牌',
    turn: '转牌',
    river: '河牌',
    showdown: '摊牌',
  };

  const isDisabled = disabled; // AI 处理中时禁用按钮

  return (
    <div className="bg-gray-900/95 border-t border-gray-700 px-4 py-3">
      {/* 阶段指示 */}
      <div className="text-center mb-2">
        <span className="text-green-400 text-sm font-medium">
          {phaseNames[gs.phase] || gs.phase} · 轮到你行动
        </span>
        {gs.currentBet > 0 && (
          <span className="text-gray-400 text-xs ml-2">
            当前下注: {gs.currentBet}
          </span>
        )}
      </div>

      {/* 加注滑块 */}
      {canRaise && effectiveMax > effectiveMin && (
        <div className="mb-3 px-2">
          <div className="flex items-center gap-3">
            <span className="text-gray-400 text-xs w-16">加注到:</span>
            <input
              type="range"
              min={effectiveMin}
              max={effectiveMax}
              step={gs.bigBlind}
              value={sliderValue}
              onChange={(e) => setRaiseSlider(Number(e.target.value))}
              disabled={isDisabled}
              className="flex-1 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-green-500"
            />
            <span className="text-yellow-400 font-bold text-sm min-w-[60px] text-right">
              {sliderValue}
            </span>
          </div>
          <div className="flex justify-between text-xs text-gray-500 mt-1 px-16">
            <span>最小 {effectiveMin}</span>
            <span>最大 {effectiveMax}</span>
          </div>
        </div>
      )}

      {/* 操作按钮 */}
      <div className="flex gap-2 justify-center">
        {canFold && (
          <button
            onClick={() => doPlayerAction('fold')}
            disabled={isDisabled}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded-lg font-medium transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            弃牌
          </button>
        )}

        {canCheck && (
          <button
            onClick={() => doPlayerAction('check')}
            disabled={isDisabled}
            className="px-5 py-2 bg-blue-700 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            过牌
          </button>
        )}

        {canCall && (
          <button
            onClick={() => doPlayerAction('call')}
            disabled={isDisabled}
            className="px-5 py-2 bg-blue-700 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            跟注 {callAmount}
          </button>
        )}

        {canRaise && (
          <button
            onClick={() => doPlayerAction('raise', sliderValue || effectiveMin)}
            disabled={isDisabled}
            className="px-5 py-2 bg-green-700 hover:bg-green-600 text-white rounded-lg font-medium transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            加注到 {sliderValue || effectiveMin}
          </button>
        )}

        {canAllIn && (
          <button
            onClick={() => doPlayerAction('allin')}
            disabled={isDisabled}
            className="px-5 py-2 bg-red-700 hover:bg-red-600 text-white rounded-lg font-bold transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            全下 {currentPlayer.chips}
          </button>
        )}
      </div>
    </div>
  );
}
