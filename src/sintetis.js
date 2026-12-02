// Generator data sintetis untuk sandbox: katalog obat generik (nama dari Fornas), lokasi, pemasok fiktif,
// faktur penerimaan dengan banyak lot, lalu sejumlah struk penjualan yang mengikuti FEFO.
// Semua angka (lot, kedaluwarsa, harga, jumlah) dibuat acak tetapi deterministik per `benih`,
// sehingga hasilnya bisa diulang di uji. Semua lewat fungsi aplikasi biasa (tambahProduk, simpanFaktur,
// simpanPenjualan), jadi aturan validasi, P5, dan FEFO ikut teruji.
import { tambahProduk, tambahLokasi, ambilTanggalSimulasi } from './repo.js';
import { tambahPemasok, simpanFaktur } from './faktur.js';
import { usulan, simpanPenjualan, WAJIB_RESEP, WAJIB_PASIEN } from './kasir.js';
import { KATALOG_OBAT, LOKASI_SINTETIS, PEMASOK_SINTETIS } from './data/katalog-obat.js';

export const OLEH_SINTETIS = { id: null, nama: 'Generator data sintetis' };

// PRNG kecil (mulberry32): hasil sama untuk benih yang sama.
function acak(benih) {
  let a = benih >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.antara = (min, maks) => min + Math.floor(r() * (maks - min + 1));
  r.pilih = (daftar) => daftar[Math.floor(r() * daftar.length)];
  return r;
}

// Hari terakhir bulan ke-n dari tanggal (format YYYY-MM-DD), seperti tanggal kedaluwarsa di kemasan.
function akhirBulan(tanggal, n) {
  const [y, m] = tanggal.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n + 1, 0)).toISOString().slice(0, 10);
}
function mundurHari(tanggal, n) {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

const namaProduk = (o) => `${o.generik} ${o.kekuatan} ${o.bentuk}`;

function lokasiUntuk(o, r) {
  if (o.golongan === 'narkotika') return 'LK-NAR';
  if (o.golongan === 'psikotropika') return 'LK-PSI';
  if (o.golongan === 'bebas' || o.golongan === 'bebas_terbatas') return r() < 0.3 ? 'ETL1' : 'R1';
  return 'R2';
}

// Rencana lot per produk: 2–3 lot. Sebagian produk punya lot yang hampir kedaluwarsa (< 6 bulan),
// dan beberapa punya lot yang sudah lewat agar laporan kedaluwarsa dan FEFO "dilewati" terisi.
function rencanaLot(o, indeks, r, tanggal) {
  const banyak = r() < 0.4 ? 3 : 2;
  const bulan = [];
  if (indeks % 9 === 4) bulan.push(-1); // sudah kedaluwarsa
  else if (r() < 0.3) bulan.push(r.antara(1, 5)); // hampir kedaluwarsa
  while (bulan.length < banyak) bulan.push(r.antara(8, 30));
  bulan.sort((a, b) => a - b);
  const kode = o.generik.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
  return bulan.map((n, i) => {
    const kedaluwarsa = akhirBulan(tanggal, n);
    const rak = n >= 20 && o.golongan !== 'narkotika' && o.golongan !== 'psikotropika' && r() < 0.5 ? 'GDG1' : lokasiUntuk(o, r);
    return {
      lot: `${kode}${kedaluwarsa.slice(2, 4)}${kedaluwarsa.slice(5, 7)}${String.fromCharCode(65 + i)}${r.antara(10, 99)}`,
      kedaluwarsa,
      rak,
      jumlahKotak: o.satuan.tengah === 'strip' ? r.antara(1, 3) : r.antara(2, 6),
    };
  });
}

// Harga beli per kemasan: ±75% dari nilai jual per kemasan tengah, dibulatkan ke ratusan.
const hargaBeli = (o) => Math.round((o.harga[0] * o.isi[0] * 0.75) / 100) * 100;

function siapkanMaster(db) {
  for (const l of LOKASI_SINTETIS) {
    if (!db.prepare('SELECT 1 FROM lokasi WHERE kode = ?').get(l.kode)) tambahLokasi(db, l);
  }
  const pemasok = PEMASOK_SINTETIS.map((p) => db.prepare('SELECT * FROM pemasok WHERE nama = ?').get(p.nama) ?? tambahPemasok(db, p));
  const produk = KATALOG_OBAT.map((o) => ({
    obat: o,
    produk: tambahProduk(db, {
      nama: namaProduk(o),
      namaGenerik: o.generik,
      kekuatan: o.kekuatan,
      bentuk: o.bentuk,
      golongan: o.golongan,
      satuan: { kemasan: o.satuan.kemasan, strip: o.satuan.tengah, butir: o.satuan.kecil },
      stripPerKotak: o.isi[0],
      butirPerStrip: o.isi[1],
      stokMinimum: o.isi[0] * 2,
      hargaJual: { strip: o.harga[0], butir: o.harga[1] },
    }),
  }));
  return { pemasok, produk };
}

function terimaFaktur(db, { pemasok, produk }, r, tanggal) {
  // Setiap produk diambil dari satu pemasok; baris dikelompokkan per pemasok, maksimal 8 baris per faktur.
  const perPemasok = pemasok.map(() => []);
  produk.forEach(({ obat, produk: p }, i) => {
    for (const lot of rencanaLot(obat, i, r, tanggal)) {
      perPemasok[i % pemasok.length].push({ produkId: p.id, ...lot, hargaBeli: hargaBeli(obat) });
    }
  });
  const faktur = [];
  perPemasok.forEach((baris, pi) => {
    for (let i = 0; i < baris.length; i += 8) {
      const urut = faktur.length + 1;
      faktur.push(simpanFaktur(db, {
        pemasokId: pemasok[pi].id,
        nomor: `FS-${tanggal.slice(0, 7).replace('-', '')}-${String(urut).padStart(3, '0')}`,
        tanggal: mundurHari(tanggal, 30 - urut * 2),
        baris: baris.slice(i, i + 8),
      }, OLEH_SINTETIS));
    }
  });
  return faktur;
}

function buatStruk(db, produk, r, nomor, tanggal) {
  const kandidat = [...produk];
  const banyakBaris = r.antara(1, 3);
  const baris = [];
  while (baris.length < banyakBaris && kandidat.length) {
    const { produk: p } = kandidat.splice(Math.floor(r() * kandidat.length), 1)[0];
    const satuan = p.bisaEcer && r() < 0.5 ? 'butir' : 'strip';
    const jumlah = satuan === 'butir' ? r.antara(2, 12) : r.antara(1, p.bisaEcer ? 3 : 2);
    const u = usulan(db, { produkId: p.id, jumlah, satuan });
    if (!u.cukup) continue;
    baris.push({ produkId: p.id, jumlah, satuan, golongan: p.golongan,
      rincian: u.rincian.map((x) => ({ penanda: x.penanda, jumlah: x.jumlah, dicocokkan: true })) });
  }
  if (!baris.length) return null;
  const golongan = new Set(baris.map((b) => b.golongan));
  const resep = WAJIB_RESEP.some((g) => golongan.has(g)) ? {
    nomor: `R-SIN-${String(nomor).padStart(4, '0')}`,
    dokter: `dr. Contoh ${r.pilih(['A', 'B', 'C', 'D'])} (fiktif)`,
    tanggal,
    ...(WAJIB_PASIEN.some((g) => golongan.has(g)) ? { pasien: `Pasien Contoh ${nomor} (fiktif)`, alamat: 'Alamat contoh (fiktif)' } : {}),
  } : undefined;
  return simpanPenjualan(db, {
    kunciIdempoten: `sintetis-${nomor}`,
    baris: baris.map(({ golongan: _g, ...b }) => b),
    resep,
    pembayaran: { metode: r() < 0.3 ? 'nontunai' : 'tunai' },
  }, { oleh: OLEH_SINTETIS });
}

// Isi sandbox yang sudah dikosongkan. Tidak membuka transaksi sendiri karena setiap fungsi aplikasi
// yang dipanggil sudah atomik per faktur / per struk.
export function isiDataSintetis(db, { benih = 2026, jumlahStruk = 20 } = {}) {
  if (db.mode === 'utama') throw new Error('Data sintetis hanya boleh dibuat di sandbox');
  const r = acak(benih);
  const tanggal = ambilTanggalSimulasi(db);
  const master = siapkanMaster(db);
  const faktur = terimaFaktur(db, master, r, tanggal);
  // Produk dipilih acak dari seluruh katalog, jadi sebagian struk butuh resep (keras ke atas)
  // dan data pasien (psikotropika/narkotika) — alur resep ikut terisi.
  const struk = [];
  for (let i = 1; i <= jumlahStruk; i += 1) {
    const s = buatStruk(db, master.produk, r, i, tanggal);
    if (s) struk.push(s.nomor);
  }
  return {
    produk: master.produk.length,
    lokasi: LOKASI_SINTETIS.length,
    pemasok: master.pemasok.length,
    faktur: faktur.length,
    kotak: faktur.reduce((n, f) => n + f.baris.reduce((m, b) => m + b.penanda.length, 0), 0),
    struk: struk.length,
    produkId: master.produk[0].produk.id,
  };
}
