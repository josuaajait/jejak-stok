// Penerimaan barang per faktur pemasok. Setiap kotak mendapat penanda otomatis (K00001, ...)
// yang ditulis di kotak fisik, dan membawa harga belinya untuk perhitungan HPP.
import { transaksi } from './db.js';
import { GalatPengguna, ambilProduk, tanggalValid, periksaLokasiUntuk } from './repo.js';

const teks = (v) => (typeof v === 'string' ? v.trim() : '');
const bulatPositif = (v) => Number.isInteger(v) && v > 0;
const rupiahValid = (v) => Number.isInteger(v) && v >= 0 && v <= 1e10;

export function daftarPemasok(db) {
  return db.prepare('SELECT * FROM pemasok ORDER BY nama').all();
}

export function tambahPemasok(db, masukan) {
  const nama = teks(masukan?.nama);
  if (!nama) throw new GalatPengguna(400, 'Nama pemasok wajib diisi', [{ kolom: 'nama', pesan: 'Nama pemasok wajib diisi' }]);
  if (db.prepare('SELECT 1 FROM pemasok WHERE nama = ?').get(nama)) {
    throw new GalatPengguna(409, `Pemasok "${nama}" sudah ada`, [{ kolom: 'nama', pesan: 'Pemasok sudah ada' }]);
  }
  const { lastInsertRowid } = db.prepare('INSERT INTO pemasok (nama, alamat, telepon) VALUES (?, ?, ?)')
    .run(nama, teks(masukan?.alamat), teks(masukan?.telepon));
  return db.prepare('SELECT * FROM pemasok WHERE id = ?').get(Number(lastInsertRowid));
}

export function simpanFaktur(db, masukan, oleh = null) {
  const nomor = teks(masukan?.nomor);
  const { pemasokId, tanggal } = masukan ?? {};
  const baris = Array.isArray(masukan?.baris) ? masukan.baris : [];
  const galat = [];
  if (!Number.isInteger(pemasokId)) galat.push({ kolom: 'pemasokId', pesan: 'Pilih pemasok' });
  if (!nomor) galat.push({ kolom: 'nomor', pesan: 'Isi nomor faktur' });
  if (!tanggalValid(tanggal)) galat.push({ kolom: 'tanggal', pesan: 'Isi tanggal faktur' });
  if (!baris.length) galat.push({ kolom: 'baris', pesan: 'Tambahkan minimal satu baris barang' });
  baris.forEach((b, i) => {
    const k = (n) => `baris.${i}.${n}`;
    if (!Number.isInteger(b?.produkId)) galat.push({ kolom: k('produkId'), pesan: `Baris ${i + 1}: pilih produk` });
    if (!bulatPositif(b?.jumlahKotak) || b.jumlahKotak > 500) galat.push({ kolom: k('jumlahKotak'), pesan: `Baris ${i + 1}: jumlah kemasan 1–500` });
    if (!teks(b?.lot)) galat.push({ kolom: k('lot'), pesan: `Baris ${i + 1}: isi nomor lot/batch` });
    if (!tanggalValid(b?.kedaluwarsa)) galat.push({ kolom: k('kedaluwarsa'), pesan: `Baris ${i + 1}: isi tanggal kedaluwarsa` });
    if (!teks(b?.rak)) galat.push({ kolom: k('rak'), pesan: `Baris ${i + 1}: pilih lokasi` });
    if (!rupiahValid(b?.hargaBeli)) galat.push({ kolom: k('hargaBeli'), pesan: `Baris ${i + 1}: isi harga beli per kemasan` });
  });
  if (galat.length) throw new GalatPengguna(400, 'Faktur belum lengkap', galat);

  return transaksi(db, () => {
    if (!db.prepare('SELECT 1 FROM pemasok WHERE id = ?').get(pemasokId)) throw new GalatPengguna(400, 'Pemasok tidak ditemukan', [{ kolom: 'pemasokId', pesan: 'Pemasok tidak ditemukan' }]);
    if (db.prepare('SELECT 1 FROM faktur WHERE pemasok_id = ? AND nomor = ?').get(pemasokId, nomor)) {
      throw new GalatPengguna(409, `Faktur ${nomor} dari pemasok ini sudah dicatat`, [{ kolom: 'nomor', pesan: 'Faktur sudah dicatat' }]);
    }
    baris.forEach((b, i) => {
      const pesan = periksaLokasiUntuk(db, ambilProduk(db, b.produkId), teks(b.rak));
      if (pesan) throw new GalatPengguna(400, `Baris ${i + 1}: ${pesan}`, [{ kolom: `baris.${i}.rak`, pesan }]);
    });
    const total = baris.reduce((n, b) => n + b.jumlahKotak * b.hargaBeli, 0);
    const waktu = new Date().toISOString();
    const fakturId = Number(db.prepare(`
      INSERT INTO faktur (pemasok_id, nomor, tanggal, total, dicatat_pada, dicatat_oleh, dicatat_nama) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(pemasokId, nomor, tanggal, total, waktu, oleh?.id ?? null, oleh?.nama ?? null).lastInsertRowid);

    const tambah = db.prepare(`
      INSERT INTO kotak (produk_id, penanda, lot, kedaluwarsa, rak, strip_utuh, diterima_pada, diterima_oleh, diterima_nama, harga_beli, faktur_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const beriPenanda = db.prepare('UPDATE kotak SET penanda = ? WHERE id = ?');
    const hasil = baris.map((b) => {
      const produk = ambilProduk(db, b.produkId);
      const penanda = [];
      for (let n = 0; n < b.jumlahKotak; n += 1) {
        const sementara = `tmp-${fakturId}-${b.produkId}-${n}-${Math.random()}`;
        const id = Number(tambah.run(produk.id, sementara, teks(b.lot), b.kedaluwarsa, teks(b.rak), produk.stripPerKotak, waktu,
          oleh?.id ?? null, oleh?.nama ?? null, b.hargaBeli, fakturId).lastInsertRowid);
        let kode = `K${String(id).padStart(5, '0')}`;
        // Hindari bentrok dengan penanda manual yang kebetulan sama.
        while (db.prepare('SELECT 1 FROM kotak WHERE penanda = ?').get(kode)) kode += 'X';
        beriPenanda.run(kode, id);
        penanda.push(kode);
      }
      return { produk: produk.nama, jumlahKotak: b.jumlahKotak, lot: teks(b.lot), kedaluwarsa: b.kedaluwarsa, rak: teks(b.rak), hargaBeli: b.hargaBeli, penanda };
    });
    return { id: fakturId, nomor, tanggal, total, baris: hasil };
  });
}

export function daftarFaktur(db) {
  return db.prepare(`
    SELECT f.*, p.nama AS pemasok, (SELECT COUNT(*) FROM kotak k WHERE k.faktur_id = f.id) AS jumlah_kotak
    FROM faktur f JOIN pemasok p ON p.id = f.pemasok_id ORDER BY f.id DESC LIMIT 200`).all()
    .map((f) => ({ id: f.id, nomor: f.nomor, tanggal: f.tanggal, pemasok: f.pemasok, total: f.total, jumlahKotak: f.jumlah_kotak, dicatatOleh: f.dicatat_nama, dicatatPada: f.dicatat_pada }));
}

export function ambilFaktur(db, id) {
  const f = db.prepare('SELECT f.*, p.nama AS pemasok FROM faktur f JOIN pemasok p ON p.id = f.pemasok_id WHERE f.id = ?').get(id);
  if (!f) throw new GalatPengguna(404, 'Faktur tidak ditemukan');
  const kotak = db.prepare(`
    SELECT k.penanda, k.lot, k.kedaluwarsa, k.rak, k.harga_beli, pr.nama AS produk FROM kotak k JOIN produk pr ON pr.id = k.produk_id
    WHERE k.faktur_id = ? ORDER BY k.id`).all(id);
  return { id: f.id, nomor: f.nomor, tanggal: f.tanggal, pemasok: f.pemasok, total: f.total, dicatatOleh: f.dicatat_nama, dicatatPada: f.dicatat_pada,
    kotak: kotak.map((k) => ({ penanda: k.penanda, produk: k.produk, lot: k.lot, kedaluwarsa: k.kedaluwarsa, rak: k.rak, hargaBeli: k.harga_beli })) };
}
