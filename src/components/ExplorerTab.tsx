import React, { useEffect, useState } from 'react';
import { BookOpen, Crown, Database, Loader2 } from 'lucide-react';
import {
  countPiecesOnBoard,
  fetchOpeningExplorer,
  fetchSyzygyTablebase,
} from '../services/lichessData';
import { lookupOpening } from '../data/openings';
import type { ExplorerResponse, TablebaseMove, TablebaseResponse } from '../types/chess';

interface ExplorerTabProps {
  currentFen: string;
  onPlayUci: (uci: string) => void;
}

function formatGamesCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function tablebaseOutcomeLabel(cat: TablebaseMove['category']): {
  text: string;
  bg: string;
  fg: string;
} {
  // Note: Lichess Tablebase move.category is from the opponent's perspective AFTER the move
  if (cat === 'loss' || cat === 'maybe-loss') {
    return { text: 'Menang', bg: 'oklch(0.69 0.15 130)', fg: 'oklch(0.16 0.02 130)' };
  }
  if (cat === 'blessed-loss') {
    return { text: 'Menang (50m)', bg: 'oklch(0.68 0.13 190)', fg: 'oklch(0.98 0.005 190)' };
  }
  if (cat === 'draw') {
    return { text: 'Remis', bg: 'oklch(0.55 0.015 85)', fg: 'oklch(0.96 0.004 85)' };
  }
  if (cat === 'cursed-win') {
    return { text: 'Kalah (50m)', bg: 'oklch(0.71 0.16 58)', fg: 'oklch(0.16 0.02 58)' };
  }
  return { text: 'Kalah', bg: 'oklch(0.56 0.21 25)', fg: 'oklch(0.98 0.005 25)' };
}

function positionVerdictLabel(cat: TablebaseResponse['category']): {
  text: string;
  color: string;
} {
  if (cat === 'win' || cat === 'maybe-win') {
    return { text: 'Menang Pasti (Teoritis)', color: 'oklch(0.74 0.15 130)' };
  }
  if (cat === 'cursed-win') {
    return { text: 'Menang (Terhalang 50-Langkah)', color: 'oklch(0.75 0.13 190)' };
  }
  if (cat === 'draw') {
    return { text: 'Remis Teoritis', color: 'var(--text-secondary)' };
  }
  if (cat === 'blessed-loss') {
    return { text: 'Kalah (Selamat 50-Langkah)', color: 'oklch(0.81 0.15 88)' };
  }
  return { text: 'Kalah Pasti (Teoritis)', color: 'oklch(0.72 0.19 25)' };
}

export const ExplorerTab: React.FC<ExplorerTabProps> = ({ currentFen, onPlayUci }) => {
  const [db, setDb] = useState<'masters' | 'lichess'>('masters');
  const [loading, setLoading] = useState(false);
  const [explorer, setExplorer] = useState<ExplorerResponse | null>(null);
  const [tablebase, setTablebase] = useState<TablebaseResponse | null>(null);

  const pieceCount = countPiecesOnBoard(currentFen);
  const isEndgame = pieceCount <= 7;
  const localEco = lookupOpening(currentFen);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    if (isEndgame) {
      setExplorer(null);
      fetchSyzygyTablebase(currentFen, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setTablebase(res);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else {
      setTablebase(null);
      fetchOpeningExplorer(currentFen, db, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setExplorer(res);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }

    return () => controller.abort();
  }, [currentFen, db, isEndgame]);

  if (isEndgame) {
    const verdict = tablebase ? positionVerdictLabel(tablebase.category) : null;
    return (
      <div className="space-y-3">
        <div className="chess-elevated p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Crown className="w-4 h-4 text-[var(--accent-green)]" />
              <span>Syzygy 7-Piece Tablebase</span>
            </div>
            <span className="font-mono-chess text-[11px] px-2 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)]">
              {pieceCount} bidak
            </span>
          </div>

          {loading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Memuat hasil matematis Syzygy...
            </div>
          ) : tablebase ? (
            <>
              <div className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: verdict?.color }}>
                  {tablebase.checkmate
                    ? 'Skakmat'
                    : tablebase.stalemate
                    ? 'Pat (Stalemate)'
                    : tablebase.insufficient_material
                    ? 'Material Tidak Cukup'
                    : verdict?.text}
                </span>
                {tablebase.dtm !== null ? (
                  <span className="font-mono-chess text-[11px] text-[var(--text-muted)]">
                    DTM {Math.abs(tablebase.dtm)}
                  </span>
                ) : tablebase.dtz !== null ? (
                  <span className="font-mono-chess text-[11px] text-[var(--text-muted)]">
                    DTZ {Math.abs(tablebase.dtz)}
                  </span>
                ) : null}
              </div>

              <div className="space-y-1">
                {tablebase.moves.slice(0, 10).map((m) => {
                  const badge = tablebaseOutcomeLabel(m.category);
                  return (
                    <button
                      key={m.uci}
                      onClick={() => onPlayUci(m.uci)}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer text-xs"
                    >
                      <span className="font-mono-chess font-bold text-[var(--text-primary)]">
                        {m.san}
                      </span>
                      <div className="flex items-center gap-2">
                        {m.dtm !== null && (
                          <span className="font-mono-chess text-[11px] text-[var(--text-muted)]">
                            M{Math.ceil(Math.abs(m.dtm) / 2)}
                          </span>
                        )}
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-bold"
                          style={{ backgroundColor: badge.bg, color: badge.fg }}
                        >
                          {badge.text}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-4 text-center text-xs text-[var(--text-muted)]">
              Gagal terhubung ke Lichess Syzygy Tablebase API.
            </div>
          )}
        </div>
      </div>
    );
  }

  const totalGames = explorer ? explorer.white + explorer.draws + explorer.black : 0;
  const openingEco = explorer?.opening?.eco || localEco?.eco;
  const openingName = explorer?.opening?.name || localEco?.name;

  return (
    <div className="space-y-3">
      <div className="chess-elevated p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent-green)]" />
            <span>Opening Explorer</span>
          </div>
          <div className="flex rounded-[6px] overflow-hidden border border-[var(--border-subtle)] text-[11px]">
            <button
              onClick={() => setDb('masters')}
              className={`px-2.5 py-1 font-semibold cursor-pointer ${
                db === 'masters'
                  ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
              }`}
            >
              Masters
            </button>
            <button
              onClick={() => setDb('lichess')}
              className={`px-2.5 py-1 font-semibold cursor-pointer ${
                db === 'lichess'
                  ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
              }`}
            >
              Lichess
            </button>
          </div>
        </div>

        {openingName && (
          <div className="px-2.5 py-1.5 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center gap-2 text-xs">
            {openingEco && (
              <span className="font-mono-chess text-[11px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--accent-green)]">
                {openingEco}
              </span>
            )}
            <span className="text-[var(--text-secondary)] font-semibold truncate">{openingName}</span>
          </div>
        )}

        {loading ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Memuat database {db === 'masters' ? 'Masters' : 'Lichess'}...
          </div>
        ) : explorer && explorer.moves.length > 0 ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-1">
              <span>Langkah Populer</span>
              <span className="font-mono-chess">{formatGamesCount(totalGames)} game</span>
            </div>

            {explorer.moves.map((m) => {
              const mTotal = m.white + m.draws + m.black;
              if (mTotal === 0) return null;
              const wPct = Math.round((m.white / mTotal) * 100);
              const dPct = Math.round((m.draws / mTotal) * 100);
              const bPct = Math.max(0, 100 - wPct - dPct);

              return (
                <button
                  key={m.uci}
                  onClick={() => onPlayUci(m.uci)}
                  className="w-full p-2 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer space-y-1 text-left"
                  title="Klik untuk memainkan langkah ini"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-chess font-bold text-[var(--text-primary)]">
                      {m.san}
                    </span>
                    <span className="font-mono-chess text-[11px] text-[var(--text-muted)]">
                      {formatGamesCount(mTotal)}
                      {m.averageRating ? ` • ~${m.averageRating}` : ''}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-[4px] overflow-hidden flex text-[9px] font-mono-chess font-bold">
                    {wPct > 0 && (
                      <div
                        style={{
                          width: `${wPct}%`,
                          backgroundColor: 'oklch(0.93 0.005 85)',
                          color: 'oklch(0.18 0.005 85)',
                        }}
                        className="flex items-center justify-center overflow-hidden"
                      >
                        {wPct >= 18 ? `${wPct}%` : ''}
                      </div>
                    )}
                    {dPct > 0 && (
                      <div
                        style={{
                          width: `${dPct}%`,
                          backgroundColor: 'oklch(0.55 0.008 85)',
                          color: 'oklch(0.96 0.004 85)',
                        }}
                        className="flex items-center justify-center overflow-hidden"
                      >
                        {dPct >= 18 ? `${dPct}%` : ''}
                      </div>
                    )}
                    {bPct > 0 && (
                      <div
                        style={{
                          width: `${bPct}%`,
                          backgroundColor: 'oklch(0.24 0.006 85)',
                          color: 'oklch(0.92 0.004 85)',
                        }}
                        className="flex items-center justify-center overflow-hidden"
                      >
                        {bPct >= 18 ? `${bPct}%` : ''}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="py-6 text-center space-y-1.5">
            <Database className="w-5 h-5 mx-auto text-[var(--text-muted)] opacity-60" />
            <div className="text-xs text-[var(--text-muted)]">
              Posisi ini di luar teori {db === 'masters' ? 'Masters' : 'Lichess'}.
            </div>
            {db === 'masters' && (
              <button
                onClick={() => setDb('lichess')}
                className="text-xs font-bold text-[var(--accent-green)] hover:underline cursor-pointer"
              >
                Coba cek di database Lichess →
              </button>
            )}
          </div>
        )}
      </div>

      <p className="text-[11px] text-[var(--text-muted)] px-1 leading-relaxed">
        Didukung database resmi <strong className="text-[var(--text-secondary)]">lichess-org/chess-openings</strong> (3.865 variasi ECO) &amp; Lichess Opening Explorer. Saat bidak tersisa ≤ 7, tab ini otomatis beralih ke <strong className="text-[var(--text-secondary)]">Syzygy 7-Piece Tablebase</strong>.
      </p>
    </div>
  );
};
