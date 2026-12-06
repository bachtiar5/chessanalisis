import { Chess } from 'chess.js';
import { stockfishService } from '../engine/stockfishService';
import { lookupOpening } from '../data/openings';
import { CATEGORY_ORDER } from '../data/categories';
import type {
  GameReviewSummary,
  MoveCategoryKey,
  PositionEval,
  ReviewedMove,
} from '../types/chess';

const PIECE_VAL: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

export function cpToWhiteWinPct(cp: number, mate: number | null = null): number {
  if (mate !== null) {
    if (mate > 0) return 100;
    if (mate < 0) return 0;
  }
  if (cp >= 9000) return 100;
  if (cp <= -9000) return 0;
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  return Math.max(0.1, Math.min(99.9, pct));
}

export function formatEval(cp: number, mate: number | null): string {
  if (mate !== null) {
    if (mate === 0) return '#';
    return `${mate > 0 ? '+' : '-'}M${Math.abs(mate)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

// Chess.com/Lichess win-probability-loss accuracy formula
export function winLossToAccuracy(winPctLoss: number): number {
  const clamped = Math.max(0, winPctLoss);
  const acc = 103.1668 * Math.exp(-0.04354 * clamped) - 3.1668;
  return Math.max(0, Math.min(100, acc));
}

function estimateRatingFromAccuracy(accuracy: number, blunders: number): number {
  const base = 400 + Math.pow(Math.max(0, accuracy) / 100, 1.55) * 2350;
  const penalty = blunders * 45;
  return Math.max(400, Math.min(2850, Math.round((base - penalty) / 50) * 50));
}

function buildCoachComment(
  category: MoveCategoryKey,
  san: string,
  bestSan: string | null,
  openingName: string | undefined,
  winLoss: number,
  evalAfterStr: string
): string {
  switch (category) {
    case 'book':
      return openingName
        ? `${san} adalah langkah teori pembukaan (${openingName}).`
        : `${san} merupakan langkah buku pembukaan yang solid.`;
    case 'brilliant':
      return `Brilian! ${san} adalah pengorbanan taktis tajam yang tetap menjaga/meningkatkan keunggulan (${evalAfterStr}).`;
    case 'great':
      return `Langkah hebat! ${san} adalah satu-satunya langkah kuat di posisi krusial ini (${evalAfterStr}).`;
    case 'best':
      return `${san} adalah pilihan terbaik dari Stockfish pada posisi ini (${evalAfterStr}).`;
    case 'excellent':
      return `${san} sangat kuat dan hampir setara dengan rekomendasi utama${bestSan && bestSan !== san ? ` (${bestSan})` : ''}.`;
    case 'good':
      return `${san} cukup solid, meski ${bestSan || 'opsi lain'} sedikit lebih akurat.`;
    case 'inaccuracy':
      return `${san} sedikit kurang akurat (-${winLoss.toFixed(1)}% peluang menang). ${bestSan ? `Coba pertimbangkan ${bestSan}.` : ''}`;
    case 'mistake':
      return `${san} adalah kesalahan yang memberi lawan ruang bernapas (-${winLoss.toFixed(1)}% peluang). ${bestSan ? `${bestSan} jauh lebih baik.` : ''}`;
    case 'miss':
      return `Peluang terlewat! Dengan ${san}, kamu melewatkan kesempatan taktis besar lewat ${bestSan || 'langkah terbaik'}.`;
    case 'blunder':
      return `Blunder berat! ${san} menjatuhkan peluang menang sebesar ${winLoss.toFixed(1)}%. Seharusnya mainkan ${bestSan || 'langkah bertahan'}.`;
  }
}

export function classifySingleMove(
  plyIndex: number,
  mv: {
    from: string;
    to: string;
    promotion?: string;
    san: string;
    uci: string;
    color: 'w' | 'b';
    fenBefore: string;
    fenAfter: string;
  },
  evBefore: PositionEval,
  evAfter: PositionEval
): ReviewedMove {
  const isWhite = mv.color === 'w';
  const winBeforeWhite = cpToWhiteWinPct(evBefore.cp, evBefore.mate);
  const winAfterWhite = cpToWhiteWinPct(evAfter.cp, evAfter.mate);

  const playerWinBefore = isWhite ? winBeforeWhite : 100 - winBeforeWhite;
  const playerWinAfter = isWhite ? winAfterWhite : 100 - winAfterWhite;
  const winPctLoss = Math.max(0, playerWinBefore - playerWinAfter);

  const playerCpBefore = isWhite ? evBefore.cp : -evBefore.cp;
  const playerCpAfter = isWhite ? evAfter.cp : -evAfter.cp;
  const cpLoss = Math.max(0, playerCpBefore - playerCpAfter);

  const topLine = evBefore.lines[0];
  const secondLine = evBefore.lines[1];
  const bestMoveUci = topLine?.bestMoveUci ?? null;
  const bestMoveSan = topLine?.bestMoveSan ?? null;

  let rankIndex = 99;
  const matchIdx = evBefore.lines.findIndex((l) => l.bestMoveUci === mv.uci);
  if (matchIdx !== -1) rankIndex = matchIdx;

  const chessBefore = new Chess(mv.fenBefore);
  const chessAfter = new Chess(mv.fenAfter);
  const legalCount = chessBefore.moves().length;
  const inCheckBefore = chessBefore.inCheck();

  const openingBefore = lookupOpening(mv.fenBefore);
  const openingAfter = lookupOpening(mv.fenAfter);
  const openingName = openingAfter?.name || openingBefore?.name;

  // Book move: either explicitly in our ECO book OR early opening theory (ply <= 8) cached in Lichess Cloud Eval
  const isBookMove =
    (plyIndex < 12 &&
      Boolean(openingBefore && openingBefore.moves.includes(mv.san)) &&
      winPctLoss <= 4.0) ||
    (plyIndex < 8 && evAfter.source === 'cloud' && winPctLoss <= 2.2);

  const gap12 =
    topLine && secondLine
      ? Math.max(0, isWhite ? topLine.cp - secondLine.cp : secondLine.cp - topLine.cp)
      : 0;

  // Tactical sacrifice: moving a piece >= minor onto an opponent-attacked square with material risk >= 150cp
  const oppColor = isWhite ? 'b' : 'w';
  const pieceOnFrom = chessBefore.get(mv.from as Parameters<Chess['get']>[0]);
  const targetPiece = chessBefore.get(mv.to as Parameters<Chess['get']>[0]);
  const movedVal = pieceOnFrom ? PIECE_VAL[pieceOnFrom.type] || 100 : 100;
  const capturedVal = targetPiece ? PIECE_VAL[targetPiece.type] || 0 : 0;
  const isAttackedByOpp = chessAfter.isAttacked(
    mv.to as Parameters<Chess['isAttacked']>[0],
    oppColor
  );
  const isMaterialSacrifice =
    !mv.san.includes('#') &&
    playerCpBefore < 600 &&
    isAttackedByOpp &&
    movedVal >= 320 &&
    movedVal >= capturedVal + 150;

  let category: MoveCategoryKey = 'good';
  if (isBookMove) {
    category = 'book';
  } else if (rankIndex === 0 || winPctLoss <= 0.7) {
    if (isMaterialSacrifice && winPctLoss <= 1.8 && playerWinAfter >= 58 && gap12 >= 75) {
      category = 'brilliant';
    } else if (gap12 >= 145 && legalCount > 3 && playerWinAfter >= 55) {
      category = 'great';
    } else {
      category = 'best';
    }
  } else if (winPctLoss <= 2.5) {
    category = 'excellent';
  } else if (winPctLoss <= 5.5) {
    category = 'good';
  } else if (winPctLoss <= 10.5) {
    category = 'inaccuracy';
  } else if (winPctLoss <= 19.5) {
    if (playerWinBefore >= 70 && gap12 >= 170) {
      category = 'miss';
    } else {
      category = 'mistake';
    }
  } else {
    category = 'blunder';
  }

  const accuracy = isBookMove ? 100 : winLossToAccuracy(winPctLoss);
  const isForcedOrBook = isBookMove || legalCount <= 2 || (inCheckBefore && legalCount <= 3);
  const complexityWeight = isForcedOrBook
    ? 0
    : legalCount >= 24 && gap12 <= 70
    ? 1.35
    : 1.0;

  const evalAfterStr = formatEval(evAfter.cp, evAfter.mate);
  const comment = buildCoachComment(
    category,
    mv.san,
    bestMoveSan,
    openingName,
    winPctLoss,
    evalAfterStr
  );

  return {
    ply: plyIndex + 1,
    moveNumber: Math.floor(plyIndex / 2) + 1,
    color: mv.color,
    san: mv.san,
    uci: mv.uci,
    from: mv.from,
    to: mv.to,
    fenBefore: mv.fenBefore,
    fenAfter: mv.fenAfter,
    evalBeforeCp: evBefore.cp,
    evalAfterCp: evAfter.cp,
    mateAfter: evAfter.mate,
    winPctBefore: winBeforeWhite,
    winPctAfter: winAfterWhite,
    winPctLoss,
    cpLoss: Math.round(cpLoss),
    accuracy,
    category,
    bestMoveSan,
    bestMoveUci,
    rankIndex,
    openingName,
    comment,
    isForcedOrBook,
    complexityWeight,
  };
}

export async function analyzeFullGame(
  startFen: string,
  moves: Array<{
    from: string;
    to: string;
    promotion?: string;
    san: string;
    uci: string;
    color: 'w' | 'b';
    fenBefore: string;
    fenAfter: string;
  }>,
  options: {
    depth?: number;
    onProgress?: (
      current: number,
      total: number,
      partialMoves: ReviewedMove[],
      partialSummary: GameReviewSummary
    ) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{ reviewedMoves: ReviewedMove[]; summary: GameReviewSummary; evalsByPly: PositionEval[] }> {
  const depth = options.depth ?? 13;
  const totalPositions = moves.length + 1;
  const evalsByPly: PositionEval[] = [];
  const reviewedMoves: ReviewedMove[] = [];
  let lastOpeningName = '';

  // Stream classifications live after every single ply
  for (let i = 0; i < totalPositions; i++) {
    if (options.signal?.aborted) {
      throw new Error('Analisis dibatalkan.');
    }
    const fen = i === 0 ? startFen : moves[i - 1].fenAfter;
    const ev = await stockfishService.evaluate(fen, {
      depth,
      multiPv: i < totalPositions - 1 ? 2 : 1,
      useCloud: i <= 14,
    });
    evalsByPly.push(ev);

    if (i > 0) {
      const reviewed = classifySingleMove(i - 1, moves[i - 1], evalsByPly[i - 1], ev);
      if (reviewed.openingName) lastOpeningName = reviewed.openingName;
      reviewedMoves.push(reviewed);
    }

    const partialSummary = buildReviewSummary(reviewedMoves, lastOpeningName);
    options.onProgress?.(i + 1, totalPositions, [...reviewedMoves], partialSummary);
  }

  return {
    reviewedMoves,
    summary: buildReviewSummary(reviewedMoves, lastOpeningName),
    evalsByPly,
  };
}

export function buildReviewSummary(
  reviewedMoves: ReviewedMove[],
  fallbackOpening = ''
): GameReviewSummary {
  const emptyCounts = (): Record<MoveCategoryKey, number> => {
    const rec = {} as Record<MoveCategoryKey, number>;
    for (const k of CATEGORY_ORDER) rec[k] = 0;
    return rec;
  };

  const counts = { w: emptyCounts(), b: emptyCounts() };
  const wAccs: number[] = [];
  const bAccs: number[] = [];
  let openingName = fallbackOpening;

  for (const m of reviewedMoves) {
    counts[m.color][m.category] += 1;
    if (m.color === 'w') wAccs.push(m.accuracy);
    else bAccs.push(m.accuracy);
    if (m.openingName) openingName = m.openingName;
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 0 : Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 10) / 10;

  const whiteAccuracy = avg(wAccs);
  const blackAccuracy = avg(bAccs);

  return {
    whiteAccuracy,
    blackAccuracy,
    whiteEstElo: wAccs.length ? estimateRatingFromAccuracy(whiteAccuracy, counts.w.blunder) : 0,
    blackEstElo: bAccs.length ? estimateRatingFromAccuracy(blackAccuracy, counts.b.blunder) : 0,
    counts,
    openingName: openingName || 'Standard Game',
  };
}

export function computeFairPlayMetrics(reviewedMoves: ReviewedMove[], targetColor: 'w' | 'b') {
  const targetMoves = reviewedMoves.filter((m) => m.color === targetColor);
  if (targetMoves.length === 0) {
    return {
      testedCount: 0,
      filteredCount: 0,
      engineMatchPct: 0,
      avgAccuracy: 0,
      avgCpl: 0,
      suspicionScore: 0,
      verdict: 'waiting' as const,
    };
  }

  const filtered = targetMoves.filter((m) => m.isForcedOrBook);
  const tested = targetMoves.filter((m) => !m.isForcedOrBook);

  const avgAccuracy = targetMoves.reduce((s, m) => s + m.accuracy, 0) / targetMoves.length;
  const avgCpl = tested.length
    ? Math.round(tested.reduce((s, m) => s + Math.min(400, m.cpLoss), 0) / tested.length)
    : 0;

  let exactTop1Weight = 0;
  let totalWeight = 0;
  let blunderCount = 0;
  let mistakeCount = 0;

  for (const m of tested) {
    const w = m.complexityWeight || 1;
    totalWeight += w;
    // Only count strict TOP-1 exact Stockfish matches on non-trivial moves
    if (m.rankIndex === 0 && m.cpLoss <= 5) {
      exactTop1Weight += w;
    }
    if (m.category === 'blunder') blunderCount++;
    else if (m.category === 'mistake' || m.category === 'miss') mistakeCount++;
  }

  const engineMatchPct = totalWeight > 0 ? (exactTop1Weight / totalWeight) * 100 : 0;

  // Require at least 12 non-book, non-forced moves to avoid short-game false positives
  if (tested.length < 12) {
    return {
      testedCount: tested.length,
      filteredCount: filtered.length,
      engineMatchPct: Math.round(engineMatchPct),
      avgAccuracy: Math.round(avgAccuracy * 10) / 10,
      avgCpl,
      suspicionScore: 0,
      verdict: 'waiting' as const,
    };
  }

  // Strict statistical calibration:
  // Normal strong humans (85-92% acc, ACPL 20-35, Top-1 45-60%) should stay low (5-35%)
  const cplSignal = avgCpl <= 10 ? 100 : avgCpl <= 18 ? 72 : avgCpl <= 26 ? 38 : avgCpl <= 38 ? 14 : 0;
  const matchSignal =
    engineMatchPct >= 82
      ? 100
      : engineMatchPct >= 72
      ? 75
      : engineMatchPct >= 62
      ? 42
      : engineMatchPct >= 50
      ? 18
      : 0;
  const accSignal = avgAccuracy >= 96 ? 100 : avgAccuracy >= 92 ? 65 : avgAccuracy >= 88 ? 28 : 0;

  const sampleConfidence = Math.min(1, tested.length / 20);
  const humanErrorPenalty = blunderCount * 35 + mistakeCount * 16;

  let score = Math.round(
    ((matchSignal * 0.45 + cplSignal * 0.35 + accSignal * 0.2) - humanErrorPenalty) *
      sampleConfidence
  );

  // Hard human cap if player made clear human errors or has high ACPL
  if (blunderCount >= 1 || avgCpl > 35) {
    score = Math.min(score, 22);
  }
  score = Math.max(1, Math.min(98, score));

  let verdict: 'waiting' | 'human' | 'suspicious' | 'high' = 'human';
  if (score >= 80 && tested.length >= 15 && blunderCount === 0 && avgCpl <= 14) {
    verdict = 'high';
  } else if (score >= 60 && blunderCount === 0 && avgCpl <= 20) {
    verdict = 'suspicious';
  }

  return {
    testedCount: tested.length,
    filteredCount: filtered.length,
    engineMatchPct: Math.round(engineMatchPct),
    avgAccuracy: Math.round(avgAccuracy * 10) / 10,
    avgCpl,
    suspicionScore: score,
    verdict,
  };
}
