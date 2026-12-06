import { Chess, type Square } from 'chess.js';
import { stockfishService } from '../engine/stockfishService';
import type { PieceColor } from '../types/chess';

export type BotEloPreset = 400 | 800 | 1200 | 1600 | 2000 | 3200;

export interface BotProfile {
  elo: BotEloPreset;
  name: string;
  title: string;
  tagline: string;
  depth: number;
  multiPv: number;
}

export const BOT_PROFILES: Record<BotEloPreset, BotProfile> = {
  400: {
    elo: 400,
    name: 'Budi',
    title: 'Awam (400 Elo)',
    tagline: 'Santai & sering lupa jaga bidak — cocok buat belajar dasar.',
    depth: 2,
    multiPv: 5,
  },
  800: {
    elo: 800,
    name: 'Raka',
    title: 'Pemula (800 Elo)',
    tagline: 'Paham aturan & makan bidak gratis, kadang lengah kena taktik.',
    depth: 4,
    multiPv: 4,
  },
  1200: {
    elo: 1200,
    name: 'Nadia',
    title: 'Klub (1200 Elo)',
    tagline: 'Main rapi, jarang blunder fatal, cocok buat naik kelas.',
    depth: 6,
    multiPv: 3,
  },
  1600: {
    elo: 1600,
    name: 'Dimas',
    title: 'Menengah (1600 Elo)',
    tagline: 'Taktis, tajam di middlegame, dan kuat di endgame.',
    depth: 10,
    multiPv: 2,
  },
  2000: {
    elo: 2000,
    name: 'Aria',
    title: 'Master (2000 Elo)',
    tagline: 'Hampir tanpa celah — uji ketajaman perhitunganmu.',
    depth: 13,
    multiPv: 1,
  },
  3200: {
    elo: 3200,
    name: 'Stockfish 19',
    title: 'Engine (3200+ Elo)',
    tagline: 'Kekuatan penuh Stockfish 19 NNUE tanpa ampun.',
    depth: 15,
    multiPv: 1,
  },
};

export const BOT_LEVELS: BotEloPreset[] = [400, 800, 1200, 1600, 2000, 3200];

export async function pickBotMove(fen: string, elo: BotEloPreset): Promise<string | null> {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (legal.length === 0) return null;
  if (legal.length === 1) {
    return `${legal[0].from}${legal[0].to}${legal[0].promotion || ''}`;
  }

  // At 400 Elo, 35% chance of playing a natural random legal move (simulating beginner mistakes)
  if (elo === 400 && Math.random() < 0.35) {
    const pick = legal[Math.floor(Math.random() * legal.length)];
    return `${pick.from}${pick.to}${pick.promotion || ''}`;
  }

  const profile = BOT_PROFILES[elo];
  try {
    const ev = await stockfishService.evaluate(fen, {
      depth: profile.depth,
      multiPv: profile.multiPv,
      useCloud: false,
    });

    if (ev.lines.length === 0) {
      const fallback = legal[Math.floor(Math.random() * legal.length)];
      return `${fallback.from}${fallback.to}${fallback.promotion || ''}`;
    }

    if (elo >= 2000 || ev.lines.length === 1) {
      return ev.lines[0].bestMoveUci;
    }

    // Weighted selection across MultiPV lines based on target Elo
    const r = Math.random();
    if (elo === 1600) {
      return r < 0.82 ? ev.lines[0].bestMoveUci : ev.lines[Math.min(1, ev.lines.length - 1)].bestMoveUci;
    }
    if (elo === 1200) {
      if (r < 0.62) return ev.lines[0].bestMoveUci;
      if (r < 0.88) return ev.lines[Math.min(1, ev.lines.length - 1)].bestMoveUci;
      return ev.lines[Math.min(2, ev.lines.length - 1)].bestMoveUci;
    }
    if (elo === 800) {
      if (r < 0.42) return ev.lines[0].bestMoveUci;
      if (r < 0.72) return ev.lines[Math.min(1, ev.lines.length - 1)].bestMoveUci;
      if (r < 0.90) return ev.lines[Math.min(2, ev.lines.length - 1)].bestMoveUci;
      return ev.lines[Math.min(3, ev.lines.length - 1)].bestMoveUci;
    }
    // 400 Elo remaining 65%
    const idx = Math.floor(Math.random() * Math.min(ev.lines.length, 5));
    return ev.lines[idx].bestMoveUci;
  } catch {
    const fallback = legal[Math.floor(Math.random() * legal.length)];
    return `${fallback.from}${fallback.to}${fallback.promotion || ''}`;
  }
}

// Highlight player's undefended pieces that are currently attacked by the opponent (great visual aid for beginners!)
export function findThreatenedSquares(fen: string, playerColor: PieceColor): string[] {
  const chess = new Chess(fen);
  const opp: PieceColor = playerColor === 'w' ? 'b' : 'w';
  const threatened: string[] = [];
  const board = chess.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece.color !== playerColor || piece.type === 'k') continue;
      const sq = `${'abcdefgh'[c]}${8 - r}` as Square;
      const attacked = chess.isAttacked(sq, opp);
      const defended = chess.isAttacked(sq, playerColor);
      if (attacked && !defended) {
        threatened.push(sq);
      }
    }
  }
  return threatened;
}
