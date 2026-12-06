export interface PracticeLesson {
  id: string;
  order: number;
  level: 'Dasar' | 'Taktik' | 'Opening' | 'Endgame';
  title: string;
  goal: string;
  intro: string;
  fen: string;
  orientation: 'w' | 'b';
  // Accepted UCI moves (e.g., ['e1e8'])
  acceptedUcis: string[];
  hintPieceSquare: string;
  hintText: string;
  successText: string;
  wrongHint: string;
}

export const PRACTICE_LESSONS: PracticeLesson[] = [
  {
    id: 'back-rank-mate',
    order: 1,
    level: 'Dasar',
    title: 'Skakmat Baris Belakang',
    goal: 'Skakmat Raja Hitam dalam 1 langkah!',
    intro:
      'Raja Hitam terjebak di belakang tembok pionnya sendiri (f7, g7, h7). Kalau kita menyerang baris ke-8 dengan Benteng, Raja tidak punya jalan kabur!',
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    orientation: 'w',
    acceptedUcis: ['e1e8'],
    hintPieceSquare: 'e1',
    hintText: 'Lihat Benteng Putih di e1 — jalur file-e terbuka lebar sampai baris ke-8!',
    successText:
      'Sempurna! Re8# adalah Back-Rank Mate (Skakmat Baris Belakang). Selalu perhatikan apakah Raja lawan terkunci oleh pionnya sendiri.',
    wrongHint: 'Belum skakmat nih! Cari langkah Benteng yang langsung mengunci Raja di baris ke-8.',
  },
  {
    id: 'hanging-piece',
    order: 2,
    level: 'Dasar',
    title: 'Makan Bidak Gratis',
    goal: 'Rebut Kuda Hitam di e4 yang tidak dijaga!',
    intro:
      'Aturan #1 pemula: sebelum jalan, selalu cek apakah ada bidak lawan yang "gantung" (tidak dijaga bidak lain). Di sini Kuda Hitam di e4 sendirian tanpa penjaga — jangan lewatkan material gratis!',
    fen: 'r1bqkb1r/pppp1ppp/2n5/8/4n3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 0 1',
    orientation: 'w',
    acceptedUcis: ['c3e4'],
    hintPieceSquare: 'c3',
    hintText: 'Kuda Putih di c3 bisa langsung memakan Kuda Hitam di e4 secara gratis!',
    successText:
      'Mantap! Nxe4 langsung memenangkan 1 Kuda penuh (+3 poin) secara gratis. Membiasakan cek bidak gantung bisa langsung naikin Elo kamu ratusan poin!',
    wrongHint: 'Lihat Kuda Hitam di e4 — dia tidak dijaga siapa pun! Pakai Kuda Putih c3 untuk memakannya.',
  },
  {
    id: 'knight-fork',
    order: 3,
    level: 'Taktik',
    title: 'Garpu Kuda (Royal Fork)',
    goal: 'Serang Raja, Menteri, dan Benteng Hitam sekaligus dengan 1 lompatan Kuda!',
    intro:
      'Kuda adalah raja taktik "Garpu" (Fork) karena lompatannya berbentuk huruf L. Kalau kamu menyerang Raja + Menteri bersamaan, lawan wajib menyelamatkan Raja dan Menterinya jadi milikmu!',
    fen: 'r3k2r/ppp2ppp/2n1q3/3N4/8/8/PPP2PPP/R4RK1 w kq - 0 1',
    orientation: 'w',
    acceptedUcis: ['d5c7'],
    hintPieceSquare: 'd5',
    hintText: 'Lompatkan Kuda Putih dari d5 ke petak c7 — langsung skak ke Raja e8 sekaligus menyerang Menteri e6 & Benteng a8!',
    successText:
      'Keren banget! Nxc7+ adalah Royal Fork (Garpu 3 arah ke Raja, Menteri, dan Benteng). Karena Raja kena skak, Hitam terpaksa merelakan Menterinya!',
    wrongHint: 'Cari petak huruf L untuk Kuda d5 yang langsung memberi skak ke Raja e8 sekaligus menyerang Menteri e6.',
  },
  {
    id: 'bishop-pin',
    order: 4,
    level: 'Taktik',
    title: 'Paku / Pin Gajah',
    goal: 'Kunci Menteri Hitam ke Rajanya di garis diagonal dengan Gajah!',
    intro:
      'Pin (Paku) terjadi saat bidak lawan tidak boleh pindah karena di belakangnya ada Raja. Gajah sangat mematikan untuk mengunci Menteri lawan di garis diagonal!',
    fen: '6k1/6pp/4q3/8/8/3B4/8/6K1 w - - 0 1',
    orientation: 'w',
    acceptedUcis: ['d3c4'],
    hintPieceSquare: 'd3',
    hintText: 'Geser Gajah Putih dari d3 ke c4 agar segaris diagonal dengan Menteri e6 dan Raja g8!',
    successText:
      'Brilian! Bc4 mengunci Menteri Hitam di e6 langsung ke Rajanya di g8 (Absolute Pin). Menteri Hitam tidak bisa kabur dari garis diagonal itu!',
    wrongHint: 'Cari petak untuk Gajah d3 yang membuat garis diagonal lurus menuju Menteri e6 dan Raja g8.',
  },
  {
    id: 'opening-center',
    order: 5,
    level: 'Opening',
    title: 'Kuasai Pusat di Pembukaan',
    goal: 'Kembangkan Gajah Putih ke petak aktif yang mengincar titik lemah f7!',
    intro:
      'Di fase Opening, 3 aturan emas pemula adalah: (1) Kuasai pusat (e4/d4), (2) Keluarkan Kuda & Gajah cepat, (3) Rokade! Petak f7 adalah titik terlemah Hitam di awal game.',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
    orientation: 'w',
    acceptedUcis: ['f1c4', 'f1b5'],
    hintPieceSquare: 'f1',
    hintText: 'Keluarkan Gajah Putih dari f1 ke c4 (Italian Game) atau b5 (Ruy Lopez) sambil membuka jalan untuk Rokade!',
    successText:
      'Bagus banget! Mengeluarkan Gajah ke c4 (atau b5) langsung mengembangkan perwira aktif sekaligus membuka jalur buat Rokade (O-O) di langkah berikutnya.',
    wrongHint: 'Fokus keluarkan Gajah Putih di f1 ke petak aktif agar kamu bisa segera Rokade.',
  },
  {
    id: 'king-castle',
    order: 6,
    level: 'Opening',
    title: 'Rokade & Amankan Raja',
    goal: 'Amankan Raja Putih dengan Rokade Pendek (O-O)!',
    intro:
      'Raja yang terlalu lama di tengah papan sangat rawan kena serangan cepat. Lakukan Rokade (geser Raja 2 kotak ke kanan menuju g1) untuk menyembunyikan Raja dan mengaktifkan Benteng!',
    fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    orientation: 'w',
    acceptedUcis: ['e1g1'],
    hintPieceSquare: 'e1',
    hintText: 'Klik Raja Putih di e1 lalu geser 2 langkah ke kanan ke petak g1 untuk Rokade!',
    successText:
      'Mantap! Dengan O-O, Raja kamu sekarang aman di pojok dan Benteng h1 langsung siap ikut bertempur di jalur tengah.',
    wrongHint: 'Coba geser Raja Putih dari e1 ke g1 (2 petak ke kanan) untuk melakukan Rokade.',
  },
  {
    id: 'ladder-mate',
    order: 7,
    level: 'Endgame',
    title: 'Skakmat Tangga (2 Benteng)',
    goal: 'Tutup permainan dengan Skakmat Tangga dalam 1 langkah!',
    intro:
      'Banyak pemula sering berakhir Seri (Pat) meski unggul 2 Benteng. Teknik paling gampang adalah "Skakmat Tangga": 1 Benteng memotong baris ke-7, 1 Benteng lagi skakmat di baris ke-8!',
    fen: '3k4/R7/8/8/8/8/1R6/6K1 w - - 0 1',
    orientation: 'w',
    acceptedUcis: ['b2b8'],
    hintPieceSquare: 'b2',
    hintText: 'Benteng a7 sudah mengunci baris ke-7. Naikkan Benteng b2 langsung ke baris ke-8 (b8)!',
    successText:
      'Sempurna! Rb8# adalah Skakmat Tangga. Ingat polanya: satu Benteng jaga pagar, satu Benteng dorong Raja ke pinggir papan.',
    wrongHint: 'Benteng a7 sudah menjaga baris ke-7. Pakai Benteng b2 untuk menyerang baris ke-8!',
  },
  {
    id: 'pawn-promotion',
    order: 8,
    level: 'Endgame',
    title: 'Promosi Pion jadi Menteri',
    goal: 'Dorong pion bebas ke baris terakhir untuk promosi jadi Menteri!',
    intro:
      'Di Endgame, satu pion yang lolos tanpa halangan (Passed Pawn) adalah senjata penentu kemenangan. Begitu sampai baris ke-8, ia berubah jadi Menteri baru!',
    fen: '8/4P1k1/8/4K3/8/8/8/8 w - - 0 1',
    orientation: 'w',
    acceptedUcis: ['e7e8q', 'e7e8r'],
    hintPieceSquare: 'e7',
    hintText: 'Dorong pion Putih di e7 maju 1 langkah ke e8 lalu pilih promosi Menteri!',
    successText:
      'Berhasil! Pion di e7 promosi jadi Menteri (e8=Q). Dengan keunggulan Menteri penuh, kamu tinggal pakai teknik Skakmat Tangga untuk menang mudah.',
    wrongHint: 'Dorong pion Putih di e7 maju ke baris paling atas (e8) untuk promosi!',
  },
];
