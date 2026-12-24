// Surat pesanan (SP) ke pemasok. Satu SP = satu jenis (reguler, OOT, psikotropika, narkotika);
// SP narkotika hanya boleh memuat satu produk. Bisa dibuat otomatis dari daftar defekta.
import { transaksi } from './db.js';
import { GalatPengguna, ambilProduk, tanggalValid } from './repo.js';
import { laporanPersediaan } from './laporan.js';

export const JENIS_SP = { reguler: 'Reguler', oot: 'Obat-obat tertentu', psikotropika: 'Psikotropika', narkotika: 'Narkotika' };
const STATUS = ['draf', 'dikirim', 'diterima', 'batal'];
const PERALIHAN = { draf: ['dikirim', 'batal'], dikirim: ['diterima', 'batal'], diterima: [], batal: [] };

export const jenisSpDari = (golongan) => (['oot', 'psikotropika', 'narkotika'].includes(golongan) ? golongan : 'reguler');
const teks = (v) => (typeof v === 'string' ? v.trim() : '');

// Kemasan yang sudah datang per SP dan produk, dihitung dari faktur yang dicatat untuk SP itu.
function sudahDiterima(db) {
  return new Map(db.prepare(`
    SELECT f.sp_id || ':' || k.produk_id AS kunci, COUNT(*) AS n FROM faktur f JOIN kotak k ON k.faktur_id = f.id
    WHERE f.sp_id IS NOT NULL GROUP BY f.sp_id, k.produk_id`).all().map((r) => [r.kunci, r.n]));
}

const barisSp = (diterima) => (r) => {
  return {
    id: r.id, nomor: r.nomor, jenis: r.jenis, jenisLabel: JENIS_SP[r.jenis], tanggal: r.tanggal, status: r.status,
    pemasok: { id: r.pemasok_id, nama: r.pemasok_nama, alamat: r.pemasok_alamat, telepon: r.pemasok_telepon },
    baris: JSON.parse(r.baris_json).map((b) => ({ ...b, diterima: diterima.get(`${r.id}:${b.produkId}`) ?? 0 })), catatan: r.catatan, dibuatPada: r.dibuat_pada, dibuatOleh: r.dibuat_nama,
    diubahPada: r.diubah_pada, diubahOleh: r.diubah_nama,
  };
};

const PILIH = `SELECT s.*, p.nama AS pemasok_nama, p.alamat AS pemasok_alamat, p.telepon AS pemasok_telepon
  FROM surat_pesanan s JOIN pemasok p ON p.id = s.pemasok_id`;

export function daftarSp(db) {
  return db.prepare(`${PILIH} ORDER BY s.id DESC LIMIT 200`).all().map(barisSp(sudahDiterima(db)));
}

export function ambilSp(db, id) {
  const r = db.prepare(`${PILIH} WHERE s.id = ?`).get(id);
  if (!r) throw new GalatPengguna(404, 'Surat pesanan tidak ditemukan');
  return barisSp(sudahDiterima(db))(r);
}

function sisipkan(db, { pemasokId, tanggal, jenis, baris, catatan }, oleh) {
  const id = Number(db.prepare(`
    INSERT INTO surat_pesanan (jenis, pemasok_id, tanggal, baris_json, catatan, dibuat_pada, dibuat_nama) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(jenis, pemasokId, tanggal, JSON.stringify(baris), catatan ?? '', new Date().toISOString(), oleh?.nama ?? null).lastInsertRowid);
  db.prepare('UPDATE surat_pesanan SET nomor = ? WHERE id = ?').run(`SP-${String(id).padStart(5, '0')}`, id);
  return ambilSp(db, id);
}

function isiBaris(produk, jumlahKemasan) {
  return {
    produkId: produk.id, nama: produk.nama, namaGenerik: produk.namaGenerik, kekuatan: produk.kekuatan, bentuk: produk.bentuk,
    golongan: produk.golongan, kemasan: produk.satuan.kemasan,
    isi: produk.bisaEcer ? `${produk.stripPerKotak} ${produk.satuan.strip} × ${produk.butirPerStrip} ${produk.satuan.butir}` : `${produk.stripPerKotak} ${produk.satuan.strip}`,
    jumlah: jumlahKemasan,
  };
}

function periksaKepala(db, masukan) {
  const galat = [];
  if (!Number.isInteger(masukan?.pemasokId) || !db.prepare('SELECT 1 FROM pemasok WHERE id = ?').get(masukan.pemasokId)) {
    galat.push({ kolom: 'pemasokId', pesan: 'Pilih pemasok' });
  }
  if (!tanggalValid(masukan?.tanggal)) galat.push({ kolom: 'tanggal', pesan: 'Isi tanggal SP' });
  return galat;
}

export function buatSp(db, masukan, oleh) {
  const galat = periksaKepala(db, masukan);
  const baris = Array.isArray(masukan?.baris) ? masukan.baris : [];
  if (!baris.length) galat.push({ kolom: 'baris', pesan: 'Tambahkan minimal satu produk' });
  baris.forEach((b, i) => {
    if (!Number.isInteger(b?.produkId)) galat.push({ kolom: `baris.${i}.produkId`, pesan: `Baris ${i + 1}: pilih produk` });
    if (!Number.isInteger(b?.jumlah) || b.jumlah <= 0 || b.jumlah > 10000) galat.push({ kolom: `baris.${i}.jumlah`, pesan: `Baris ${i + 1}: jumlah kemasan 1–10000` });
  });
  if (galat.length) throw new GalatPengguna(400, 'Surat pesanan belum lengkap', galat);
  return transaksi(db, () => {
    const produk = baris.map((b) => ambilProduk(db, b.produkId));
    const jenis = new Set(produk.map((p) => jenisSpDari(p.golongan)));
    if (jenis.size > 1) throw new GalatPengguna(400, 'Satu SP hanya untuk satu jenis (reguler, OOT, psikotropika, atau narkotika). Pisahkan produknya.');
    const [j] = jenis;
    if (j === 'narkotika' && produk.length > 1) throw new GalatPengguna(400, 'SP narkotika hanya boleh berisi satu produk');
    return sisipkan(db, { pemasokId: masukan.pemasokId, tanggal: masukan.tanggal, jenis: j, catatan: teks(masukan.catatan),
      baris: produk.map((p, i) => isiBaris(p, baris[i].jumlah)) }, oleh);
  });
}

// Draf SP dari defekta: dikelompokkan per jenis; narkotika satu SP per produk.
export function spDariDefekta(db, masukan, oleh) {
  const galat = periksaKepala(db, masukan);
  if (galat.length) throw new GalatPengguna(400, 'Pilih pemasok dan tanggal', galat);
  const defekta = laporanPersediaan(db).defekta;
  if (!defekta.length) throw new GalatPengguna(400, 'Tidak ada produk di bawah stok minimum');
  return transaksi(db, () => {
    const kelompok = new Map();
    for (const d of defekta) {
      const p = ambilProduk(db, d.produkId);
      const jenis = jenisSpDari(p.golongan);
      const kunci = jenis === 'narkotika' ? `narkotika-${p.id}` : jenis;
      if (!kelompok.has(kunci)) kelompok.set(kunci, { jenis, baris: [] });
      kelompok.get(kunci).baris.push(isiBaris(p, d.saranPesanKemasan));
    }
    return [...kelompok.values()].map((k) => sisipkan(db, {
      pemasokId: masukan.pemasokId, tanggal: masukan.tanggal, jenis: k.jenis, baris: k.baris, catatan: 'Dibuat dari daftar defekta',
    }, oleh));
  });
}

export function ubahStatusSp(db, id, status, oleh) {
  if (!STATUS.includes(status)) throw new GalatPengguna(400, 'Status tidak dikenal');
  const sp = ambilSp(db, id);
  if (!PERALIHAN[sp.status].includes(status)) throw new GalatPengguna(409, `SP berstatus ${sp.status} tidak bisa diubah menjadi ${status}`);
  db.prepare('UPDATE surat_pesanan SET status = ?, diubah_pada = ?, diubah_nama = ? WHERE id = ?')
    .run(status, new Date().toISOString(), oleh?.nama ?? null, id);
  return ambilSp(db, id);
}
