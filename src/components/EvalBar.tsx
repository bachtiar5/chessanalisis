import React from 'react';
import { cpToWhiteWinPct, formatEval } from '../services/reviewAnalyzer';
import type { PieceColor } from '../types/chess';

interface EvalBarProps {
  cp: number;
  mate: number | null;
  orientation: PieceColor;
}

export const EvalBar: React.FC<EvalBarProps> = ({ cp, mate, orientation }) => {
  const whitePct = cpToWhiteWinPct(cp, mate);
  const scoreText = formatEval(cp, mate);
  const whiteAdvantage = cp >= 0;

  // When orientation is 'w', White is at the bottom. When 'b', White is at the top.
  const whiteAtBottom = orientation === 'w';
  const topFillPct = whiteAtBottom ? 100 - whitePct : whitePct;
  const bottomFillPct = 100 - topFillPct;

  const topIsWhite = !whiteAtBottom;
  const showScoreAtBottom = (whiteAdvantage && whiteAtBottom) || (!whiteAdvantage && !whiteAtBottom);

  return (
    <div
      className="relative flex flex-col w-7 sm:w-8 shrink-0 rounded-[6px] overflow-hidden select-none border border-[var(--border-subtle)]"
      style={{ backgroundColor: 'oklch(0.28 0.005 85)' }}
      title={`Evaluasi Stockfish: ${scoreText}`}
    >
      <div
        className="w-full eval-bar-fill"
        style={{
          height: `${topFillPct}%`,
          backgroundColor: topIsWhite ? 'oklch(0.95 0.004 85)' : 'oklch(0.24 0.005 85)',
        }}
      />
      <div
        className="w-full eval-bar-fill"
        style={{
          height: `${bottomFillPct}%`,
          backgroundColor: topIsWhite ? 'oklch(0.24 0.005 85)' : 'oklch(0.95 0.004 85)',
        }}
      />

      {/* Center 50% marker */}
      <div
        className="absolute inset-x-0 top-1/2 h-px pointer-events-none"
        style={{ backgroundColor: 'oklch(0.55 0.01 85 / 0.55)' }}
      />

      <span
        className={`absolute inset-x-0 text-center font-mono-chess text-[10px] font-bold leading-none px-0.5 pointer-events-none ${
          showScoreAtBottom ? 'bottom-1.5' : 'top-1.5'
        }`}
        style={{
          color: whiteAdvantage ? 'oklch(0.20 0.005 85)' : 'oklch(0.94 0.004 85)',
        }}
      >
        {scoreText.replace('+', '')}
      </span>
    </div>
  );
};
