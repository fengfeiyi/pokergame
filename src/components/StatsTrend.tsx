import React, { useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Title,
  Tooltip,
  Legend,
  TooltipItem,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { RollingData } from '../types/poker';

// 注册 Chart.js 组件
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Title,
  Tooltip,
  Legend,
);

interface StatsTrendProps {
  rollingData: RollingData;
  totalHands: number;
}

/** 趋势 Tab：Chart.js 折线图（筹码曲线 + VPIP/PFR 滚动平均） */
export default function StatsTrend({ rollingData, totalHands }: StatsTrendProps) {
  // 趋势图在手数 >= 50 时启用
  const isEnabled = totalHands >= 50;

  // 降采样：如果数据点超过 200 个，每 N 个取一个
  const sampledData = useMemo(() => {
    const { handNumbers, vpipRolling, pfrRolling, chipRolling } = rollingData;
    if (handNumbers.length <= 200) return rollingData;

    const step = Math.ceil(handNumbers.length / 200);
    return {
      handNumbers: handNumbers.filter((_, i) => i % step === 0),
      vpipRolling: vpipRolling.filter((_, i) => i % step === 0),
      pfrRolling: pfrRolling.filter((_, i) => i % step === 0),
      chipRolling: chipRolling.filter((_, i) => i % step === 0),
    };
  }, [rollingData]);

  if (!isEnabled) {
    return (
      <div className="text-center text-gray-400 py-12">
        <div className="text-4xl mb-3">📈</div>
        <div className="text-lg mb-2">趋势图需要至少 50 手数据</div>
        <div className="text-sm">当前手数：{totalHands}</div>
      </div>
    );
  }

  if (sampledData.handNumbers.length < 2) {
    return (
      <div className="text-center text-gray-400 py-8">
        数据不足，无法绘制趋势图
      </div>
    );
  }

  // 筹码曲线数据
  const chipChartData = {
    labels: sampledData.handNumbers.map(n => `#${n}`),
    datasets: [
      {
        label: '累计筹码变化',
        data: sampledData.chipRolling,
        borderColor: 'rgb(234, 179, 8)',
        backgroundColor: 'rgba(234, 179, 8, 0.1)',
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        borderWidth: 2,
      },
    ],
  };

  const chipChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
        backgroundColor: 'rgba(31, 41, 55, 0.95)',
        titleColor: 'rgb(234, 179, 8)',
        bodyColor: '#e5e7eb',
        borderColor: 'rgba(234, 179, 8, 0.3)',
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        display: true,
        title: { display: false },
        ticks: { color: '#6b7280', maxTicksLimit: 10, font: { size: 10 } },
        grid: { color: 'rgba(75, 85, 99, 0.3)' },
      },
      y: {
        display: true,
        title: { display: false },
        ticks: { color: '#6b7280', font: { size: 10 } },
        grid: { color: 'rgba(75, 85, 99, 0.3)' },
      },
    },
    interaction: {
      mode: 'nearest' as const,
      axis: 'x' as const,
      intersect: false,
    },
  };

  // VPIP / PFR 滚动平均数据
  const vpipPfrChartData = {
    labels: sampledData.handNumbers.map(n => `#${n}`),
    datasets: [
      {
        label: 'VPIP (滚动20手)',
        data: sampledData.vpipRolling,
        borderColor: 'rgb(96, 165, 250)',
        backgroundColor: 'rgba(96, 165, 250, 0.05)',
        fill: false,
        tension: 0.3,
        pointRadius: 0,
        borderWidth: 2,
      },
      {
        label: 'PFR (滚动20手)',
        data: sampledData.pfrRolling,
        borderColor: 'rgb(192, 132, 252)',
        backgroundColor: 'rgba(192, 132, 252, 0.05)',
        fill: false,
        tension: 0.3,
        pointRadius: 0,
        borderWidth: 2,
      },
    ],
  };

  const vpipPfrChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: 'top' as const,
        labels: {
          color: '#9ca3af',
          font: { size: 11 },
          boxWidth: 12,
          padding: 15,
        },
      },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
        backgroundColor: 'rgba(31, 41, 55, 0.95)',
        titleColor: '#e5e7eb',
        bodyColor: '#e5e7eb',
        borderColor: 'rgba(75, 85, 99, 0.5)',
        borderWidth: 1,
        callbacks: {
          label: function(context: TooltipItem<'line'>) {
            return `${context.dataset.label}: ${context.parsed.y.toFixed(1)}%`;
          },
        },
      },
    },
    scales: {
      x: {
        display: true,
        title: { display: false },
        ticks: { color: '#6b7280', maxTicksLimit: 10, font: { size: 10 } },
        grid: { color: 'rgba(75, 85, 99, 0.3)' },
      },
      y: {
        display: true,
        title: { display: false },
        ticks: {
          color: '#6b7280',
          font: { size: 10 },
          callback: function(value: number) {
            return `${value}%`;
          },
        },
        grid: { color: 'rgba(75, 85, 99, 0.3)' },
        suggestedMin: 0,
        suggestedMax: 100,
      },
    },
    interaction: {
      mode: 'nearest' as const,
      axis: 'x' as const,
      intersect: false,
    },
  };

  return (
    <div>
      {/* 筹码曲线 */}
      <div className="mb-5">
        <div className="text-sm text-gray-400 mb-2">累计筹码变化</div>
        <div className="bg-gray-900/50 rounded-lg p-3" style={{ height: '220px' }}>
          <Line data={chipChartData} options={chipChartOptions} />
        </div>
      </div>

      {/* VPIP / PFR 趋势 */}
      <div className="mb-3">
        <div className="text-sm text-gray-400 mb-2">VPIP / PFR 滚动平均（窗口=20手）</div>
        <div className="bg-gray-900/50 rounded-lg p-3" style={{ height: '220px' }}>
          <Line data={vpipPfrChartData} options={vpipPfrChartOptions} />
        </div>
      </div>

      {/* 提示 */}
      <div className="text-xs text-gray-500 mt-2">
        滚动平均窗口为 20 手，曲线平滑展示指标变化趋势
      </div>
    </div>
  );
}
