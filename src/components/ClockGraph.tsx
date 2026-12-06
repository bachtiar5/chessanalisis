import React from 'react';
import type { ReviewedMove } from '../types/chess';

interface ClockGraphProps {
  moves: Array<{ color: 'w' | 'b'; san: string; timeSpentSec?: number }>;
  reviewedMoves: ReviewedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const ClockGraph: React.FC<ClockGraphProps> = ({
  moves,
  reviewedMoves,
  currentPly,
  onSelectPly,
}) => {
  const hasClockData = moves.some((m) => m.timeSpentSec !== undefined);
  if (!hasClockData || moves.length === 0) return null;

  const maxSec = Math.max(
    10,
    ...moves.map((m) => Math.min(90, m.timeSpentSec ?? 0))
  );
  const w = 320;
  const h = 56;
  const midY = h / 2;
  const barW = Math.max(2, w / moves.length);

  return (
    <div className="chess-elevated p-2.5 space-y-1">
      <div className="flex items-center justify-between text-[10px] font-mono-chess text-[var(--text-muted)]">
        <span className="font-sans font-bold text-[11px] text-[var(--text-secondary)]">
          Waktu Mikir per Langkah
        </span>
        <span>
          {currentPly > 0 && moves[currentPly - 1]?.timeSpentSec !== undefined
            ? `#${Math.ceil(currentPly / 2)} ${moves[currentPly - 1].san}: ${moves[currentPly - 1].timeSpentSec!.toFixed(1)}s`
            : `Maks ${Math.round(maxSec)}s`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-14 rounded bg-[var(--bg-canvas)] cursor-pointer select-none"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
          const idx = Math.floor(ratio * moves.length);
          onSelectPly(idx + 1);
        }}
      >
        <line
          x1={0}
          y1={midY}
          x2={w}
          y2={midY}
          stroke="oklch(0.38 0.008 85)"
          strokeWidth={1}
          strokeDasharray="2 2"
        />
        {moves.map((m, idx) => {
          const sec = Math.min(maxSec, m.timeSpentSec ?? 0);
          const barH = Math.max(1.5, (sec / maxSec) * (midY - 3));
          const x = idx * barW;
          const y = m.color === 'w' ? midY - barH : midY;
          const isCurrent = currentPly === idx + 1;
          const rev = reviewedMoves[idx];
          const isBlunder = rev?.category === 'blunder';

          const fill = isCurrent
            ? 'oklch(0.69 0.165 130)'
            : isBlunder
            ? 'oklch(0.58 0.21 25)'
            : m.color === 'w'
            ? 'oklch(0.86 0.01 85)'
            : 'oklch(0.50 0.015 85)';

          return (
            <rect
              key={idx}
              x={x}
              y={y}
              width={Math.max(1.2, barW - 0.6)}
              height={barH}
              fill={fill}
              rx={0.5}
            />
          );
        })}
      </svg>
    </div>
  );
};
