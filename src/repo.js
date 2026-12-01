import { transaksi } from './db.js';
import { tampilanRak } from './domain/stok.js';

export class GalatPengguna extends Error {
  constructor(status, pesan, rincian) {
    super(pesan);
    this.status = status;
    this.rincian = rincian;
  }
}

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
function tanggalValid(s) {
  if (typeof s !== 'string' || !TANGGAL.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const teks = (v) => (typeof v === 'string' ? v.trim() : '');
const bulatPositif = (v) => Number.isInteger(v) && v > 0;

function barisProduk(r) {
  return { id: r.id, nama: r.nama, stripPerKotak: r.strip_per_kotak, butirPerStrip: r.butir_per_strip };
}

export function daftarProduk(db) {
  return db.prepare('SELECT * FROM produk ORDER BY nama').all().map(barisProduk);
}

export function ambilProduk(db, id) {
  const r = db.prepare('SELECT * FROM produk WHERE id = ?').get(id);
  if (!r) throw new GalatPengguna(404, 'Produk tidak ditemukan');
  return barisProduk(r);
}

export function tambahProduk(db, masukan) {
  const nama = teks(masukan?.nama);
  const { stripPerKotak, butirPerStrip } = masukan ?? {};
  const galat = [];
  if (!nama) galat.push({ kolom: 'nama', pesan: 'Nama produk wajib diisi' });
  if (!bulatPositif(stripPerKotak)) galat.push({ kolom: 'stripPerKotak', pesan: 'Strip per kotak harus bilangan bulat positif' });
  if (!bulatPositif(butirPerStrip)) galat.push({ kolom: 'butirPerStrip', pesan: 'Butir per strip harus bilangan bulat positif' });
  if (galat.length) throw new GalatPengguna(400, 'Data produk belum lengkap', galat);
  if (db.prepare('SELECT 1 FROM produk WHERE nama = ?').get(nama)) {
    throw new GalatPengguna(409, `Produk "${nama}" sudah ada`);
  }
  const { lastInsertRowid } = db.prepare(
    'INSERT INTO produk (nama, strip_per_kotak, butir_per_strip) VALUES (?, ?, ?)',
  ).run(nama, stripPerKotak, butirPerStrip);
  return ambilProduk(db, Number(lastInsertRowid));
}

export function ambilTanggalSimulasi(db) {
  return db.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'tanggal_simulasi'").get().nilai;
}

export function aturTanggalSimulasi(db, tanggal) {
  if (!tanggalValid(tanggal)) throw new GalatPengguna(400, 'Tanggal simulasi harus berformat YYYY-MM-DD');
  db.prepare("UPDATE pengaturan SET nilai = ? WHERE kunci = 'tanggal_simulasi'").run(tanggal);
  return tanggal;
}

// Kotak satu produk dalam bentuk yang dipakai lapisan domain.
export function muatKotak(db, produkId) {
  const kotak = db.prepare('SELECT * FROM kotak WHERE produk_id = ? ORDER BY id').all(produkId);
  const strip = db.prepare(`
    SELECT s.* FROM strip_terbuka s JOIN kotak k ON k.id = s.kotak_id
    WHERE k.produk_id = ? ORDER BY s.id`).all(produkId);
  return kotak.map((k) => ({
    id: k.id,
    penanda: k.penanda,
    lot: k.lot,
    kedaluwarsa: k.kedaluwarsa,
    rak: k.rak,
    stripUtuh: k.strip_utuh,
    jumlahStripDibuka: k.strip_dibuka,
    diterimaPada: k.diterima_pada,
    stripTerbuka: strip.filter((s) => s.kotak_id === k.id)
      .map((s) => ({ penanda: s.penanda, sisaButir: s.sisa_butir, dibukaPada: s.dibuka_pada })),
  }));
}

// Penerimaan selalu per kotak penuh sesuai konversi produk.
export function terimaKotak(db, masukan) {
  const penanda = teks(masukan?.penanda);
  const lot = teks(masukan?.lot);
  const rak = teks(masukan?.rak);
  const { produkId, kedaluwarsa } = masukan ?? {};
  const galat = [];
  if (!Number.isInteger(produkId)) galat.push({ kolom: 'produkId', pesan: 'Pilih produk' });
  if (!penanda) galat.push({ kolom: 'penanda', pesan: 'Penanda kotak wajib diisi' });
  if (!lot) galat.push({ kolom: 'lot', pesan: 'Nomor lot wajib diisi' });
  if (!tanggalValid(kedaluwarsa)) galat.push({ kolom: 'kedaluwarsa', pesan: 'Tanggal kedaluwarsa tidak valid' });
  if (!rak) galat.push({ kolom: 'rak', pesan: 'Rak wajib diisi' });
  if (galat.length) throw new GalatPengguna(400, 'Data penerimaan belum lengkap', galat);

  return transaksi(db, () => {
    const produk = ambilProduk(db, produkId);
    if (db.prepare('SELECT 1 FROM kotak WHERE penanda = ?').get(penanda)) {
      const pesan = `Penanda "${penanda}" sudah dipakai kotak lain. Setiap kotak butuh penanda sendiri.`;
      throw new GalatPengguna(409, pesan, [{ kolom: 'penanda', pesan }]);
    }
    db.prepare(`
      INSERT INTO kotak (produk_id, penanda, lot, kedaluwarsa, rak, strip_utuh, diterima_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(produk.id, penanda, lot, kedaluwarsa, rak, produk.stripPerKotak, new Date().toISOString());
    return muatKotak(db, produk.id).find((k) => k.penanda === penanda);
  });
}

export function lihatRak(db, produkId) {
  const produk = ambilProduk(db, produkId);
  return {
    produk,
    ...tampilanRak(muatKotak(db, produkId), produk, { tanggalSimulasi: ambilTanggalSimulasi(db) }),
  };
}
