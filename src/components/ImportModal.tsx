import React, { useRef, useState } from 'react';
import {
  FileText,
  Globe,
  Loader2,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  fetchChessComRecentGames,
  fetchLichessRecentGames,
  parseUniversalInput,
  type ParsedGameResult,
} from '../services/importers';
import type { ImportedGamePreview } from '../types/chess';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onLoadGame: (parsed: ParsedGameResult, autoReview: boolean, searchedUser?: string) => void;
}

const SAMPLE_OPERA_PGN = `[Event "Paris Opera Game"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[WhiteElo "2600"]
[BlackElo "1800"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

export const ImportModal: React.FC<ImportModalProps> = ({ open, onClose, onLoadGame }) => {
  const [tab, setTab] = useState<'chesscom' | 'lichess' | 'paste'>('chesscom');
  const [chessComUser, setChessComUser] = useState('');
  const [lichessUser, setLichessUser] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [autoReview, setAutoReview] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [games, setGames] = useState<ImportedGamePreview[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleFetchChessCom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const list = await fetchChessComRecentGames(chessComUser);
      setGames(list);
    } catch (err) {
      setGames([]);
      setError(err instanceof Error ? err.message : 'Gagal mengambil game Chess.com.');
    } finally {
      setLoading(false);
    }
  };

  const handleFetchLichess = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const list = await fetchLichessRecentGames(lichessUser);
      setGames(list);
    } catch (err) {
      setGames([]);
      setError(err instanceof Error ? err.message : 'Gagal mengambil game Lichess.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPreview = async (preview: ImportedGamePreview) => {
    setError(null);
    setLoading(true);
    try {
      const parsed = await parseUniversalInput(preview.pgn, preview.source, preview.url);
      if (!parsed.meta.opening && preview.opening) {
        parsed.meta.opening = preview.opening;
      }
      const activeUser = preview.source === 'chesscom' ? chessComUser : lichessUser;
      onLoadGame(parsed, autoReview, activeUser.trim() || undefined);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat game.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadPaste = async () => {
    setError(null);
    setLoading(true);
    try {
      const parsed = await parseUniversalInput(pasteText);
      onLoadGame(parsed, autoReview && parsed.moves.length > 0);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Input tidak valid.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPasteText(text);
    setTab('paste');
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 'var(--z-modal)', backgroundColor: 'oklch(0.10 0.005 85 / 0.80)' }}
      onClick={onClose}
    >
      <div
        className="chess-surface w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">Import Game untuk Analisis</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Support Chess.com, Lichess, PGN, FEN, notasi langkah, dan file .pgn
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-[8px] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[var(--border-subtle)] px-5 pt-2 gap-1">
          {[
            { id: 'chesscom', label: 'Chess.com', icon: Globe },
            { id: 'lichess', label: 'Lichess', icon: Globe },
            { id: 'paste', label: 'PGN / FEN / File', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id as typeof tab);
                  setError(null);
                  setGames([]);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-t-[8px] border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent-green)] text-[var(--text-primary)] bg-[var(--bg-elevated)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {tab === 'chesscom' && (
            <form onSubmit={handleFetchChessCom} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chessComUser}
                  onChange={(e) => setChessComUser(e.target.value)}
                  placeholder="Username Chess.com (contoh: Hikaru, MagnusCarlsen, atau akunmu)"
                  className="flex-1 px-3.5 py-2.5 rounded-[8px] text-sm border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-green)]"
                  style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="chess-btn-primary px-4 py-2.5 rounded-[8px] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Cari Game
                </button>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Menarik hingga 30 game catur terbaru langsung dari Chess.com Public API (gratis, tanpa login).
              </p>
            </form>
          )}

          {tab === 'lichess' && (
            <form onSubmit={handleFetchLichess} className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={lichessUser}
                  onChange={(e) => setLichessUser(e.target.value)}
                  placeholder="Username Lichess (contoh: DrNykterstein)"
                  className="flex-1 px-3.5 py-2.5 rounded-[8px] text-sm border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-green)]"
                  style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="chess-btn-primary px-4 py-2.5 rounded-[8px] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Cari Game
                </button>
              </div>
            </form>
          )}

          {tab === 'paste' && (
            <div className="space-y-3">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={7}
                placeholder="Paste PGN lengkap, daftar langkah (1. e4 e5 2. Nf3...), kode FEN, atau link game Lichess di sini..."
                className="w-full p-3 rounded-[8px] text-xs font-mono-chess border border-[var(--border-subtle)] focus:outline-none focus:border-[var(--accent-green)] resize-y"
                style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pgn,.txt,.fen"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-2 rounded-[8px] text-xs font-semibold border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload .pgn / .fen
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteText(SAMPLE_OPERA_PGN)}
                    className="px-3 py-2 rounded-[8px] text-xs font-semibold border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Contoh Opera Game
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleLoadPaste}
                  disabled={loading || !pasteText.trim()}
                  className="chess-btn-primary px-4 py-2 rounded-[8px] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Muat ke Papan
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              className="p-3 rounded-[8px] text-xs font-medium border"
              style={{
                backgroundColor: 'oklch(0.32 0.08 25)',
                borderColor: 'oklch(0.55 0.16 25)',
                color: 'oklch(0.95 0.02 25)',
              }}
            >
              {error}
            </div>
          )}

          {/* Game list for Chess.com / Lichess */}
          {games.length > 0 && (
            <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
              {games.map((g) => (
                <button
                  key={g.id}
                  onClick={() => handleSelectPreview(g)}
                  className="w-full text-left p-3 rounded-[8px] border border-[var(--border-subtle)] hover:border-[var(--accent-green)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)] truncate">
                      <span>{g.whiteName}</span>
                      <span className="font-mono-chess text-[var(--text-muted)]">({g.whiteElo})</span>
                      <span className="text-[var(--text-muted)]">vs</span>
                      <span>{g.blackName}</span>
                      <span className="font-mono-chess text-[var(--text-muted)]">({g.blackElo})</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                      <span className="capitalize">{g.timeClass}</span>
                      <span>•</span>
                      <span>{g.dateStr}</span>
                      {g.opening && (
                        <>
                          <span>•</span>
                          <span className="truncate">{g.opening}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded text-xs font-mono-chess font-bold"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {g.result}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
        >
          <label className="flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={autoReview}
              onChange={(e) => setAutoReview(e.target.checked)}
              className="accent-[var(--accent-green)]"
            />
            Otomatis jalankan Full Stockfish Review setelah game dimuat
          </label>
        </div>
      </div>
    </div>
  );
};
