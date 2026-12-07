import type { GameMeta, GameReviewSummary, ReviewedMove } from '../types/chess';

// Generates a crisp 1200x630 shareable PNG review card completely client-side (zero server cost!)
export function downloadReviewCardPng(
  meta: GameMeta,
  summary: GameReviewSummary,
  reviewedMoves: ReviewedMove[]
): void {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background matte charcoal-olive
  ctx.fillStyle = '#1b1a18';
  ctx.fillRect(0, 0, W, H);

  // Subtle inner panel
  ctx.fillStyle = '#262421';
  roundRect(ctx, 40, 36, W - 80, H - 72, 20);
  ctx.fill();
  ctx.strokeStyle = '#3c3934';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Brand header
  ctx.fillStyle = '#81b64c';
  roundRect(ctx, 76, 68, 44, 44, 10);
  ctx.fill();
  ctx.fillStyle = '#16210c';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('♞', 98, 99);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3f2ee';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('CheckReview', 134, 92);
  ctx.fillStyle = '#9b9892';
  ctx.font = '600 14px monospace';
  ctx.fillText('Stockfish 19 NNUE • Free Game Review', 134, 112);

  // Result & Opening top right
  ctx.textAlign = 'right';
  ctx.fillStyle = '#81b64c';
  ctx.font = '800 24px monospace';
  ctx.fillText(meta.result || '*', W - 76, 92);
  ctx.fillStyle = '#b9b6af';
  ctx.font = '600 15px system-ui, sans-serif';
  const openingStr = `${summary.openingEco ? summary.openingEco + ' • ' : ''}${summary.openingName || meta.opening || 'Standard Game'}`;
  ctx.fillText(openingStr.slice(0, 52), W - 76, 115);

  // Player Cards (White vs Black)
  const drawPlayerCard = (
    x: number,
    name: string,
    realElo: string | undefined,
    acc: number,
    estElo: number,
    acpl: number,
    isWhite: boolean
  ) => {
    ctx.fillStyle = '#302e2b';
    roundRect(ctx, x, 146, 500, 178, 14);
    ctx.fill();
    ctx.strokeStyle = '#44413c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Side dot + name
    ctx.fillStyle = isWhite ? '#f3f2ee' : '#161513';
    roundRect(ctx, x + 24, 170, 26, 26, 6);
    ctx.fill();
    ctx.strokeStyle = '#605c55';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f3f2ee';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(name.slice(0, 22), x + 62, 191);

    if (realElo) {
      ctx.fillStyle = '#9b9892';
      ctx.font = '600 16px monospace';
      ctx.fillText(`Rating ${realElo}`, x + 62, 214);
    }

    // Accuracy pill
    ctx.fillStyle = isWhite ? '#f3f2ee' : '#161513';
    roundRect(ctx, x + 24, 238, 165, 62, 12);
    ctx.fill();
    ctx.fillStyle = isWhite ? '#1b1a18' : '#f3f2ee';
    ctx.font = '800 34px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${acc.toFixed(1)}%`, x + 106, 281);

    // Est Elo & ACPL
    ctx.textAlign = 'left';
    ctx.fillStyle = '#81b64c';
    ctx.font = '800 26px monospace';
    ctx.fillText(`Est. ${estElo}`, x + 212, 266);
    ctx.fillStyle = '#b9b6af';
    ctx.font = '600 15px monospace';
    ctx.fillText(`ACPL ${acpl}`, x + 212, 291);
  };

  drawPlayerCard(76, meta.whiteName, meta.whiteElo, summary.whiteAccuracy, summary.whiteEstElo, summary.whiteAcpl, true);
  drawPlayerCard(624, meta.blackName, meta.blackElo, summary.blackAccuracy, summary.blackEstElo, summary.blackAcpl, false);

  // Advantage Eval Graph
  const gx = 76;
  const gy = 350;
  const gw = W - 152;
  const gh = 116;
  ctx.fillStyle = '#1b1a18';
  roundRect(ctx, gx, gy, gw, gh, 10);
  ctx.fill();

  if (reviewedMoves.length > 0) {
    ctx.save();
    roundRect(ctx, gx, gy, gw, gh, 10);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh);
    reviewedMoves.forEach((m, i) => {
      const px = gx + (i / Math.max(1, reviewedMoves.length - 1)) * gw;
      const py = gy + gh - (Math.max(4, Math.min(96, m.winPctAfter)) / 100) * gh;
      ctx.lineTo(px, py);
    });
    ctx.lineTo(gx + gw, gy + gh);
    ctx.closePath();
    ctx.fillStyle = '#e8e6e1';
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(129, 182, 76, 0.45)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh / 2);
    ctx.lineTo(gx + gw, gy + gh / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Classification Counters Row
  const badges: Array<{ key: keyof GameReviewSummary['counts']['w']; label: string; color: string }> = [
    { key: 'brilliant', label: 'Brilliant', color: '#26c2a3' },
    { key: 'great', label: 'Great', color: '#5c8bb0' },
    { key: 'best', label: 'Best', color: '#81b64c' },
    { key: 'inaccuracy', label: 'Inaccuracy', color: '#f0c15c' },
    { key: 'mistake', label: 'Mistake', color: '#e6912c' },
    { key: 'blunder', label: 'Blunder', color: '#ca3431' },
  ];

  const colW = (W - 152) / badges.length;
  badges.forEach((b, i) => {
    const cx = 76 + i * colW + colW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = b.color;
    ctx.font = '800 22px monospace';
    ctx.fillText(`${summary.counts.w[b.key]}  •  ${summary.counts.b[b.key]}`, cx, 520);
    ctx.fillStyle = '#9b9892';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(b.label, cx, 544);
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6f6c66';
  ctx.font = '600 13px monospace';
  ctx.fillText('bachtiar5.github.io/chessanalisis', W / 2, 578);

  const link = document.createElement('a');
  link.download = `CheckReview_${meta.whiteName}_vs_${meta.blackName}.png`.replace(/\s+/g, '_');
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
