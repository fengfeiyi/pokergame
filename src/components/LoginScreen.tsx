import React, { useState, useEffect } from 'react';
import { useApp } from '../store/gameStore';

export default function LoginScreen() {
  const { state, dispatch } = useApp();
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');

  // 自动填入上次用户名
  useEffect(() => {
    if (state.currentUser) {
      setUsername(state.currentUser.username);
    }
  }, [state.currentUser]);

  const handleLogin = () => {
    const trimmed = username.trim();
    if (!trimmed) {
      setError('请输入用户名');
      return;
    }
    if (trimmed.length > 12) {
      setError('用户名不能超过12个字符');
      return;
    }
    dispatch({ type: 'LOGIN', username: trimmed });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleLogin();
  };

  return (
    <div className="flex items-center justify-center h-screen bg-gradient-to-br from-gray-900 via-green-950 to-gray-900">
      <div className="bg-gray-800/80 backdrop-blur-sm rounded-2xl p-10 shadow-2xl border border-green-800/30 w-96">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">♠♥♦♣</div>
          <h1 className="text-3xl font-bold text-green-400">德州扑克</h1>
          <p className="text-gray-400 mt-2 text-sm">Texas Hold'em Poker</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError('');
              }}
              onKeyDown={handleKeyDown}
              placeholder="输入你的用户名..."
              className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent transition"
              autoFocus
            />
            {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
          </div>

          <button
            onClick={handleLogin}
            className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors shadow-lg hover:shadow-green-500/20"
          >
            进入游戏
          </button>
        </div>

        <div className="mt-6 text-center text-gray-500 text-xs">
          无需密码，输入用户名即可开始
        </div>
      </div>
    </div>
  );
}
