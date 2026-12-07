import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  BarChart3,
  BookOpen,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Download,
  GraduationCap,
  Palette,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { ChessBoard } from './components/ChessBoard';
import { EvalBar } from './components/EvalBar';
import { ReviewPanel, type RetryMistakeState } from './components/ReviewPanel';
import { PracticePanel, type PracticeCoachFeedback } from './components/PracticePanel';
import { ScoutingDashboard } from './components/ScoutingDashboard';
import { ImportModal } from './components/ImportModal';
import { stockfishService } from './engine/stockfishService';
import {
  analyzeFullGame,
  buildAnnotatedPgn,
  buildReviewSummary,
  classifySingleMove,
  formatEval,
  reclassifyFromEvals,
} from './services/reviewAnalyzer';
import { detectGamePhase } from './services/chessCoach';
import {
  BOT_PROFILES,
  findThreatenedSquares,
  pickBotMove,
  type BotEloPreset,
} from './services/botEngine';
import { PRACTICE_LESSONS, type PracticeLesson } from './data/practiceLessons';
import {
  deleteBlunderItem,
  loadBlunderBank,
  markBlunderSolved,
  saveBlundersFromReview,
  type SavedBlunderItem,
} from './services/blunderBank';
import { downloadReviewCardPng } from './utils/reviewCardCanvas';
import { lookupOpening } from './data/openings';
import { soundManager } from './utils/sounds';
import type { ParsedGameResult } from './services/importers';
import type {
  BoardThemeId,
  GameMeta,
  GameReviewSummary,
  PieceColor,
  PositionEval,
  ReviewedMove,
  ReviewerEloLevel,
} from './types/chess';

const DEFAULT_START_FEN = new Chess().fen();
const APP_VERSION = 'v3.1.1';
const LESSONS_STORAGE_KEY = 'checkreview_completed_lessons_v1';

const INITIAL_PRACTICE_FEEDBACK: PracticeCoachFeedback = {
  title: 'Coach Siap Membimbing!',
  tag: 'Mode Latihan Awam',
  comment:
    'Gerakkan bidakmu untuk mulai bermain. Coach akan langsung mengoreksi setiap langkah dan memberi tahu kalau ada bidakmu yang terancam!',
};

interface StoredMove {
  from: string;
  to: string;
  promotion?: string;
  san: string;
  uci: string;
  color: PieceColor;
  fenBefore: string;
  fenAfter: string;
  clockSec?: number;
  timeSpentSec?: number;
}

function formatClockDisplay(sec?: number): string | null {
  if (sec === undefined || !Number.isFinite(sec)) return null;
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = Math.floor(clamped % 60);
  if (clamped < 20) {
    return `${mins}:${rem < 10 ? '0' : ''}${rem}.${Math.floor((clamped % 1) * 10)}`;
  }
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function pickNearestReviewerElo(wElo?: string, bElo?: string): ReviewerEloLevel | null {
  const w = wElo ? parseInt(wElo, 10) : NaN;
  const b = bElo ? parseInt(bElo, 10) : NaN;
  const avg =
    Number.isFinite(w) && Number.isFinite(b)
      ? (w + b) / 2
      : Number.isFinite(w)
      ? w
      : Number.isFinite(b)
      ? b
      : NaN;
  if (!Number.isFinite(avg)) return null;
  const buckets: ReviewerEloLevel[] = [800, 1200, 1600, 2000, 2500, 3200];
  let best = buckets[0];
  let bestDiff = Math.abs(avg - best);
  for (const lvl of buckets) {
    const d = Math.abs(avg - lvl);
    if (d < bestDiff) {
      best = lvl;
      bestDiff = d;
    }
  }
  return best;
}

function getMaterialDiff(fen: string): { whiteAdvantage: number } {
  const chess = new Chess(fen);
  const val: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let diff = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      diff += sq.color === 'w' ? val[sq.type] : -val[sq.type];
    }
  }
  return { whiteAdvantage: diff };
}

export function App() {
  const [appMode, setAppMode] = useState<'analyze' | 'practice' | 'scouting'>('analyze');
  const [practiceSubTab, setPracticeSubTab] = useState<'bot' | 'lessons' | 'blunders'>('bot');
  const [blunderBank, setBlunderBank] = useState<SavedBlunderItem[]>(() => loadBlunderBank());
  const [activeBlunder, setActiveBlunder] = useState<SavedBlunderItem | null>(
    () => loadBlunderBank()[0] ?? null
  );
  const [blunderStatus, setBlunderStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [blunderShowHint, setBlunderShowHint] = useState(false);
  const [pvPreview, setPvPreview] = useState<{
    fens: string[];
    moves: Array<{ from: string; to: string; san: string }>;
    step: number;
  } | null>(null);
  const [botElo, setBotElo] = useState<BotEloPreset>(400);
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [botThinking, setBotThinking] = useState(false);
  const [coachAssist, setCoachAssist] = useState(true);
  const [showThreats, setShowThreats] = useState(true);
  const [hintStage, setHintStage] = useState<0 | 1 | 2>(0);
  const [coachFeedback, setCoachFeedback] = useState<PracticeCoachFeedback>(INITIAL_PRACTICE_FEEDBACK);
  const [activeLesson, setActiveLesson] = useState<PracticeLesson>(PRACTICE_LESSONS[0]);
  const [completedLessons, setCompletedLessons] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LESSONS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [lessonStatus, setLessonStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const [lessonShowHint, setLessonShowHint] = useState(false);

  const [startFen, setStartFen] = useState<string>(DEFAULT_START_FEN);
  const [moves, setMoves] = useState<StoredMove[]>([]);
  const [currentPly, setCurrentPly] = useState<number>(0);
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [boardTheme, setBoardTheme] = useState<BoardThemeId>('classic');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [meta, setMeta] = useState<GameMeta>({
    whiteName: 'Putih',
    blackName: 'Hitam',
    result: '*',
    source: 'manual',
  });

  const [showBestArrow, setShowBestArrow] = useState(true);
  const [showAltArrow, setShowAltArrow] = useState(true);
  const [importOpen, setImportOpen] = useState(false);

  const [liveEval, setLiveEval] = useState<PositionEval | null>(null);
  const [reviewedMoves, setReviewedMoves] = useState<ReviewedMove[]>([]);
  const [reviewSummary, setReviewSummary] = useState<GameReviewSummary | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState({ current: 0, total: 0 });
  const [reviewDepth, setReviewDepth] = useState<number>(16);
  const [reviewerElo, setReviewerElo] = useState<ReviewerEloLevel>(1600);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [retryState, setRetryState] = useState<RetryMistakeState | null>(null);

  const reviewAbortRef = useRef<AbortController | null>(null);
  const reviewEvalsRef = useRef<PositionEval[]>([]);
  const pendingClassifyRef = useRef<{
    plyIndex: number;
    move: StoredMove;
    evalBefore: PositionEval;
  } | null>(null);

  const currentFen = useMemo(() => {
    if (pvPreview && pvPreview.fens[pvPreview.step]) {
      return pvPreview.fens[pvPreview.step];
    }
    if (currentPly === 0) return startFen;
    return moves[currentPly - 1]?.fenAfter ?? startFen;
  }, [pvPreview, startFen, moves, currentPly]);

  const lastMove = useMemo(() => {
    if (pvPreview && pvPreview.step > 0) {
      const pm = pvPreview.moves[pvPreview.step - 1];
      return pm ? { from: pm.from, to: pm.to, ply: 1000 + pvPreview.step } : null;
    }
    if (currentPly === 0) return null;
    const m = moves[currentPly - 1];
    return m ? { from: m.from, to: m.to, ply: currentPly } : null;
  }, [pvPreview, moves, currentPly]);

  const currentReviewMove = currentPly > 0 ? reviewedMoves[currentPly - 1] ?? null : null;
  const material = useMemo(() => getMaterialDiff(currentFen), [currentFen]);

  // Live opening detection (scans backward from currentPly so opening stays visible even after leaving book)
  const currentOpening = useMemo(() => {
    const direct = lookupOpening(currentFen);
    if (direct && direct.name !== 'Starting Position') return direct;
    for (let i = Math.min(currentPly, moves.length) - 1; i >= 0; i--) {
      const found = lookupOpening(moves[i].fenAfter);
      if (found && found.name !== 'Starting Position') return found;
    }
    if (reviewSummary?.openingName && reviewSummary.openingName !== 'Standard Game') {
      return { eco: reviewSummary.openingEco || '', name: reviewSummary.openingName };
    }
    if (meta.opening) return { eco: '', name: meta.opening };
    return null;
  }, [currentFen, currentPly, moves, reviewSummary, meta.opening]);

  const gamePhase = useMemo(() => detectGamePhase(currentFen, currentPly), [currentFen, currentPly]);
  const sideToMove: PieceColor = currentFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const practiceGameOverText = useMemo(() => {
    if (appMode !== 'practice' || practiceSubTab !== 'bot') return null;
    const c = new Chess(currentFen);
    if (!c.isGameOver()) return null;
    if (c.isCheckmate()) {
      const winner = c.turn() === 'w' ? 'b' : 'w';
      return winner === playerColor
        ? 'Skakmat! Kamu Menang! 🎉'
        : `Skakmat! ${BOT_PROFILES[botElo].name} Menang — yuk review kesalahannya!`;
    }
    if (c.isStalemate()) return 'Seri (Pat / Stalemate)!';
    return 'Permainan Berakhir Seri (Remis).';
  }, [appMode, practiceSubTab, currentFen, playerColor, botElo]);

  const practiceThreatSquares = useMemo(() => {
    if (appMode !== 'practice' || practiceSubTab !== 'bot' || !showThreats || practiceGameOverText) {
      return [];
    }
    return findThreatenedSquares(currentFen, playerColor);
  }, [appMode, practiceSubTab, showThreats, practiceGameOverText, currentFen, playerColor]);

  const playSoundForPly = useCallback(
    (ply: number, targetMoves: StoredMove[], targetReviewed: ReviewedMove[]) => {
      if (!soundEnabled || ply <= 0) return;
      const mv = targetMoves[ply - 1];
      if (!mv) return;
      const rev = targetReviewed[ply - 1];

      if (rev?.category === 'brilliant') {
        soundManager.playBrilliant();
      } else if (rev?.category === 'blunder') {
        soundManager.playBlunder();
      } else if (mv.san.includes('+') || mv.san.includes('#')) {
        soundManager.playCheck();
      } else if (mv.san.includes('x')) {
        soundManager.playCapture();
      } else {
        soundManager.playMove();
      }
    },
    [soundEnabled]
  );

  const selectPlyWithSound = useCallback(
    (ply: number) => {
      setIsAutoPlaying(false);
      setRetryState(null);
      setPvPreview(null);
      setCurrentPly(ply);
      playSoundForPly(ply, moves, reviewedMoves);
    },
    [moves, reviewedMoves, playSoundForPly]
  );

  // Animate PV Best Line preview ("Lihat Garis")
  useEffect(() => {
    if (!pvPreview) return;
    if (pvPreview.step >= pvPreview.fens.length - 1) return;
    const timer = window.setTimeout(() => {
      setPvPreview((prev) => (prev ? { ...prev, step: prev.step + 1 } : null));
      soundManager.playMove();
    }, 750);
    return () => window.clearTimeout(timer);
  }, [pvPreview]);

  // Sync sound manager toggle
  useEffect(() => {
    soundManager.enabled = soundEnabled;
  }, [soundEnabled]);

  // Board Win/Loss/Draw Celebration Overlay (triggers on final move of finished games or checkmate)
  const boardGameResult = useMemo((): { winner: 'w' | 'b' | 'draw'; label: string } | null => {
    if (pvPreview || retryState) return null;
    if (appMode === 'practice' && practiceSubTab !== 'bot') return null;

    const c = new Chess(currentFen);
    if (c.isCheckmate()) {
      const winner: 'w' | 'b' = c.turn() === 'w' ? 'b' : 'w';
      const wName = winner === 'w' ? meta.whiteName : meta.blackName;
      return { winner, label: `${wName} Menang • Skakmat` };
    }
    if (c.isStalemate() || c.isDraw()) {
      return { winner: 'draw', label: 'Permainan Seri (Remis)' };
    }
    if (moves.length > 0 && currentPly === moves.length && meta.result !== '*') {
      if (meta.result === '1-0') {
        return { winner: 'w', label: meta.termination || `${meta.whiteName} Menang (1-0)` };
      }
      if (meta.result === '0-1') {
        return { winner: 'b', label: meta.termination || `${meta.blackName} Menang (0-1)` };
      }
      if (meta.result === '1/2-1/2' || meta.result === '½-½') {
        return { winner: 'draw', label: meta.termination || 'Seri (½-½)' };
      }
    }
    return null;
  }, [pvPreview, retryState, appMode, practiceSubTab, currentFen, moves.length, currentPly, meta]);

  // Run live Stockfish 19 evaluation whenever the displayed position changes
  useEffect(() => {
    if (isReviewing || botThinking || (appMode === 'practice' && practiceSubTab !== 'bot')) return;
    let cancelled = false;

    // Instantly hydrate arrows from review cache or Stockfish cache so arrows never flicker or disappear
    const cachedEval =
      (reviewEvalsRef.current[currentPly]?.fen === currentFen
        ? reviewEvalsRef.current[currentPly]
        : null) || stockfishService.getCachedAny(currentFen);

    if (cachedEval) {
      setLiveEval(cachedEval);
    } else {
      setLiveEval(null);
    }

    const tryLiveClassify = (ev: PositionEval) => {
      const pending = pendingClassifyRef.current;
      if (!pending || pending.move.fenAfter !== ev.fen) return;
      if (ev.depth < 8 && ev.source !== 'cloud' && ev.lines.length > 0) return;

      try {
        const reviewed = classifySingleMove(
          pending.plyIndex,
          pending.move,
          pending.evalBefore,
          ev,
          appMode === 'practice' ? 800 : reviewerElo
        );
        setReviewedMoves((prev) => {
          const next = prev.slice(0, pending.plyIndex);
          next[pending.plyIndex] = reviewed;
          return next;
        });
        if (appMode === 'analyze') {
          setReviewSummary((prevSummary) => {
            const dense = [...reviewedMoves.slice(0, pending.plyIndex), reviewed].filter(Boolean);
            return dense.length > 0
              ? buildReviewSummary(dense, '', '', {
                  whiteElo: meta.whiteElo,
                  blackElo: meta.blackElo,
                  result: meta.result,
                  timeClass: meta.timeClass,
                })
              : prevSummary;
          });
        }
        if (appMode === 'practice' && practiceSubTab === 'bot' && pending.move.color === playerColor) {
          const isMistake = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(reviewed.category);
          setCoachFeedback({
            title: `${reviewed.san} — ${reviewed.category.toUpperCase()}`,
            tag: reviewed.coachTag,
            comment: reviewed.comment,
            category: reviewed.category,
            canTakeback: isMistake,
            bestMoveSan: reviewed.bestMoveSan,
          });
        }
      } catch {
        // Ignore transient classification errors on rapid state transitions
      }
    };

    const startLiveSearch = () => {
      stockfishService
        .evaluate(currentFen, {
          depth: 15,
          multiPv: 3,
          useCloud: false,
          onUpdate: (ev) => {
            if (cancelled || ev.fen !== currentFen || ev.lines.length === 0) return;
            setLiveEval((prev) => {
              if (
                prev &&
                prev.fen === ev.fen &&
                ev.lines.length < prev.lines.length &&
                ev.depth <= prev.depth
              ) {
                return prev;
              }
              return ev;
            });
            tryLiveClassify(ev);
          },
        })
        .then((ev) => {
          if (cancelled || ev.fen !== currentFen) return;
          setLiveEval((prev) => {
            if (ev.lines.length === 0 && prev && prev.fen === ev.fen && prev.lines.length > 0) {
              return prev;
            }
            return ev;
          });
          tryLiveClassify(ev);
          if (pendingClassifyRef.current?.move.fenAfter === ev.fen) {
            pendingClassifyRef.current = null;
          }
        })
        .catch(() => {});
    };

    startLiveSearch();

    // Watchdog: if engine hasn't emitted lines within 1.2s on an active position, nudge once
    const retryTimer = window.setTimeout(() => {
      if (cancelled) return;
      const latest = stockfishService.getCachedAny(currentFen);
      if (latest && latest.lines.length > 0) {
        setLiveEval(latest);
        return;
      }
      setLiveEval((prev) => {
        if (prev && prev.fen === currentFen && prev.lines.length > 0) return prev;
        startLiveSearch();
        return prev;
      });
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
    };
  }, [currentFen, currentPly, isReviewing, botThinking, appMode, practiceSubTab, playerColor, reviewerElo, meta.whiteElo, meta.blackElo]);

  // Bot auto-reply effect in Practice -> Play vs Bot mode
  useEffect(() => {
    if (appMode !== 'practice' || practiceSubTab !== 'bot' || isReviewing) return;
    if (currentPly !== moves.length) return;
    const chess = new Chess(currentFen);
    if (chess.isGameOver()) return;
    if (chess.turn() === playerColor) return;

    let cancelled = false;
    setBotThinking(true);
    setHintStage(0);

    const timer = window.setTimeout(async () => {
      try {
        const uci = await pickBotMove(currentFen, botElo);
        if (cancelled || !uci || uci.length < 4) return;
        const c = new Chess(currentFen);
        const res = c.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci[4] || 'q',
        });
        if (!res) return;
        const botMove: StoredMove = {
          from: res.from,
          to: res.to,
          promotion: res.promotion,
          san: res.san,
          uci: `${res.from}${res.to}${res.promotion || ''}`,
          color: res.color,
          fenBefore: currentFen,
          fenAfter: c.fen(),
        };
        setMoves((prev) => {
          const updated = [...prev, botMove];
          setCurrentPly(updated.length);
          playSoundForPly(updated.length, updated, []);
          return updated;
        });
      } finally {
        if (!cancelled) setBotThinking(false);
      }
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setBotThinking(false);
    };
  }, [appMode, practiceSubTab, currentFen, currentPly, moves.length, playerColor, botElo, isReviewing, playSoundForPly]);

  // Auto-play timer
  useEffect(() => {
    if (!isAutoPlaying) return;
    if (currentPly >= moves.length) {
      setIsAutoPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const next = Math.min(moves.length, currentPly + 1);
      setCurrentPly(next);
      playSoundForPly(next, moves, reviewedMoves);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [isAutoPlaying, currentPly, moves, reviewedMoves, playSoundForPly]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        selectPlyWithSound(Math.max(0, currentPly - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        selectPlyWithSound(Math.min(moves.length, currentPly + 1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        selectPlyWithSound(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        selectPlyWithSound(moves.length);
      } else if (e.key === 'f' || e.key === 'F') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      } else if (e.key === ' ') {
        e.preventDefault();
        if (moves.length > 0) setIsAutoPlaying((a) => !a);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moves.length, currentPly, selectPlyWithSound]);

  const runFullReview = useCallback(
    async (
      targetStartFen: string,
      targetMoves: StoredMove[],
      depthToUse: number,
      pgnContext?: {
        whiteElo?: string;
        blackElo?: string;
        result?: string;
        timeClass?: GameMeta['timeClass'];
      },
      targetReviewerElo?: ReviewerEloLevel
    ) => {
      if (targetMoves.length === 0) return;
      reviewAbortRef.current?.abort();
      stockfishService.stop();
      const controller = new AbortController();
      reviewAbortRef.current = controller;

      setIsReviewing(true);
      setIsAutoPlaying(false);
      setRetryState(null);
      setReviewedMoves([]);
      setReviewSummary(null);
      reviewEvalsRef.current = [];
      setReviewProgress({ current: 0, total: targetMoves.length + 1 });

      try {
        const result = await analyzeFullGame(targetStartFen, targetMoves, {
          depth: depthToUse,
          reviewerElo: targetReviewerElo ?? reviewerElo,
          pgnContext,
          signal: controller.signal,
          onProgress: (current, total, partialMoves, partialSummary) => {
            setReviewProgress({ current, total });
            setReviewedMoves(partialMoves);
            setReviewSummary(partialSummary);
          },
        });
        reviewEvalsRef.current = result.evalsByPly;
        setReviewedMoves(result.reviewedMoves);
        setReviewSummary(result.summary);
        // Auto-save Blunders & Misses into personal Woodpecker Blunder Bank
        const updatedBank = saveBlundersFromReview(
          result.reviewedMoves,
          `${meta.whiteName} vs ${meta.blackName}`
        );
        setBlunderBank(updatedBank);
        if (!activeBlunder && updatedBank.length > 0) setActiveBlunder(updatedBank[0]);
        setMeta((prev) => ({
          ...prev,
          opening: prev.opening || result.summary.openingName,
        }));
      } catch {
        // Cancelled by user
      } finally {
        setIsReviewing(false);
      }
    },
    [reviewerElo]
  );

  const handleReviewerEloChange = (newElo: ReviewerEloLevel) => {
    setReviewerElo(newElo);
    if (reviewEvalsRef.current.length > 1 && moves.length > 0 && !isReviewing) {
      const { reviewedMoves: updatedMoves, summary: updatedSummary } = reclassifyFromEvals(
        moves,
        reviewEvalsRef.current,
        newElo,
        {
          whiteElo: meta.whiteElo,
          blackElo: meta.blackElo,
          result: meta.result,
          timeClass: meta.timeClass,
        }
      );
      setReviewedMoves(updatedMoves);
      setReviewSummary(updatedSummary);
    }
  };

  const handleStopReview = () => {
    reviewAbortRef.current?.abort();
    stockfishService.stop();
    setIsReviewing(false);
  };

  const handleLoadGame = (parsed: ParsedGameResult, autoReview: boolean, searchedUser?: string) => {
    reviewAbortRef.current?.abort();
    stockfishService.stop();
    setIsAutoPlaying(false);
    setRetryState(null);
    setLiveEval(null);

    setStartFen(parsed.startFen);
    setMoves(parsed.moves);
    setMeta(parsed.meta);
    setReviewedMoves([]);
    setReviewSummary(null);
    reviewEvalsRef.current = [];
    setCurrentPly(parsed.moves.length);

    // Auto-orient board to the searched Chess.com / Lichess player's side
    if (searchedUser) {
      const lower = searchedUser.toLowerCase();
      if (parsed.meta.blackName.toLowerCase() === lower) {
        setOrientation('b');
      } else if (parsed.meta.whiteName.toLowerCase() === lower) {
        setOrientation('w');
      }
    }

    // Auto-match Reviewer Elo to the PGN's actual rating tier for fair classifications
    const autoElo = pickNearestReviewerElo(parsed.meta.whiteElo, parsed.meta.blackElo);
    if (autoElo) {
      setReviewerElo(autoElo);
    }

    if (autoReview && parsed.moves.length > 0) {
      setIsReviewing(true);
      runFullReview(
        parsed.startFen,
        parsed.moves,
        reviewDepth,
        {
          whiteElo: parsed.meta.whiteElo,
          blackElo: parsed.meta.blackElo,
          result: parsed.meta.result,
          timeClass: parsed.meta.timeClass,
        },
        autoElo ?? reviewerElo
      );
    } else {
      setIsReviewing(false);
    }
  };

  const startNewBotGame = useCallback(
    (targetElo: BotEloPreset = botElo, targetColor: PieceColor = playerColor) => {
      reviewAbortRef.current?.abort();
      stockfishService.stop();
      setIsReviewing(false);
      setIsAutoPlaying(false);
      setRetryState(null);
      setBotThinking(false);
      setHintStage(0);
      setStartFen(DEFAULT_START_FEN);
      setMoves([]);
      setCurrentPly(0);
      setReviewedMoves([]);
      setReviewSummary(null);
      reviewEvalsRef.current = [];
      setOrientation(targetColor);
      const botProfile = BOT_PROFILES[targetElo];
      setMeta({
        whiteName: targetColor === 'w' ? 'Kamu' : `Bot ${botProfile.name}`,
        whiteElo: targetColor === 'w' ? undefined : String(targetElo),
        blackName: targetColor === 'b' ? 'Kamu' : `Bot ${botProfile.name}`,
        blackElo: targetColor === 'b' ? undefined : String(targetElo),
        result: '*',
        source: 'manual',
      });
      setCoachFeedback({
        title: `Lawan ${botProfile.name} (${botProfile.title})`,
        tag: 'Siap Bertanding',
        comment:
          targetColor === 'w'
            ? 'Giliran kamu duluan! Coba buka dengan pion tengah (e4 atau d4) untuk menguasai pusat.'
            : 'Kamu main Hitam — tunggu langkah pembuka dari bot, lalu kembangkan bidakmu.',
      });
    },
    [botElo, playerColor]
  );

  const loadPracticeLesson = useCallback((lesson: PracticeLesson) => {
    reviewAbortRef.current?.abort();
    stockfishService.stop();
    setIsReviewing(false);
    setIsAutoPlaying(false);
    setRetryState(null);
    setBotThinking(false);
    setHintStage(0);
    setActiveLesson(lesson);
    setLessonStatus('playing');
    setLessonShowHint(false);
    setStartFen(lesson.fen);
    setMoves([]);
    setCurrentPly(0);
    setReviewedMoves([]);
    setReviewSummary(null);
    reviewEvalsRef.current = [];
    setOrientation(lesson.orientation);
    setMeta({
      whiteName: 'Kamu (Latihan)',
      blackName: `Misi #${lesson.order}: ${lesson.title}`,
      result: '*',
      source: 'fen',
    });
  }, []);

  const loadBlunderDrill = useCallback((item: SavedBlunderItem | null) => {
    reviewAbortRef.current?.abort();
    stockfishService.stop();
    setIsReviewing(false);
    setIsAutoPlaying(false);
    setRetryState(null);
    setBotThinking(false);
    setHintStage(0);
    setActiveBlunder(item);
    setBlunderStatus('playing');
    setBlunderShowHint(false);
    setMoves([]);
    setCurrentPly(0);
    setReviewedMoves([]);
    setReviewSummary(null);
    reviewEvalsRef.current = [];
    if (item) {
      setStartFen(item.fenBefore);
      setOrientation(item.color);
      setMeta({
        whiteName: item.color === 'w' ? 'Kamu (Drill)' : 'Lawan',
        blackName: item.color === 'b' ? 'Kamu (Drill)' : 'Lawan',
        result: '*',
        source: 'fen',
      });
    } else {
      setStartFen(DEFAULT_START_FEN);
    }
  }, []);

  const handleSwitchAppMode = (mode: 'analyze' | 'practice' | 'scouting') => {
    if (mode === appMode) return;
    setPvPreview(null);
    setAppMode(mode);
    if (mode === 'practice') {
      if (practiceSubTab === 'bot') {
        startNewBotGame(botElo, playerColor);
      } else if (practiceSubTab === 'lessons') {
        loadPracticeLesson(activeLesson);
      } else {
        loadBlunderDrill(activeBlunder || blunderBank[0] || null);
      }
    }
  };

  const handleShowBestLine = (mv: ReviewedMove) => {
    if (!mv.bestPvUci || mv.bestPvUci.length === 0) return;
    const c = new Chess(mv.fenBefore);
    const fens: string[] = [mv.fenBefore];
    const lineMoves: Array<{ from: string; to: string; san: string }> = [];
    for (const uci of mv.bestPvUci.slice(0, 4)) {
      if (uci.length < 4) break;
      try {
        const res = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
        if (!res) break;
        lineMoves.push({ from: res.from, to: res.to, san: res.san });
        fens.push(c.fen());
      } catch {
        break;
      }
    }
    if (lineMoves.length > 0) {
      setIsAutoPlaying(false);
      setRetryState(null);
      setPvPreview({ fens, moves: lineMoves, step: 1 });
      soundManager.playMove();
    }
  };

  const handleDownloadAnnotatedPgn = () => {
    const pgnText = buildAnnotatedPgn(startFen, moves, reviewedMoves, meta);
    const blob = new Blob([pgnText], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CheckReview_${meta.whiteName}_vs_${meta.blackName}.pgn`.replace(/\s+/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSwitchPracticeSubTab = (sub: 'bot' | 'lessons' | 'blunders') => {
    setPracticeSubTab(sub);
    if (sub === 'bot') {
      startNewBotGame(botElo, playerColor);
    } else if (sub === 'lessons') {
      loadPracticeLesson(activeLesson);
    } else {
      const bank = loadBlunderBank();
      setBlunderBank(bank);
      loadBlunderDrill(activeBlunder || bank[0] || null);
    }
  };

  const handleBotTakeback = () => {
    if (moves.length === 0 || botThinking) return;
    // Undo back to the player's previous turn (undo bot reply + player move if needed)
    let targetLen = moves.length - 1;
    if (targetLen > 0 && moves[targetLen].color !== playerColor) {
      targetLen -= 1;
    }
    const truncated = moves.slice(0, targetLen);
    setMoves(truncated);
    setCurrentPly(truncated.length);
    setReviewedMoves((prev) => prev.slice(0, truncated.length));
    setHintStage(0);
    setCoachFeedback({
      title: 'Langkah Ditarik — Coba Lagi!',
      tag: 'Mode Latihan',
      comment: 'Bagus! Sekarang coba cari langkah yang lebih aman atau klik "Petunjuk Bidak" kalau bingung.',
    });
  };

  const handleRequestHint = () => {
    const best = activeEngineLines[0];
    if (!best) return;
    if (hintStage === 0) {
      setHintStage(1);
      const fromSq = best.bestMoveUci.slice(0, 2);
      setCoachFeedback({
        title: `Petunjuk: Cek bidak di ${fromSq}`,
        tag: 'Hint Tahap 1',
        comment: `Coach menyorot kotak emas di ${fromSq}. Coba pikirkan ke mana bidak itu paling efektif bergerak! Klik lagi untuk lihat panah penuh.`,
      });
    } else {
      setHintStage(2);
      setCoachFeedback({
        title: `Saran Terbaik: ${best.bestMoveSan}`,
        tag: 'Hint Tahap 2',
        comment: `Panah hijau menunjukkan langkah terbaik ${best.bestMoveSan}. Coba jalankan langkah itu di papan!`,
      });
    }
  };

  const handleManualMove = (from: string, to: string, promotion?: string): boolean => {
    const chess = new Chess(currentFen);
    try {
      const res = chess.move({ from, to, promotion: promotion || 'q' });
      if (!res) return false;

      // Blunder Bank (Woodpecker) Drill Mode
      if (appMode === 'practice' && practiceSubTab === 'blunders') {
        if (!activeBlunder || blunderStatus === 'solved') return false;
        const playedUci = `${res.from}${res.to}${res.promotion || ''}`;
        if (playedUci === activeBlunder.bestMoveUci) {
          soundManager.playBrilliant();
          const newEntry: StoredMove = {
            from: res.from,
            to: res.to,
            promotion: res.promotion,
            san: res.san,
            uci: playedUci,
            color: res.color,
            fenBefore: currentFen,
            fenAfter: chess.fen(),
          };
          setMoves([newEntry]);
          setCurrentPly(1);
          setBlunderStatus('solved');
          setBlunderShowHint(false);
          setBlunderBank(markBlunderSolved(activeBlunder.id));
          return true;
        } else {
          soundManager.playBlunder();
          setBlunderStatus('wrong');
          return false;
        }
      }

      // Interactive Beginner Lesson Mode
      if (appMode === 'practice' && practiceSubTab === 'lessons') {
        if (lessonStatus === 'solved') return false;
        const playedUci = `${res.from}${res.to}${res.promotion || ''}`;
        const isAccepted = activeLesson.acceptedUcis.includes(playedUci);
        if (isAccepted) {
          soundManager.playBrilliant();
          const newEntry: StoredMove = {
            from: res.from,
            to: res.to,
            promotion: res.promotion,
            san: res.san,
            uci: playedUci,
            color: res.color,
            fenBefore: currentFen,
            fenAfter: chess.fen(),
          };
          setMoves([newEntry]);
          setCurrentPly(1);
          setLessonStatus('solved');
          setLessonShowHint(false);
          setCompletedLessons((prev) => {
            if (prev.includes(activeLesson.id)) return prev;
            const next = [...prev, activeLesson.id];
            try {
              localStorage.setItem(LESSONS_STORAGE_KEY, JSON.stringify(next));
            } catch {}
            return next;
          });
          return true;
        } else {
          soundManager.playBlunder();
          setLessonStatus('wrong');
          return false;
        }
      }

      // In Practice vs Bot mode, only allow user to move their own color
      if (appMode === 'practice' && practiceSubTab === 'bot') {
        if (botThinking || res.color !== playerColor) return false;
        setHintStage(0);
      }

      // Retry Mistake Trainer mode: grade move without mutating game history
      if (retryState && retryState.status !== 'solved') {
        const playedUci = `${res.from}${res.to}${res.promotion || ''}`;
        const bestUci = retryState.move.bestMoveUci;
        if (bestUci && playedUci === bestUci) {
          soundManager.playBrilliant();
          setRetryState({ ...retryState, status: 'solved', triedSan: res.san });
        } else {
          soundManager.playBlunder();
          setRetryState({ ...retryState, status: 'wrong', triedSan: res.san });
        }
        return false;
      }

      const evalBefore = liveEval && liveEval.fen === currentFen ? liveEval : null;
      const nextMoves = moves.slice(0, currentPly);
      const newEntry: StoredMove = {
        from: res.from,
        to: res.to,
        promotion: res.promotion,
        san: res.san,
        uci: `${res.from}${res.to}${res.promotion || ''}`,
        color: res.color,
        fenBefore: currentFen,
        fenAfter: chess.fen(),
      };

      if (evalBefore) {
        pendingClassifyRef.current = {
          plyIndex: currentPly,
          move: newEntry,
          evalBefore,
        };
      } else {
        pendingClassifyRef.current = null;
      }

      const updated = [...nextMoves, newEntry];
      setMoves(updated);
      setCurrentPly(updated.length);
      setReviewedMoves((prev) => prev.slice(0, currentPly));
      setReviewSummary(null);
      playSoundForPly(updated.length, updated, []);
      return true;
    } catch {
      return false;
    }
  };

  const handlePlayEngineMove = (uci: string) => {
    if (!uci || uci.length < 4) return;
    handleManualMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
  };

  const handleUndo = () => {
    if (currentPly === 0) return;
    const truncated = moves.slice(0, currentPly - 1);
    setMoves(truncated);
    setCurrentPly(truncated.length);
    setReviewedMoves((prev) => prev.slice(0, truncated.length));
    setReviewSummary(null);
  };

  const handleReset = () => {
    reviewAbortRef.current?.abort();
    setIsReviewing(false);
    setIsAutoPlaying(false);
    setRetryState(null);
    setStartFen(DEFAULT_START_FEN);
    setMoves([]);
    setCurrentPly(0);
    setReviewedMoves([]);
    setReviewSummary(null);
    reviewEvalsRef.current = [];
    setMeta({
      whiteName: 'Putih',
      blackName: 'Hitam',
      result: '*',
      source: 'manual',
    });
  };

  const handleCopyPgn = () => {
    const chess = new Chess(startFen);
    for (const m of moves) {
      chess.move({ from: m.from, to: m.to, promotion: m.promotion });
    }
    navigator.clipboard?.writeText(chess.pgn());
  };

  const handleCopyFen = () => {
    navigator.clipboard?.writeText(currentFen);
  };

  const activeEngineLines = useMemo(() => {
    if (liveEval && liveEval.fen === currentFen && liveEval.lines.length > 0) {
      return liveEval.lines;
    }
    const reviewEval = reviewEvalsRef.current[currentPly];
    if (reviewEval && reviewEval.fen === currentFen && reviewEval.lines.length > 0) {
      return reviewEval.lines;
    }
    const nextReviewed = reviewedMoves[currentPly];
    if (nextReviewed && nextReviewed.fenBefore === currentFen && nextReviewed.bestMoveUci) {
      return [
        {
          multipv: 1,
          depth: 14,
          cp: nextReviewed.evalBeforeCp,
          mate: null,
          pvUci: [nextReviewed.bestMoveUci],
          pvSan: nextReviewed.bestPvSan.length > 0 ? nextReviewed.bestPvSan : [nextReviewed.bestMoveSan || nextReviewed.bestMoveUci],
          bestMoveUci: nextReviewed.bestMoveUci,
          bestMoveSan: nextReviewed.bestMoveSan || nextReviewed.bestMoveUci,
        },
      ];
    }
    return [];
  }, [liveEval, currentFen, currentPly, reviewedMoves]);

  const displayedCp = currentReviewMove ? currentReviewMove.evalAfterCp : liveEval?.cp ?? 0;
  const displayedMate = currentReviewMove ? currentReviewMove.mateAfter : liveEval?.mate ?? null;

  // Live clock lookup for White & Black at currentPly (from PGN [%clk ...])
  const currentClocks = useMemo(() => {
    let wClock: number | undefined;
    let bClock: number | undefined;
    for (let i = Math.min(currentPly, moves.length) - 1; i >= 0; i--) {
      const mv = moves[i];
      if (mv.color === 'w' && wClock === undefined && mv.clockSec !== undefined) wClock = mv.clockSec;
      if (mv.color === 'b' && bClock === undefined && mv.clockSec !== undefined) bClock = mv.clockSec;
      if (wClock !== undefined && bClock !== undefined) break;
    }
    return { w: formatClockDisplay(wClock), b: formatClockDisplay(bClock), wRaw: wClock, bRaw: bClock };
  }, [moves, currentPly]);

  const topPlayer =
    orientation === 'w'
      ? {
          name: meta.blackName,
          elo: meta.blackElo,
          color: 'b' as PieceColor,
          adv: material.whiteAdvantage < 0 ? Math.abs(material.whiteAdvantage) : 0,
          clock: currentClocks.b,
          lowTime: currentClocks.bRaw !== undefined && currentClocks.bRaw <= 20,
        }
      : {
          name: meta.whiteName,
          elo: meta.whiteElo,
          color: 'w' as PieceColor,
          adv: material.whiteAdvantage > 0 ? material.whiteAdvantage : 0,
          clock: currentClocks.w,
          lowTime: currentClocks.wRaw !== undefined && currentClocks.wRaw <= 20,
        };

  const bottomPlayer =
    orientation === 'w'
      ? {
          name: meta.whiteName,
          elo: meta.whiteElo,
          color: 'w' as PieceColor,
          adv: material.whiteAdvantage > 0 ? material.whiteAdvantage : 0,
          clock: currentClocks.w,
          lowTime: currentClocks.wRaw !== undefined && currentClocks.wRaw <= 20,
        }
      : {
          name: meta.blackName,
          elo: meta.blackElo,
          color: 'b' as PieceColor,
          adv: material.whiteAdvantage < 0 ? Math.abs(material.whiteAdvantage) : 0,
          clock: currentClocks.b,
          lowTime: currentClocks.bRaw !== undefined && currentClocks.bRaw <= 20,
        };

  return (
    <div data-board-theme={boardTheme} className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header
        className="border-b border-[var(--border-subtle)] sticky top-0"
        style={{
          zIndex: 'var(--z-sticky)',
          backgroundColor: 'var(--bg-panel)',
          boxShadow: '0 4px 16px oklch(0.08 0.005 85 / 0.35)',
        }}
      >
        <div className="max-w-[1280px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-[8px] flex items-center justify-center font-extrabold text-base"
              style={{
                backgroundColor: 'var(--accent-green)',
                color: 'var(--accent-green-ink)',
                boxShadow: 'inset 0 1px 0 oklch(1 0 0 / 0.25), 0 3px 0 var(--accent-green-dark)',
              }}
            >
              ♞
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
                  CheckReview
                </h1>
                <span
                  className="text-[10px] font-mono-chess font-bold px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--accent-green)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  Stockfish 19 NNUE
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Gratis • Client-side WASM • Chess.com / Lichess / PGN / FEN
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Primary App Mode Switcher: Analisis vs Latihan & Bot */}
            <div
              className="flex rounded-[8px] p-0.5 border border-[var(--border-subtle)] text-xs"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            >
              <button
                onClick={() => handleSwitchAppMode('analyze')}
                className={`px-3 py-1 rounded-[6px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  appMode === 'analyze'
                    ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Analisis
              </button>
              <button
                onClick={() => handleSwitchAppMode('practice')}
                className={`px-3 py-1 rounded-[6px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  appMode === 'practice'
                    ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Latihan &amp; Bot
              </button>
              <button
                onClick={() => handleSwitchAppMode('scouting')}
                className={`px-3 py-1 rounded-[6px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  appMode === 'scouting'
                    ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Scouting
              </button>
            </div>

            {/* Sound Toggle */}
            <button
              onClick={() => setSoundEnabled((s) => !s)}
              className="p-2 rounded-[8px] chess-btn-secondary cursor-pointer"
              title={soundEnabled ? 'Matikan Suara Papan' : 'Nyalakan Suara Papan'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {/* Board Theme Switcher */}
            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border border-[var(--border-subtle)] text-xs"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            >
              <Palette className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <select
                value={boardTheme}
                onChange={(e) => setBoardTheme(e.target.value as BoardThemeId)}
                className="bg-transparent text-xs font-semibold text-[var(--text-secondary)] focus:outline-none cursor-pointer"
              >
                <option value="classic" className="bg-[#262421]">
                  Papan Hijau (Chess.com)
                </option>
                <option value="wood" className="bg-[#262421]">
                  Kayu Turnamen
                </option>
                <option value="slate" className="bg-[#262421]">
                  Biru Slate
                </option>
                <option value="walnut" className="bg-[#262421]">
                  Walnut Gelap
                </option>
              </select>
            </div>

            <button
              onClick={() => setImportOpen(true)}
              className="chess-btn-primary px-3.5 py-1.5 rounded-[8px] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Import Game
            </button>

            <button
              onClick={handleReset}
              className="px-3 py-1.5 rounded-[8px] text-xs font-semibold chess-btn-secondary flex items-center gap-1.5 cursor-pointer"
              title="Mulai Papan Baru"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      {appMode === 'scouting' ? (
        <main className="flex-1">
          <ScoutingDashboard
            onAnalyzeGame={(parsed, searchedUser) => {
              setAppMode('analyze');
              handleLoadGame(parsed, true, searchedUser);
            }}
          />
        </main>
      ) : (
      <main className="max-w-[1280px] w-full mx-auto px-3 sm:px-5 py-4 flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_405px] gap-5 items-start">
        {/* Left: Board Stage */}
        <section className="flex flex-col items-center w-full">
          <div className="w-full max-w-[610px] space-y-2.5">
            {/* Opening & Position HUD Bar — fixed single-line height so board & Undo never shift */}
            <div className="h-9 flex flex-nowrap items-center justify-between gap-2 px-2.5 rounded-[8px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] overflow-hidden">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent-green)] shrink-0" />
                {currentOpening?.eco && (
                  <span className="font-mono-chess font-bold px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--accent-green)] shrink-0">
                    {currentOpening.eco}
                  </span>
                )}
                <span className="font-semibold text-[var(--text-primary)] truncate">
                  {currentOpening?.name || 'Posisi Awal / Bebas'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 font-mono-chess">
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)] hidden sm:inline">
                  {gamePhase}
                </span>
                <span className="text-[var(--text-secondary)] hidden sm:inline">
                  {sideToMove === 'w' ? 'Putih' : 'Hitam'}
                </span>
                {activeEngineLines[0] && !retryState && (appMode === 'analyze' || hintStage === 2) ? (
                  <button
                    onClick={() => handlePlayEngineMove(activeEngineLines[0].bestMoveUci)}
                    className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] text-[var(--accent-green)] font-bold cursor-pointer whitespace-nowrap"
                    title="Klik untuk menjalankan rekomendasi terbaik Stockfish"
                  >
                    Best: {activeEngineLines[0].bestMoveSan} ({formatEval(activeEngineLines[0].cp, activeEngineLines[0].mate)})
                  </button>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)] whitespace-nowrap">
                    {retryState || appMode === 'practice' ? 'Mode Latihan' : 'Menghitung...'}
                  </span>
                )}
              </div>
            </div>

            {/* Top Player Bar — fixed h-9 */}
            <div className="h-9 flex items-center justify-between px-2 rounded-[8px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-5 h-5 rounded-[5px] border border-[var(--border-strong)] shrink-0 flex items-center justify-center text-[11px] font-bold"
                  style={{
                    backgroundColor:
                      topPlayer.color === 'w' ? 'oklch(0.95 0.004 85)' : 'oklch(0.18 0.005 85)',
                    color: topPlayer.color === 'w' ? 'oklch(0.18 0.005 85)' : 'oklch(0.95 0.004 85)',
                  }}
                >
                  ♚
                </span>
                <span className="font-bold text-[var(--text-primary)] truncate">
                  {topPlayer.name}
                </span>
                {topPlayer.elo && (
                  <span className="font-mono-chess text-[var(--text-muted)]">({topPlayer.elo})</span>
                )}
                {topPlayer.adv > 0 && (
                  <span className="font-mono-chess text-[11px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--accent-green)]">
                    +{topPlayer.adv}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {topPlayer.clock && (
                  <span
                    className="font-mono-chess text-xs font-bold px-2 py-0.5 rounded"
                    style={{
                      backgroundColor: topPlayer.lowTime ? 'oklch(0.36 0.14 25)' : 'var(--bg-canvas)',
                      color: topPlayer.lowTime ? 'oklch(0.96 0.01 25)' : 'var(--text-primary)',
                    }}
                  >
                    {topPlayer.clock}
                  </span>
                )}
                {meta.result !== '*' && (
                  <span className="font-mono-chess text-[11px] font-bold px-2 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
                    {meta.result}
                  </span>
                )}
              </div>
            </div>

            {/* Eval Bar + Framed Board */}
            <div className="flex items-stretch gap-2.5">
              <EvalBar cp={displayedCp} mate={displayedMate} orientation={orientation} />
              <div className="flex-1 min-w-0">
                <ChessBoard
                  fen={currentFen}
                  orientation={orientation}
                  lastMove={lastMove}
                  lastMoveCategory={
                    retryState || (appMode === 'practice' && practiceSubTab === 'lessons')
                      ? undefined
                      : currentReviewMove?.category
                  }
                  engineLines={activeEngineLines}
                  showBestArrow={
                    appMode === 'practice'
                      ? practiceSubTab === 'bot' && hintStage === 2
                      : showBestArrow && (!retryState || retryState.status === 'solved')
                  }
                  showAltArrow={appMode === 'analyze' && showAltArrow && !retryState}
                  threatenedSquares={practiceThreatSquares}
                  hintSquare={
                    appMode === 'practice'
                      ? practiceSubTab === 'lessons'
                        ? lessonShowHint && lessonStatus !== 'solved'
                          ? activeLesson.hintPieceSquare
                          : null
                        : practiceSubTab === 'blunders'
                        ? blunderShowHint && blunderStatus !== 'solved' && activeBlunder
                          ? activeBlunder.bestMoveUci.slice(0, 2)
                          : null
                        : hintStage === 1 && activeEngineLines[0]
                        ? activeEngineLines[0].bestMoveUci.slice(0, 2)
                        : null
                      : null
                  }
                  gameResult={boardGameResult}
                  interactive={!isReviewing && !botThinking}
                  onMove={handleManualMove}
                />
              </div>
            </div>

            {/* Bottom Player Bar — fixed h-9 */}
            <div className="h-9 flex items-center justify-between px-2 rounded-[8px] bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-5 h-5 rounded-[5px] border border-[var(--border-strong)] shrink-0 flex items-center justify-center text-[11px] font-bold"
                  style={{
                    backgroundColor:
                      bottomPlayer.color === 'w' ? 'oklch(0.95 0.004 85)' : 'oklch(0.18 0.005 85)',
                    color:
                      bottomPlayer.color === 'w' ? 'oklch(0.18 0.005 85)' : 'oklch(0.95 0.004 85)',
                  }}
                >
                  ♔
                </span>
                <span className="font-bold text-[var(--text-primary)] truncate">
                  {bottomPlayer.name}
                </span>
                {bottomPlayer.elo && (
                  <span className="font-mono-chess text-[var(--text-muted)]">
                    ({bottomPlayer.elo})
                  </span>
                )}
                {bottomPlayer.adv > 0 && (
                  <span className="font-mono-chess text-[11px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--accent-green)]">
                    +{bottomPlayer.adv}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
                {bottomPlayer.clock && (
                  <span
                    className="font-mono-chess text-xs font-bold px-2 py-0.5 rounded"
                    style={{
                      backgroundColor: bottomPlayer.lowTime ? 'oklch(0.36 0.14 25)' : 'var(--bg-canvas)',
                      color: bottomPlayer.lowTime ? 'oklch(0.96 0.01 25)' : 'var(--text-primary)',
                    }}
                  >
                    {bottomPlayer.clock}
                  </span>
                )}
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBestArrow}
                    onChange={(e) => setShowBestArrow(e.target.checked)}
                    className="accent-[var(--accent-green)]"
                  />
                  Panah Best
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAltArrow}
                    onChange={(e) => setShowAltArrow(e.target.checked)}
                    className="accent-[oklch(0.68_0.13_230)]"
                  />
                  Opsi #2
                </label>
              </div>
            </div>

            {/* Quick Action Bar — mobile & desktop controls directly below board */}
            <div className="chess-surface px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {appMode === 'analyze' && (
                  <button
                    onClick={() => {
                      const best = activeEngineLines[0]?.bestMoveUci;
                      if (best) handlePlayEngineMove(best);
                    }}
                    disabled={!activeEngineLines[0] || isReviewing}
                    className="px-2.5 py-1.5 rounded-[7px] text-xs font-bold chess-btn-secondary flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    style={{ color: 'var(--accent-green)' }}
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline sm:inline">Best Move</span>
                  </button>
                )}
                <button
                  onClick={appMode === 'practice' && practiceSubTab === 'bot' ? handleBotTakeback : handleUndo}
                  disabled={currentPly === 0 || isReviewing || botThinking}
                  className="px-2.5 py-1.5 rounded-[7px] text-xs font-semibold chess-btn-secondary flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  title="Undo langkah"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                {appMode === 'analyze' && (
                  <>
                    <button
                      onClick={() => selectPlyWithSound(0)}
                      disabled={currentPly === 0}
                      className="p-1.5 rounded-[6px] chess-btn-secondary disabled:opacity-35 cursor-pointer"
                      title="Awal (Home)"
                    >
                      <ChevronFirst className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => selectPlyWithSound(Math.max(0, currentPly - 1))}
                      disabled={currentPly === 0}
                      className="p-1.5 rounded-[6px] chess-btn-secondary disabled:opacity-35 cursor-pointer"
                      title="Sebelumnya (←)"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setIsAutoPlaying((a) => !a)}
                      disabled={moves.length === 0}
                      className="p-1.5 rounded-[6px] chess-btn-secondary disabled:opacity-35 cursor-pointer"
                      title="Putar Otomatis (Space)"
                    >
                      {isAutoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => selectPlyWithSound(Math.min(moves.length, currentPly + 1))}
                      disabled={currentPly >= moves.length}
                      className="p-1.5 rounded-[6px] chess-btn-secondary disabled:opacity-35 cursor-pointer"
                      title="Berikutnya (→)"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => selectPlyWithSound(moves.length)}
                      disabled={currentPly >= moves.length}
                      className="p-1.5 rounded-[6px] chess-btn-secondary disabled:opacity-35 cursor-pointer"
                      title="Akhir (End)"
                    >
                      <ChevronLast className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="px-2 py-1.5 rounded-[6px] chess-btn-secondary flex items-center gap-1 text-xs font-semibold cursor-pointer"
                  title="Putar Papan (F)"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Flip</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Review Sidebar OR Practice & Bot Sidebar */}
        {appMode === 'practice' ? (
          <PracticePanel
            subTab={practiceSubTab}
            onSubTabChange={handleSwitchPracticeSubTab}
            botElo={botElo}
            playerColor={playerColor}
            botThinking={botThinking}
            gameOverText={practiceGameOverText}
            coachAssist={coachAssist}
            showThreats={showThreats}
            threatCount={practiceThreatSquares.length}
            hintStage={hintStage}
            coachFeedback={coachFeedback}
            moveCount={moves.length}
            onBotEloChange={(elo) => {
              setBotElo(elo);
              startNewBotGame(elo, playerColor);
            }}
            onPlayerColorChange={(c) => {
              setPlayerColor(c);
              startNewBotGame(botElo, c);
            }}
            onStartNewBotGame={() => startNewBotGame(botElo, playerColor)}
            onToggleCoachAssist={() => setCoachAssist((v) => !v)}
            onToggleShowThreats={() => setShowThreats((v) => !v)}
            onRequestHint={handleRequestHint}
            onTakeback={handleBotTakeback}
            onReviewBotGame={() => {
              setAppMode('analyze');
              runFullReview(startFen, moves, reviewDepth, {
                whiteElo: meta.whiteElo,
                blackElo: meta.blackElo,
              });
            }}
            activeLesson={activeLesson}
            completedLessons={completedLessons}
            lessonStatus={lessonStatus}
            lessonShowHint={lessonShowHint}
            onSelectLesson={loadPracticeLesson}
            onToggleLessonHint={() => setLessonShowHint((v) => !v)}
            onResetLesson={() => loadPracticeLesson(activeLesson)}
            onNextLesson={() => {
              const idx = PRACTICE_LESSONS.findIndex((l) => l.id === activeLesson.id);
              const next = PRACTICE_LESSONS[(idx + 1) % PRACTICE_LESSONS.length];
              loadPracticeLesson(next);
            }}
            blunderBank={blunderBank}
            activeBlunder={activeBlunder}
            blunderStatus={blunderStatus}
            blunderShowHint={blunderShowHint}
            onSelectBlunder={loadBlunderDrill}
            onToggleBlunderHint={() => setBlunderShowHint((v) => !v)}
            onNextBlunder={() => {
              if (blunderBank.length === 0) return;
              const idx = activeBlunder
                ? blunderBank.findIndex((b) => b.id === activeBlunder.id)
                : -1;
              const next = blunderBank[(idx + 1) % blunderBank.length];
              loadBlunderDrill(next);
            }}
            onDeleteBlunder={(id) => {
              const nextBank = deleteBlunderItem(id);
              setBlunderBank(nextBank);
              if (activeBlunder?.id === id) {
                loadBlunderDrill(nextBank[0] ?? null);
              }
            }}
          />
        ) : (
          <ReviewPanel
            meta={meta}
            currentFen={currentFen}
            moves={moves}
            reviewedMoves={reviewedMoves}
            summary={reviewSummary}
            currentPly={currentPly}
            liveEval={liveEval}
            isReviewing={isReviewing}
            reviewProgress={reviewProgress}
            reviewDepth={reviewDepth}
            reviewerElo={reviewerElo}
            isAutoPlaying={isAutoPlaying}
            retryState={retryState}
            isShowingLine={Boolean(pvPreview)}
            onReviewDepthChange={setReviewDepth}
            onReviewerEloChange={handleReviewerEloChange}
            onStartReview={() =>
              runFullReview(startFen, moves, reviewDepth, {
                whiteElo: meta.whiteElo,
                blackElo: meta.blackElo,
                result: meta.result,
                timeClass: meta.timeClass,
              })
            }
            onStopReview={handleStopReview}
            onSelectPly={selectPlyWithSound}
            onToggleAutoPlay={() => setIsAutoPlaying((a) => !a)}
            onFlipBoard={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            onPlayEngineMove={handlePlayEngineMove}
            onStartRetry={(mv) => {
              setIsAutoPlaying(false);
              setPvPreview(null);
              setRetryState({ ply: mv.ply, move: mv, status: 'asking' });
              setCurrentPly(Math.max(0, mv.ply - 1));
            }}
            onCancelRetry={() => {
              if (retryState) setCurrentPly(retryState.ply);
              setRetryState(null);
            }}
            onRevealRetrySolution={() => {
              if (retryState) {
                setRetryState({ ...retryState, status: 'solved' });
              }
            }}
            onShowBestLine={handleShowBestLine}
            onStopBestLine={() => setPvPreview(null)}
            onCopyPgn={handleCopyPgn}
            onCopyFen={handleCopyFen}
            onDownloadAnnotatedPgn={handleDownloadAnnotatedPgn}
            onDownloadReviewCard={() => {
              if (reviewSummary) downloadReviewCardPng(meta, reviewSummary, reviewedMoves);
            }}
          />
        )}
      </main>
      )}

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onLoadGame={handleLoadGame}
      />

      {/* Fixed Bottom-Left Version Badge */}
      <div
        className="fixed bottom-2.5 left-3 px-2 py-1 rounded-[6px] font-mono-chess text-[10px] font-semibold border border-[var(--border-subtle)] select-none pointer-events-none"
        style={{
          zIndex: 'var(--z-sticky)',
          backgroundColor: 'var(--bg-panel)',
          color: 'var(--text-muted)',
        }}
      >
        CheckReview {APP_VERSION}
      </div>
    </div>
  );
}

export default App;
