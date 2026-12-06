import { Chess } from 'chess.js';
import { stockfishService } from '../engine/stockfishService';
import { ensureEcoBookLoaded, isKnownEcoPosition, lookupOpening } from '../data/openings';
import { CATEGORY_ORDER } from '../data/categories';
import { buildRichCoachInsight, REVIEWER_PROFILES } from './chessCoach';
import type {
  GameReviewSummary,
  MoveCategoryKey,
  PositionEval,
  ReviewedMove,
  ReviewerEloLevel,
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

// Lichess AccuracyPercent.scala win-probability-loss formula
export function winLossToAccuracy(winPctLoss: number): number {
  const clamped = Math.max(0, winPctLoss);
  const acc = 103.1668 * Math.exp(-0.04354 * clamped) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

// Exact Lichess Volatility-Weighted + Harmonic Mean aggregation (lichess-org/lila)
function computeLichessGameAccuracy(allMoves: ReviewedMove[], color: 'w' | 'b'): number {
  const playerIndices: number[] = [];
  for (let i = 0; i < allMoves.length; i++) {
    if (allMoves[i].color === color) playerIndices.push(i);
  }
  if (playerIndices.length === 0) return 0;

  const winSeries: number[] = [allMoves[0].winPctBefore, ...allMoves.map((m) => m.winPctAfter)];
  const windowSize = Math.max(2, Math.min(8, Math.round(allMoves.length / 10)));

  let weightedSum = 0;
  let weightTotal = 0;
  let harmonicDenom = 0;

  for (const idx of playerIndices) {
    const move = allMoves[idx];
    const start = Math.max(0, idx - Math.floor(windowSize / 2));
    const end = Math.min(winSeries.length, start + windowSize);
    const slice = winSeries.slice(start, end);
    const volatility = Math.max(0.5, Math.min(12, stdDev(slice)));

    weightedSum += move.accuracy * volatility;
    weightTotal += volatility;
    harmonicDenom += 1 / Math.max(1, move.accuracy);
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const harmonicMean = playerIndices.length / harmonicDenom;
  const combined = (weightedMean + harmonicMean) / 2;

  return Math.round(Math.max(0, Math.min(100, combined)) * 10) / 10;
}

function parseNumericElo(raw?: string | number): number | null {
  if (raw === undefined || raw === null) return null;
  const n = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
  return Number.isFinite(n) && n >= 200 && n <= 3500 ? n : null;
}

// Expected accuracy for a given Chess.com Elo (calibrated to Chess.com Game Review empirical averages)
// e.g. 600 Elo ~ 67%, 900 Elo ~ 74%, 1200 Elo ~ 79%, 1600 Elo ~ 84%, 2000 Elo ~ 89%, 2500 Elo ~ 94%
function expectedAccuracyForElo(elo: number): number {
  return 54 + 44 / (1 + Math.exp(-(elo - 1020) / 680));
}

function estimatePerformanceElo(params: {
  accuracy: number;
  acpl: number;
  blunders: number;
  mistakes: number;
  brilliants: number;
  nonBookCount: number;
  anchorElo: number | null;
}): number {
  const { accuracy, acpl, blunders, mistakes, brilliants, nonBookCount, anchorElo } = params;
  const confidence = Math.min(1, nonBookCount / 12);

  if (anchorElo !== null) {
    // Chess.com-style rating-anchored game performance
    const expAcc = expectedAccuracyForElo(anchorElo);
    const accDelta = (accuracy - expAcc) * 28;
    const cplRef = Math.max(12, 135 - (anchorElo - 500) * 0.052);
    const cplDelta = Math.max(-240, Math.min(260, (cplRef - acpl) * 2.8));
    const tacticalAdj = brilliants * 50 - blunders * 45 - mistakes * 18;

    const raw = anchorElo + (accDelta * 0.65 + cplDelta * 0.35 + tacticalAdj) * (0.5 + 0.5 * confidence);
    const clamped = Math.max(250, Math.min(3100, raw));
    return Math.round(clamped / 50) * 50;
  }

  // Unrated statistical regression combining Volatility-Weighted Accuracy + ACPL
  const accCurve = 300 + Math.pow(Math.max(0, Math.min(100, accuracy)) / 100, 2.05) * 2500;
  const cplCurve = Math.max(350, Math.min(2850, 2900 - Math.log(Math.max(5, acpl) + 4) * 560));
  const blended = accCurve * 0.58 + cplCurve * 0.42 + brilliants * 50 - blunders * 60 - mistakes * 20;

  const damped = 1200 * (1 - confidence) + blended * confidence;
  return Math.max(250, Math.min(2950, Math.round(damped / 50) * 50));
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
  evAfter: PositionEval,
  reviewerElo: ReviewerEloLevel = 1600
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
  const openingEco = openingAfter?.eco || openingBefore?.eco;
  const openingName = openingAfter?.name || openingBefore?.name;

  // Book move: verified in official 3,865-entry Lichess ECO book OR early cloud-cached theory
  const isBookMove =
    (plyIndex < 18 && isKnownEcoPosition(mv.fenAfter) && winPctLoss <= 4.5) ||
    (plyIndex < 8 && evAfter.source === 'cloud' && winPctLoss <= 2.2);

  const gap12 =
    topLine && secondLine
      ? Math.max(0, isWhite ? topLine.cp - secondLine.cp : secondLine.cp - topLine.cp)
      : 0;

  // Tactical sacrifice: moving a minor+ piece onto an opponent-attacked square with net material risk >= 150cp
  // OR leaving a minor+ piece en prise while maintaining a winning/equal tactical position
  const oppColor = isWhite ? 'b' : 'w';
  const pieceOnFrom = chessBefore.get(mv.from as Parameters<Chess['get']>[0]);
  const targetPiece = chessBefore.get(mv.to as Parameters<Chess['get']>[0]);
  const movedVal = pieceOnFrom ? PIECE_VAL[pieceOnFrom.type] || 100 : 100;
  const capturedVal = targetPiece ? PIECE_VAL[targetPiece.type] || 0 : 0;
  const isAttackedByOpp = chessAfter.isAttacked(
    mv.to as Parameters<Chess['isAttacked']>[0],
    oppColor
  );
  const isSimpleRecapture = Boolean(targetPiece) && capturedVal >= movedVal - 50;

  let leftPieceEnPrise = false;
  if (!isSimpleRecapture && playerCpBefore < 500) {
    const boardAfter = chessAfter.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sqP = boardAfter[r][c];
        if (!sqP || sqP.color !== mv.color || sqP.type === 'p' || sqP.type === 'k') continue;
        const sqName = `${'abcdefgh'[c]}${8 - r}` as Parameters<Chess['isAttacked']>[0];
        if (chessAfter.isAttacked(sqName, oppColor) && !chessAfter.isAttacked(sqName, mv.color)) {
          leftPieceEnPrise = true;
          break;
        }
      }
      if (leftPieceEnPrise) break;
    }
  }

  const isMaterialSacrifice =
    !mv.san.includes('#') &&
    playerCpBefore < 550 &&
    ((isAttackedByOpp && movedVal >= 320 && movedVal >= capturedVal + 150) || leftPieceEnPrise);

  const tol = REVIEWER_PROFILES[reviewerElo]?.tolerance ?? 1.0;

  // Chess.com-aligned Expected-Points / Win% thresholds
  let category: MoveCategoryKey = 'good';
  if (isBookMove) {
    category = 'book';
  } else if (rankIndex === 0 || winPctLoss <= 0.6 * tol) {
    if (isMaterialSacrifice && winPctLoss <= 2.2 * tol && playerWinAfter >= 48 && gap12 >= 55) {
      category = 'brilliant';
    } else if (
      !isSimpleRecapture &&
      playerCpBefore < 480 &&
      gap12 >= 210 &&
      legalCount > 4 &&
      playerWinAfter >= 52
    ) {
      category = 'great';
    } else {
      category = 'best';
    }
  } else if (winPctLoss <= 2.2 * tol) {
    category = 'excellent';
  } else if (winPctLoss <= 5.0 * tol) {
    category = 'good';
  } else if (winPctLoss <= 8.5 * tol) {
    category = 'inaccuracy';
  } else if (winPctLoss <= 17.5 * tol) {
    if (playerWinBefore >= 68 && gap12 >= 180) {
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
  const bestPvSan = topLine?.pvSan ?? [];
  const insight = buildRichCoachInsight({
    fenBefore: mv.fenBefore,
    fenAfter: mv.fenAfter,
    from: mv.from,
    to: mv.to,
    san: mv.san,
    color: mv.color,
    plyIndex,
    category,
    bestSan: bestMoveSan,
    bestPvSan,
    openingName,
    openingEco,
    winLoss: winPctLoss,
    evalAfterStr,
    mateAfter: evAfter.mate,
    reviewerElo,
  });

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
    openingEco,
    openingName,
    coachTag: insight.tag,
    comment: insight.comment,
    bestPvSan,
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
    reviewerElo?: ReviewerEloLevel;
    whiteElo?: string;
    blackElo?: string;
    onProgress?: (
      current: number,
      total: number,
      partialMoves: ReviewedMove[],
      partialSummary: GameReviewSummary
    ) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{ reviewedMoves: ReviewedMove[]; summary: GameReviewSummary; evalsByPly: PositionEval[] }> {
  await ensureEcoBookLoaded();

  const depth = options.depth ?? 14;
  const reviewerElo = options.reviewerElo ?? 1600;
  const totalPositions = moves.length + 1;
  const evalsByPly: PositionEval[] = [];
  const reviewedMoves: ReviewedMove[] = [];
  let lastOpeningName = '';
  let lastOpeningEco = '';

  const eloContext = { whiteElo: options.whiteElo, blackElo: options.blackElo };

  for (let i = 0; i < totalPositions; i++) {
    if (options.signal?.aborted) {
      throw new Error('Analisis dibatalkan.');
    }
    const fen = i === 0 ? startFen : moves[i - 1].fenAfter;
    const ev = await stockfishService.evaluate(fen, {
      depth,
      multiPv: i < totalPositions - 1 ? 2 : 1,
      useCloud: i <= 16,
    });
    evalsByPly.push(ev);

    if (i > 0) {
      const reviewed = classifySingleMove(i - 1, moves[i - 1], evalsByPly[i - 1], ev, reviewerElo);
      if (reviewed.openingName) {
        lastOpeningName = reviewed.openingName;
        if (reviewed.openingEco) lastOpeningEco = reviewed.openingEco;
      }
      reviewedMoves.push(reviewed);
    }

    const partialSummary = buildReviewSummary(
      reviewedMoves,
      lastOpeningName,
      lastOpeningEco,
      eloContext
    );
    options.onProgress?.(i + 1, totalPositions, [...reviewedMoves], partialSummary);
  }

  return {
    reviewedMoves,
    summary: buildReviewSummary(reviewedMoves, lastOpeningName, lastOpeningEco, eloContext),
    evalsByPly,
  };
}

export function reclassifyFromEvals(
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
  evalsByPly: PositionEval[],
  reviewerElo: ReviewerEloLevel,
  eloContext?: { whiteElo?: string; blackElo?: string }
): { reviewedMoves: ReviewedMove[]; summary: GameReviewSummary } {
  const reviewedMoves: ReviewedMove[] = [];
  let lastOpeningName = '';
  let lastOpeningEco = '';

  for (let i = 0; i < moves.length; i++) {
    const evBefore = evalsByPly[i];
    const evAfter = evalsByPly[i + 1];
    if (!evBefore || !evAfter) break;
    const reviewed = classifySingleMove(i, moves[i], evBefore, evAfter, reviewerElo);
    if (reviewed.openingName) {
      lastOpeningName = reviewed.openingName;
      if (reviewed.openingEco) lastOpeningEco = reviewed.openingEco;
    }
    reviewedMoves.push(reviewed);
  }

  return {
    reviewedMoves,
    summary: buildReviewSummary(reviewedMoves, lastOpeningName, lastOpeningEco, eloContext),
  };
}

export function buildReviewSummary(
  reviewedMoves: ReviewedMove[],
  fallbackOpening = '',
  fallbackEco = '',
  eloContext?: { whiteElo?: string; blackElo?: string }
): GameReviewSummary {
  const emptyCounts = (): Record<MoveCategoryKey, number> => {
    const rec = {} as Record<MoveCategoryKey, number>;
    for (const k of CATEGORY_ORDER) rec[k] = 0;
    return rec;
  };

  const counts = { w: emptyCounts(), b: emptyCounts() };
  let openingName = fallbackOpening;
  let openingEco = fallbackEco;

  const wNonBook: ReviewedMove[] = [];
  const bNonBook: ReviewedMove[] = [];

  for (const m of reviewedMoves) {
    counts[m.color][m.category] += 1;
    if (!m.isForcedOrBook) {
      if (m.color === 'w') wNonBook.push(m);
      else bNonBook.push(m);
    }
    if (m.openingName) {
      openingName = m.openingName;
      if (m.openingEco) openingEco = m.openingEco;
    }
  }

  const whiteAccuracy = computeLichessGameAccuracy(reviewedMoves, 'w');
  const blackAccuracy = computeLichessGameAccuracy(reviewedMoves, 'b');

  const calcAcpl = (arr: ReviewedMove[]) =>
    arr.length === 0
      ? 0
      : Math.round(arr.reduce((s, m) => s + Math.min(400, m.cpLoss), 0) / arr.length);

  const whiteAcpl = calcAcpl(wNonBook);
  const blackAcpl = calcAcpl(bNonBook);

  const wRealElo = parseNumericElo(eloContext?.whiteElo);
  const bRealElo = parseNumericElo(eloContext?.blackElo);
  const gameAnchor =
    wRealElo !== null && bRealElo !== null
      ? Math.round((wRealElo + bRealElo) / 2)
      : wRealElo ?? bRealElo;

  const hasWhiteMoves = reviewedMoves.some((m) => m.color === 'w');
  const hasBlackMoves = reviewedMoves.some((m) => m.color === 'b');

  return {
    whiteAccuracy,
    blackAccuracy,
    whiteAcpl,
    blackAcpl,
    whiteEstElo: hasWhiteMoves
      ? estimatePerformanceElo({
          accuracy: whiteAccuracy,
          acpl: whiteAcpl,
          blunders: counts.w.blunder,
          mistakes: counts.w.mistake + counts.w.miss,
          brilliants: counts.w.brilliant,
          nonBookCount: wNonBook.length,
          anchorElo: gameAnchor,
        })
      : 0,
    blackEstElo: hasBlackMoves
      ? estimatePerformanceElo({
          accuracy: blackAccuracy,
          acpl: blackAcpl,
          blunders: counts.b.blunder,
          mistakes: counts.b.mistake + counts.b.miss,
          brilliants: counts.b.brilliant,
          nonBookCount: bNonBook.length,
          anchorElo: gameAnchor,
        })
      : 0,
    eloAnchored: gameAnchor !== null,
    counts,
    openingEco: openingEco || undefined,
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

  const avgAccuracy = computeLichessGameAccuracy(reviewedMoves, targetColor);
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
    if (m.rankIndex === 0 && m.cpLoss <= 5) {
      exactTop1Weight += w;
    }
    if (m.category === 'blunder') blunderCount++;
    else if (m.category === 'mistake' || m.category === 'miss') mistakeCount++;
  }

  const engineMatchPct = totalWeight > 0 ? (exactTop1Weight / totalWeight) * 100 : 0;

  if (tested.length < 12) {
    return {
      testedCount: tested.length,
      filteredCount: filtered.length,
      engineMatchPct: Math.round(engineMatchPct),
      avgAccuracy,
      avgCpl,
      suspicionScore: 0,
      verdict: 'waiting' as const,
    };
  }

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
    avgAccuracy,
    avgCpl,
    suspicionScore: score,
    verdict,
  };
}
