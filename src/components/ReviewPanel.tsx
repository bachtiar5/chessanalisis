import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Eye,
  ImageDown,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { CATEGORY_ORDER, MOVE_CATEGORIES } from '../data/categories';
import { EvalGraph } from './EvalGraph';
import { ClockGraph } from './ClockGraph';
import { ExplorerTab } from './ExplorerTab';
import { computeFairPlayMetrics, formatEval } from '../services/reviewAnalyzer';
import { REVIEWER_LEVELS, REVIEWER_PROFILES } from '../services/chessCoach';
import type {
  GameMeta,
  GameReviewSummary,
  PieceColor,
  PositionEval,
  ReviewedMove,
  ReviewerEloLevel,
} from '../types/chess';

export interface RetryMistakeState {
  ply: number;
  move: ReviewedMove;
  status: 'asking' | 'wrong' | 'solved';
  triedSan?: string;
}

interface ReviewPanelProps {
  meta: GameMeta;
  currentFen: string;
  moves: Array<{ san: string; color: PieceColor; timeSpentSec?: number }>;
  reviewedMoves: ReviewedMove[];
  summary: GameReviewSummary | null;
  currentPly: number;
  liveEval: PositionEval | null;
  isReviewing: boolean;
  reviewProgress: { current: number; total: number };
  reviewDepth: number;
  reviewerElo: ReviewerEloLevel;
  isAutoPlaying: boolean;
  retryState: RetryMistakeState | null;
  isShowingLine: boolean;
  onReviewDepthChange: (d: number) => void;
  onReviewerEloChange: (elo: ReviewerEloLevel) => void;
  onStartReview: () => void;
  onStopReview: () => void;
  onSelectPly: (ply: number) => void;
  onToggleAutoPlay: () => void;
  onFlipBoard: () => void;
  onPlayEngineMove: (uci: string) => void;
  onStartRetry: (move: ReviewedMove) => void;
  onCancelRetry: () => void;
  onRevealRetrySolution: () => void;
  onShowBestLine: (move: ReviewedMove) => void;
  onStopBestLine: () => void;
  onCopyPgn: () => void;
  onCopyFen: () => void;
  onDownloadAnnotatedPgn: () => void;
  onDownloadReviewCard: () => void;
}

const CoachAvatar: React.FC<{ moodColor?: string }> = ({ moodColor = 'oklch(0.69 0.165 130)' }) => (
  <div
    className="w-12 h-12 rounded-[10px] shrink-0 flex items-center justify-center border border-[var(--border-strong)] relative overflow-hidden"
    style={{
      backgroundColor: 'var(--bg-canvas)',
      boxShadow: 'inset 0 1px 0 oklch(1 0 0 / 0.08), 0 3px 0 oklch(0.13 0.005 85)',
    }}
  >
    <svg viewBox="0 0 48 48" className="w-11 h-11">
      {/* Shoulders */}
      <path d="M8 44c1.5-8 7.5-12 16-12s14.5 4 16 12" fill={moodColor} opacity="0.9" />
      {/* Collar */}
      <path d="M19 32l5 6 5-6" fill="oklch(0.95 0.004 85)" />
      {/* Head */}
      <circle cx="24" cy="20" r="9.5" fill="oklch(0.86 0.05 70)" />
      {/* Hair */}
      <path d="M14.5 19c.5-7 5-10.5 9.5-10.5s9 3.5 9.5 10.5c-2.5-3-5.5-4.5-9.5-4.5s-7 1.5-9.5 4.5z" fill="oklch(0.32 0.03 55)" />
      {/* Glasses */}
      <rect x="16.5" y="18.2" width="6" height="4.2" rx="1.5" fill="none" stroke="oklch(0.22 0.01 85)" strokeWidth="1.5" />
      <rect x="25.5" y="18.2" width="6" height="4.2" rx="1.5" fill="none" stroke="oklch(0.22 0.01 85)" strokeWidth="1.5" />
      <line x1="22.5" y1="20.2" x2="25.5" y2="20.2" stroke="oklch(0.22 0.01 85)" strokeWidth="1.5" />
      {/* Smile */}
      <path d="M20.5 25c1.8 1.6 5.2 1.6 7 0" fill="none" stroke="oklch(0.26 0.02 55)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  </div>
);

export const ReviewPanel: React.FC<ReviewPanelProps> = ({
  meta,
  currentFen,
  moves,
  reviewedMoves,
  summary,
  currentPly,
  liveEval,
  isReviewing,
  reviewProgress,
  reviewDepth,
  reviewerElo,
  isAutoPlaying,
  retryState,
  isShowingLine,
  onReviewDepthChange,
  onReviewerEloChange,
  onStartReview,
  onStopReview,
  onSelectPly,
  onToggleAutoPlay,
  onFlipBoard,
  onPlayEngineMove,
  onStartRetry,
  onCancelRetry,
  onRevealRetrySolution,
  onShowBestLine,
  onStopBestLine,
  onCopyPgn,
  onCopyFen,
  onDownloadAnnotatedPgn,
  onDownloadReviewCard,
}) => {
  const [activeTab, setActiveTab] = useState<'review' | 'analysis' | 'explorer' | 'fairplay'>('review');
  const [fairPlayTarget, setFairPlayTarget] = useState<PieceColor>('b');
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement>(null);
  const moveListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = moveListRef.current;
    const activeEl = activeMoveRef.current;
    if (!container || !activeEl) return;
    const top = activeEl.offsetTop;
    const bottom = top + activeEl.offsetHeight;
    if (top < container.scrollTop) {
      container.scrollTop = top - 8;
    } else if (bottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = bottom - container.clientHeight + 8;
    }
  }, [currentPly, activeTab]);

  const currentReviewedMove = currentPly > 0 ? reviewedMoves[currentPly - 1] ?? null : null;
  const currentCat = currentReviewedMove ? MOVE_CATEGORIES[currentReviewedMove.category] : null;
  const fairPlay = computeFairPlayMetrics(reviewedMoves, fairPlayTarget);

  const keyMoments = reviewedMoves.filter((m) =>
    ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(m.category)
  );

  const handleCopy = (kind: 'pgn' | 'fen') => {
    if (kind === 'pgn') onCopyPgn();
    else onCopyFen();
    setCopiedLabel(kind.toUpperCase());
    setTimeout(() => setCopiedLabel(null), 1400);
  };

  const movePairs: Array<{
    num: number;
    white?: { ply: number; san: string; review?: ReviewedMove };
    black?: { ply: number; san: string; review?: ReviewedMove };
  }> = [];

  for (let i = 0; i < moves.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      white: { ply: i + 1, san: moves[i].san, review: reviewedMoves[i] },
      black: moves[i + 1]
        ? { ply: i + 2, san: moves[i + 1].san, review: reviewedMoves[i + 1] }
        : undefined,
    });
  }

  const progressPct =
    reviewProgress.total > 0 ? Math.round((reviewProgress.current / reviewProgress.total) * 100) : 0;

  return (
    <aside className="chess-surface flex flex-col lg:h-[calc(100vh-5.5rem)] overflow-hidden">
      {/* Top Tabs */}
      <div
        className="grid grid-cols-4 border-b border-[var(--border-subtle)]"
        style={{ backgroundColor: 'var(--bg-elevated)' }}
      >
        {[
          { id: 'review', label: 'Review', icon: Sparkles },
          { id: 'analysis', label: 'Analisis', icon: Cpu },
          { id: 'explorer', label: 'Explorer', icon: BookOpen },
          { id: 'fairplay', label: 'Fair-Play', icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`flex items-center justify-center gap-1.5 py-3 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent-green)] text-[var(--text-primary)] bg-[var(--bg-panel)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {activeTab === 'review' && (
          <>
            {/* Retry Mistake Interactive Trainer Banner */}
            {retryState && (
              <div
                className="coach-enter p-3 rounded-[10px] border space-y-2"
                style={{
                  backgroundColor:
                    retryState.status === 'solved'
                      ? 'oklch(0.30 0.08 130)'
                      : retryState.status === 'wrong'
                      ? 'oklch(0.30 0.09 25)'
                      : 'oklch(0.28 0.05 220)',
                  borderColor:
                    retryState.status === 'solved'
                      ? 'var(--accent-green)'
                      : retryState.status === 'wrong'
                      ? 'oklch(0.56 0.21 25)'
                      : 'oklch(0.62 0.11 220)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                    {retryState.status === 'solved' ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--accent-green)]" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                    )}
                    <span>
                      {retryState.status === 'solved'
                        ? `Tepat! ${retryState.move.bestMoveSan} adalah langkah terbaik`
                        : retryState.status === 'wrong'
                        ? `${retryState.triedSan} kurang tepat — coba lagi!`
                        : `Mode Latihan: Temukan langkah lebih baik dari ${retryState.move.san}`}
                    </span>
                  </div>
                  <button
                    onClick={onCancelRetry}
                    className="p-1 rounded hover:bg-black/20 text-[var(--text-secondary)] cursor-pointer"
                    title="Keluar Mode Latihan"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span>
                    {retryState.status === 'solved'
                      ? 'Mantap! Klik Kembali untuk lanjut menelusuri game.'
                      : 'Gerakkan bidak langsung di papan (panah engine disembunyikan).'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {retryState.status !== 'solved' && (
                      <button
                        onClick={onRevealRetrySolution}
                        className="px-2 py-1 rounded bg-black/25 hover:bg-black/40 font-bold text-[var(--text-primary)] cursor-pointer"
                      >
                        Lihat Jawaban
                      </button>
                    )}
                    <button
                      onClick={onCancelRetry}
                      className="px-2 py-1 rounded bg-[var(--bg-panel)] hover:bg-[var(--bg-hover)] font-bold text-[var(--text-primary)] cursor-pointer"
                    >
                      Selesai
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Chess.com Coach Avatar + Fixed-Height Speech Bubble (prevents buttons below from jumping) */}
            <div className="flex items-start gap-3">
              <CoachAvatar moodColor={currentCat?.bg} />
              <div
                key={`coach-${currentPly}-${currentReviewedMove?.category ?? 'idle'}`}
                className="coach-enter chess-elevated p-3 flex-1 min-w-0 h-[132px] flex flex-col justify-between overflow-hidden"
              >
                {currentReviewedMove && currentCat ? (
                  <>
                    <div className="space-y-1.5 overflow-y-auto pr-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: currentCat.bg,
                              color: currentCat.fg,
                              boxShadow: `0 2px 0 ${currentCat.bgDark}`,
                            }}
                          >
                            <span
                              className="w-3.5 h-3.5 block"
                              dangerouslySetInnerHTML={{ __html: currentCat.svgIcon }}
                            />
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[var(--text-primary)] truncate leading-tight">
                              {currentReviewedMove.san}{' '}
                              <span style={{ color: currentCat.textColor }}>{currentCat.label}</span>
                            </div>
                            {currentReviewedMove.coachTag && (
                              <div className="text-[10px] font-semibold text-[var(--text-muted)] truncate">
                                {currentReviewedMove.coachTag} • Coach {REVIEWER_PROFILES[reviewerElo].shortLabel}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="font-mono-chess text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-secondary)] shrink-0">
                          {formatEval(currentReviewedMove.evalAfterCp, currentReviewedMove.mateAfter)}
                        </span>
                      </div>
                      <p className="text-xs leading-snug text-[var(--text-secondary)]">
                        {currentReviewedMove.comment}
                      </p>
                    </div>
                    {currentReviewedMove.bestMoveUci &&
                      currentReviewedMove.bestMoveSan &&
                      currentReviewedMove.bestMoveSan !== currentReviewedMove.san &&
                      ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(
                        currentReviewedMove.category
                      ) && (
                        <div className="pt-1.5 mt-1 flex items-center justify-between gap-1.5 text-xs border-t border-[var(--border-subtle)] shrink-0">
                          <span className="text-[var(--text-muted)] truncate">
                            Terbaik:{' '}
                            <strong className="font-mono-chess text-[var(--accent-green)]">
                              {currentReviewedMove.bestMoveSan}
                            </strong>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {currentReviewedMove.bestPvUci.length > 0 && (
                              <button
                                onClick={() =>
                                  isShowingLine ? onStopBestLine() : onShowBestLine(currentReviewedMove)
                                }
                                className="px-2 py-0.5 rounded-[6px] text-[11px] font-bold chess-btn-secondary flex items-center gap-1 cursor-pointer"
                                style={{ color: 'oklch(0.75 0.13 220)' }}
                                title="Putar animasi 4 langkah terbaik di papan"
                              >
                                <Eye className="w-3 h-3" />
                                {isShowingLine ? 'Kembali' : 'Lihat Garis'}
                              </button>
                            )}
                            <button
                              onClick={() => onStartRetry(currentReviewedMove)}
                              className="px-2 py-0.5 rounded-[6px] text-[11px] font-bold chess-btn-secondary flex items-center gap-1 cursor-pointer"
                              style={{ color: 'var(--accent-green)' }}
                              title="Latih ulang posisi ini tanpa bantuan panah engine"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Coba Ulang
                            </button>
                          </div>
                        </div>
                      )}
                  </>
                ) : (
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      {isReviewing
                        ? `Memindai langkah ${reviewProgress.current}/${reviewProgress.total}...`
                        : meta.opening || summary?.openingName || 'Coach Stockfish 19 Siap'}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {moves.length > 0
                        ? reviewedMoves.length > 0
                          ? 'Gunakan tombol "Langkah Berikutnya" atau panah ← → untuk menelusuri Brilliant, Book, dan Blunder.'
                          : 'Klik "Jalankan Full Review" untuk mulai menganalisis setiap langkah dengan Stockfish 19 NNUE.'
                        : 'Import game dari Chess.com, Lichess, PGN, atau gerakkan bidak langsung di papan.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Guided Step-Through CTA when reviewed */}
            {reviewedMoves.length > 0 && !isReviewing && (
              <button
                onClick={() => {
                  const next = currentPly >= moves.length ? 1 : currentPly + 1;
                  onSelectPly(next);
                }}
                className="chess-btn-primary w-full py-2.5 px-4 rounded-[8px] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {currentPly === 0
                    ? 'Mulai Review Langkah #1'
                    : currentPly >= moves.length
                    ? 'Ulangi dari Langkah #1'
                    : `Langkah Berikutnya (${currentPly + 1}/${moves.length})`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {/* Review Controls + Target Elo & Depth Selectors */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                    Level Reviewer (Target Elo)
                  </label>
                  <select
                    value={reviewerElo}
                    onChange={(e) => onReviewerEloChange(Number(e.target.value) as ReviewerEloLevel)}
                    disabled={isReviewing}
                    className="w-full px-2.5 py-1.5 rounded-[8px] text-xs font-semibold border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-green)]"
                    style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
                    title={REVIEWER_PROFILES[reviewerElo].description}
                  >
                    {REVIEWER_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {REVIEWER_PROFILES[lvl].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-[var(--text-muted)]">
                    Kedalaman Engine
                  </label>
                  <select
                    value={reviewDepth}
                    onChange={(e) => onReviewDepthChange(Number(e.target.value))}
                    disabled={isReviewing}
                    className="w-full px-2.5 py-1.5 rounded-[8px] text-xs font-semibold border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-green)]"
                    style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
                  >
                    <option value={12}>Cepat (Depth 12)</option>
                    <option value={14}>Standar (Depth 14)</option>
                    <option value={16}>Rata Kanan (Depth 16)</option>
                    <option value={18}>Ultra Deep (Depth 18)</option>
                  </select>
                </div>
              </div>

              {isReviewing ? (
                <button
                  onClick={onStopReview}
                  className="w-full py-2 px-3 rounded-[8px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border"
                  style={{
                    backgroundColor: 'oklch(0.35 0.10 25)',
                    borderColor: 'oklch(0.55 0.18 25)',
                    color: 'oklch(0.96 0.01 25)',
                  }}
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop ({progressPct}%)
                </button>
              ) : (
                <button
                  onClick={onStartReview}
                  disabled={moves.length === 0}
                  className={`${
                    reviewedMoves.length > 0 ? 'chess-btn-secondary' : 'chess-btn-primary'
                  } w-full py-2 px-3 rounded-[8px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {reviewedMoves.length > 0 ? 'Review Ulang' : 'Jalankan Full Review'}
                </button>
              )}
            </div>

            {isReviewing && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono-chess text-[var(--text-muted)]">
                  <span>Stockfish 19 NNUE berjalan live...</span>
                  <span>
                    {reviewProgress.current}/{reviewProgress.total}
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <div
                    className="h-full review-progress-bar"
                    style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-green)' }}
                  />
                </div>
              </div>
            )}

            {/* Key Moments Quick Jump Strip */}
            {keyMoments.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[var(--text-muted)]">
                  Momen Krusial ({keyMoments.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {keyMoments.slice(0, 10).map((m) => {
                    const cat = MOVE_CATEGORIES[m.category];
                    const isSelected = currentPly === m.ply;
                    return (
                      <button
                        key={m.ply}
                        onClick={() => onSelectPly(m.ply)}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] text-[11px] font-mono-chess font-bold transition-transform active:scale-95 cursor-pointer"
                        style={{
                          backgroundColor: isSelected ? cat.bg : 'var(--bg-elevated)',
                          color: isSelected ? cat.fg : cat.textColor,
                          border: `1px solid ${cat.bg}`,
                        }}
                        title={`${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san} (${cat.label})`}
                      >
                        <span
                          className="w-3.5 h-3.5 block"
                          dangerouslySetInnerHTML={{ __html: cat.svgIcon }}
                        />
                        <span>
                          {m.moveNumber}
                          {m.color === 'w' ? '.' : '...'} {m.san}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* PGN Metadata Strip (Time Control, Termination, Date) */}
            {(meta.timeControlLabel || meta.termination || meta.date) && (
              <div className="px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span className="font-semibold text-[var(--text-secondary)] truncate">
                  {meta.termination || meta.event || 'Pertandingan'}
                </span>
                <span className="font-mono-chess shrink-0">
                  {[meta.timeControlLabel, meta.date].filter(Boolean).join(' • ')}
                </span>
              </div>
            )}

            {/* Accuracy Scorecards + Chessigma-style Elo Overperformance Badges */}
            {(() => {
              const wReal = meta.whiteElo ? parseInt(meta.whiteElo, 10) : NaN;
              const bReal = meta.blackElo ? parseInt(meta.blackElo, 10) : NaN;
              const wDelta =
                summary?.whiteEstElo && Number.isFinite(wReal)
                  ? summary.whiteEstElo - wReal
                  : 0;
              const bDelta =
                summary?.blackEstElo && Number.isFinite(bReal)
                  ? summary.blackEstElo - bReal
                  : 0;
              return (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="chess-elevated p-3 text-center relative">
                    {wDelta >= 250 && reviewedMoves.length > 0 && (
                      <span
                        className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full font-mono-chess text-[9px] font-extrabold"
                        style={{
                          backgroundColor: wDelta >= 450 ? 'oklch(0.68 0.14 190)' : 'var(--accent-green)',
                          color: 'oklch(0.14 0.02 130)',
                        }}
                      >
                        +{Math.round(wDelta / 50) * 50} ELO!
                      </span>
                    )}
                    <div className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                      {meta.whiteName}
                    </div>
                    <div
                      className="mt-1.5 inline-block px-3.5 py-1 rounded-[7px] font-mono-chess text-lg font-extrabold bg-[oklch(0.95_0.004_85)] text-[oklch(0.18_0.005_85)]"
                      style={{ boxShadow: '0 2px 0 oklch(0.75 0.005 85)' }}
                    >
                      {summary && reviewedMoves.length > 0 ? `${summary.whiteAccuracy.toFixed(1)}%` : '—'}
                    </div>
                    <div className="mt-1.5 text-[11px] text-[var(--text-muted)] font-mono-chess">
                      {meta.whiteElo ? `${meta.whiteElo} → ` : 'Est. '}
                      <strong className="text-[var(--text-secondary)]">{summary?.whiteEstElo || '—'}</strong>
                      {summary && reviewedMoves.length > 0 ? ` • ACPL ${summary.whiteAcpl}` : ''}
                    </div>
                  </div>

                  <div className="chess-elevated p-3 text-center relative">
                    {bDelta >= 250 && reviewedMoves.length > 0 && (
                      <span
                        className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full font-mono-chess text-[9px] font-extrabold"
                        style={{
                          backgroundColor: bDelta >= 450 ? 'oklch(0.68 0.14 190)' : 'var(--accent-green)',
                          color: 'oklch(0.14 0.02 130)',
                        }}
                      >
                        +{Math.round(bDelta / 50) * 50} ELO!
                      </span>
                    )}
                    <div className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                      {meta.blackName}
                    </div>
                    <div
                      className="mt-1.5 inline-block px-3.5 py-1 rounded-[7px] font-mono-chess text-lg font-extrabold bg-[oklch(0.17_0.005_85)] text-[oklch(0.95_0.004_85)] border border-[var(--border-strong)]"
                      style={{ boxShadow: '0 2px 0 oklch(0.10 0.005 85)' }}
                    >
                      {summary && reviewedMoves.length > 0 ? `${summary.blackAccuracy.toFixed(1)}%` : '—'}
                    </div>
                    <div className="mt-1.5 text-[11px] text-[var(--text-muted)] font-mono-chess">
                      {meta.blackElo ? `${meta.blackElo} → ` : 'Est. '}
                      <strong className="text-[var(--text-secondary)]">{summary?.blackEstElo || '—'}</strong>
                      {summary && reviewedMoves.length > 0 ? ` • ACPL ${summary.blackAcpl}` : ''}
                    </div>
                  </div>
                </div>
              );
            })()}
            {summary && reviewedMoves.length > 0 && (
              <div className="text-[10px] text-center text-[var(--text-muted)] font-mono-chess -mt-1.5">
                Lichess Volatility+Harmonic Accuracy •{' '}
                {summary.eloAnchored ? 'Elo terkalibrasi rating PGN' : 'Elo estimasi unrated (ACPL + Akurasi)'}
              </div>
            )}

            {/* Phase Accuracy Breakdown (Opening / Middlegame / Endgame) */}
            {summary && reviewedMoves.length > 0 && (
              <div className="chess-elevated p-2.5">
                <div className="grid grid-cols-3 text-center gap-1.5 text-[11px]">
                  {[
                    { label: 'Opening', w: summary.phaseAccuracy.w.opening, b: summary.phaseAccuracy.b.opening },
                    { label: 'Middlegame', w: summary.phaseAccuracy.w.middlegame, b: summary.phaseAccuracy.b.middlegame },
                    { label: 'Endgame', w: summary.phaseAccuracy.w.endgame, b: summary.phaseAccuracy.b.endgame },
                  ].map((p) => (
                    <div key={p.label} className="p-1.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                      <div className="text-[10px] text-[var(--text-muted)] font-semibold">{p.label}</div>
                      <div className="font-mono-chess text-[11px] font-bold mt-0.5 flex items-center justify-center gap-1.5">
                        <span className="text-[oklch(0.95_0.004_85)]">{p.w !== null ? `${Math.round(p.w)}%` : '—'}</span>
                        <span className="text-[var(--text-muted)]">/</span>
                        <span className="text-[var(--text-secondary)]">{p.b !== null ? `${Math.round(p.b)}%` : '—'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Advantage Eval Graph + Clock Graph */}
            <EvalGraph moves={reviewedMoves} currentPly={currentPly} onSelectPly={onSelectPly} />
            <ClockGraph
              moves={moves}
              reviewedMoves={reviewedMoves}
              currentPly={currentPly}
              onSelectPly={onSelectPly}
            />

            {/* Export Annotated PGN + Shareable PNG Card */}
            {reviewedMoves.length > 0 && !isReviewing && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onDownloadReviewCard}
                  className="py-2 px-2.5 rounded-[8px] text-xs font-bold chess-btn-secondary flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ImageDown className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                  Kartu PNG
                </button>
                <button
                  onClick={onDownloadAnnotatedPgn}
                  className="py-2 px-2.5 rounded-[8px] text-xs font-bold chess-btn-secondary flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                  PGN Coach
                </button>
              </div>
            )}

            {/* 10 Classification Breakdown with Crisp SVG Badges */}
            <div className="chess-elevated p-3">
              <div className="grid grid-cols-3 text-[11px] font-bold text-[var(--text-muted)] pb-2 mb-1.5 border-b border-[var(--border-subtle)]">
                <span>Putih</span>
                <span className="text-center">Klasifikasi</span>
                <span className="text-right">Hitam</span>
              </div>
              <div className="space-y-1">
                {CATEGORY_ORDER.map((key) => {
                  const cat = MOVE_CATEGORIES[key];
                  const wCount = summary?.counts.w[key] ?? 0;
                  const bCount = summary?.counts.b[key] ?? 0;
                  return (
                    <div
                      key={key}
                      className="grid grid-cols-3 items-center py-1 px-1.5 rounded-[6px] hover:bg-[var(--bg-hover)] text-xs transition-colors"
                    >
                      <span
                        className="font-mono-chess font-bold"
                        style={{ color: wCount > 0 ? cat.textColor : 'var(--text-muted)' }}
                      >
                        {wCount}
                      </span>
                      <div className="flex items-center justify-center gap-2">
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: cat.bg,
                            color: cat.fg,
                            boxShadow: `0 1.5px 0 ${cat.bgDark}`,
                          }}
                        >
                          <span
                            className="w-3 h-3 block"
                            dangerouslySetInnerHTML={{ __html: cat.svgIcon }}
                          />
                        </span>
                        <span className="text-[var(--text-secondary)] font-semibold w-20 text-left">
                          {cat.label}
                        </span>
                      </div>
                      <span
                        className="text-right font-mono-chess font-bold"
                        style={{ color: bCount > 0 ? cat.textColor : 'var(--text-muted)' }}
                      >
                        {bCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Analysis Tab */}
        {activeTab === 'analysis' && (
          <>
            <div className="chess-elevated p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
                  <Activity className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                  <span>
                    {liveEval?.source === 'cloud' ? 'Lichess Cloud Eval' : 'Stockfish 19 NNUE'}
                  </span>
                </div>
                <span className="font-mono-chess text-[11px] text-[var(--text-muted)]">
                  Depth {liveEval?.depth ?? 0}
                  {liveEval?.nps ? ` • ${Math.round(liveEval.nps / 1000)}k n/s` : ''}
                </span>
              </div>

              <div className="space-y-1.5">
                {liveEval && liveEval.lines.length > 0 ? (
                  liveEval.lines.slice(0, 3).map((line) => {
                    const scoreStr = formatEval(line.cp, line.mate);
                    const isPos = line.cp >= 0;
                    return (
                      <button
                        key={line.multipv}
                        onClick={() => onPlayEngineMove(line.bestMoveUci)}
                        className="w-full text-left flex items-center gap-2 p-2 rounded-[6px] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-canvas)' }}
                        title="Klik untuk menjalankan langkah ini"
                      >
                        <span
                          className="shrink-0 w-12 text-center py-0.5 rounded text-[11px] font-mono-chess font-bold"
                          style={{
                            backgroundColor: isPos ? 'oklch(0.95 0.004 85)' : 'oklch(0.28 0.005 85)',
                            color: isPos ? 'oklch(0.18 0.005 85)' : 'oklch(0.95 0.004 85)',
                          }}
                        >
                          {scoreStr}
                        </span>
                        <span className="font-mono-chess text-xs text-[var(--text-secondary)] truncate">
                          {(line.pvSan.length > 0 ? line.pvSan : line.pvUci).slice(0, 6).join(' ')}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="text-xs text-[var(--text-muted)] py-2 text-center">
                    {liveEval && liveEval.depth === 0 && liveEval.mate === 0
                      ? 'Skakmat — permainan selesai.'
                      : liveEval && liveEval.depth === 0
                      ? 'Permainan berakhir (Remis / Tidak ada langkah legal).'
                      : 'Menghitung garis terbaik...'}
                  </div>
                )}
              </div>
            </div>

            {/* 2-column Chess.com Move List */}
            <div className="chess-elevated overflow-hidden">
              <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--text-secondary)]">Daftar Langkah</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleCopy('pgn')}
                    className="px-2 py-1 rounded text-[11px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-muted)] flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedLabel === 'PGN' ? 'Tersalin!' : 'PGN'}
                  </button>
                  <button
                    onClick={() => handleCopy('fen')}
                    className="px-2 py-1 rounded text-[11px] font-semibold hover:bg-[var(--bg-hover)] text-[var(--text-muted)] flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedLabel === 'FEN' ? 'Tersalin!' : 'FEN'}
                  </button>
                </div>
              </div>

              <div ref={moveListRef} className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {movePairs.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                    Belum ada langkah.
                  </div>
                ) : (
                  movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[2.4rem_1fr_1fr] items-center text-xs font-mono-chess"
                    >
                      <span className="px-2.5 py-1.5 text-[var(--text-muted)]">{pair.num}.</span>
                      {[pair.white, pair.black].map((side, idx) => {
                        if (!side) return <span key={idx} />;
                        const isActive = currentPly === side.ply;
                        const cat = side.review ? MOVE_CATEGORIES[side.review.category] : null;
                        return (
                          <button
                            key={side.ply}
                            ref={isActive ? activeMoveRef : undefined}
                            onClick={() => onSelectPly(side.ply)}
                            className={`flex items-center justify-between px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)] font-bold'
                                : 'hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                            }`}
                          >
                            <span>{side.san}</span>
                            {cat && (
                              <span
                                className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                                style={{ backgroundColor: cat.bg, color: cat.fg }}
                                title={cat.label}
                              >
                                <span
                                  className="w-2.5 h-2.5 block"
                                  dangerouslySetInnerHTML={{ __html: cat.svgIcon }}
                                />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* Explorer & Syzygy Tablebase Tab */}
        {activeTab === 'explorer' && (
          <ExplorerTab currentFen={currentFen} onPlayUci={onPlayEngineMove} />
        )}

        {/* Fair-Play Tab */}
        {activeTab === 'fairplay' && (
          <div className="space-y-3">
            <div className="chess-elevated p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Target Pemeriksaan AI
                </span>
                <div className="flex rounded-[6px] overflow-hidden border border-[var(--border-subtle)] text-xs">
                  <button
                    onClick={() => setFairPlayTarget('w')}
                    className={`px-3 py-1 font-semibold cursor-pointer ${
                      fairPlayTarget === 'w'
                        ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                    }`}
                  >
                    Putih
                  </button>
                  <button
                    onClick={() => setFairPlayTarget('b')}
                    className={`px-3 py-1 font-semibold cursor-pointer ${
                      fairPlayTarget === 'b'
                        ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                    }`}
                  >
                    Hitam
                  </button>
                </div>
              </div>

              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Membandingkan langkah non-trivial terhadap Stockfish 19 NNUE. Langkah buku pembukaan
                dan langkah terpaksa otomatis dikecualikan untuk mencegah false positive.
              </p>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <div className="text-[11px] text-[var(--text-muted)]">Engine Match</div>
                  <div className="font-mono-chess text-base font-bold text-[var(--text-primary)] mt-0.5">
                    {fairPlay.engineMatchPct}%
                  </div>
                </div>
                <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <div className="text-[11px] text-[var(--text-muted)]">Avg CPL</div>
                  <div className="font-mono-chess text-base font-bold text-[var(--text-primary)] mt-0.5">
                    {fairPlay.avgCpl}
                  </div>
                </div>
                <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {fairPlay.avgThinkSec !== null ? 'Rata Mikir' : 'Diabaikan'}
                  </div>
                  <div className="font-mono-chess text-base font-bold text-[var(--text-primary)] mt-0.5">
                    {fairPlay.avgThinkSec !== null ? `${fairPlay.avgThinkSec}s` : fairPlay.filteredCount}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Indikasi Penggunaan Engine
                  </span>
                  <span className="font-mono-chess font-bold text-[var(--text-primary)]">
                    {fairPlay.suspicionScore}%
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden bg-[var(--bg-elevated)]">
                  <div
                    className="h-full review-progress-bar"
                    style={{
                      width: `${fairPlay.suspicionScore}%`,
                      backgroundColor:
                        fairPlay.verdict === 'high'
                          ? 'oklch(0.56 0.21 25)'
                          : fairPlay.verdict === 'suspicious'
                          ? 'oklch(0.76 0.16 70)'
                          : 'var(--accent-green)',
                    }}
                  />
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {fairPlay.verdict === 'waiting' &&
                    `Butuh minimal 12 langkah non-buku/non-terpaksa agar tidak false-detect (${fairPlay.testedCount}/12 teruji).`}
                  {fairPlay.verdict === 'human' &&
                    `Pola langkah (${fairPlay.testedCount} langkah diuji, ACPL ${fairPlay.avgCpl}) terlihat wajar seperti pemain manusia.`}
                  {fairPlay.verdict === 'suspicious' &&
                    `Kecocokan Top-1 tinggi & ACPL sangat rendah (${fairPlay.avgCpl}) di ${fairPlay.testedCount} langkah. Tetap perlu cek beberapa game lain.`}
                  {fairPlay.verdict === 'high' &&
                    `Kecocokan Top-1 Stockfish ekstrem (${fairPlay.engineMatchPct}%) dengan ACPL ${fairPlay.avgCpl} dan 0 blunder. Indikasi kuat bantuan engine.`}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Playback Bar */}
      <div
        className="px-3 py-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1.5"
        style={{ backgroundColor: 'var(--bg-elevated)' }}
      >
        <div className="flex items-center gap-1 flex-1">
          <button
            onClick={() => onSelectPly(0)}
            disabled={currentPly === 0}
            className="flex-1 py-2 rounded-[6px] chess-btn-secondary disabled:opacity-35 flex items-center justify-center cursor-pointer"
            title="Awal (Home)"
          >
            <ChevronFirst className="w-4 h-4" />
          </button>
          <button
            onClick={() => onSelectPly(Math.max(0, currentPly - 1))}
            disabled={currentPly === 0}
            className="flex-1 py-2 rounded-[6px] chess-btn-secondary disabled:opacity-35 flex items-center justify-center cursor-pointer"
            title="Sebelumnya (←)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleAutoPlay}
            disabled={moves.length === 0}
            className="flex-1 py-2 rounded-[6px] chess-btn-secondary disabled:opacity-35 flex items-center justify-center cursor-pointer"
            title="Putar Otomatis (Space)"
          >
            {isAutoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            onClick={() => onSelectPly(Math.min(moves.length, currentPly + 1))}
            disabled={currentPly >= moves.length}
            className="flex-1 py-2 rounded-[6px] chess-btn-secondary disabled:opacity-35 flex items-center justify-center cursor-pointer"
            title="Berikutnya (→)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => onSelectPly(moves.length)}
            disabled={currentPly >= moves.length}
            className="flex-1 py-2 rounded-[6px] chess-btn-secondary disabled:opacity-35 flex items-center justify-center cursor-pointer"
            title="Akhir (End)"
          >
            <ChevronLast className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={onFlipBoard}
          className="px-2.5 py-2 rounded-[6px] chess-btn-secondary cursor-pointer"
          title="Putar Papan (F)"
        >
          <RotateCw className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
