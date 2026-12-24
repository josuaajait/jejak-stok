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

-- v2: satu penjualan = satu struk (header) berisi banyak baris produk.
-- kunci_idempoten mencegah pengurangan ganda saat permintaan dikirim ulang.
CREATE TABLE IF NOT EXISTS penjualan (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor           TEXT    UNIQUE,
  kunci_idempoten TEXT    NOT NULL UNIQUE,
  sidik           TEXT    NOT NULL,
  total           INTEGER NOT NULL DEFAULT 0,
  metode_bayar    TEXT    NOT NULL DEFAULT 'tunai',
  dibayar         INTEGER NOT NULL DEFAULT 0,
  resep_json      TEXT,
  status          TEXT    NOT NULL DEFAULT 'selesai' CHECK (status IN ('selesai', 'diretur')),
  disimpan_pada   TEXT    NOT NULL,
  dicatat_oleh    INTEGER,
  dicatat_nama    TEXT
);

-- Harga jual disalin saat transaksi agar riwayat tidak berubah bila harga produk diubah.
CREATE TABLE IF NOT EXISTS baris_penjualan (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  penjualan_id  INTEGER NOT NULL REFERENCES penjualan(id),
  urutan        INTEGER NOT NULL,
  produk_id     INTEGER NOT NULL REFERENCES produk(id),
  jumlah        INTEGER NOT NULL CHECK (jumlah > 0),
  satuan        TEXT    NOT NULL CHECK (satuan IN ('strip', 'butir')),
  harga_satuan  INTEGER NOT NULL DEFAULT 0,
  subtotal      INTEGER NOT NULL DEFAULT 0,
  usulan_json   TEXT    NOT NULL
);

-- Rincian aktual per kotak. Lot, kedaluwarsa, rak, dan HPP disalin agar riwayat tetap bisa dijelaskan.
CREATE TABLE IF NOT EXISTS rincian_penjualan (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  baris_id      INTEGER NOT NULL REFERENCES baris_penjualan(id),
  urutan        INTEGER NOT NULL,
  kotak_id      INTEGER NOT NULL REFERENCES kotak(id),
  penanda_kotak TEXT    NOT NULL,
  lot           TEXT    NOT NULL,
  kedaluwarsa   TEXT    NOT NULL,
  rak           TEXT    NOT NULL,
  jumlah        INTEGER NOT NULL CHECK (jumlah > 0),
  satuan        TEXT    NOT NULL,
  butir         INTEGER NOT NULL,
  hpp           INTEGER NOT NULL DEFAULT 0,
  kemasan_json  TEXT    NOT NULL
);

-- Retur/pembatalan: transaksi pembalik, isi dikembalikan ke kotak asal.
CREATE TABLE IF NOT EXISTS retur_penjualan (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  penjualan_id  INTEGER NOT NULL UNIQUE REFERENCES penjualan(id),
  alasan        TEXT    NOT NULL,
  waktu         TEXT    NOT NULL,
  oleh_id       INTEGER,
  oleh_nama     TEXT
);

-- Pemasok (PBF) dan faktur penerimaan.
CREATE TABLE IF NOT EXISTS pemasok (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  nama    TEXT NOT NULL UNIQUE,
  alamat  TEXT NOT NULL DEFAULT '',
  telepon TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS faktur (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  pemasok_id   INTEGER NOT NULL REFERENCES pemasok(id),
  nomor        TEXT    NOT NULL,
  tanggal      TEXT    NOT NULL,
  total        INTEGER NOT NULL,
  dicatat_pada TEXT    NOT NULL,
  dicatat_oleh INTEGER,
  dicatat_nama TEXT,
  UNIQUE (pemasok_id, nomor)
);

-- Koreksi salah ketik faktur. Kotak baru berubah setelah disetujui orang lain.
CREATE TABLE IF NOT EXISTS koreksi_faktur (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  faktur_id     INTEGER NOT NULL REFERENCES faktur(id),
  penanda_json  TEXT    NOT NULL,
  sebelum_json  TEXT    NOT NULL,
  sesudah_json  TEXT    NOT NULL,
  alasan        TEXT    NOT NULL,
  status        TEXT    NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
  diajukan_pada TEXT    NOT NULL,
  diajukan_id   INTEGER NOT NULL,
  diajukan_nama TEXT    NOT NULL,
  diputus_pada  TEXT,
  diputus_nama  TEXT
);

-- Fase 3: mutasi stok di luar jual-beli (penyesuaian opname, pindah lokasi, retur pemasok, pemusnahan).
-- butir bertanda: + menambah, - mengurangi, 0 untuk pindah lokasi. Dibaca kartu stok dan laporan mutasi.
CREATE TABLE IF NOT EXISTS mutasi_stok (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  waktu        TEXT    NOT NULL,
  jenis        TEXT    NOT NULL CHECK (jenis IN ('penyesuaian', 'pindah', 'retur_pemasok', 'pemusnahan')),
  kotak_id     INTEGER NOT NULL REFERENCES kotak(id),
  produk_id    INTEGER NOT NULL REFERENCES produk(id),
  butir        INTEGER NOT NULL,
  nilai        INTEGER NOT NULL DEFAULT 0,
  dari_lokasi  TEXT,
  ke_lokasi    TEXT,
  referensi    TEXT    NOT NULL,
  alasan       TEXT    NOT NULL DEFAULT '',
  oleh_nama    TEXT
);

-- Stok opname per lokasi: berjalan → menunggu persetujuan → disetujui (atau dibatalkan).
CREATE TABLE IF NOT EXISTS opname (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor          TEXT    UNIQUE,
  lokasi         TEXT    NOT NULL,
  status         TEXT    NOT NULL DEFAULT 'berjalan' CHECK (status IN ('berjalan', 'menunggu', 'disetujui', 'dibatalkan')),
  dimulai_pada   TEXT    NOT NULL,
  dimulai_nama   TEXT,
  diajukan_pada  TEXT,
  dihitung_nama  TEXT,
  selesai_pada   TEXT,
  disetujui_nama TEXT
);

CREATE TABLE IF NOT EXISTS opname_baris (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  opname_id    INTEGER NOT NULL REFERENCES opname(id),
  kotak_id     INTEGER NOT NULL REFERENCES kotak(id),
  fisik_json   TEXT,
  sistem_json  TEXT,
  selisih      INTEGER,
  nilai        INTEGER,
  alasan       TEXT
);

-- Dokumen pengeluaran non-penjualan: retur ke pemasok dan berita acara pemusnahan.
CREATE TABLE IF NOT EXISTS dokumen_keluar (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor       TEXT    UNIQUE,
  jenis       TEXT    NOT NULL CHECK (jenis IN ('retur_pemasok', 'pemusnahan')),
  tanggal     TEXT    NOT NULL,
  pemasok_id  INTEGER REFERENCES pemasok(id),
  alasan      TEXT    NOT NULL,
  rincian_json TEXT   NOT NULL DEFAULT '{}',
  total_nilai INTEGER NOT NULL DEFAULT 0,
  dibuat_pada TEXT    NOT NULL,
  dibuat_nama TEXT
);

-- Fase 4: pembatasan percobaan login (per username dan per alamat IP).
CREATE TABLE IF NOT EXISTS percobaan_masuk (
  kunci           TEXT PRIMARY KEY,
  gagal           INTEGER NOT NULL DEFAULT 0,
  pertama         TEXT    NOT NULL,
  terkunci_sampai TEXT
);

-- Fase 4: surat pesanan ke pemasok.
CREATE TABLE IF NOT EXISTS surat_pesanan (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nomor       TEXT    UNIQUE,
  jenis       TEXT    NOT NULL CHECK (jenis IN ('reguler', 'oot', 'psikotropika', 'narkotika')),
  pemasok_id  INTEGER NOT NULL REFERENCES pemasok(id),
  tanggal     TEXT    NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'draf' CHECK (status IN ('draf', 'dikirim', 'diterima', 'batal')),
  baris_json  TEXT    NOT NULL,
  catatan     TEXT    NOT NULL DEFAULT '',
  dibuat_pada TEXT    NOT NULL,
  dibuat_nama TEXT,
  diubah_pada TEXT,
  diubah_nama TEXT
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

-- v2: lokasi penyimpanan (rak, etalase, gudang, lemari khusus narkotika/psikotropika).
CREATE TABLE IF NOT EXISTS lokasi (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  kode  TEXT NOT NULL UNIQUE,
  nama  TEXT NOT NULL,
  jenis TEXT NOT NULL CHECK (jenis IN ('rak', 'etalase', 'gudang', 'lemari_khusus'))
);

-- v2: pengguna dan sesi. Kata sandi disimpan sebagai hash scrypt + garam.
CREATE TABLE IF NOT EXISTS pengguna (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  username    TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  nama        TEXT    NOT NULL,
  peran       TEXT    NOT NULL CHECK (peran IN ('admin', 'apoteker', 'ttk', 'kasir')),
  hash        TEXT    NOT NULL,
  garam       TEXT    NOT NULL,
  aktif       INTEGER NOT NULL DEFAULT 1,
  dibuat_pada TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS sesi (
  token_hash       TEXT    PRIMARY KEY,
  pengguna_id      INTEGER NOT NULL REFERENCES pengguna(id),
  mode             TEXT    NOT NULL DEFAULT 'utama' CHECK (mode IN ('utama', 'sandbox')),
  dibuat_pada      TEXT    NOT NULL,
  kedaluwarsa_pada TEXT    NOT NULL
);

-- v2: jejak audit hanya bisa ditambah.
CREATE TABLE IF NOT EXISTS audit (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  waktu          TEXT    NOT NULL,
  pengguna_id    INTEGER,
  nama_pengguna  TEXT,
  mode           TEXT    NOT NULL,
  aksi           TEXT    NOT NULL,
  rincian_json   TEXT    NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_tanpa_ubah BEFORE UPDATE ON audit
  BEGIN SELECT RAISE(ABORT, 'Jejak audit tidak boleh diubah'); END;
CREATE TRIGGER IF NOT EXISTS audit_tanpa_hapus BEFORE DELETE ON audit
  BEGIN SELECT RAISE(ABORT, 'Jejak audit tidak boleh dihapus'); END;
`;

export const GOLONGAN = ['bebas', 'bebas_terbatas', 'keras', 'oot', 'psikotropika', 'narkotika'];

function tambahKolomBila(db, tabel, kolom, definisi) {
  const ada = db.prepare(`PRAGMA table_info(${tabel})`).all().some((c) => c.name === kolom);
  if (!ada) db.exec(`ALTER TABLE ${tabel} ADD COLUMN ${kolom} ${definisi}`);
}

// Basis data lama menyimpan produk/jumlah/satuan langsung di tabel penjualan.
// Pindahkan ke struktur header + baris tanpa kehilangan riwayat.
function migrasiPenjualanBerbaris(db) {
  const kolom = db.prepare('PRAGMA table_info(penjualan)').all().map((c) => c.name);
  if (!kolom.includes('produk_id')) return;
  // legacy_alter_table: tanpa ini SQLite ikut mengganti referensi di tabel lain (retur_penjualan)
  // menjadi "penjualan_v1", yang lalu dihapus di bawah — lihat perbaikiReferensiRetur.
  db.exec('PRAGMA foreign_keys = OFF; PRAGMA legacy_alter_table = ON; BEGIN;');
  try {
    db.exec(`
      ALTER TABLE rincian_penjualan RENAME TO rincian_penjualan_v1;
      ALTER TABLE penjualan RENAME TO penjualan_v1;
      DROP TABLE IF EXISTS baris_penjualan;`);
    db.exec(SKEMA);
    db.exec(`
      INSERT INTO penjualan (id, nomor, kunci_idempoten, sidik, disimpan_pada, dicatat_oleh, dicatat_nama)
        SELECT id, nomor, kunci_idempoten, sidik, disimpan_pada, dicatat_oleh, dicatat_nama FROM penjualan_v1;
      INSERT INTO baris_penjualan (id, penjualan_id, urutan, produk_id, jumlah, satuan, usulan_json)
        SELECT id, id, 1, produk_id, jumlah, satuan, usulan_json FROM penjualan_v1;
      INSERT INTO rincian_penjualan (id, baris_id, urutan, kotak_id, penanda_kotak, lot, kedaluwarsa, rak, jumlah, satuan, butir, kemasan_json)
        SELECT id, penjualan_id, urutan, kotak_id, penanda_kotak, lot, kedaluwarsa, rak, jumlah, satuan, butir, kemasan_json FROM rincian_penjualan_v1;
      DROP TABLE rincian_penjualan_v1;
      DROP TABLE penjualan_v1;
      COMMIT;`);
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF; PRAGMA foreign_keys = ON;');
  }
}

// Basis data yang dimigrasi sebelum perbaikan di atas punya retur_penjualan yang merujuk ke
// "penjualan_v1" (sudah dihapus), sehingga DELETE/INSERT di tabel itu gagal. Bangun ulang tabelnya.
function perbaikiReferensiRetur(db) {
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'retur_penjualan'").get()?.sql ?? '';
  if (!sql.includes('penjualan_v1')) return;
  db.exec('PRAGMA foreign_keys = OFF; PRAGMA legacy_alter_table = ON; BEGIN;');
  try {
    db.exec('ALTER TABLE retur_penjualan RENAME TO retur_penjualan_rusak;');
    db.exec(SKEMA);
    db.exec(`
      INSERT INTO retur_penjualan (id, penjualan_id, alasan, waktu, oleh_id, oleh_nama)
        SELECT id, penjualan_id, alasan, waktu, oleh_id, oleh_nama FROM retur_penjualan_rusak;
      DROP TABLE retur_penjualan_rusak;
      COMMIT;`);
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF; PRAGMA foreign_keys = ON;');
  }
}

export const TANGGAL_SIMULASI_AWAL = '2026-12-01';

export function bukaDb(path = 'data/jejakstok.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SKEMA);
  // Banyak strip yang pernah dibuka dari kotak ini; dipakai untuk penanda strip baru.
  tambahKolomBila(db, 'kotak', 'strip_dibuka', 'INTEGER NOT NULL DEFAULT 0');
  // v2: siapa yang mencatat, dan data produk untuk apotek nyata.
  // Kode satuan internal tetap 'strip' (kemasan tengah) dan 'butir' (satuan terkecil);
  // nama yang dilihat pengguna diambil dari kolom nama_* produk.
  tambahKolomBila(db, 'kotak', 'diterima_oleh', 'INTEGER');
  tambahKolomBila(db, 'penjualan', 'dicatat_oleh', 'INTEGER');
  tambahKolomBila(db, 'kotak', 'diterima_nama', 'TEXT');
  tambahKolomBila(db, 'penjualan', 'dicatat_nama', 'TEXT');
  // v2 fase 2: harga (rupiah bulat). Harga beli per kotak; harga jual per kemasan tengah dan per satuan terkecil.
  tambahKolomBila(db, 'kotak', 'harga_beli', 'INTEGER NOT NULL DEFAULT 0');
  tambahKolomBila(db, 'kotak', 'faktur_id', 'INTEGER');
  tambahKolomBila(db, 'faktur', 'sp_id', 'INTEGER');
  tambahKolomBila(db, 'produk', 'harga_jual_strip', 'INTEGER NOT NULL DEFAULT 0');
  tambahKolomBila(db, 'produk', 'harga_jual_butir', 'INTEGER NOT NULL DEFAULT 0');
  migrasiPenjualanBerbaris(db);
  // Fase 4: sandi sementara dari reset admin wajib diganti saat masuk berikutnya.
  tambahKolomBila(db, 'pengguna', 'wajib_ganti', 'INTEGER NOT NULL DEFAULT 0');
  perbaikiReferensiRetur(db);
  tambahKolomBila(db, 'produk', 'nama_generik', "TEXT NOT NULL DEFAULT ''");
  tambahKolomBila(db, 'produk', 'kekuatan', "TEXT NOT NULL DEFAULT ''");
  tambahKolomBila(db, 'produk', 'bentuk', "TEXT NOT NULL DEFAULT 'tablet'");
  tambahKolomBila(db, 'produk', 'golongan', "TEXT NOT NULL DEFAULT 'bebas'");
  tambahKolomBila(db, 'produk', 'nama_kemasan', "TEXT NOT NULL DEFAULT 'kotak'");
  tambahKolomBila(db, 'produk', 'nama_tengah', "TEXT NOT NULL DEFAULT 'strip'");
  tambahKolomBila(db, 'produk', 'nama_kecil', "TEXT NOT NULL DEFAULT 'butir'");
  tambahKolomBila(db, 'produk', 'stok_minimum', 'INTEGER NOT NULL DEFAULT 0');
  // Indeks kolom penghubung: tanpa ini laporan melambat kuadratik (20.000 penjualan: >5 menit → ~0,1 detik).
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_baris_penjualan ON baris_penjualan(penjualan_id);
    CREATE INDEX IF NOT EXISTS idx_baris_produk ON baris_penjualan(produk_id);
    CREATE INDEX IF NOT EXISTS idx_rincian_baris ON rincian_penjualan(baris_id);
    CREATE INDEX IF NOT EXISTS idx_rincian_kotak ON rincian_penjualan(kotak_id);
    CREATE INDEX IF NOT EXISTS idx_kotak_produk ON kotak(produk_id);
    CREATE INDEX IF NOT EXISTS idx_kotak_faktur ON kotak(faktur_id);
    CREATE INDEX IF NOT EXISTS idx_kotak_rak ON kotak(rak);
    CREATE INDEX IF NOT EXISTS idx_strip_kotak ON strip_terbuka(kotak_id);
    CREATE INDEX IF NOT EXISTS idx_mutasi_produk ON mutasi_stok(produk_id);
    CREATE INDEX IF NOT EXISTS idx_mutasi_kotak ON mutasi_stok(kotak_id);
    CREATE INDEX IF NOT EXISTS idx_penjualan_waktu ON penjualan(disimpan_pada);
    CREATE INDEX IF NOT EXISTS idx_opname_lokasi ON opname(lokasi, status);`);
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
