import { transaksi, GOLONGAN } from './db.js';
import { tampilanRak } from './domain/stok.js';

export class GalatPengguna extends Error {
  constructor(status, pesan, rincian) {
    super(pesan);
    this.status = status;
    this.rincian = rincian;
  }
}

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
export function tanggalValid(s) {
  if (typeof s !== 'string' || !TANGGAL.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const teks = (v) => (typeof v === 'string' ? v.trim() : '');
const bulatPositif = (v) => Number.isInteger(v) && v > 0;

// Kode satuan internal: 'strip' = kemasan tengah, 'butir' = satuan terkecil.
function barisProduk(r) {
  return {
    id: r.id,
    nama: r.nama,
    namaGenerik: r.nama_generik,
    kekuatan: r.kekuatan,
    bentuk: r.bentuk,
    golongan: r.golongan,
    stripPerKotak: r.strip_per_kotak,
    butirPerStrip: r.butir_per_strip,
    satuan: { kemasan: r.nama_kemasan, strip: r.nama_tengah, butir: r.nama_kecil },
    // Satuan terkecil hanya bisa dijual bila satu kemasan tengah berisi lebih dari satu.
    bisaEcer: r.butir_per_strip > 1,
    stokMinimum: r.stok_minimum,
    // Harga jual (rupiah) per kemasan tengah dan per satuan terkecil.
    hargaJual: { strip: r.harga_jual_strip, butir: r.harga_jual_butir },
  };
}

const rupiahValid = (v) => Number.isInteger(v) && v >= 0 && v <= 1e10;

function periksaHarga(masukan, { bisaEcer, namaTengah, namaKecil }) {
  const galat = [];
  const strip = masukan?.hargaJual?.strip;
  const butir = masukan?.hargaJual?.butir;
  if (!rupiahValid(strip) || strip === 0) galat.push({ kolom: 'hargaJual.strip', pesan: `Isi harga jual per ${namaTengah} (rupiah, lebih dari 0)` });
  if (bisaEcer && (!rupiahValid(butir) || butir === 0)) galat.push({ kolom: 'hargaJual.butir', pesan: `Isi harga jual per ${namaKecil} (rupiah, lebih dari 0)` });
  return { galat, strip, butir: bisaEcer ? butir : strip };
}

export const LABEL_GOLONGAN = {
  bebas: 'Obat bebas', bebas_terbatas: 'Bebas terbatas', keras: 'Obat keras',
  oot: 'Obat-obat tertentu', psikotropika: 'Psikotropika', narkotika: 'Narkotika',
};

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
  const namaGenerik = teks(masukan?.namaGenerik);
  const kekuatan = teks(masukan?.kekuatan);
  const bentuk = teks(masukan?.bentuk) || 'tablet';
  const golongan = masukan?.golongan ?? 'bebas';
  const namaKemasan = teks(masukan?.satuan?.kemasan) || 'kotak';
  const namaTengah = teks(masukan?.satuan?.strip) || 'strip';
  const namaKecil = teks(masukan?.satuan?.butir) || 'butir';
  const stokMinimum = masukan?.stokMinimum ?? 0;
  const { stripPerKotak, butirPerStrip } = masukan ?? {};
  const galat = [];
  if (!nama) galat.push({ kolom: 'nama', pesan: 'Nama produk wajib diisi' });
  if (!GOLONGAN.includes(golongan)) galat.push({ kolom: 'golongan', pesan: 'Pilih golongan obat' });
  if (!bulatPositif(stripPerKotak)) galat.push({ kolom: 'stripPerKotak', pesan: `Isi ${namaTengah} per ${namaKemasan} harus bilangan bulat positif` });
  if (!bulatPositif(butirPerStrip)) galat.push({ kolom: 'butirPerStrip', pesan: `Isi ${namaKecil} per ${namaTengah} harus bilangan bulat positif (1 bila tidak dijual eceran)` });
  if (!Number.isInteger(stokMinimum) || stokMinimum < 0) galat.push({ kolom: 'stokMinimum', pesan: 'Stok minimum harus bilangan bulat 0 atau lebih' });
  const harga = periksaHarga(masukan, { bisaEcer: butirPerStrip > 1, namaTengah, namaKecil });
  galat.push(...harga.galat);
  if (galat.length) throw new GalatPengguna(400, 'Data produk belum lengkap', galat);
  if (db.prepare('SELECT 1 FROM produk WHERE nama = ?').get(nama)) {
    throw new GalatPengguna(409, `Produk "${nama}" sudah ada`, [{ kolom: 'nama', pesan: 'Nama produk sudah ada' }]);
  }
  const { lastInsertRowid } = db.prepare(`
    INSERT INTO produk (nama, nama_generik, kekuatan, bentuk, golongan, strip_per_kotak, butir_per_strip,
      nama_kemasan, nama_tengah, nama_kecil, stok_minimum, harga_jual_strip, harga_jual_butir)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(nama, namaGenerik, kekuatan, bentuk, golongan, stripPerKotak, butirPerStrip, namaKemasan, namaTengah, namaKecil,
      stokMinimum, harga.strip, harga.butir);
  return ambilProduk(db, Number(lastInsertRowid));
}

// Ubah harga jual, stok minimum, dan golongan. Konversi kemasan tidak bisa diubah setelah ada stok.
export function ubahProduk(db, id, masukan) {
  const p = ambilProduk(db, id);
  const golongan = masukan?.golongan ?? p.golongan;
  const stokMinimum = masukan?.stokMinimum ?? p.stokMinimum;
  const galat = [];
  if (!GOLONGAN.includes(golongan)) galat.push({ kolom: 'golongan', pesan: 'Pilih golongan obat' });
  if (!Number.isInteger(stokMinimum) || stokMinimum < 0) galat.push({ kolom: 'stokMinimum', pesan: 'Stok minimum harus bilangan bulat 0 atau lebih' });
  const harga = periksaHarga({ hargaJual: { ...p.hargaJual, ...(masukan?.hargaJual ?? {}) } },
    { bisaEcer: p.bisaEcer, namaTengah: p.satuan.strip, namaKecil: p.satuan.butir });
  galat.push(...harga.galat);
  if (galat.length) throw new GalatPengguna(400, 'Perubahan produk belum benar', galat);
  // Laporan mutasi memilih produk dari golongannya saat ini, dan golongan ini wajib di lemari khusus.
  if (golongan !== p.golongan && [golongan, p.golongan].some((g) => GOLONGAN_LEMARI_KHUSUS.includes(g))
    && db.prepare('SELECT 1 FROM kotak WHERE produk_id = ?').get(id)) {
    const pesan = `Golongan ${p.nama} tidak bisa diubah karena sudah punya riwayat stok. Daftarkan produk baru dengan golongan yang benar.`;
    throw new GalatPengguna(409, pesan, [{ kolom: 'golongan', pesan }]);
  }
  db.prepare('UPDATE produk SET golongan = ?, stok_minimum = ?, harga_jual_strip = ?, harga_jual_butir = ? WHERE id = ?')
    .run(golongan, stokMinimum, harga.strip, harga.butir, id);
  return { sebelum: p, sesudah: ambilProduk(db, id) };
}

/* ---------- Lokasi ---------- */
export const GOLONGAN_LEMARI_KHUSUS = ['psikotropika', 'narkotika'];

// Null bila produk boleh disimpan di lokasi ini; selain itu alasan penolakan.
export function periksaLokasiUntuk(db, produk, kode) {
  const l = db.prepare('SELECT * FROM lokasi WHERE kode = ?').get(kode);
  if (!l) return `Lokasi "${kode}" belum terdaftar`;
  if (GOLONGAN_LEMARI_KHUSUS.includes(produk.golongan) && l.jenis !== 'lemari_khusus') {
    return `${produk.nama} (${produk.golongan}) wajib disimpan di lemari khusus`;
  }
  if (lokasiDiopname(db, kode)) return `Lokasi ${kode} sedang stok opname`;
  return null;
}

export function lokasiDiopname(db, kode) {
  return Boolean(db.prepare("SELECT 1 FROM opname WHERE lokasi = ? AND status IN ('berjalan', 'menunggu')").get(kode));
}
export const JENIS_LOKASI = { rak: 'Rak', etalase: 'Etalase', gudang: 'Gudang', lemari_khusus: 'Lemari khusus' };

export function daftarLokasi(db) {
  return db.prepare('SELECT * FROM lokasi ORDER BY kode').all()
    .map((r) => ({ id: r.id, kode: r.kode, nama: r.nama, jenis: r.jenis }));
}

export function tambahLokasi(db, masukan) {
  const kode = teks(masukan?.kode).toUpperCase();
  const nama = teks(masukan?.nama);
  const jenis = masukan?.jenis;
  const galat = [];
  if (!/^[A-Z0-9-]{1,12}$/.test(kode)) galat.push({ kolom: 'kode', pesan: 'Kode 1–12 karakter: huruf, angka, atau minus' });
  if (!nama) galat.push({ kolom: 'nama', pesan: 'Nama lokasi wajib diisi' });
  if (!(jenis in JENIS_LOKASI)) galat.push({ kolom: 'jenis', pesan: 'Pilih jenis lokasi' });
  if (galat.length) throw new GalatPengguna(400, 'Data lokasi belum lengkap', galat);
  if (db.prepare('SELECT 1 FROM lokasi WHERE kode = ?').get(kode)) {
    throw new GalatPengguna(409, `Kode lokasi "${kode}" sudah ada`, [{ kolom: 'kode', pesan: 'Kode sudah dipakai' }]);
  }
  db.prepare('INSERT INTO lokasi (kode, nama, jenis) VALUES (?, ?, ?)').run(kode, nama, jenis);
  return daftarLokasi(db).find((l) => l.kode === kode);
}

// Data asli memakai tanggal hari ini. Tanggal simulasi hanya berlaku di sandbox.
export function ambilTanggalSimulasi(db) {
  if (db.mode === 'utama') return new Date().toLocaleDateString('sv-SE');
  return db.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'tanggal_simulasi'").get().nilai;
}

export function aturTanggalSimulasi(db, tanggal) {
  if (db.mode === 'utama') throw new GalatPengguna(403, 'Tanggal data asli selalu tanggal hari ini. Ubah tanggal di sandbox.');
  if (!tanggalValid(tanggal)) throw new GalatPengguna(400, 'Tanggal simulasi harus berformat YYYY-MM-DD');
  db.prepare("UPDATE pengaturan SET nilai = ? WHERE kunci = 'tanggal_simulasi'").run(tanggal);
  return tanggal;
}

// Kotak satu produk dalam bentuk yang dipakai lapisan domain.
export function muatKotak(db, produkId) {
  const kotak = db.prepare(`
    SELECT k.*, l.jenis AS lokasi_jenis,
      EXISTS (SELECT 1 FROM opname o WHERE o.lokasi = k.rak AND o.status IN ('berjalan', 'menunggu')) AS terkunci
    FROM kotak k LEFT JOIN lokasi l ON l.kode = k.rak WHERE k.produk_id = ? ORDER BY k.id`).all(produkId);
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
    hargaBeli: k.harga_beli,
    fakturId: k.faktur_id,
    lokasiJenis: k.lokasi_jenis ?? null,
    terkunci: Boolean(k.terkunci),
    diterimaPada: k.diterima_pada,
    stripTerbuka: strip.filter((s) => s.kotak_id === k.id)
      .map((s) => ({ penanda: s.penanda, sisaButir: s.sisa_butir, dibukaPada: s.dibuka_pada })),
  }));
}

// Penerimaan selalu per kotak penuh sesuai konversi produk.
export function terimaKotak(db, masukan, oleh = null) {
  const penanda = teks(masukan?.penanda);
  const lot = teks(masukan?.lot);
  const rak = teks(masukan?.rak);
  const { produkId, kedaluwarsa, hargaBeli } = masukan ?? {};
  const galat = [];
  if (!Number.isInteger(produkId)) galat.push({ kolom: 'produkId', pesan: 'Pilih produk' });
  if (!rupiahValid(hargaBeli)) galat.push({ kolom: 'hargaBeli', pesan: 'Isi harga beli per kemasan (rupiah)' });
  if (!penanda) galat.push({ kolom: 'penanda', pesan: 'Penanda kotak wajib diisi' });
  if (!lot) galat.push({ kolom: 'lot', pesan: 'Nomor lot wajib diisi' });
  if (!tanggalValid(kedaluwarsa)) galat.push({ kolom: 'kedaluwarsa', pesan: 'Tanggal kedaluwarsa tidak valid' });
  if (!rak) galat.push({ kolom: 'rak', pesan: 'Pilih lokasi' });
  if (galat.length) throw new GalatPengguna(400, 'Data penerimaan belum lengkap', galat);

  return transaksi(db, () => {
    const produk = ambilProduk(db, produkId);
    const pesanLokasi = periksaLokasiUntuk(db, produk, rak);
    if (pesanLokasi) throw new GalatPengguna(400, pesanLokasi, [{ kolom: 'rak', pesan: pesanLokasi }]);
    if (db.prepare('SELECT 1 FROM kotak WHERE penanda = ?').get(penanda)) {
      const pesan = `Penanda "${penanda}" sudah dipakai kotak lain. Setiap kotak butuh penanda sendiri.`;
      throw new GalatPengguna(409, pesan, [{ kolom: 'penanda', pesan }]);
    }
    db.prepare(`
      INSERT INTO kotak (produk_id, penanda, lot, kedaluwarsa, rak, strip_utuh, diterima_pada, diterima_oleh, diterima_nama, harga_beli)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(produk.id, penanda, lot, kedaluwarsa, rak, produk.stripPerKotak, new Date().toISOString(), oleh?.id ?? null, oleh?.nama ?? null, hargaBeli);
    return muatKotak(db, produk.id).find((k) => k.penanda === penanda);
  });
}

export function lihatRak(db, produkId, { tampilTerkunci = true } = {}) {
  const produk = ambilProduk(db, produkId);
  const rak = tampilanRak(muatKotak(db, produkId), produk, { tanggalSimulasi: ambilTanggalSimulasi(db) });
  if (!tampilTerkunci) rak.kotak = rak.kotak.map(sembunyikanIsi);
  return { produk, ...rak };
}

// Hitungan opname harus buta: penghitung tidak boleh melihat isi kotak di lokasi yang sedang diopname.
export function sembunyikanIsi(k) {
  if (!k.terkunci) return k;
  return { ...k, stripUtuh: null, stripTerbuka: [], totalButir: null, disembunyikan: true };
}
