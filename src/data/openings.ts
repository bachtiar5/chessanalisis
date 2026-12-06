export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string[];
}

// Keyed by first 4 FEN fields (board, turn, castling, ep)
export const OPENING_BOOK: Record<string, OpeningEntry> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': {
    eco: 'A00',
    name: 'Starting Position',
    moves: ['e4', 'd4', 'Nf3', 'c4'],
  },
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': {
    eco: 'B00',
    name: "King's Pawn Opening",
    moves: ['e5', 'c5', 'e6', 'c6', 'd6', 'Nf6'],
  },
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': {
    eco: 'C20',
    name: "King's Pawn Game",
    moves: ['Nf3', 'Bc4', 'Nc3', 'f4', 'd4'],
  },
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': {
    eco: 'C40',
    name: "King's Knight Opening",
    moves: ['Nc6', 'Nf6', 'd6'],
  },
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': {
    eco: 'C44',
    name: 'Open Game',
    moves: ['Bb5', 'Bc4', 'd4', 'Nc3'],
  },
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': {
    eco: 'C60',
    name: 'Ruy Lopez',
    moves: ['a6', 'Nf6', 'Bc5', 'd6'],
  },
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': {
    eco: 'C50',
    name: 'Italian Game',
    moves: ['Bc5', 'Nf6', 'Be7'],
  },
  'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -': {
    eco: 'C50',
    name: 'Giuoco Piano',
    moves: ['c3', 'd3', 'O-O', 'b4'],
  },
  'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -': {
    eco: 'C55',
    name: 'Two Knights Defense',
    moves: ['d3', 'Ng5', 'd4', 'O-O'],
  },
  'r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq -': {
    eco: 'C45',
    name: 'Scotch Game',
    moves: ['exd4'],
  },
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': {
    eco: 'B20',
    name: 'Sicilian Defense',
    moves: ['Nf3', 'Nc3', 'c3', 'd4'],
  },
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': {
    eco: 'B27',
    name: 'Sicilian Defense',
    moves: ['d6', 'Nc6', 'e6', 'g6'],
  },
  'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': {
    eco: 'B50',
    name: 'Sicilian Defense: Open',
    moves: ['d4', 'Bb5+', 'c3'],
  },
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': {
    eco: 'C00',
    name: 'French Defense',
    moves: ['d4', 'd3', 'Nf3'],
  },
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': {
    eco: 'B10',
    name: 'Caro-Kann Defense',
    moves: ['d4', 'Nc3', 'Nf3'],
  },
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': {
    eco: 'D00',
    name: "Queen's Pawn Opening",
    moves: ['d5', 'Nf6', 'e6', 'f5'],
  },
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': {
    eco: 'D00',
    name: "Queen's Pawn Game",
    moves: ['c4', 'Bf4', 'Nf3', 'e3'],
  },
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -': {
    eco: 'D06',
    name: "Queen's Gambit",
    moves: ['e6', 'c6', 'dxc4'],
  },
  'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR b KQkq -': {
    eco: 'D00',
    name: 'London System',
    moves: ['Nf6', 'c5', 'e6', 'Bf5'],
  },
  'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': {
    eco: 'A45',
    name: 'Indian Defense',
    moves: ['c4', 'Nf3', 'Bf4', 'Bg5'],
  },
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq -': {
    eco: 'A10',
    name: 'English Opening',
    moves: ['e5', 'Nf6', 'c5', 'e6'],
  },
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq -': {
    eco: 'A04',
    name: 'Réti Opening',
    moves: ['d5', 'Nf6', 'c5'],
  },
};

export function getFenCore(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function lookupOpening(fen: string): OpeningEntry | null {
  return OPENING_BOOK[getFenCore(fen)] ?? null;
}
