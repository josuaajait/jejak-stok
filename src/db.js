import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// Semua saldo disimpan sebagai bilangan bulat (strip utuh + sisa butir per strip terbuka).
const SKEMA = `
CREATE TABLE IF NOT EXISTS produk (
  id              INTEGER PRIMARY KEY,
  nama            TEXT    NOT NULL UNIQUE,
  strip_per_kotak INTEGER NOT NULL CHECK (strip_per_kotak > 0),
  butir_per_strip INTEGER NOT NULL CHECK (butir_per_strip > 0)
);

-- id kotak sekaligus urutan penerimaan (dipakai sebagai pemecah seri FEFO).
CREATE TABLE IF NOT EXISTS kotak (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  produk_id    INTEGER NOT NULL REFERENCES produk(id),
  penanda      TEXT    NOT NULL UNIQUE,
  lot          TEXT    NOT NULL,
  kedaluwarsa  TEXT    NOT NULL,
  rak          TEXT    NOT NULL,
  strip_utuh   INTEGER NOT NULL CHECK (strip_utuh >= 0),
  diterima_pada TEXT   NOT NULL
);

-- Strip yang sudah dibuka dan masih berisi butir. Asal kotak tetap tercatat.
CREATE TABLE IF NOT EXISTS strip_terbuka (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kotak_id    INTEGER NOT NULL REFERENCES kotak(id),
  penanda     TEXT    NOT NULL UNIQUE,
  sisa_butir  INTEGER NOT NULL CHECK (sisa_butir > 0),
  dibuka_pada TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS pengaturan (
  kunci TEXT PRIMARY KEY,
  nilai TEXT NOT NULL
);

-- Satu penjualan = satu baris struk (produk + jumlah + satuan).
-- kunci_idempoten mencegah pengurangan ganda saat permintaan dikirim ulang.
CREATE TABLE IF NOT EXISTS penjualan (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor           TEXT    UNIQUE,
  kunci_idempoten TEXT    NOT NULL UNIQUE,
  sidik           TEXT    NOT NULL,
  produk_id       INTEGER NOT NULL REFERENCES produk(id),
  jumlah          INTEGER NOT NULL CHECK (jumlah > 0),
  satuan          TEXT    NOT NULL CHECK (satuan IN ('strip', 'butir')),
  usulan_json     TEXT    NOT NULL,
  disimpan_pada   TEXT    NOT NULL
);

-- Rincian aktual per kotak. Lot, kedaluwarsa, dan rak disalin agar riwayat tetap bisa dijelaskan.
CREATE TABLE IF NOT EXISTS rincian_penjualan (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  penjualan_id  INTEGER NOT NULL REFERENCES penjualan(id),
  urutan        INTEGER NOT NULL,
  kotak_id      INTEGER NOT NULL REFERENCES kotak(id),
  penanda_kotak TEXT    NOT NULL,
  lot           TEXT    NOT NULL,
  kedaluwarsa   TEXT    NOT NULL,
  rak           TEXT    NOT NULL,
  jumlah        INTEGER NOT NULL CHECK (jumlah > 0),
  satuan        TEXT    NOT NULL,
  butir         INTEGER NOT NULL,
  kemasan_json  TEXT    NOT NULL
);

-- Latihan menyimpan salinan kondisi awal sendiri; tidak pernah menyentuh tabel stok kasir.
CREATE TABLE IF NOT EXISTS latihan (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sumber      TEXT    NOT NULL,
  soal_json   TEXT    NOT NULL,
  dibuat_pada TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS percobaan_latihan (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  latihan_id    INTEGER NOT NULL REFERENCES latihan(id),
  prediksi_json TEXT    NOT NULL,
  benar         INTEGER NOT NULL,
  dibuat_pada   TEXT    NOT NULL
);
`;

function tambahKolomBila(db, tabel, kolom, definisi) {
  const ada = db.prepare(`PRAGMA table_info(${tabel})`).all().some((c) => c.name === kolom);
  if (!ada) db.exec(`ALTER TABLE ${tabel} ADD COLUMN ${kolom} ${definisi}`);
}

export const TANGGAL_SIMULASI_AWAL = '2026-12-01';

export function bukaDb(path = 'data/jejakstok.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SKEMA);
  // Banyak strip yang pernah dibuka dari kotak ini; dipakai untuk penanda strip baru.
  tambahKolomBila(db, 'kotak', 'strip_dibuka', 'INTEGER NOT NULL DEFAULT 0');
  db.prepare('INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES (?, ?)')
    .run('tanggal_simulasi', TANGGAL_SIMULASI_AWAL);
  return db;
}

// Jalankan fn dalam satu transaksi. Gagal di tengah = tidak ada perubahan yang tersisa.
export function transaksi(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const hasil = fn();
    db.exec('COMMIT');
    return hasil;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
