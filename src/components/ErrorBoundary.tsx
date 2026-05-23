/**
 * Error Boundary 组件
 *
 * 捕获 React 渲染错误，防止整个应用崩溃
 * 提供错误展示和恢复选项
 */
import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    this.setState({ errorInfo });
    // 可选：将错误上报到日志服务
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    // 清理可能损坏的状态
    localStorage.removeItem('poker_game_current_user');
  };

  handleClearStorage = (): void => {
    // 清理所有游戏数据
    const keysToRemove = Object.keys(localStorage).filter(k => k.startsWith('poker_game_'));
    keysToRemove.forEach(k => localStorage.removeItem(k));
    this.handleReset();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="fixed inset-0 bg-gray-900 flex items-center justify-center p-4">
          <div className="bg-gray-800 rounded-xl p-6 max-w-md w-full shadow-xl border border-red-500/30">
            <h2 className="text-xl font-bold text-red-400 mb-4">出错了</h2>

            <p className="text-gray-300 mb-4">
              游戏遇到了一个错误。这可能是由于数据损坏或意外操作导致的。
            </p>

            {this.state.error && (
              <div className="bg-gray-900/50 rounded-lg p-3 mb-4 overflow-auto max-h-[150px]">
                <code className="text-xs text-red-300 whitespace-pre-wrap">
                  {this.state.error.message}
                </code>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={this.handleReset}
                className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg transition-colors flex-1"
              >
                重试
              </button>
              <button
                onClick={this.handleClearStorage}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors flex-1"
              >
                清理数据并重试
              </button>
            </div>

            <p className="text-gray-500 text-xs mt-4 text-center">
              如果问题持续，请尝试清理数据
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;