export type PieceColor = 'w' | 'b';

export type BoardThemeId = 'classic' | 'wood' | 'slate' | 'walnut';

export type ReviewerEloLevel = 800 | 1200 | 1600 | 2000 | 2500 | 3200;

export type MoveCategoryKey =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface EngineLine {
  multipv: number;
  depth: number;
  cp: number; // White perspective centipawns
  mate: number | null; // White perspective mate in N (+ white mates, - black mates)
  pvUci: string[];
  pvSan: string[];
  bestMoveUci: string;
  bestMoveSan: string;
}

export interface PositionEval {
  fen: string;
  depth: number;
  nodes?: number;
  nps?: number;
  cp: number; // White perspective
  mate: number | null;
  lines: EngineLine[];
  source: 'stockfish' | 'cloud' | 'book';
  timeMs: number;
}

export interface ReviewedMove {
  ply: number; // 1-indexed
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  mateAfter: number | null;
  winPctBefore: number; // White win %
  winPctAfter: number; // White win %
  winPctLoss: number; // Player perspective win % lost
  cpLoss: number;
  accuracy: number;
  category: MoveCategoryKey;
  bestMoveSan: string | null;
  bestMoveUci: string | null;
  rankIndex: number; // 0 = top engine move
  openingEco?: string;
  openingName?: string;
  coachTag: string;
  comment: string;
  bestPvSan: string[];
  bestPvUci: string[];
  clockSec?: number;
  timeSpentSec?: number;
  isForcedOrBook: boolean;
  complexityWeight: number;
}

export interface GameMeta {
  whiteName: string;
  whiteElo?: string;
  blackName: string;
  blackElo?: string;
  result: string;
  date?: string;
  timeControl?: string;
  timeControlLabel?: string;
  timeClass?: 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily';
  termination?: string;
  eco?: string;
  event?: string;
  opening?: string;
  source: 'manual' | 'chesscom' | 'lichess' | 'pgn' | 'fen';
  url?: string;
}

export interface PhaseAccuracy {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface GameReviewSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteAcpl: number;
  blackAcpl: number;
  whiteEstElo: number;
  blackEstElo: number;
  eloAnchored: boolean;
  phaseAccuracy: {
    w: PhaseAccuracy;
    b: PhaseAccuracy;
  };
  counts: {
    w: Record<MoveCategoryKey, number>;
    b: Record<MoveCategoryKey, number>;
  };
  openingEco?: string;
  openingName: string;
}

export interface ImportedGamePreview {
  id: string;
  source: 'chesscom' | 'lichess';
  whiteName: string;
  whiteElo: number | string;
  blackName: string;
  blackElo: number | string;
  result: string;
  timeClass: string;
  dateStr: string;
  pgn: string;
  url: string;
  opening?: string;
}

export interface ExplorerMoveStat {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
  averageRating?: number;
}

export interface ExplorerResponse {
  white: number;
  draws: number;
  black: number;
  opening?: { eco: string; name: string } | null;
  moves: ExplorerMoveStat[];
}

export interface TablebaseMove {
  uci: string;
  san: string;
  category: 'win' | 'maybe-win' | 'cursed-win' | 'draw' | 'blessed-loss' | 'maybe-loss' | 'loss';
  dtz: number | null;
  dtm: number | null;
  zeroing: boolean;
}

export interface TablebaseResponse {
  category: 'win' | 'maybe-win' | 'cursed-win' | 'draw' | 'blessed-loss' | 'maybe-loss' | 'loss';
  dtz: number | null;
  dtm: number | null;
  checkmate: boolean;
  stalemate: boolean;
  insufficient_material: boolean;
  moves: TablebaseMove[];
}
