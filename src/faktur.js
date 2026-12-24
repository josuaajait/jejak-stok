// Penerimaan barang per faktur pemasok. Setiap kotak mendapat penanda otomatis (K00001, ...)
// yang ditulis di kotak fisik, dan membawa harga belinya untuk perhitungan HPP.
import { transaksi } from './db.js';
import { GalatPengguna, ambilProduk, tanggalValid, periksaLokasiUntuk } from './repo.js';
import { ambilSp, ubahStatusSp } from './sp.js';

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
  const { pemasokId, tanggal, spId = null } = masukan ?? {};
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
    if (spId !== null) {
      const sp = ambilSp(db, spId);
      if (sp.status !== 'dikirim') throw new GalatPengguna(409, `${sp.nomor} berstatus ${sp.status}, jadi tidak bisa diterima`);
      if (sp.pemasok.id !== pemasokId) throw new GalatPengguna(400, 'Pemasok berbeda dari surat pesanan', [{ kolom: 'pemasokId', pesan: `${sp.nomor} ditujukan ke ${sp.pemasok.nama}` }]);
    }
    const total = baris.reduce((n, b) => n + b.jumlahKotak * b.hargaBeli, 0);
    const waktu = new Date().toISOString();
    const fakturId = Number(db.prepare(`
      INSERT INTO faktur (pemasok_id, nomor, tanggal, total, dicatat_pada, dicatat_oleh, dicatat_nama, sp_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(pemasokId, nomor, tanggal, total, waktu, oleh?.id ?? null, oleh?.nama ?? null, spId).lastInsertRowid);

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
    // SP selesai hanya bila semua pesanan sudah datang; kiriman sebagian membiarkannya terbuka.
    let sp = null;
    if (spId !== null) {
      sp = ambilSp(db, spId);
      if (sp.baris.every((b) => b.diterima >= b.jumlah)) sp = ubahStatusSp(db, spId, 'diterima', oleh);
    }
    return { id: fakturId, nomor, tanggal, total, baris: hasil, sp: sp && { nomor: sp.nomor, status: sp.status } };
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

/* ---------- Koreksi faktur ---------- */
// Lot, kedaluwarsa, dan harga beli yang salah ketik. Diajukan satu orang, disetujui orang lain:
// memundurkan kedaluwarsa membuat obat lewat tanggal bisa dijual lagi.
const barisKoreksi = (r) => ({
  id: r.id, fakturId: r.faktur_id, faktur: r.nomor, pemasok: r.pemasok, produk: r.produk, penanda: JSON.parse(r.penanda_json),
  sebelum: JSON.parse(r.sebelum_json), sesudah: JSON.parse(r.sesudah_json), alasan: r.alasan, status: r.status,
  diajukanPada: r.diajukan_pada, diajukanId: r.diajukan_id, diajukanOleh: r.diajukan_nama, diputusPada: r.diputus_pada, diputusOleh: r.diputus_nama,
});
const PILIH_KOREKSI = `
  SELECT c.*, f.nomor, p.nama AS pemasok,
    (SELECT pr.nama FROM kotak k JOIN produk pr ON pr.id = k.produk_id WHERE k.penanda = json_extract(c.penanda_json, '$[0]')) AS produk
  FROM koreksi_faktur c JOIN faktur f ON f.id = c.faktur_id JOIN pemasok p ON p.id = f.pemasok_id`;

export function daftarKoreksi(db) {
  return db.prepare(`${PILIH_KOREKSI} ORDER BY c.status = 'menunggu' DESC, c.id DESC LIMIT 100`).all().map(barisKoreksi);
}

function ambilKoreksi(db, id) {
  const r = db.prepare(`${PILIH_KOREKSI} WHERE c.id = ?`).get(id);
  if (!r) throw new GalatPengguna(404, 'Koreksi tidak ditemukan');
  return barisKoreksi(r);
}

const isiKotak = (db, penanda) => db.prepare('SELECT produk_id AS produkId, faktur_id AS fakturId, lot, kedaluwarsa, harga_beli AS hargaBeli FROM kotak WHERE penanda = ?').get(penanda);
const isiSama = (a, b) => a.lot === b.lot && a.kedaluwarsa === b.kedaluwarsa && a.hargaBeli === b.hargaBeli;

export function ajukanKoreksi(db, fakturId, masukan, oleh) {
  const penanda = Array.isArray(masukan?.penanda) ? [...new Set(masukan.penanda.map(teks).filter(Boolean))] : [];
  const sesudah = { lot: teks(masukan?.lot), kedaluwarsa: masukan?.kedaluwarsa, hargaBeli: masukan?.hargaBeli };
  const alasan = teks(masukan?.alasan);
  const galat = [];
  if (!penanda.length) galat.push({ kolom: 'penanda', pesan: 'Pilih barang yang dikoreksi' });
  if (!sesudah.lot) galat.push({ kolom: 'lot', pesan: 'Isi nomor lot/batch' });
  if (!tanggalValid(sesudah.kedaluwarsa)) galat.push({ kolom: 'kedaluwarsa', pesan: 'Isi tanggal kedaluwarsa' });
  if (!rupiahValid(sesudah.hargaBeli)) galat.push({ kolom: 'hargaBeli', pesan: 'Isi harga beli per kemasan' });
  if (alasan.length < 3) galat.push({ kolom: 'alasan', pesan: 'Tulis alasan' });
  if (galat.length) throw new GalatPengguna(400, 'Koreksi belum lengkap', galat);

  return transaksi(db, () => {
    ambilFaktur(db, fakturId);
    const kotak = penanda.map((p) => isiKotak(db, p));
    if (kotak.some((k) => k?.fakturId !== fakturId)) throw new GalatPengguna(400, 'Ada kotak yang bukan dari faktur ini');
    const [{ produkId, lot, kedaluwarsa, hargaBeli }] = kotak;
    const sebelum = { lot, kedaluwarsa, hargaBeli };
    if (kotak.some((k) => k.produkId !== produkId || !isiSama(k, sebelum))) throw new GalatPengguna(400, 'Satu koreksi hanya untuk kotak dengan produk, lot, kedaluwarsa, dan harga yang sama');
    if (isiSama(sebelum, sesudah)) throw new GalatPengguna(400, 'Belum ada yang diubah');
    const tertunda = db.prepare("SELECT penanda_json FROM koreksi_faktur WHERE faktur_id = ? AND status = 'menunggu'").all(fakturId).flatMap((r) => JSON.parse(r.penanda_json));
    if (penanda.some((p) => tertunda.includes(p))) throw new GalatPengguna(409, 'Barang ini masih punya koreksi yang menunggu persetujuan');
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO koreksi_faktur (faktur_id, penanda_json, sebelum_json, sesudah_json, alasan, diajukan_pada, diajukan_id, diajukan_nama) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(fakturId, JSON.stringify(penanda), JSON.stringify(sebelum), JSON.stringify(sesudah), alasan, new Date().toISOString(), oleh.id, oleh.nama);
    return ambilKoreksi(db, Number(lastInsertRowid));
  });
}

// Struk lama tidak disentuh: lot, kedaluwarsa, dan HPP sudah disalin saat penjualan.
export function putuskanKoreksi(db, id, setuju, oleh) {
  return transaksi(db, () => {
    const c = ambilKoreksi(db, id);
    if (c.status !== 'menunggu') throw new GalatPengguna(409, `Koreksi ini sudah ${c.status}`);
    if (setuju) {
      if (c.diajukanId === oleh.id) throw new GalatPengguna(403, 'Koreksi harus disetujui orang lain, bukan yang mengajukan');
      if (!c.penanda.every((p) => isiSama(isiKotak(db, p), c.sebelum))) throw new GalatPengguna(409, 'Data kotak sudah berubah sejak koreksi diajukan. Tolak, lalu ajukan ulang.');
      const ubah = db.prepare('UPDATE kotak SET lot = ?, kedaluwarsa = ?, harga_beli = ? WHERE penanda = ?');
      for (const p of c.penanda) ubah.run(c.sesudah.lot, c.sesudah.kedaluwarsa, c.sesudah.hargaBeli, p);
      db.prepare('UPDATE faktur SET total = total + ? WHERE id = ?').run((c.sesudah.hargaBeli - c.sebelum.hargaBeli) * c.penanda.length, c.fakturId);
    }
    db.prepare('UPDATE koreksi_faktur SET status = ?, diputus_pada = ?, diputus_nama = ? WHERE id = ?')
      .run(setuju ? 'disetujui' : 'ditolak', new Date().toISOString(), oleh.nama, id);
    return ambilKoreksi(db, id);
  });
}
