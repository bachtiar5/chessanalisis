import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Loader2,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  fetchChessComRecentGames,
  fetchLichessRecentGames,
  parseUniversalInput,
  type ParsedGameResult,
} from '../services/importers';
import type { ImportedGamePreview } from '../types/chess';

interface ScoutingDashboardProps {
  onAnalyzeGame: (parsed: ParsedGameResult, searchedUser: string) => void;
}

interface OpeningBucket {
  name: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  sampleGame: ImportedGamePreview;
}

export const ScoutingDashboard: React.FC<ScoutingDashboardProps> = ({ onAnalyzeGame }) => {
  const [platform, setPlatform] = useState<'chesscom' | 'lichess'>('chesscom');
  const [username, setUsername] = useState('');
  const [searchedName, setSearchedName] = useState('');
  const [loading, setLoading] = useState(false);
  const [openingColor, setOpeningColor] = useState<'w' | 'b'>('w');
  const [error, setError] = useState<string | null>(null);
  const [games, setGames] = useState<ImportedGamePreview[]>([]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!username.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const list =
        platform === 'chesscom'
          ? await fetchChessComRecentGames(username)
          : await fetchLichessRecentGames(username);
      setGames(list);
      setSearchedName(username.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat game.');
      setGames([]);
    } finally {
      setLoading(false);
    }
  };

  const stats = useMemo(() => {
    if (games.length === 0 || !searchedName) return null;
    const lower = searchedName.toLowerCase();

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let ratingSum = 0;
    let ratingCount = 0;

    const tcMap = new Map<string, { games: number; wins: number; draws: number; losses: number }>();
    const lossCauses = { checkmate: 0, resignation: 0, timeout: 0, other: 0 };
    const winCauses = { checkmate: 0, resignation: 0, timeout: 0, other: 0 };
    const openingMapW = new Map<string, OpeningBucket>();
    const openingMapB = new Map<string, OpeningBucket>();

    for (const g of games) {
      const isWhite = g.whiteName.toLowerCase() === lower;
      const myElo = Number(isWhite ? g.whiteElo : g.blackElo);
      if (Number.isFinite(myElo) && myElo > 100) {
        ratingSum += myElo;
        ratingCount++;
      }

      let outcome: 'w' | 'd' | 'l' = 'd';
      if ((isWhite && g.result === '1-0') || (!isWhite && g.result === '0-1')) {
        wins++;
        outcome = 'w';
      } else if ((isWhite && g.result === '0-1') || (!isWhite && g.result === '1-0')) {
        losses++;
        outcome = 'l';
      } else {
        draws++;
      }

      const tcKey = (g.timeClass || 'rapid').toLowerCase();
      const tcEntry = tcMap.get(tcKey) || { games: 0, wins: 0, draws: 0, losses: 0 };
      tcEntry.games++;
      if (outcome === 'w') tcEntry.wins++;
      else if (outcome === 'l') tcEntry.losses++;
      else tcEntry.draws++;
      tcMap.set(tcKey, tcEntry);

      // Parse termination cause from PGN
      const termMatch = g.pgn.match(/\[Termination "([^"]+)"\]/);
      const term = (termMatch?.[1] || '').toLowerCase();
      if (outcome === 'l' || outcome === 'w') {
        const bucket = outcome === 'l' ? lossCauses : winCauses;
        if (term.includes('checkmate') || g.pgn.includes('#')) bucket.checkmate++;
        else if (term.includes('time') || term.includes('forfeit')) bucket.timeout++;
        else if (term.includes('resign') || term.includes('abandon')) bucket.resignation++;
        else bucket.other++;
      }

      const opName = (g.opening || 'Standard / Lainnya').split(' ').slice(0, 4).join(' ');
      const targetMap = isWhite ? openingMapW : openingMapB;
      const existing = targetMap.get(opName) || {
        name: opName,
        games: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        sampleGame: g,
      };
      existing.games++;
      if (outcome === 'w') existing.wins++;
      else if (outcome === 'l') existing.losses++;
      else existing.draws++;
      targetMap.set(opName, existing);
    }

    const sortOpenings = (m: Map<string, OpeningBucket>) =>
      Array.from(m.values()).sort((a, b) => b.games - a.games);

    return {
      total: games.length,
      wins,
      draws,
      losses,
      winPct: Math.round((wins / games.length) * 100),
      drawPct: Math.round((draws / games.length) * 100),
      lossPct: Math.max(0, 100 - Math.round((wins / games.length) * 100) - Math.round((draws / games.length) * 100)),
      avgRating: ratingCount > 0 ? Math.round(ratingSum / ratingCount) : null,
      timeControls: Array.from(tcMap.entries()).sort((a, b) => b[1].games - a[1].games),
      lossCauses,
      winCauses,
      openingsW: sortOpenings(openingMapW),
      openingsB: sortOpenings(openingMapB),
    };
  }, [games, searchedName]);

  const handleOpenGame = async (g: ImportedGamePreview) => {
    try {
      const parsed = await parseUniversalInput(g.pgn, g.source, g.url);
      onAnalyzeGame(parsed, searchedName);
    } catch {
      setError('Gagal membuka PGN game ini.');
    }
  };

  const activeOpenings = stats ? (openingColor === 'w' ? stats.openingsW : stats.openingsB) : [];

  return (
    <div className="max-w-[1100px] w-full mx-auto px-4 py-5 space-y-5">
      {/* Search Bar Card */}
      <div className="chess-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--accent-green)]" />
              Scouting &amp; Statistik Profil (30 Game Terakhir)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Cek opening terkuat/terlemah, pola penyebab kalah, dan performa per mode waktu secara instan.
            </p>
          </div>
          <div className="flex rounded-[7px] overflow-hidden border border-[var(--border-subtle)] text-xs">
            <button
              onClick={() => setPlatform('chesscom')}
              className={`px-3 py-1.5 font-bold cursor-pointer ${
                platform === 'chesscom'
                  ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
              }`}
            >
              Chess.com
            </button>
            <button
              onClick={() => setPlatform('lichess')}
              className={`px-3 py-1.5 font-bold cursor-pointer ${
                platform === 'lichess'
                  ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
              }`}
            >
              Lichess
            </button>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={platform === 'chesscom' ? 'Username Chess.com (mis. Hanss_Chess)' : 'Username Lichess'}
            className="flex-1 px-3.5 py-2.5 rounded-[8px] text-sm border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-green)]"
            style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
          />
          <button
            type="submit"
            disabled={loading}
            className="chess-btn-primary px-5 py-2.5 rounded-[8px] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Scan Profil
          </button>
        </form>

        {error && (
          <div className="p-3 rounded-[8px] text-xs border border-[oklch(0.56_0.21_25)] bg-[oklch(0.28_0.08_25)] text-[oklch(0.95_0.01_25)]">
            {error}
          </div>
        )}
      </div>

      {stats && (
        <>
          {/* Overview Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="chess-surface p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span className="font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                  Ringkasan ({stats.total} Game)
                </span>
                {stats.avgRating && (
                  <span className="font-mono-chess font-bold text-[var(--text-primary)]">
                    Avg {stats.avgRating}
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-3 font-mono-chess">
                <span className="text-lg font-extrabold text-[var(--accent-green)]">
                  {stats.wins}M
                </span>
                <span className="text-sm font-bold text-[var(--text-muted)]">{stats.draws}S</span>
                <span className="text-lg font-extrabold text-[oklch(0.72_0.19_25)]">
                  {stats.losses}K
                </span>
              </div>
              <div className="h-3 rounded-[5px] overflow-hidden flex text-[9px] font-mono-chess font-bold">
                <div
                  style={{ width: `${stats.winPct}%`, backgroundColor: 'var(--accent-green)', color: 'var(--accent-green-ink)' }}
                  className="flex items-center justify-center"
                >
                  {stats.winPct >= 15 ? `${stats.winPct}%` : ''}
                </div>
                <div
                  style={{ width: `${stats.drawPct}%`, backgroundColor: 'oklch(0.55 0.008 85)', color: 'oklch(0.96 0.004 85)' }}
                  className="flex items-center justify-center"
                >
                  {stats.drawPct >= 15 ? `${stats.drawPct}%` : ''}
                </div>
                <div
                  style={{ width: `${stats.lossPct}%`, backgroundColor: 'oklch(0.56 0.21 25)', color: 'oklch(0.98 0.004 25)' }}
                  className="flex items-center justify-center"
                >
                  {stats.lossPct >= 15 ? `${stats.lossPct}%` : ''}
                </div>
              </div>
            </div>

            {/* Loss Causes */}
            <div className="chess-surface p-4 space-y-2">
              <div className="text-xs font-bold text-[var(--text-secondary)]">
                Penyebab Kekalahan ({stats.losses} Kalah)
              </div>
              <div className="space-y-1.5 text-xs font-mono-chess">
                <div className="flex justify-between">
                  <span className="font-sans text-[var(--text-muted)]">Skakmat</span>
                  <strong className="text-[var(--text-primary)]">{stats.lossCauses.checkmate}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[var(--text-muted)]">Menyerah (Resign)</span>
                  <strong className="text-[var(--text-primary)]">{stats.lossCauses.resignation}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[var(--text-muted)]">Habis Waktu (Timeout)</span>
                  <strong className="text-[oklch(0.81_0.15_88)]">{stats.lossCauses.timeout}</strong>
                </div>
              </div>
            </div>

            {/* Time Control Breakdown */}
            <div className="chess-surface p-4 space-y-2">
              <div className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                Performa per Time Control
              </div>
              <div className="space-y-1.5 text-xs">
                {stats.timeControls.map(([tc, d]) => {
                  const wr = Math.round((d.wins / d.games) * 100);
                  return (
                    <div key={tc} className="flex items-center justify-between">
                      <span className="capitalize font-semibold text-[var(--text-primary)]">
                        {tc} ({d.games})
                      </span>
                      <span className="font-mono-chess text-[var(--accent-green)] font-bold">
                        {wr}% Win
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Openings Breakdown */}
          <div className="chess-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--accent-green)]" />
                Opening Terkuat &amp; Terlemah ({searchedName})
              </div>
              <div className="flex rounded-[6px] overflow-hidden border border-[var(--border-subtle)] text-xs">
                <button
                  onClick={() => setOpeningColor('w')}
                  className={`px-3 py-1 font-bold cursor-pointer ${
                    openingColor === 'w'
                      ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                      : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                  }`}
                >
                  Sebagai Putih ({stats.openingsW.reduce((s, o) => s + o.games, 0)})
                </button>
                <button
                  onClick={() => setOpeningColor('b')}
                  className={`px-3 py-1 font-bold cursor-pointer ${
                    openingColor === 'b'
                      ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                      : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                  }`}
                >
                  Sebagai Hitam ({stats.openingsB.reduce((s, o) => s + o.games, 0)})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {activeOpenings.slice(0, 10).map((op) => {
                const wPct = Math.round((op.wins / op.games) * 100);
                const dPct = Math.round((op.draws / op.games) * 100);
                const lPct = Math.max(0, 100 - wPct - dPct);
                return (
                  <div
                    key={op.name}
                    className="chess-elevated p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[var(--text-primary)] truncate">
                          {op.name}
                        </span>
                        <span className="font-mono-chess text-[11px] text-[var(--text-muted)] shrink-0">
                          {op.games} game • {wPct}%W
                        </span>
                      </div>
                      <div className="h-2 rounded-[4px] overflow-hidden flex">
                        <div style={{ width: `${wPct}%`, backgroundColor: 'var(--accent-green)' }} />
                        <div style={{ width: `${dPct}%`, backgroundColor: 'oklch(0.55 0.008 85)' }} />
                        <div style={{ width: `${lPct}%`, backgroundColor: 'oklch(0.56 0.21 25)' }} />
                      </div>
                    </div>
                    <button
                      onClick={() => handleOpenGame(op.sampleGame)}
                      className="px-2.5 py-1.5 rounded-[6px] text-[11px] font-bold chess-btn-secondary flex items-center gap-1 shrink-0 cursor-pointer"
                      style={{ color: 'var(--accent-green)' }}
                      title="Buka & Review salah satu game dari opening ini"
                    >
                      <Sparkles className="w-3 h-3" />
                      Review
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
