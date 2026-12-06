import type { ExplorerResponse, TablebaseResponse } from '../types/chess';

const explorerCache = new Map<string, ExplorerResponse>();
const tablebaseCache = new Map<string, TablebaseResponse>();

export function countPiecesOnBoard(fen: string): number {
  const boardPart = fen.split(' ')[0] || '';
  let count = 0;
  for (const ch of boardPart) {
    if (/[pnbrqkPNBRQK]/.test(ch)) count++;
  }
  return count;
}

export async function fetchOpeningExplorer(
  fen: string,
  db: 'masters' | 'lichess' = 'masters',
  signal?: AbortSignal
): Promise<ExplorerResponse | null> {
  const key = `${db}:${fen}`;
  const cached = explorerCache.get(key);
  if (cached) return cached;

  const baseUrl =
    db === 'masters'
      ? `https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&moves=10&topGames=0`
      : `https://explorer.lichess.ovh/lichess?fen=${encodeURIComponent(fen)}&ratings=1600,1800,2000,2200,2500&speeds=blitz,rapid,classical&moves=10&topGames=0&recentGames=0`;

  try {
    const res = await fetch(baseUrl, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as ExplorerResponse;
    explorerCache.set(key, data);
    return data;
  } catch {
    return null;
  }
}

export async function fetchSyzygyTablebase(
  fen: string,
  signal?: AbortSignal
): Promise<TablebaseResponse | null> {
  if (countPiecesOnBoard(fen) > 7) return null;

  const cached = tablebaseCache.get(fen);
  if (cached) return cached;

  try {
    const res = await fetch(
      `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`,
      { signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as TablebaseResponse;
    tablebaseCache.set(fen, data);
    return data;
  } catch {
    return null;
  }
}
