import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Flame,
  GraduationCap,
  Lightbulb,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BOT_LEVELS, BOT_PROFILES, type BotEloPreset } from '../services/botEngine';
import { PRACTICE_LESSONS, type PracticeLesson } from '../data/practiceLessons';
import type { SavedBlunderItem } from '../services/blunderBank';
import { MOVE_CATEGORIES } from '../data/categories';
import type { MoveCategoryKey, PieceColor } from '../types/chess';

export interface PracticeCoachFeedback {
  title: string;
  tag: string;
  comment: string;
  category?: MoveCategoryKey;
  canTakeback?: boolean;
  bestMoveSan?: string | null;
}

interface PracticePanelProps {
  subTab: 'bot' | 'lessons' | 'blunders';
  onSubTabChange: (t: 'bot' | 'lessons' | 'blunders') => void;

  // Bot game props
  botElo: BotEloPreset;
  playerColor: PieceColor;
  botThinking: boolean;
  gameOverText: string | null;
  coachAssist: boolean;
  showThreats: boolean;
  threatCount: number;
  hintStage: 0 | 1 | 2;
  coachFeedback: PracticeCoachFeedback;
  moveCount: number;
  onBotEloChange: (elo: BotEloPreset) => void;
  onPlayerColorChange: (c: PieceColor) => void;
  onStartNewBotGame: () => void;
  onToggleCoachAssist: () => void;
  onToggleShowThreats: () => void;
  onRequestHint: () => void;
  onTakeback: () => void;
  onReviewBotGame: () => void;

  // Lessons props
  activeLesson: PracticeLesson;
  completedLessons: string[];
  lessonStatus: 'playing' | 'wrong' | 'solved';
  lessonShowHint: boolean;
  onSelectLesson: (lesson: PracticeLesson) => void;
  onToggleLessonHint: () => void;
  onResetLesson: () => void;
  onNextLesson: () => void;

  // Blunder Bank (Woodpecker) props
  blunderBank: SavedBlunderItem[];
  activeBlunder: SavedBlunderItem | null;
  blunderStatus: 'playing' | 'wrong' | 'solved';
  blunderShowHint: boolean;
  onSelectBlunder: (item: SavedBlunderItem) => void;
  onToggleBlunderHint: () => void;
  onNextBlunder: () => void;
  onDeleteBlunder: (id: string) => void;
}

export const PracticePanel: React.FC<PracticePanelProps> = ({
  subTab,
  onSubTabChange,
  botElo,
  playerColor,
  botThinking,
  gameOverText,
  coachAssist,
  showThreats,
  threatCount,
  hintStage,
  coachFeedback,
  moveCount,
  onBotEloChange,
  onPlayerColorChange,
  onStartNewBotGame,
  onToggleCoachAssist,
  onToggleShowThreats,
  onRequestHint,
  onTakeback,
  onReviewBotGame,
  activeLesson,
  completedLessons,
  lessonStatus,
  lessonShowHint,
  onSelectLesson,
  onToggleLessonHint,
  onResetLesson,
  onNextLesson,
  blunderBank,
  activeBlunder,
  blunderStatus,
  blunderShowHint,
  onSelectBlunder,
  onToggleBlunderHint,
  onNextBlunder,
  onDeleteBlunder,
}) => {
  const cat = coachFeedback.category ? MOVE_CATEGORIES[coachFeedback.category] : null;
  const completedCount = completedLessons.length;
  const progressPct = Math.round((completedCount / PRACTICE_LESSONS.length) * 100);

  return (
    <aside className="chess-surface flex flex-col lg:h-[calc(100vh-5.5rem)] overflow-hidden">
      {/* Top Practice Sub-tabs */}
      <div
        className="grid grid-cols-3 border-b border-[var(--border-subtle)]"
        style={{ backgroundColor: 'var(--bg-elevated)' }}
      >
        <button
          onClick={() => onSubTabChange('bot')}
          className={`flex items-center justify-center gap-1 py-3 text-[11px] font-bold border-b-2 transition-colors cursor-pointer ${
            subTab === 'bot'
              ? 'border-[var(--accent-green)] text-[var(--text-primary)] bg-[var(--bg-panel)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          Lawan Bot
        </button>
        <button
          onClick={() => onSubTabChange('lessons')}
          className={`flex items-center justify-center gap-1 py-3 text-[11px] font-bold border-b-2 transition-colors cursor-pointer ${
            subTab === 'lessons'
              ? 'border-[var(--accent-green)] text-[var(--text-primary)] bg-[var(--bg-panel)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          Misi ({completedCount}/{PRACTICE_LESSONS.length})
        </button>
        <button
          onClick={() => onSubTabChange('blunders')}
          className={`flex items-center justify-center gap-1 py-3 text-[11px] font-bold border-b-2 transition-colors cursor-pointer ${
            subTab === 'blunders'
              ? 'border-[var(--accent-green)] text-[var(--text-primary)] bg-[var(--bg-panel)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          Blunder ({blunderBank.length})
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {subTab === 'bot' && (
          <>
            {/* Fixed-Height Live Coach Box */}
            <div className="chess-elevated p-3.5 h-[142px] flex flex-col justify-between overflow-hidden">
              <div className="space-y-1.5 overflow-y-auto pr-0.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {cat ? (
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: cat.bg, color: cat.fg }}
                      >
                        <span
                          className="w-3.5 h-3.5 block"
                          dangerouslySetInnerHTML={{ __html: cat.svgIcon }}
                        />
                      </span>
                    ) : (
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--accent-green)',
                          color: 'var(--accent-green-ink)',
                        }}
                      >
                        <GraduationCap className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                        {botThinking ? `${BOT_PROFILES[botElo].name} sedang berpikir...` : coachFeedback.title}
                      </div>
                      <div className="text-[10px] font-semibold text-[var(--text-muted)] truncate">
                        {coachFeedback.tag}
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-xs leading-snug text-[var(--text-secondary)]">
                  {coachFeedback.comment}
                </p>
              </div>

              <div className="pt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
                <button
                  onClick={onRequestHint}
                  disabled={botThinking || Boolean(gameOverText)}
                  className="px-2.5 py-1 rounded-[6px] text-[11px] font-bold chess-btn-secondary flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  style={{ color: 'oklch(0.83 0.15 88)' }}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  {hintStage === 0
                    ? 'Petunjuk Bidak'
                    : hintStage === 1
                    ? 'Tampilkan Panah'
                    : 'Panah Aktif'}
                </button>

                <button
                  onClick={onTakeback}
                  disabled={moveCount === 0 || botThinking}
                  className={`px-2.5 py-1 rounded-[6px] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                    coachFeedback.canTakeback ? 'chess-btn-primary' : 'chess-btn-secondary'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  {coachFeedback.canTakeback ? 'Coba Ulang Langkah' : 'Tarik Langkah'}
                </button>
              </div>
            </div>

            {/* Game Over Banner */}
            {gameOverText && (
              <div className="p-3 rounded-[8px] border border-[var(--accent-green)] bg-[oklch(0.28_0.06_130)] space-y-2">
                <div className="text-xs font-extrabold text-[var(--text-primary)]">
                  {gameOverText}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={onReviewBotGame}
                    className="flex-1 chess-btn-primary py-1.5 px-3 rounded-[7px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Full Review Game Ini
                  </button>
                  <button
                    onClick={onStartNewBotGame}
                    className="chess-btn-secondary py-1.5 px-3 rounded-[7px] text-xs font-bold cursor-pointer"
                  >
                    Main Lagi
                  </button>
                </div>
              </div>
            )}

            {/* Beginner Safety Aid Banner */}
            {showThreats && threatCount > 0 && !gameOverText && (
              <div
                className="px-3 py-2 rounded-[8px] border flex items-center gap-2 text-xs"
                style={{
                  backgroundColor: 'oklch(0.27 0.08 25)',
                  borderColor: 'oklch(0.56 0.21 25)',
                  color: 'oklch(0.95 0.01 25)',
                }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-[oklch(0.76_0.19_25)]" />
                <span>
                  Hati-hati! Ada <strong>{threatCount} bidak kamu</strong> yang terancam &amp; belum dijaga (kotak merah).
                </span>
              </div>
            )}

            {/* Bot Settings Card */}
            <div className="chess-elevated p-3.5 space-y-3">
              <div className="text-xs font-bold text-[var(--text-primary)]">Pengaturan Lawan Bot</div>

              <div className="grid grid-cols-2 gap-1.5">
                {BOT_LEVELS.map((lvl) => {
                  const p = BOT_PROFILES[lvl];
                  const active = botElo === lvl;
                  return (
                    <button
                      key={lvl}
                      onClick={() => onBotEloChange(lvl)}
                      className={`p-2 rounded-[7px] text-left border transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-green)] bg-[oklch(0.28_0.05_130)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[var(--text-primary)] flex items-center justify-between">
                        <span>{p.name}</span>
                        <span className="font-mono-chess text-[10px] text-[var(--accent-green)]">
                          {lvl === 3200 ? '3200+' : lvl}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                        {p.title}
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                {BOT_PROFILES[botElo].tagline}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">Main Sebagai</span>
                <div className="flex rounded-[6px] overflow-hidden border border-[var(--border-subtle)] text-xs">
                  <button
                    onClick={() => onPlayerColorChange('w')}
                    className={`px-3 py-1 font-bold cursor-pointer ${
                      playerColor === 'w'
                        ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                    }`}
                  >
                    Putih
                  </button>
                  <button
                    onClick={() => onPlayerColorChange('b')}
                    className={`px-3 py-1 font-bold cursor-pointer ${
                      playerColor === 'b'
                        ? 'bg-[var(--accent-green)] text-[var(--accent-green-ink)]'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                    }`}
                  >
                    Hitam
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1 border-t border-[var(--border-subtle)] text-xs">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                    Sorot Bidak Terancam (Awam)
                  </span>
                  <input
                    type="checkbox"
                    checked={showThreats}
                    onChange={onToggleShowThreats}
                    className="accent-[var(--accent-green)]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                    Koreksi Coach Otomatis
                  </span>
                  <input
                    type="checkbox"
                    checked={coachAssist}
                    onChange={onToggleCoachAssist}
                    className="accent-[var(--accent-green)]"
                  />
                </label>
              </div>

              <button
                onClick={onStartNewBotGame}
                className="chess-btn-primary w-full py-2 px-3 rounded-[8px] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Mulai Pertandingan Baru
              </button>
            </div>
          </>
        )}

        {subTab === 'lessons' && (
          <>
            {/* Progress Bar */}
            <div className="chess-elevated p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--text-primary)]">Progres Sekolah Catur</span>
                <span className="font-mono-chess font-bold text-[var(--accent-green)]">
                  {completedCount}/{PRACTICE_LESSONS.length} ({progressPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <div
                  className="h-full review-progress-bar"
                  style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-green)' }}
                />
              </div>
            </div>

            {/* Active Interactive Lesson Card */}
            <div className="chess-elevated p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-chess text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--accent-green)]">
                  Misi #{activeLesson.order} • {activeLesson.level}
                </span>
                {completedLessons.includes(activeLesson.id) && (
                  <span className="text-[11px] font-bold text-[var(--accent-green)] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Selesai
                  </span>
                )}
              </div>

              <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                {activeLesson.title}
              </h2>

              <div className="p-2.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--accent-green)]">
                Target: {activeLesson.goal}
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {activeLesson.intro}
              </p>

              {lessonShowHint && lessonStatus !== 'solved' && (
                <div className="p-2.5 rounded-[7px] bg-[oklch(0.28_0.06_88)] border border-[oklch(0.75_0.15_88)] text-xs text-[var(--text-primary)]">
                  <strong>Petunjuk:</strong> {activeLesson.hintText}
                </div>
              )}

              {lessonStatus === 'wrong' && (
                <div className="p-2.5 rounded-[7px] bg-[oklch(0.28_0.08_25)] border border-[oklch(0.56_0.21_25)] text-xs text-[var(--text-primary)]">
                  <strong>Belum tepat:</strong> {activeLesson.wrongHint}
                </div>
              )}

              {lessonStatus === 'solved' && (
                <div className="p-2.5 rounded-[7px] bg-[oklch(0.28_0.07_130)] border border-[var(--accent-green)] text-xs text-[var(--text-primary)] space-y-2">
                  <div>
                    <strong>Hebat!</strong> {activeLesson.successText}
                  </div>
                  <button
                    onClick={onNextLesson}
                    className="chess-btn-primary w-full py-2 px-3 rounded-[7px] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    Lanjut ke Misi Berikutnya
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={onToggleLessonHint}
                  disabled={lessonStatus === 'solved'}
                  className="flex-1 chess-btn-secondary py-1.5 px-2.5 rounded-[7px] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                  style={{ color: 'oklch(0.83 0.15 88)' }}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  {lessonShowHint ? 'Sembunyikan Petunjuk' : 'Beri Petunjuk'}
                </button>
                <button
                  onClick={onResetLesson}
                  className="chess-btn-secondary py-1.5 px-2.5 rounded-[7px] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Ulangi
                </button>
              </div>
            </div>

            {/* Curriculum List */}
            <div className="chess-elevated overflow-hidden">
              <div className="px-3 py-2 border-b border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)]">
                Daftar 8 Misi Latihan
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {PRACTICE_LESSONS.map((l) => {
                  const done = completedLessons.includes(l.id);
                  const active = activeLesson.id === l.id;
                  return (
                    <button
                      key={l.id}
                      onClick={() => onSelectLesson(l)}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-[oklch(0.28_0.05_130)] text-[var(--text-primary)] font-bold'
                          : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-chess text-[11px] text-[var(--text-muted)] w-4">
                          {l.order}.
                        </span>
                        <span className="truncate">{l.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                          {l.level}
                        </span>
                        {done && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-green)]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {subTab === 'blunders' && (
          <>
            {blunderBank.length === 0 ? (
              <div className="chess-elevated p-5 text-center space-y-2">
                <Flame className="w-7 h-7 mx-auto text-[var(--accent-green)] opacity-80" />
                <div className="text-sm font-extrabold text-[var(--text-primary)]">
                  Bank Blunder Masih Kosong
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Jalankan <strong>Full Review</strong> pada game Chess.com / Lichess kamu di tab Analisis. Semua <strong>Blunder (??)</strong> &amp; <strong>Miss (×)</strong> otomatis ditabung di sini untuk dilatih ulang ala Woodpecker!
                </p>
              </div>
            ) : (
              <>
                {activeBlunder && (
                  <div className="chess-elevated p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono-chess font-bold px-2 py-0.5 rounded bg-[var(--bg-canvas)] text-[oklch(0.75_0.19_25)]">
                        {activeBlunder.category === 'blunder' ? 'Blunder (??)' : 'Miss (×)'} •{' '}
                        {activeBlunder.color === 'w' ? 'Putih' : 'Hitam'} Jalan
                      </span>
                      <span className="text-[var(--text-muted)] truncate max-w-[160px]">
                        {activeBlunder.gameLabel}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--accent-green)]">
                      Di game asli kamu main {activeBlunder.playedSan}. Temukan langkah terbaiknya!
                    </div>

                    {blunderShowHint && blunderStatus !== 'solved' && (
                      <div className="p-2.5 rounded-[7px] bg-[oklch(0.28_0.06_88)] border border-[oklch(0.75_0.15_88)] text-xs text-[var(--text-primary)]">
                        <strong>Petunjuk:</strong> Perhatikan bidak di petak{' '}
                        <span className="font-mono-chess font-bold">
                          {activeBlunder.bestMoveUci.slice(0, 2)}
                        </span>
                        !
                      </div>
                    )}

                    {blunderStatus === 'wrong' && (
                      <div className="p-2.5 rounded-[7px] bg-[oklch(0.28_0.08_25)] border border-[oklch(0.56_0.21_25)] text-xs text-[var(--text-primary)]">
                        Belum tepat! Coba cari langkah lain atau klik Petunjuk.
                      </div>
                    )}

                    {blunderStatus === 'solved' && (
                      <div className="p-2.5 rounded-[7px] bg-[oklch(0.28_0.07_130)] border border-[var(--accent-green)] text-xs text-[var(--text-primary)] space-y-2">
                        <div>
                          <strong>Tepat! {activeBlunder.bestMoveSan}</strong> — {activeBlunder.comment}
                        </div>
                        <button
                          onClick={onNextBlunder}
                          className="chess-btn-primary w-full py-2 px-3 rounded-[7px] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          Blunder Berikutnya
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={onToggleBlunderHint}
                        disabled={blunderStatus === 'solved'}
                        className="flex-1 chess-btn-secondary py-1.5 px-2.5 rounded-[7px] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                        style={{ color: 'oklch(0.83 0.15 88)' }}
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        {blunderShowHint ? 'Tutup Petunjuk' : 'Beri Petunjuk'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="chess-elevated overflow-hidden">
                  <div className="px-3 py-2 border-b border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)]">
                    Koleksi Bank Blunder ({blunderBank.length})
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {blunderBank.map((item) => {
                      const active = activeBlunder?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                            active ? 'bg-[oklch(0.28_0.05_130)]' : 'hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <button
                            onClick={() => onSelectBlunder(item)}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <div className="font-bold text-[var(--text-primary)] truncate">
                              Hindari {item.playedSan} • {item.gameLabel}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] font-mono-chess">
                              Terpecahkan {item.solvedCount}×
                            </div>
                          </button>
                          <button
                            onClick={() => onDeleteBlunder(item.id)}
                            className="p-1 rounded hover:bg-black/25 text-[var(--text-muted)] hover:text-[oklch(0.72_0.19_25)] cursor-pointer"
                            title="Hapus dari Bank Blunder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
