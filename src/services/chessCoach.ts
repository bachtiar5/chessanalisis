import { Chess, type Square } from 'chess.js';
import type { MoveCategoryKey, PieceColor, ReviewerEloLevel } from '../types/chess';

export interface ReviewerProfile {
  elo: ReviewerEloLevel;
  label: string;
  shortLabel: string;
  // Tolerance multiplier for winPctLoss thresholds (>1 = more forgiving, <1 = stricter)
  tolerance: number;
  description: string;
}

export const REVIEWER_PROFILES: Record<ReviewerEloLevel, ReviewerProfile> = {
  800: {
    elo: 800,
    label: 'Pemula (800 Elo)',
    shortLabel: '800 Pemula',
    tolerance: 1.45,
    description: 'Fokus hindari blunder besar & bidak gantung.',
  },
  1200: {
    elo: 1200,
    label: 'Klub (1200 Elo)',
    shortLabel: '1200 Klub',
    tolerance: 1.2,
    description: 'Fokus taktik dasar, rokade, dan pengembangan.',
  },
  1600: {
    elo: 1600,
    label: 'Menengah (1600 Elo)',
    shortLabel: '1600 Menengah',
    tolerance: 1.0,
    description: 'Standar seimbang ala Chess.com Game Review.',
  },
  2000: {
    elo: 2000,
    label: 'Ahli (2000 Elo)',
    shortLabel: '2000 Ahli',
    tolerance: 0.86,
    description: 'Ketat pada akurasi taktis & transisi endgame.',
  },
  2500: {
    elo: 2500,
    label: 'Grandmaster (2500 Elo)',
    shortLabel: '2500 GM',
    tolerance: 0.74,
    description: 'Standar GM — ketidakakuratan kecil langsung ditandai.',
  },
  3200: {
    elo: 3200,
    label: 'Stockfish (3200+ Elo)',
    shortLabel: '3200+ Engine',
    tolerance: 0.62,
    description: 'Tanpa kompromi — evaluasi murni standar engine.',
  },
};

export const REVIEWER_LEVELS: ReviewerEloLevel[] = [800, 1200, 1600, 2000, 2500, 3200];

const PIECE_NAME_ID: Record<string, string> = {
  p: 'Pion',
  n: 'Kuda',
  b: 'Gajah',
  r: 'Benteng',
  q: 'Menteri',
  k: 'Raja',
};

const PIECE_VAL: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const CENTER_SQUARES = new Set(['e4', 'd4', 'e5', 'd5']);

export interface CoachInsight {
  tag: string;
  comment: string;
}

export function detectGamePhase(fen: string, ply: number): 'Opening' | 'Middlegame' | 'Endgame' {
  const boardPart = fen.split(' ')[0] || '';
  let nonPawnMaterial = 0;
  let queens = 0;
  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    if (lower === 'q') {
      queens++;
      nonPawnMaterial += 9;
    } else if (lower === 'r') nonPawnMaterial += 5;
    else if (lower === 'b' || lower === 'n') nonPawnMaterial += 3;
  }
  if (nonPawnMaterial <= 22 || (queens === 0 && nonPawnMaterial <= 28)) return 'Endgame';
  if (ply <= 18 && nonPawnMaterial >= 50) return 'Opening';
  return 'Middlegame';
}

function detectMotif(params: {
  fenBefore: string;
  fenAfter: string;
  from: string;
  to: string;
  san: string;
  color: PieceColor;
  plyIndex: number;
  category: MoveCategoryKey;
}): { tag: string; detail: string } {
  const { fenBefore, fenAfter, from, to, san, color, plyIndex, category } = params;
  const opp: PieceColor = color === 'w' ? 'b' : 'w';
  const before = new Chess(fenBefore);
  const after = new Chess(fenAfter);

  const movedPiece = before.get(from as Square);
  const capturedPiece = before.get(to as Square);
  const pieceLabel = movedPiece ? PIECE_NAME_ID[movedPiece.type] : 'Bidak';

  if (san.includes('#')) {
    return { tag: 'Skakmat', detail: 'Mengakhiri permainan dengan skakmat!' };
  }

  if (category === 'book') {
    return { tag: 'Teori Pembukaan', detail: 'Mengikuti jalur teori pembukaan standar.' };
  }

  if (san === 'O-O' || san === 'O-O-O') {
    return {
      tag: 'Keamanan Raja',
      detail: 'Rokade mengamankan Raja sekaligus mengaktifkan Benteng ke tengah.',
    };
  }

  if (san.includes('=')) {
    return {
      tag: 'Promosi Pion',
      detail: 'Pion berhasil mencapai baris terakhir dan berpromosi menjadi perwira kuat.',
    };
  }

  // Check if the moved piece now attacks 2+ opponent pieces (fork / double attack)
  if (movedPiece && movedPiece.type !== 'k') {
    const attackedHighTargets: string[] = [];
    const board = after.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sqPiece = board[r][c];
        if (!sqPiece || sqPiece.color !== opp) continue;
        const sqName = `${'abcdefgh'[c]}${8 - r}` as Square;
        const val = PIECE_VAL[sqPiece.type] || 1;
        if (val < 3) continue;
        // Check if after-move position attacks this square from `to`
        const attackers = after.attackers(sqName, color);
        if (attackers.includes(to as Square)) {
          const isDefended = after.isAttacked(sqName, opp);
          if (val > (PIECE_VAL[movedPiece.type] || 1) || !isDefended || sqPiece.type === 'k') {
            attackedHighTargets.push(PIECE_NAME_ID[sqPiece.type]);
          }
        }
      }
    }
    if (attackedHighTargets.length >= 2) {
      return {
        tag: 'Serangan Ganda / Garpu',
        detail: `${pieceLabel} di ${to} menyerang ${attackedHighTargets.slice(0, 2).join(' & ')} lawan sekaligus.`,
      };
    }
  }

  // Check if player hung the moved piece (attacked by opponent and undefended)
  if (
    movedPiece &&
    PIECE_VAL[movedPiece.type] >= 3 &&
    ['mistake', 'blunder'].includes(category)
  ) {
    const attackedByOpp = after.isAttacked(to as Square, opp);
    const defendedByUs = after.isAttacked(to as Square, color);
    if (attackedByOpp && !defendedByUs) {
      return {
        tag: 'Bidak Gantung',
        detail: `${pieceLabel} di ${to} tidak terjaga dan bisa langsung dimakan gratis oleh lawan.`,
      };
    }
  }

  if (san.includes('+')) {
    return {
      tag: 'Tempo Skak',
      detail: `Memberikan skak dengan ${pieceLabel} untuk memaksa respon Raja lawan.`,
    };
  }

  if (capturedPiece) {
    const capName = PIECE_NAME_ID[capturedPiece.type];
    const capVal = PIECE_VAL[capturedPiece.type] || 1;
    const movedVal = movedPiece ? PIECE_VAL[movedPiece.type] || 1 : 1;
    if (capVal > movedVal) {
      return {
        tag: 'Menang Material',
        detail: `Berhasil merebut ${capName} lawan dengan ${pieceLabel}.`,
      };
    }
    return {
      tag: 'Pertukaran Bidak',
      detail: `Menukar ${pieceLabel} dengan ${capName} lawan di petak ${to}.`,
    };
  }

  if (plyIndex < 16 && CENTER_SQUARES.has(to)) {
    return {
      tag: 'Kontrol Pusat',
      detail: `Menempatkan ${pieceLabel} di petak pusat ${to} untuk menguasai ruang papan.`,
    };
  }

  if (
    plyIndex < 18 &&
    movedPiece &&
    (movedPiece.type === 'n' || movedPiece.type === 'b') &&
    (from[1] === '1' || from[1] === '8')
  ) {
    return {
      tag: 'Pengembangan Perwira',
      detail: `Mengembangkan ${pieceLabel} ke petak aktif ${to}.`,
    };
  }

  if (category === 'brilliant') {
    return {
      tag: 'Pengorbanan Brilian',
      detail: `Pengorbanan ${pieceLabel} yang membuka serangan mematikan atau keuntungan taktis besar.`,
    };
  }

  if (category === 'great') {
    return {
      tag: 'Langkah Satu-Satunya',
      detail: 'Hampir semua alternatif lain kehilangan keunggulan — langkah presisi tinggi.',
    };
  }

  return {
    tag: 'Posisi & Rencana',
    detail: `Memindahkan ${pieceLabel} ke ${to} untuk memperbaiki koordinasi bidak.`,
  };
}

export function buildRichCoachInsight(params: {
  fenBefore: string;
  fenAfter: string;
  from: string;
  to: string;
  san: string;
  color: PieceColor;
  plyIndex: number;
  category: MoveCategoryKey;
  bestSan: string | null;
  bestPvSan: string[];
  openingName?: string;
  openingEco?: string;
  winLoss: number;
  evalAfterStr: string;
  mateAfter: number | null;
  reviewerElo: ReviewerEloLevel;
  clockSec?: number;
  timeSpentSec?: number;
}): CoachInsight {
  const {
    san,
    category,
    bestSan,
    bestPvSan,
    openingName,
    openingEco,
    winLoss,
    evalAfterStr,
    mateAfter,
    reviewerElo,
    clockSec,
    timeSpentSec,
  } = params;

  const motif = detectMotif(params);
  const pvHint = bestPvSan.length > 1 ? ` (garis: ${bestPvSan.slice(0, 3).join(' ')})` : '';
  const isBeginner = reviewerElo <= 1200;

  let timeNote = '';
  if (['mistake', 'miss', 'blunder'].includes(category)) {
    if (clockSec !== undefined && clockSec <= 15) {
      timeNote = ` (tekanan waktu: sisa ${Math.max(0, Math.round(clockSec))} dtk)`;
    } else if (timeSpentSec !== undefined && timeSpentSec <= 2.0) {
      timeNote = ` (terlalu buru-buru: ${timeSpentSec.toFixed(1)} dtk)`;
    }
  }

  switch (category) {
    case 'book':
      return {
        tag: openingEco ? `Book • ${openingEco}` : 'Teori Pembukaan',
        comment: openingName
          ? `${san} sesuai teori ${openingName}. Lanjutkan pengembangan perwira dan amankan Raja.`
          : `${san} adalah langkah teori pembukaan yang solid.`,
      };
    case 'brilliant':
      return {
        tag: motif.tag,
        comment: `Brilian! ${motif.detail} Evaluasi tetap tajam di ${evalAfterStr}.`,
      };
    case 'great':
      return {
        tag: motif.tag,
        comment: `Langkah hebat! ${san} adalah satu-satunya jalan kuat di posisi krusial ini (${evalAfterStr}). ${motif.detail}`,
      };
    case 'best':
      return {
        tag: motif.tag,
        comment: `${san} pilihan paling akurat (${evalAfterStr}). ${motif.detail}`,
      };
    case 'excellent':
      return {
        tag: motif.tag,
        comment: `${san} sangat solid (${evalAfterStr}). ${motif.detail}${
          bestSan && bestSan !== san && !isBeginner ? ` Alternatif utama engine: ${bestSan}.` : ''
        }`,
      };
    case 'good':
      return {
        tag: motif.tag,
        comment: `${san} cukup baik (${evalAfterStr}). ${motif.detail}${
          bestSan && bestSan !== san ? ` Sedikit lebih aktif jika main ${bestSan}.` : ''
        }`,
      };
    case 'inaccuracy':
      return {
        tag: motif.tag,
        comment: isBeginner
          ? `${san} agak kurang pas (-${winLoss.toFixed(1)}% peluang). Lain kali coba pertimbangkan ${bestSan || 'langkah lebih aktif'}.`
          : `${san} kurang akurat (-${winLoss.toFixed(1)}% peluang). ${bestSan ? `${bestSan}${pvHint} menjaga tekanan lebih baik.` : ''}`,
      };
    case 'mistake':
      return {
        tag: motif.tag,
        comment: `Kesalahan (-${winLoss.toFixed(1)}% peluang)${timeNote}. ${
          motif.tag === 'Bidak Gantung' ? motif.detail + ' ' : ''
        }${bestSan ? `Seharusnya mainkan ${bestSan}${pvHint} agar posisi tetap aman.` : ''}`,
      };
    case 'miss':
      return {
        tag: 'Peluang Terlewat',
        comment: `Sayang banget! ${san} melewatkan taktik emas${timeNote}${bestSan ? ` lewat ${bestSan}${pvHint}` : ''} yang bisa bikin unggul besar.`,
      };
    case 'blunder':
      return {
        tag: mateAfter !== null ? 'Ancaman Skakmat' : motif.tag,
        comment:
          mateAfter !== null
            ? `Blunder fatal${timeNote}! ${san} membuka ancaman skakmat (${evalAfterStr}). ${
                bestSan ? `Harusnya bertahan dengan ${bestSan}${pvHint}.` : ''
              }`
            : `Blunder berat (-${winLoss.toFixed(1)}% peluang)${timeNote}! ${
                motif.tag === 'Bidak Gantung' ? motif.detail + ' ' : ''
              }${bestSan ? `Langkah penyelamat terbaik adalah ${bestSan}${pvHint}.` : ''}`,
      };
  }
}
