import type { PieceColor, ReviewedMove } from '../types/chess';

export interface SavedBlunderItem {
  id: string;
  fenBefore: string;
  color: PieceColor;
  playedSan: string;
  bestMoveUci: string;
  bestMoveSan: string;
  category: 'blunder' | 'miss';
  comment: string;
  gameLabel: string;
  solvedCount: number;
  savedAt: number;
}

const STORAGE_KEY = 'checkreview_blunder_bank_v1';
const MAX_ITEMS = 40;

export function loadBlunderBank(): SavedBlunderItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBlundersFromReview(
  reviewedMoves: ReviewedMove[],
  gameLabel: string
): SavedBlunderItem[] {
  const existing = loadBlunderBank();
  const byFen = new Map<string, SavedBlunderItem>();
  for (const item of existing) {
    byFen.set(item.fenBefore, item);
  }

  for (const m of reviewedMoves) {
    if ((m.category !== 'blunder' && m.category !== 'miss') || !m.bestMoveUci || !m.bestMoveSan) {
      continue;
    }
    if (!byFen.has(m.fenBefore)) {
      byFen.set(m.fenBefore, {
        id: `${Date.now()}-${m.ply}-${Math.random().toString(36).slice(2, 6)}`,
        fenBefore: m.fenBefore,
        color: m.color,
        playedSan: m.san,
        bestMoveUci: m.bestMoveUci,
        bestMoveSan: m.bestMoveSan,
        category: m.category,
        comment: m.comment,
        gameLabel,
        solvedCount: 0,
        savedAt: Date.now(),
      });
    }
  }

  const merged = Array.from(byFen.values())
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, MAX_ITEMS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {}
  return merged;
}

export function markBlunderSolved(id: string): SavedBlunderItem[] {
  const list = loadBlunderBank().map((item) =>
    item.id === id ? { ...item, solvedCount: item.solvedCount + 1 } : item
  );
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {}
  return list;
}

export function deleteBlunderItem(id: string): SavedBlunderItem[] {
  const list = loadBlunderBank().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {}
  return list;
}
