import { Chess } from 'chess.js';
import type { GameMeta, ImportedGamePreview } from '../types/chess';

export interface ParsedGameResult {
  pgn: string;
  startFen: string;
  moves: Array<{
    from: string;
    to: string;
    promotion?: string;
    san: string;
    uci: string;
    color: 'w' | 'b';
    fenBefore: string;
    fenAfter: string;
    clockSec?: number;
    timeSpentSec?: number;
  }>;
  meta: GameMeta;
}

function parseClockToSeconds(clkStr: string): number | undefined {
  const parts = clkStr.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return undefined;
}

function parseTimeControlInfo(raw?: string): {
  baseSec?: number;
  incSec: number;
  label?: string;
  timeClass?: GameMeta['timeClass'];
} {
  if (!raw || raw === '-' || raw === '?') return { incSec: 0 };
  if (raw.includes('/')) {
    return { incSec: 0, label: 'Daily', timeClass: 'daily' };
  }
  const [baseStr, incStr] = raw.split('+');
  const baseSec = parseInt(baseStr, 10);
  const incSec = incStr ? parseInt(incStr, 10) || 0 : 0;
  if (!Number.isFinite(baseSec) || baseSec <= 0) return { incSec: 0 };

  const estTotal = baseSec + incSec * 40;
  let timeClass: GameMeta['timeClass'] = 'rapid';
  if (estTotal < 180) timeClass = 'bullet';
  else if (estTotal < 480) timeClass = 'blitz';
  else if (estTotal < 1500) timeClass = 'rapid';
  else timeClass = 'classical';

  const mins = baseSec >= 60 ? `${Math.round(baseSec / 60)}` : `${baseSec}s`;
  const label = `${mins}${incSec > 0 ? `+${incSec}` : '+0'} ${
    timeClass.charAt(0).toUpperCase() + timeClass.slice(1)
  }`;
  return { baseSec, incSec, label, timeClass };
}

// Extract [%clk H:MM:SS.d] annotations in exact ply order from raw PGN move text
function extractClocksFromPgn(pgn: string): Array<number | undefined> {
  const body = pgn.replace(/^\[[^\]]*\]\s*$/gm, '').trim();
  const clocks: Array<number | undefined> = [];
  const regex = /\[%clk\s+([0-9:.]+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(body)) !== null) {
    clocks.push(parseClockToSeconds(m[1]));
  }
  return clocks;
}

// Robust header parser so metadata (WhiteElo, BlackElo, Termination, etc.) is never lost
function extractRawHeaders(pgn: string): Record<string, string> {
  const map: Record<string, string> = {};
  const regex = /^\s*\[([A-Za-z0-9_]+)\s+"([^"]*)"\]\s*$/gm;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(pgn)) !== null) {
    map[m[1]] = m[2];
  }
  return map;
}

export async function fetchChessComRecentGames(username: string): Promise<ImportedGamePreview[]> {
  const clean = username.trim().toLowerCase();
  if (!clean) throw new Error('Masukkan username Chess.com terlebih dahulu.');

  const archivesRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(clean)}/games/archives`);
  if (archivesRes.status === 404) {
    throw new Error(`Username "${username}" tidak ditemukan di Chess.com.`);
  }
  if (!archivesRes.ok) {
    throw new Error(`Gagal menghubungi Chess.com API (HTTP ${archivesRes.status}).`);
  }

  const archivesData = await archivesRes.json();
  const archives: string[] = archivesData.archives || [];
  if (archives.length === 0) {
    throw new Error(`Belum ada riwayat game untuk "${username}" di Chess.com.`);
  }

  // Pull up to the last 2 monthly archives to ensure at least ~25 recent games
  const recentArchives = archives.slice(-2).reverse();
  const collected: ImportedGamePreview[] = [];

  for (const url of recentArchives) {
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = await res.json();
    const games = (data.games || []).slice().reverse();

    for (const g of games) {
      if (!g.pgn || g.rules !== 'chess') continue;
      const whiteResult = g.white?.result || '';
      const blackResult = g.black?.result || '';
      let result = '½-½';
      if (whiteResult === 'win') result = '1-0';
      else if (blackResult === 'win') result = '0-1';

      const endDate = g.end_time ? new Date(g.end_time * 1000) : null;
      const dateStr = endDate
        ? endDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
        : '';

      const ecoMatch = String(g.pgn).match(/\[ECOUrl "https:\/\/www\.chess\.com\/openings\/([^"]+)"\]/);
      const opening = ecoMatch ? ecoMatch[1].replace(/-/g, ' ') : undefined;

      collected.push({
        id: g.uuid || g.url || `${g.end_time}-${collected.length}`,
        source: 'chesscom',
        whiteName: g.white?.username || 'White',
        whiteElo: g.white?.rating ?? '?',
        blackName: g.black?.username || 'Black',
        blackElo: g.black?.rating ?? '?',
        result,
        timeClass: g.time_class || 'rapid',
        dateStr,
        pgn: g.pgn,
        url: g.url || '',
        opening,
      });

      if (collected.length >= 30) break;
    }
    if (collected.length >= 30) break;
  }

  if (collected.length === 0) {
    throw new Error('Tidak ditemukan game catur standar (dengan PGN) untuk akun ini.');
  }

  return collected;
}

export async function fetchLichessRecentGames(username: string): Promise<ImportedGamePreview[]> {
  const clean = username.trim();
  if (!clean) throw new Error('Masukkan username Lichess terlebih dahulu.');

  const url = `https://lichess.org/api/games/user/${encodeURIComponent(clean)}?max=25&pgnInJson=true&opening=true&perfType=bullet,blitz,rapid,classical`;
  const res = await fetch(url, {
    headers: { Accept: 'application/x-ndjson' },
  });

  if (res.status === 404) {
    throw new Error(`Username "${username}" tidak ditemukan di Lichess.`);
  }
  if (!res.ok) {
    throw new Error(`Gagal mengambil game dari Lichess (HTTP ${res.status}).`);
  }

  const text = await res.text();
  const lines = text.split('\n').filter((l) => l.trim().length > 0);
  const games: ImportedGamePreview[] = [];

  for (const line of lines) {
    try {
      const g = JSON.parse(line);
      if (!g.pgn) continue;
      let result = '½-½';
      if (g.winner === 'white') result = '1-0';
      else if (g.winner === 'black') result = '0-1';

      const dateStr = g.createdAt
        ? new Date(g.createdAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
        : '';

      games.push({
        id: g.id,
        source: 'lichess',
        whiteName: g.players?.white?.user?.name || 'White',
        whiteElo: g.players?.white?.rating ?? '?',
        blackName: g.players?.black?.user?.name || 'Black',
        blackElo: g.players?.black?.rating ?? '?',
        result,
        timeClass: g.speed || 'rapid',
        dateStr,
        pgn: g.pgn,
        url: `https://lichess.org/${g.id}`,
        opening: g.opening?.name,
      });
    } catch {
      // skip malformed ndjson line
    }
  }

  if (games.length === 0) {
    throw new Error('Tidak ada game Lichess yang ditemukan untuk username ini.');
  }

  return games;
}

export async function fetchLichessGameById(gameId: string): Promise<string> {
  const cleanId = gameId.slice(0, 8);
  const res = await fetch(`https://lichess.org/game/export/${cleanId}?clocks=false&evals=false`, {
    headers: { Accept: 'application/x-chess-pgn' },
  });
  if (!res.ok) {
    throw new Error('Gagal mengunduh PGN dari tautan Lichess tersebut.');
  }
  return await res.text();
}

function isLikelyFen(input: string): boolean {
  const parts = input.trim().split(/\s+/);
  if (parts.length < 4 || parts.length > 6) return false;
  const ranks = parts[0].split('/');
  return ranks.length === 8 && (parts[1] === 'w' || parts[1] === 'b');
}

export async function parseUniversalInput(
  rawInput: string,
  overrideSource?: GameMeta['source'],
  overrideUrl?: string
): Promise<ParsedGameResult> {
  let trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Input kosong. Paste PGN, FEN, atau link Lichess.');
  }

  // Only treat input as a standalone URL when it is a single-line link (not a full PGN with [Site]/[Link] headers)
  const isStandaloneUrl = !trimmed.includes('\n') && !trimmed.includes('[') && !/\s/.test(trimmed);

  // Detect standalone Lichess game URL
  if (isStandaloneUrl) {
    const lichessMatch = trimmed.match(/lichess\.org\/([a-zA-Z0-9]{8,12})/);
    if (lichessMatch) {
      const pgn = await fetchLichessGameById(lichessMatch[1]);
      return parseUniversalInput(pgn, 'lichess', `https://lichess.org/${lichessMatch[1].slice(0, 8)}`);
    }

    // Detect standalone Chess.com game URL
    if (/chess\.com\/(game|analysis\/game)\//i.test(trimmed)) {
      throw new Error(
        'Chess.com tidak membuka API publik per-link game langsung. Gunakan tab "Chess.com" dengan username kamu, atau klik Share -> Copy PGN di Chess.com lalu paste di sini.'
      );
    }
  }

  // Detect FEN
  if (isLikelyFen(trimmed)) {
    const chess = new Chess();
    try {
      chess.load(trimmed);
    } catch {
      throw new Error('Format FEN tidak valid. Pastikan jumlah kotak dan giliran benar.');
    }
    return {
      pgn: '',
      startFen: chess.fen(),
      moves: [],
      meta: {
        whiteName: 'Putih',
        blackName: 'Hitam',
        result: '*',
        source: overrideSource ?? 'fen',
        url: overrideUrl,
      },
    };
  }

  // Parse PGN (including raw move list like "1. e4 e5 2. Nf3 Nc6")
  const chess = new Chess();
  try {
    chess.loadPgn(trimmed);
  } catch {
    // Strip Chess.com clock annotations or comments if strict parser chokes
    const sanitized = trimmed
      .replace(/\{[^}]*\}/g, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\$\d+/g, '');
    try {
      chess.loadPgn(sanitized);
    } catch {
      throw new Error('Format PGN / langkah tidak dikenali. Pastikan notasi catur standar (SAN) atau FEN valid.');
    }
  }

  const headers = { ...extractRawHeaders(trimmed), ...chess.getHeaders() };
  const startFen = headers.FEN || new Chess().fen();
  const history = chess.history({ verbose: true });
  const rawClocks = extractClocksFromPgn(trimmed);
  const tcInfo = parseTimeControlInfo(headers.TimeControl);

  const replay = new Chess(startFen);
  const moves: ParsedGameResult['moves'] = [];
  let lastClockW: number | undefined = tcInfo.baseSec;
  let lastClockB: number | undefined = tcInfo.baseSec;

  for (let i = 0; i < history.length; i++) {
    const m = history[i];
    const fenBefore = replay.fen();
    const res = replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    if (!res) break;

    const clk = rawClocks.length === history.length ? rawClocks[i] : undefined;
    let timeSpentSec: number | undefined;
    if (clk !== undefined) {
      const prevClk = res.color === 'w' ? lastClockW : lastClockB;
      if (prevClk !== undefined) {
        timeSpentSec = Math.max(0.1, Math.round((prevClk + tcInfo.incSec - clk) * 10) / 10);
      }
      if (res.color === 'w') lastClockW = clk;
      else lastClockB = clk;
    }

    moves.push({
      from: res.from,
      to: res.to,
      promotion: res.promotion,
      san: res.san,
      uci: `${res.from}${res.to}${res.promotion || ''}`,
      color: res.color,
      fenBefore,
      fenAfter: replay.fen(),
      clockSec: clk,
      timeSpentSec,
    });
  }

  const ecoUrl = headers.ECOUrl || '';
  const openingFromUrl = ecoUrl.includes('/openings/')
    ? ecoUrl.split('/openings/')[1].replace(/-/g, ' ')
    : undefined;

  return {
    pgn: trimmed,
    startFen,
    moves,
    meta: {
      whiteName: headers.White || 'Putih',
      whiteElo: headers.WhiteElo && headers.WhiteElo !== '?' ? headers.WhiteElo : undefined,
      blackName: headers.Black || 'Hitam',
      blackElo: headers.BlackElo && headers.BlackElo !== '?' ? headers.BlackElo : undefined,
      result: headers.Result || '*',
      date: headers.Date && headers.Date !== '????.??.??' ? headers.Date : undefined,
      timeControl: headers.TimeControl,
      timeControlLabel: tcInfo.label,
      timeClass: tcInfo.timeClass,
      termination: headers.Termination,
      eco: headers.ECO,
      event: headers.Event,
      opening: headers.Opening || openingFromUrl,
      source: overrideSource ?? 'pgn',
      url: overrideUrl || headers.Link,
    },
  };
}
