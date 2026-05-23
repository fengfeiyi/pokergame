import React from 'react';

interface PotDisplayProps {
  pot: number;
  sidePotsCount: number;
}

export default function PotDisplay({ pot, sidePotsCount }: PotDisplayProps) {
  return (
    <div className="flex flex-col items-center">
      <div className="bg-yellow-600/20 border border-yellow-600/40 rounded-full px-6 py-2.5 backdrop-blur-sm">
        <div className="text-yellow-400 text-sm font-medium mb-0.5">底池</div>
        <div className="text-yellow-300 text-2xl font-bold">{pot}</div>
      </div>
      {sidePotsCount > 0 && (
        <div className="text-yellow-500/60 text-xs mt-1">含 {sidePotsCount} 个边池</div>
      )}
    </div>
  );
}
