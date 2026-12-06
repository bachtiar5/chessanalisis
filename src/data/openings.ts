export interface OpeningEntry {
  eco: string;
  name: string;
}

// Instant built-in fallback while full 3,865-entry Lichess ECO JSON loads
const FALLBACK_BOOK: Record<string, [string, string]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': ['A00', 'Starting Position'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': ['B00', "King's Pawn Game"],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['C20', "King's Pawn Game"],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['C40', "King's Knight Opening"],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['C44', "King's Pawn Game"],
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['C60', 'Ruy Lopez'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': ['C50', 'Italian Game'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['B20', 'Sicilian Defense'],
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['C00', 'French Defense'],
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['B10', 'Caro-Kann Defense'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': ['A40', "Queen's Pawn Game"],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -': ['D06', "Queen's Gambit"],
};

let ecoBook: Record<string, [string, string]> = { ...FALLBACK_BOOK };
let ecoLoaded = false;
let ecoLoadPromise: Promise<void> | null = null;

function fenKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function ensureEcoBookLoaded(): Promise<void> {
  if (ecoLoaded) return Promise.resolve();
  if (ecoLoadPromise) return ecoLoadPromise;

  const base = import.meta.env.BASE_URL || '/';
  const url = `${base}data/eco-book.json`;

  ecoLoadPromise = fetch(url)
    .then((res) => (res.ok ? res.json() : null))
    .then((data: Record<string, [string, string]> | null) => {
      if (data && typeof data === 'object') {
        ecoBook = { ...FALLBACK_BOOK, ...data };
        ecoLoaded = true;
      }
    })
    .catch(() => {})
    .finally(() => {
      ecoLoadPromise = null;
    });

  return ecoLoadPromise;
}

// Kick off background load immediately on app startup
if (typeof window !== 'undefined') {
  void ensureEcoBookLoaded();
}

export function lookupOpening(fen: string): OpeningEntry | null {
  const entry = ecoBook[fenKey(fen)];
  if (!entry) return null;
  return { eco: entry[0], name: entry[1] };
}

export function isKnownEcoPosition(fen: string): boolean {
  return Boolean(ecoBook[fenKey(fen)]);
}
