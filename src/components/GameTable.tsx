import React, { useEffect, useRef, useMemo } from 'react';
import { GamePhase, Player } from '../types/poker';
import { useApp, useAIProcessor, useTurnTimer, TURN_TIMEOUT } from '../store/gameStore';
import PlayerSeat from './PlayerSeat';
import CommunityCards from './CommunityCards';
import PotDisplay from './PotDisplay';
import ActionBar from './ActionBar';
import ResultModal from './ResultModal';
import StatsPanel from './StatsPanel';
import { getSeatPosition } from '../utils/seatPositions';
import { ChipAnimationManager, ChipFlyAnimation } from './ChipAnimation';
import { getPositionLabelChinese } from '../engine/positionWeight';

/** 牌桌中央倒计时组件 */
function TurnTimer({ timeLeft, currentPlayer }: { timeLeft: number; currentPlayer: Player }) {
  const isHuman = currentPlayer.isHuman;
  const pct = (timeLeft / TURN_TIMEOUT) * 100;

  // 颜色和样式
  let ringColor = 'stroke-green-400';
  let textColor = 'text-green-400';
  let bgColor = 'bg-green-900/30';
  if (timeLeft <= 5) {
    ringColor = 'stroke-red-500';
    textColor = 'text-red-400';
    bgColor = 'bg-red-900/40';
  } else if (timeLeft <= 10) {
    ringColor = 'stroke-orange-400';
    textColor = 'text-orange-400';
    bgColor = 'bg-orange-900/30';
  }

  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className={`flex items-center gap-2 rounded-full px-3 py-1.5 ${bgColor} backdrop-blur-sm border border-white/10`}>
      {/* SVG 圆环进度 */}
      <svg width="28" height="28" className="rotate-[-90deg]">
        <circle cx="14" cy="14" r={radius / 2} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
        <circle
          cx="14" cy="14" r={radius / 2}
          fill="none"
          className={ringColor}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${Math.PI * radius}`}
          strokeDashoffset={offset / 2}
          style={{ transition: 'stroke-dashoffset 0.9s linear' }}
        />
      </svg>
      <span className={`text-sm font-bold ${textColor} ${timeLeft <= 5 ? 'animate-pulse' : ''}`}>
        {timeLeft}s
      </span>
      <span className="text-gray-400 text-xs">
        {isHuman ? '你的回合' : `${currentPlayer.name} 思考中`}
      </span>
    </div>
  );
}

export default function GameTable() {
  const { state, dispatch } = useApp();
  const gs = state.gameState;

  // AI 自动处理
  useAIProcessor();

  // 回合计时器
  useTurnTimer();

  if (!gs) return null;

  const phaseNames: Record<string, string> = {
    idle: '等待中',
    preflop: '翻前',
    flop: '翻牌',
    turn: '转牌',
    river: '河牌',
    showdown: '摊牌',
  };

  // 判断是否显示手牌：摊牌、手牌完成（亮牌阶段）、人类玩家自己的牌
  const isShowdown = gs.phase === 'showdown' || gs.isHandComplete;

  // 赢家 ID 集合
  const winnerIds = new Set(state.lastWinners.map(w => w.playerId));

  // 计算活跃玩家索引列表（有筹码的玩家）
  const activePlayerIndices = gs.players
    .map((p, i) => p.chips > 0 || p.status === 'active' ? i : -1)
    .filter(i => i !== -1);

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-gray-900 via-green-950 to-gray-900">
      {/* 阶段指示条 + 倒计时 */}
      <div className="bg-gray-900/80 border-b border-gray-700 px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-green-400 font-bold text-sm">
            {phaseNames[gs.phase] || gs.phase}
          </span>
          <span className="text-gray-500">|</span>
          <span className="text-gray-400 text-xs">
            小盲 {gs.smallBlind} / 大盲 {gs.bigBlind}
          </span>
        </div>

        {/* 倒计时放在顶栏右侧 */}
        {!gs.isHandComplete && gs.players[gs.currentPlayerIndex] && (
          <TurnTimer timeLeft={state.turnTimeLeft} currentPlayer={gs.players[gs.currentPlayerIndex]} />
        )}

        <button
          onClick={() => dispatch({ type: 'BACK_TO_START' })}
          className="text-gray-500 hover:text-gray-300 text-xs transition-colors"
        >
          离开牌桌
        </button>
      </div>

      {/* 牌桌区域 */}
      <div className="flex-1 relative overflow-hidden">
        {/* 绿色椭圆桌面 */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[78%] h-[68%] bg-gradient-to-b from-green-800 to-green-900 rounded-[50%] border-4 border-green-700 shadow-2xl shadow-green-900/50">
          {/* 桌面内边框 */}
          <div className="absolute inset-4 border-2 border-green-600/20 rounded-[50%]" />
        </div>

        {/* 中央信息区：底池 + 公共牌（垂直排列，避免重叠） */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-3">
          {/* 底池 */}
          <PotDisplay pot={gs.pot} sidePotsCount={gs.sidePots.length} />

          {/* 公共牌 */}
          <CommunityCards cards={gs.communityCards} />
        </div>

        {/* 玩家座位 */}
        {gs.players.map((player, index) => {
          // 动态计算座位位置
          const pos = getSeatPosition(gs.players.length, index);
          const isCurrentTurn = gs.currentPlayerIndex === index && !gs.isHandComplete;
          const isWinner = winnerIds.has(player.id);
          const isHuman = player.isHuman;
          // 手牌完成时，所有未弃牌玩家都亮牌；否则只有人类玩家看自己的牌
          const showCards = gs.isHandComplete
            ? player.status !== 'folded'
            : (isShowdown || isHuman);

          // 位置名称
          const positionLabel = getPositionLabelChinese(index, gs.dealerIndex, gs.players.length);

          return (
            <PlayerSeat
              key={player.id}
              player={player}
              isCurrentTurn={isCurrentTurn}
              isHuman={isHuman}
              isWinner={isWinner}
              phase={gs.phase}
              showCards={showCards}
              position={pos}
              positionLabel={positionLabel}
            />
          );
        })}

        {/* 筹码飞动动画 */}
        {state.chipAnimations.length > 0 && (
          <ChipAnimationManager
            animations={state.chipAnimations}
            onAllComplete={() => dispatch({ type: 'CLEAR_CHIP_ANIMATIONS' })}
          />
        )}
      </div>

      {/* 操作面板 */}
      <ActionBar disabled={state.isProcessing} />

      {/* 手牌结束：亮牌 + 查看结算按钮 */}
      {gs.isHandComplete && !state.showResultModal && (
        <div className="absolute left-1/2 bottom-32 -translate-x-1/2 z-20 fade-in">
          <button
            onClick={() => dispatch({ type: 'SHOW_RESULT_MODAL' })}
            className="px-8 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-xl shadow-lg shadow-yellow-500/30 text-lg transition-all hover:scale-105"
          >
            查看结算
          </button>
        </div>
      )}

      {/* 结算弹窗 */}
      {state.showResultModal && state.resultMessage && (
        <ResultModal
          winners={state.lastWinners}
          players={gs.players}
          communityCards={gs.communityCards}
          message={state.resultMessage}
        />
      )}

      {/* 统计面板（每10手自动弹出） */}
      {state.showStatsPanel && <StatsPanel />}
    </div>
  );
}
