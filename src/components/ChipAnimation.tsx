/**
 * 筹码动画组件
 *
 * 提供下注和分配筹码的飞入飞出动画效果
 * 使用 CSS transition 实现
 */
import React, { useEffect, useState } from 'react';

interface ChipAnimationProps {
  /** 动画类型 */
  type: 'bet' | 'collect';
  /** 起始位置（百分比） */
  from: { x: string; y: string };
  /** 目标位置（百分比） */
  to: { x: string; y: string };
  /** 筹码数量（影响显示） */
  amount: number;
  /** 动画持续时间（毫秒） */
  duration?: number;
  /** 动画完成回调 */
  onComplete?: () => void;
}

/**
 * 单个筹码飞动画组件
 */
export function ChipFlyAnimation({
  type,
  from,
  to,
  amount,
  duration = 800,
  onComplete,
}: ChipAnimationProps) {
  const [position, setPosition] = useState(from);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // 开始动画：移动到目标位置
    const timer = setTimeout(() => {
      setPosition(to);
    }, 50);

    // 动画完成后隐藏并回调
    const completeTimer = setTimeout(() => {
      setVisible(false);
      onComplete?.();
    }, duration + 100);

    return () => {
      clearTimeout(timer);
      clearTimeout(completeTimer);
    };
  }, [to, duration, onComplete]);

  if (!visible) return null;

  // 根据金额决定筹码堆大小
  const chipCount = Math.min(5, Math.ceil(amount / 50));
  const chipHeight = chipCount * 4;

  return (
    <div
      className="absolute z-30 transition-all ease-out"
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -50%)',
        transitionDuration: `${duration}ms`,
      }}
    >
      {/* 筹码堆 */}
      <div className="relative">
        {Array.from({ length: chipCount }).map((_, i) => (
          <div
            key={i}
            className="absolute w-8 h-3 rounded-full border border-white/30"
            style={{
              bottom: i * 4,
              backgroundColor: type === 'bet' ? '#ef4444' : '#22c55e',
              boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
            }}
          />
        ))}
        {/* 金额标签 */}
        <div
          className="absolute -top-6 left-1/2 -translate-x-1/2 text-xs font-bold px-2 py-0.5 rounded"
          style={{
            backgroundColor: type === 'bet' ? 'rgba(239,68,68,0.9)' : 'rgba(34,197,94,0.9)',
            color: 'white',
          }}
        >
          {type === 'bet' ? `+${amount}` : `${amount}`}
        </div>
      </div>
    </div>
  );
}

/**
 * 多筹码飞动画管理器
 */
interface ChipAnimationManagerProps {
  /** 动画列表 */
  animations: Array<{
    id: string;
    type: 'bet' | 'collect';
    from: { x: string; y: string };
    to: { x: string; y: string };
    amount: number;
  }>;
  /** 所有动画完成回调 */
  onAllComplete?: () => void;
}

export function ChipAnimationManager({ animations, onAllComplete }: ChipAnimationManagerProps) {
  const [completed, setCompleted] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (completed.size === animations.length && animations.length > 0) {
      onAllComplete?.();
    }
  }, [completed, animations, onAllComplete]);

  const handleComplete = (id: string) => {
    setCompleted(prev => new Set(prev).add(id));
  };

  return (
    <div className="absolute inset-0 pointer-events-none">
      {animations.map(anim => (
        <ChipFlyAnimation
          key={anim.id}
          type={anim.type}
          from={anim.from}
          to={anim.to}
          amount={anim.amount}
          onComplete={() => handleComplete(anim.id)}
        />
      ))}
    </div>
  );
}

/**
 * 筹码飞入底池动画（下注时）
 */
export function ChipsToPot({
  from,
  amount,
  onComplete,
}: {
  from: { x: string; y: string };
  amount: number;
  onComplete?: () => void;
}) {
  // 底池中心位置
  const potCenter = { x: '50%', y: '50%' };

  return (
    <ChipFlyAnimation
      type="bet"
      from={from}
      to={potCenter}
      amount={amount}
      onComplete={onComplete}
    />
  );
}

/**
 * 筹码飞向赢家动画（分配时）
 */
export function ChipsToWinner({
  to,
  amount,
  onComplete,
}: {
  to: { x: string; y: string };
  amount: number;
  onComplete?: () => void;
}) {
  // 从底池中心开始
  const potCenter = { x: '50%', y: '50%' };

  return (
    <ChipFlyAnimation
      type="collect"
      from={potCenter}
      to={to}
      amount={amount}
      duration={1000}
      onComplete={onComplete}
    />
  );
}

/**
 * 筹码数量显示组件（带动画）
 */
export function ChipStack({ amount, animated = false }: { amount: number; animated?: boolean }) {
  const chipCount = Math.min(5, Math.max(1, Math.ceil(amount / 100)));

  return (
    <div className={`relative ${animated ? 'animate-pulse' : ''}`}>
      {Array.from({ length: chipCount }).map((_, i) => (
        <div
          key={i}
          className="absolute w-6 h-2 rounded-full bg-yellow-500 border border-yellow-300"
          style={{
            bottom: i * 3,
            boxShadow: '0 1px 1px rgba(0,0,0,0.2)',
          }}
        />
      ))}
      <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-xs text-yellow-300 font-bold">
        {amount}
      </div>
    </div>
  );
}