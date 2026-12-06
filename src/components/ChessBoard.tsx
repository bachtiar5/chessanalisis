import React, { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { PIECE_SVGS } from '../data/pieces';
import { MOVE_CATEGORIES } from '../data/categories';
import type { EngineLine, MoveCategoryKey, PieceColor } from '../types/chess';

interface ChessBoardProps {
  fen: string;
  orientation: PieceColor;
  lastMove: { from: string; to: string; ply?: number } | null;
  lastMoveCategory?: MoveCategoryKey;
  engineLines: EngineLine[];
  showBestArrow: boolean;
  showAltArrow: boolean;
  threatenedSquares?: string[];
  hintSquare?: string | null;
  interactive: boolean;
  onMove: (from: string, to: string, promotion?: string) => boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function squareToCoords(sq: string) {
  return {
    col: sq.charCodeAt(0) - 97,
    row: 8 - parseInt(sq[1], 10),
  };
}

function getDisplayCoords(sq: string, orientation: PieceColor) {
  const { row, col } = squareToCoords(sq);
  return {
    displayRow: orientation === 'w' ? row : 7 - row,
    displayCol: orientation === 'w' ? col : 7 - col,
  };
}

function getSvgCenter(sq: string, orientation: PieceColor) {
  const { displayRow, displayCol } = getDisplayCoords(sq, orientation);
  return { x: displayCol * 100 + 50, y: displayRow * 100 + 50 };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  lastMove,
  lastMoveCategory,
  engineLines,
  showBestArrow,
  showAltArrow,
  threatenedSquares = [],
  hintSquare = null,
  interactive,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string; color: PieceColor } | null>(
    null
  );
  // Pro right-click annotations (custom arrows & highlighted squares)
  const [userArrows, setUserArrows] = useState<Array<{ from: string; to: string; color: string }>>([]);
  const [userHighlights, setUserHighlights] = useState<Record<string, string>>({});
  const [rightDragFrom, setRightDragFrom] = useState<string | null>(null);

  // Clear stale square selection and annotations when navigating between moves
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromo(null);
    setUserArrows([]);
    setUserHighlights({});
    setRightDragFrom(null);
  }, [fen]);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = chess.board();
  const turn = chess.turn();
  const inCheck = chess.inCheck();

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Set<string>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, selectedSquare]);

  // Compute slide offset for smooth piece glide animation from lastMove.from -> lastMove.to
  const slideOffset = useMemo(() => {
    if (!lastMove) return null;
    const fromPos = getDisplayCoords(lastMove.from, orientation);
    const toPos = getDisplayCoords(lastMove.to, orientation);
    return {
      dxPct: (fromPos.displayCol - toPos.displayCol) * 100,
      dyPct: (fromPos.displayRow - toPos.displayRow) * 100,
    };
  }, [lastMove, orientation]);

  const tryMove = (from: string, to: string) => {
    if (!interactive) return;
    const piece = chess.get(from as Square);
    if (!piece) return;

    const isPromotion =
      piece.type === 'p' && ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'));

    if (isPromotion) {
      const legal = chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to);
      if (legal) {
        setPendingPromo({ from, to, color: piece.color });
        setSelectedSquare(null);
        return;
      }
    }

    const ok = onMove(from, to);
    if (ok) {
      setSelectedSquare(null);
    }
  };

  const handleSquareClick = (sq: string) => {
    if (userArrows.length > 0 || Object.keys(userHighlights).length > 0) {
      setUserArrows([]);
      setUserHighlights({});
    }
    if (!interactive) return;

    if (selectedSquare && legalTargets.has(sq)) {
      tryMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq as Square);
    if (piece && piece.color === turn) {
      setSelectedSquare(selectedSquare === sq ? null : sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (e: React.DragEvent, sq: string) => {
    if (!interactive) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(sq as Square);
    if (!piece || piece.color !== turn) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', sq);
    e.dataTransfer.effectAllowed = 'move';
    setSelectedSquare(sq);
  };

  const handleDrop = (e: React.DragEvent, targetSq: string) => {
    e.preventDefault();
    const fromSq = e.dataTransfer.getData('text/plain');
    if (fromSq && fromSq !== targetSq) {
      tryMove(fromSq, targetSq);
    }
  };

  const handleRightMouseDown = (e: React.MouseEvent, sq: string) => {
    if (e.button !== 2) return;
    e.preventDefault();
    setRightDragFrom(sq);
  };

  const handleRightMouseUp = (e: React.MouseEvent, sq: string) => {
    if (e.button !== 2 || !rightDragFrom) return;
    e.preventDefault();
    const color = e.shiftKey
      ? 'oklch(0.60 0.22 25)'
      : e.ctrlKey || e.metaKey
      ? 'oklch(0.68 0.16 135)'
      : 'oklch(0.78 0.17 75)';

    if (rightDragFrom === sq) {
      setUserHighlights((prev) => {
        const next = { ...prev };
        if (next[sq]) delete next[sq];
        else next[sq] = color;
        return next;
      });
    } else {
      setUserArrows((prev) => {
        const exists = prev.some((a) => a.from === rightDragFrom && a.to === sq);
        if (exists) return prev.filter((a) => !(a.from === rightDragFrom && a.to === sq));
        return [...prev, { from: rightDragFrom, to: sq, color }];
      });
    }
    setRightDragFrom(null);
  };

  const renderCustomArrow = (fromSq: string, toSq: string, color: string, idx: number) => {
    const p1 = getSvgCenter(fromSq, orientation);
    const p2 = getSvgCenter(toSq, orientation);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return null;
    const startX = p1.x + (dx / len) * 14;
    const startY = p1.y + (dy / len) * 14;
    const endX = p2.x - (dx / len) * 28;
    const endY = p2.y - (dy / len) * 28;
    return (
      <line
        key={`user-${idx}-${fromSq}-${toSq}`}
        x1={startX}
        y1={startY}
        x2={endX}
        y2={endY}
        stroke={color}
        strokeWidth={14}
        strokeLinecap="round"
        opacity={0.85}
        markerEnd="url(#user-arrow)"
      />
    );
  };

  const renderArrow = (
    uci: string,
    color: string,
    markerId: string,
    width: number,
    opacity: number
  ) => {
    if (!uci || uci.length < 4) return null;
    const fromSq = uci.slice(0, 2);
    const toSq = uci.slice(2, 4);

    // Strictly validate that this arrow is a legal move on the current board FEN
    const isLegal = chess
      .moves({ square: fromSq as Square, verbose: true })
      .some((m) => m.to === toSq);
    if (!isLegal) return null;

    const p1 = getSvgCenter(fromSq, orientation);
    const p2 = getSvgCenter(toSq, orientation);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return null;

    const startX = p1.x + (dx / len) * 14;
    const startY = p1.y + (dy / len) * 14;
    const endX = p2.x - (dx / len) * 28;
    const endY = p2.y - (dy / len) * 28;

    return (
      <line
        key={`${markerId}-${orientation}`}
        x1={startX}
        y1={startY}
        x2={endX}
        y2={endY}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        opacity={opacity}
        markerEnd={`url(#${markerId})`}
      />
    );
  };

  const squares: React.ReactNode[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const boardRow = orientation === 'w' ? r : 7 - r;
      const boardCol = orientation === 'w' ? c : 7 - c;
      const sqName = FILES[boardCol] + (8 - boardRow);
      const isLight = (boardRow + boardCol) % 2 === 0;
      const piece = board[boardRow][boardCol];
      const isSelected = selectedSquare === sqName;
      const isLast = lastMove && (lastMove.from === sqName || lastMove.to === sqName);
      const isMovedDestination = lastMove?.to === sqName && slideOffset !== null;
      const isLegalTarget = legalTargets.has(sqName);
      const isKingInCheck = inCheck && piece?.type === 'k' && piece.color === turn;
      const isThreatened = threatenedSquares.includes(sqName);
      const isHintSquare = hintSquare === sqName;

      let bgColor = isLight ? 'var(--board-light)' : 'var(--board-dark)';
      if (isLast) {
        bgColor = isLight ? 'var(--board-last-light)' : 'var(--board-last-dark)';
      }
      if (isSelected) {
        bgColor = 'var(--board-selected)';
      }

      const coordColor = isLight ? 'var(--board-dark)' : 'var(--board-light)';
      const showBadge = lastMove?.to === sqName && lastMoveCategory;
      const badgeCat = showBadge ? MOVE_CATEGORIES[lastMoveCategory] : null;
      const isCriticalBadge =
        lastMoveCategory === 'brilliant' ||
        lastMoveCategory === 'blunder' ||
        lastMoveCategory === 'great';

      squares.push(
        <div
          key={sqName}
          onClick={() => handleSquareClick(sqName)}
          onContextMenu={(e) => e.preventDefault()}
          onMouseDown={(e) => handleRightMouseDown(e, sqName)}
          onMouseUp={(e) => handleRightMouseUp(e, sqName)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleDrop(e, sqName)}
          className={`relative flex items-center justify-center select-none transition-colors duration-150 ${
            interactive ? 'cursor-pointer' : 'cursor-default'
          } ${isKingInCheck ? 'square-check' : ''}`}
          style={{ backgroundColor: bgColor }}
        >
          {userHighlights[sqName] && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ backgroundColor: userHighlights[sqName], opacity: 0.45 }}
            />
          )}
          {c === 0 && (
            <span
              className="absolute top-0.5 left-1 text-[10px] font-bold leading-none pointer-events-none"
              style={{ color: coordColor }}
            >
              {8 - boardRow}
            </span>
          )}
          {r === 7 && (
            <span
              className="absolute bottom-0.5 right-1 text-[10px] font-bold leading-none pointer-events-none"
              style={{ color: coordColor }}
            >
              {FILES[boardCol]}
            </span>
          )}

          {isLegalTarget && !piece && (
            <div
              className="w-[30%] h-[30%] rounded-full pointer-events-none"
              style={{ backgroundColor: 'oklch(0.15 0.01 85 / 0.28)' }}
            />
          )}
          {isLegalTarget && piece && (
            <div
              className="absolute inset-[6%] rounded-full pointer-events-none"
              style={{ border: '4px solid oklch(0.15 0.01 85 / 0.30)' }}
            />
          )}

          {isThreatened && (
            <div
              className="absolute inset-[3%] rounded-[4px] pointer-events-none z-10"
              style={{
                border: '3px solid oklch(0.62 0.22 25 / 0.88)',
                boxShadow: 'inset 0 0 10px oklch(0.62 0.22 25 / 0.35)',
              }}
              title="Bidak ini sedang terancam dan tidak dijaga!"
            />
          )}

          {isHintSquare && (
            <div
              className="absolute inset-[3%] rounded-[4px] pointer-events-none z-10 animate-pulse"
              style={{
                border: '3px solid oklch(0.84 0.18 88)',
                boxShadow: 'inset 0 0 12px oklch(0.84 0.18 88 / 0.45)',
              }}
              title="Petunjuk Coach: coba gerakkan bidak ini!"
            />
          )}

          {piece && (
            <div
              key={
                isMovedDestination
                  ? `moved-${sqName}-${lastMove?.ply ?? 0}-${piece.color}${piece.type}`
                  : `${sqName}-${piece.color}${piece.type}`
              }
              draggable={interactive && piece.color === turn}
              onDragStart={(e) => handleDragStart(e, sqName)}
              className={`w-[88%] h-[88%] z-10 pointer-events-auto piece-drop-shadow ${
                isMovedDestination ? 'piece-glide' : ''
              }`}
              style={
                isMovedDestination && slideOffset
                  ? ({
                      '--slide-x': `${slideOffset.dxPct}%`,
                      '--slide-y': `${slideOffset.dyPct}%`,
                    } as React.CSSProperties)
                  : undefined
              }
              dangerouslySetInnerHTML={{ __html: PIECE_SVGS[piece.color + piece.type] }}
            />
          )}

          {badgeCat && (
            <div
              key={`badge-${sqName}-${lastMove?.ply ?? 0}-${badgeCat.key}`}
              className={`move-badge-pop absolute -top-1.5 -right-1.5 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center z-30 pointer-events-none ${
                isCriticalBadge ? 'badge-ring-pulse' : ''
              }`}
              style={{
                backgroundColor: badgeCat.bg,
                color: badgeCat.fg,
                boxShadow: `0 2px 0 ${badgeCat.bgDark}, 0 4px 10px oklch(0.08 0.005 85 / 0.55)`,
                border: '2px solid var(--bg-canvas)',
              }}
              title={badgeCat.label}
            >
              <span
                className="w-4 h-4 block"
                dangerouslySetInnerHTML={{ __html: badgeCat.svgIcon }}
              />
            </div>
          )}
        </div>
      );
    }
  }

  return (
    <div className="board-frame w-full">
      <div className="relative w-full aspect-square rounded-[5px] overflow-hidden">
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">{squares}</div>

        {/* SVG Engine Arrows Overlay */}
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        >
          <defs>
            <marker
              id="sf-best"
              markerUnits="userSpaceOnUse"
              markerWidth="36"
              markerHeight="36"
              refX="14"
              refY="18"
              orient="auto"
            >
              <polygon points="4 4, 34 18, 4 32" fill="oklch(0.69 0.165 130)" />
            </marker>
            <marker
              id="sf-alt"
              markerUnits="userSpaceOnUse"
              markerWidth="30"
              markerHeight="30"
              refX="12"
              refY="15"
              orient="auto"
            >
              <polygon points="3 4, 28 15, 3 26" fill="oklch(0.68 0.13 230)" />
            </marker>
            <marker
              id="user-arrow"
              markerUnits="userSpaceOnUse"
              markerWidth="34"
              markerHeight="34"
              refX="14"
              refY="17"
              orient="auto"
            >
              <polygon points="4 4, 32 17, 4 30" fill="oklch(0.78 0.17 75)" />
            </marker>
          </defs>
          {showAltArrow &&
            engineLines[1] &&
            renderArrow(engineLines[1].bestMoveUci, 'oklch(0.68 0.13 230)', 'sf-alt', 11, 0.72)}
          {showBestArrow &&
            engineLines[0] &&
            renderArrow(engineLines[0].bestMoveUci, 'oklch(0.69 0.165 130)', 'sf-best', 15, 0.90)}
          {userArrows.map((a, idx) => renderCustomArrow(a.from, a.to, a.color, idx))}
        </svg>

        {/* Promotion Picker Overlay */}
        {pendingPromo && (
          <div
            className="absolute inset-0 flex items-center justify-center z-30"
            style={{ backgroundColor: 'oklch(0.12 0.005 85 / 0.80)' }}
          >
            <div className="chess-surface p-4 text-center coach-enter">
              <p className="text-xs font-semibold mb-3" style={{ color: 'var(--text-secondary)' }}>
                Pilih Promosi Pion
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(['q', 'r', 'b', 'n'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      onMove(pendingPromo.from, pendingPromo.to, p);
                      setPendingPromo(null);
                    }}
                    className="w-14 h-14 p-1.5 rounded-[8px] chess-btn-secondary cursor-pointer"
                    dangerouslySetInnerHTML={{ __html: PIECE_SVGS[pendingPromo.color + p] }}
                  />
                ))}
              </div>
              <button
                onClick={() => setPendingPromo(null)}
                className="mt-3 text-xs underline cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
