import React from 'react';
import { MOVE_CATEGORIES } from '../data/categories';
import type { ReviewedMove } from '../types/chess';

interface EvalGraphProps {
  moves: ReviewedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({ moves, currentPly, onSelectPly }) => {
  if (moves.length === 0) {
    return (
      <div
        className="h-24 rounded-[8px] border border-[var(--border-subtle)] flex items-center justify-center text-xs"
        style={{ backgroundColor: 'oklch(0.20 0.005 85)', color: 'var(--text-muted)' }}
      >
        Jalankan Full Review untuk melihat grafik keunggulan
      </div>
    );
  }

  const width = 360;
  const height = 88;
  const points: Array<{ ply: number; x: number; y: number; move?: ReviewedMove }> = [
    { ply: 0, x: 0, y: height / 2 },
  ];

  const total = moves.length;
  for (let i = 0; i < total; i++) {
    const m = moves[i];
    const x = ((i + 1) / total) * width;
    const y = height - (m.winPctAfter / 100) * height;
    points.push({ ply: m.ply, x, y, move: m });
  }

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  const activePoint = points[Math.min(currentPly, points.length - 1)] || points[0];

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetPly = Math.round(relX * total);
    onSelectPly(targetPly);
  };

  return (
    <div
      className="rounded-[8px] border border-[var(--border-subtle)] overflow-hidden cursor-pointer select-none"
      style={{ backgroundColor: 'oklch(0.20 0.005 85)' }}
      title="Klik grafik untuk lompat ke langkah tertentu"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-24 block"
        preserveAspectRatio="none"
        onClick={handleSvgClick}
      >
        {/* White advantage fill */}
        <path d={areaPath} fill="oklch(0.92 0.005 85 / 0.88)" />
        {/* Center 50% line */}
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="oklch(0.55 0.01 85 / 0.5)"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        {/* Eval contour */}
        <path d={linePath} fill="none" stroke="oklch(0.69 0.165 130)" strokeWidth={1.6} />

        {/* Highlight critical moves (Blunder / Brilliant / Miss) */}
        {points.map((p) => {
          if (!p.move) return null;
          if (
            p.move.category !== 'blunder' &&
            p.move.category !== 'brilliant' &&
            p.move.category !== 'miss'
          ) {
            return null;
          }
          const cat = MOVE_CATEGORIES[p.move.category];
          return (
            <circle
              key={p.ply}
              cx={p.x}
              cy={p.y}
              r={2.8}
              fill={cat.bg}
              stroke="oklch(0.18 0.005 85)"
              strokeWidth={0.8}
            />
          );
        })}

        {/* Current ply cursor */}
        <line
          x1={activePoint.x}
          y1={0}
          x2={activePoint.x}
          y2={height}
          stroke="oklch(0.81 0.15 88)"
          strokeWidth={1.8}
        />
        <circle
          cx={activePoint.x}
          cy={activePoint.y}
          r={3.5}
          fill="oklch(0.81 0.15 88)"
          stroke="oklch(0.18 0.005 85)"
          strokeWidth={1.2}
        />
      </svg>
    </div>
  );
};
