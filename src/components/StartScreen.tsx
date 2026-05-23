import React, { useState, useEffect } from 'react';
import { useApp } from '../store/gameStore';
import { getHandRecords, calculateStats, calculateRatios } from '../utils/storage';
import StatsPanel from './StatsPanel';
import { GameConfig, getSavedConfig, saveConfig, validateConfig, CONFIG_LIMITS } from '../config/gameConfig';

export default function StartScreen() {
  const { state, dispatch } = useApp();
  const user = state.currentUser;
  const [config, setConfig] = useState<GameConfig>(getSavedConfig());
  const [configErrors, setConfigErrors] = useState<string[]>([]);
  const [showConfig, setShowConfig] = useState(false);

  const updateConfig = (key: keyof GameConfig, value: number) => {
    const newConfig = { ...config, [key]: value };
    const validation = validateConfig(newConfig);
    if (validation.valid) {
      setConfig(newConfig);
      saveConfig(newConfig);
      setConfigErrors([]);
    } else {
      setConfigErrors(validation.errors);
    }
  };

  useEffect(() => {
    // 当配置变更时，更新 store
    dispatch({ type: 'SET_NUM_PLAYERS', num: config.numPlayers });
    dispatch({ type: 'SET_BLINDS', smallBlind: config.smallBlind, bigBlind: config.bigBlind });
    dispatch({ type: 'SET_STARTING_CHIPS', chips: config.startingChips });
  }, [config]);

  if (!user) return null;

  // 对局记录统计（以手牌数为准）
  const records = getHandRecords(user.username);
  const handStats = calculateStats(records);
  const handRatios = calculateRatios(handStats);

  // 总场次用手牌记录数，胜率用手牌胜率
  const totalHands = records.length;
  const winRate = totalHands > 0
    ? ((handStats.winHands / totalHands) * 100).toFixed(1)
    : '0.0';

  return (
    <div className="flex items-center justify-center h-screen bg-gradient-to-br from-gray-900 via-green-950 to-gray-900">
      <div className="bg-gray-800/80 backdrop-blur-sm rounded-2xl p-10 shadow-2xl border border-green-800/30 w-[440px]">
        <div className="text-center mb-8">
          <div className="text-4xl mb-2">♠♥♦♣</div>
          <h1 className="text-2xl font-bold text-green-400">欢迎回来，{user.username}</h1>
        </div>

        {/* 玩家信息 */}
        <div className="bg-gray-700/50 rounded-lg p-4 mb-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="text-yellow-400 text-xl font-bold">{user.chips}</div>
              <div className="text-gray-400 text-xs">筹码</div>
            </div>
            <div>
              <div className="text-blue-400 text-xl font-bold">{totalHands}</div>
              <div className="text-gray-400 text-xs">总手数</div>
            </div>
            <div>
              <div className="text-green-400 text-xl font-bold">{winRate}%</div>
              <div className="text-gray-400 text-xs">胜率</div>
            </div>
          </div>
        </div>

        {/* 对局统计摘要 */}
        {records.length > 0 && (
          <div className="bg-gray-700/30 rounded-lg p-3 mb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm text-gray-300 font-medium">手牌统计</div>
              <div className="text-xs text-gray-500">{records.length} 手</div>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div>
                <div className="text-blue-400 font-bold">{handRatios.vpip.toFixed(0)}%</div>
                <div className="text-gray-500">入池率</div>
              </div>
              <div>
                <div className="text-purple-400 font-bold">{handRatios.pfr.toFixed(0)}%</div>
                <div className="text-gray-500">翻前加注</div>
              </div>
              <div>
                <div className="text-green-400 font-bold">{handRatios.winRate.toFixed(0)}%</div>
                <div className="text-gray-500">胜率</div>
              </div>
              <div>
                <div className={`font-bold ${handRatios.avgEV >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {handRatios.avgEV >= 0 ? '+' : ''}{handRatios.avgEV.toFixed(1)}
                </div>
                <div className="text-gray-500">平均EV</div>
              </div>
            </div>
            <button
              onClick={() => dispatch({ type: 'SHOW_STATS_PANEL' })}
              className="w-full mt-2 py-1.5 text-xs text-blue-400 hover:text-blue-300 border border-blue-800/40 rounded-lg hover:bg-blue-900/20 transition-colors"
            >
              查看详细统计
            </button>
          </div>
        )}

        {/* 人数选择 */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-300 mb-2">游戏人数</label>
          <div className="flex gap-2">
            {[2, 3, 4, 5, 6].map((num) => (
              <button
                key={num}
                onClick={() => updateConfig('numPlayers', num)}
                className={`flex-1 py-2 rounded-lg font-bold transition-all ${
                  config.numPlayers === num
                    ? 'bg-green-600 text-white shadow-lg'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                {num}人
              </button>
            ))}
          </div>
        </div>

        {/* 配置选项（可展开） */}
        <div className="mb-4">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="w-full py-2 text-sm text-gray-400 hover:text-gray-300 flex items-center justify-between"
          >
            <span>游戏配置</span>
            <span className="text-xs">{showConfig ? '收起' : '展开'}</span>
          </button>

          {showConfig && (
            <div className="bg-gray-700/30 rounded-lg p-3 mt-2 space-y-3">
              {/* 盲注配置 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">小盲注</label>
                  <input
                    type="number"
                    value={config.smallBlind}
                    onChange={(e) => updateConfig('smallBlind', parseInt(e.target.value) || 1)}
                    min={CONFIG_LIMITS.smallBlind.min}
                    max={CONFIG_LIMITS.smallBlind.max}
                    className="w-full px-2 py-1.5 bg-gray-800 border border-gray-600 rounded text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">大盲注</label>
                  <input
                    type="number"
                    value={config.bigBlind}
                    onChange={(e) => updateConfig('bigBlind', parseInt(e.target.value) || 2)}
                    min={CONFIG_LIMITS.bigBlind.min}
                    max={CONFIG_LIMITS.bigBlind.max}
                    className="w-full px-2 py-1.5 bg-gray-800 border border-gray-600 rounded text-white text-sm"
                  />
                </div>
              </div>

              {/* 初始筹码 */}
              <div>
                <label className="block text-xs text-gray-400 mb-1">初始筹码</label>
                <input
                  type="number"
                  value={config.startingChips}
                  onChange={(e) => updateConfig('startingChips', parseInt(e.target.value) || 100)}
                  min={CONFIG_LIMITS.startingChips.min}
                  max={CONFIG_LIMITS.startingChips.max}
                  className="w-full px-2 py-1.5 bg-gray-800 border border-gray-600 rounded text-white text-sm"
                />
              </div>

              {/* 配置错误提示 */}
              {configErrors.length > 0 && (
                <div className="text-xs text-red-400 space-y-1">
                  {configErrors.map((err, i) => (
                    <div key={i}>{err}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 规则说明 */}
        <div className="bg-gray-700/30 rounded-lg p-4 mb-6 text-sm text-gray-400">
          <h3 className="text-gray-300 font-bold mb-2">简要规则</h3>
          <ul className="space-y-1 list-disc list-inside">
            <li>每人发2张底牌，配合5张公共牌</li>
            <li>从7张牌中选出最佳5张组合</li>
            <li>四轮下注：翻前→翻牌→转牌→河牌</li>
            <li>小盲注{config.smallBlind} / 大盲注{config.bigBlind}</li>
            <li>无限注，随时可全下(All-in)</li>
          </ul>
        </div>

        {/* 按钮 */}
        <button
          onClick={() => dispatch({ type: 'START_GAME' })}
          className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors shadow-lg hover:shadow-green-500/20 text-lg"
        >
          开始游戏
        </button>

        {/* 登出 */}
        <button
          onClick={() => dispatch({ type: 'LOGOUT' })}
          className="w-full mt-3 py-2 bg-transparent text-gray-400 hover:text-gray-200 text-sm transition-colors"
        >
          切换账号
        </button>
      </div>

      {/* 统计面板 */}
      {state.showStatsPanel && <StatsPanel />}
    </div>
  );
}
