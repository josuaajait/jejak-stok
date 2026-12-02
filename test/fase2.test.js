import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { siapkanUji } from './bantu.js';
import { bukaDb } from '../src/db.js';

let uji;
let admin;
let m = {};

const hari = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };

before(async () => {
  uji = await siapkanUji({ sandbox: false });
  admin = uji.api;
  await admin('POST', '/api/lokasi', { kode: 'R1', nama: 'Rak bebas', jenis: 'rak' });
  await admin('POST', '/api/lokasi', { kode: 'LK1', nama: 'Lemari psikotropika', jenis: 'lemari_khusus' });
  const produk = (isi) => admin('POST', '/api/produk', isi).then((r) => r.isi);
  m.para = await produk({ nama: 'Paracetamol 500 mg', golongan: 'bebas', stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 5000, butir: 600 } });
  m.amox = await produk({ nama: 'Amoxicillin 500 mg', golongan: 'keras', stripPerKotak: 10, butirPerStrip: 10, stokMinimum: 20,
    satuan: { kemasan: 'kotak', strip: 'strip', butir: 'kapsul' }, hargaJual: { strip: 15000, butir: 1600 } });
  m.alpra = await produk({ nama: 'Alprazolam 0,5 mg', golongan: 'psikotropika', stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 20000, butir: 2500 } });
  m.pbf = (await admin('POST', '/api/pemasok', { nama: 'PBF Sehat Sentosa', alamat: 'Jl. Contoh 1' })).isi;
});
after(() => uji.tutup());

const jual = (kunci, baris, extra = {}) => admin('POST', '/api/penjualan', {
  kunciIdempoten: kunci,
  baris: baris.map(([produkId, jumlah, satuan, rincian]) => ({
    produkId, jumlah, satuan, rincian: rincian.map(([penanda, j]) => ({ penanda, jumlah: j, dicocokkan: true })),
  })),
  ...extra,
});

async function isiKotak(produkId) {
  const rak = (await admin('GET', `/api/rak?produkId=${produkId}`)).isi;
  return Object.fromEntries(rak.kotak.map((k) => [k.penanda, [k.stripUtuh, k.stripTerbuka.map((s) => [s.penanda, s.sisaButir])]]));
}

test('harga jual wajib saat menambah produk', async () => {
  const r = await admin('POST', '/api/produk', { nama: 'Tanpa harga', stripPerKotak: 10, butirPerStrip: 10 });
  assert.equal(r.status, 400);
  assert.deepEqual(r.isi.rincian.map((g) => g.kolom).sort(), ['hargaJual.butir', 'hargaJual.strip']);
});

test('faktur: banyak baris, penanda kotak otomatis, total, dan faktur ganda ditolak', async () => {
  const f = await admin('POST', '/api/faktur', {
    pemasokId: m.pbf.id, nomor: 'INV-001', tanggal: hari(0),
    baris: [
      { produkId: m.para.id, jumlahKotak: 2, lot: 'P2606', kedaluwarsa: '2028-06-30', rak: 'R1', hargaBeli: 40000 },
      { produkId: m.amox.id, jumlahKotak: 1, lot: 'A2712', kedaluwarsa: '2027-12-31', rak: 'R1', hargaBeli: 120000 },
      { produkId: m.alpra.id, jumlahKotak: 1, lot: 'X2801', kedaluwarsa: '2028-01-31', rak: 'LK1', hargaBeli: 150000 },
    ],
  });
  assert.equal(f.status, 201);
  assert.equal(f.isi.total, 2 * 40000 + 120000 + 150000);
  m.kPara = f.isi.baris[0].penanda;
  m.kAmox = f.isi.baris[1].penanda[0];
  m.kAlpra = f.isi.baris[2].penanda[0];
  assert.equal(m.kPara.length, 2);
  assert.match(m.kAmox, /^K\d{5}$/);

  assert.equal((await admin('POST', '/api/faktur', { pemasokId: m.pbf.id, nomor: 'INV-001', tanggal: hari(0),
    baris: [{ produkId: m.para.id, jumlahKotak: 1, lot: 'L', kedaluwarsa: '2028-01-01', rak: 'R1', hargaBeli: 1 }] })).status, 409);
  const kurang = await admin('POST', '/api/faktur', { pemasokId: m.pbf.id, nomor: 'INV-002', tanggal: hari(0), baris: [{ produkId: m.para.id, jumlahKotak: 1 }] });
  assert.equal(kurang.status, 400);
  assert.ok(kurang.isi.rincian.some((g) => g.kolom === 'baris.0.lot'));
  const detail = (await admin('GET', `/api/faktur/${f.isi.id}`)).isi;
  assert.equal(detail.kotak.length, 4);
});

test('struk multi-produk: resep wajib untuk obat keras, total, HPP, pembayaran, kembalian', async () => {
  const baris = [[m.para.id, 3, 'strip', [[m.kPara[0], 3]]], [m.amox.id, 5, 'butir', [[m.kAmox, 5]]]];
  const tanpaResep = await jual('multi-1', baris, { pembayaran: { metode: 'tunai', dibayar: 25000 } });
  assert.equal(tanpaResep.status, 400);
  assert.match(tanpaResep.isi.galat, /Resep wajib untuk Amoxicillin/);

  const kurangBayar = await jual('multi-1', baris, { resep: { nomor: 'R/01', dokter: 'dr. Sari', tanggal: hari(0) }, pembayaran: { metode: 'tunai', dibayar: 20000 } });
  assert.equal(kurangBayar.status, 400);
  assert.equal(kurangBayar.isi.rincian[0].kolom, 'pembayaran.dibayar');

  m.sebelumMulti = { para: await isiKotak(m.para.id), amox: await isiKotak(m.amox.id) };
  const r = await jual('multi-1', baris, { resep: { nomor: 'R/01', dokter: 'dr. Sari', tanggal: hari(0) }, pembayaran: { metode: 'tunai', dibayar: 25000 } });
  assert.equal(r.status, 201);
  assert.equal(r.isi.struk.length, 2);
  assert.equal(r.isi.total, 3 * 5000 + 5 * 1600);
  assert.equal(r.isi.kembalian, 2000);
  assert.deepEqual(r.isi.resep, { nomor: 'R/01', dokter: 'dr. Sari', tanggal: hari(0) });
  // HPP: 30 butir dari kotak 40.000/100 butir = 12.000; 5 kapsul dari 120.000/100 = 6.000
  assert.deepEqual(r.isi.baris.map((b) => b.rincian.reduce((n, x) => n + x.hpp, 0)), [12000, 6000]);
  m.nomorMulti = r.isi.nomor;
});

test('psikotropika wajib nama dan alamat pasien', async () => {
  const baris = [[m.alpra.id, 1, 'strip', [[m.kAlpra, 1]]]];
  const r = await jual('psi-1', baris, { resep: { nomor: 'R/02', dokter: 'dr. Budi', tanggal: hari(0) } });
  assert.equal(r.status, 400);
  assert.deepEqual(r.isi.rincian.map((g) => g.kolom).sort(), ['resep.alamat', 'resep.pasien']);
  const ok = await jual('psi-1', baris, { resep: { nomor: 'R/02', dokter: 'dr. Budi', tanggal: hari(0), pasien: 'Tn. A', alamat: 'Jl. B 2' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.isi.resep.pasien, 'Tn. A');
});

test('dua baris produk yang sama berbagi kotak: baris kedua tidak bisa memakai isi yang sudah diambil baris pertama', async () => {
  const sisa = (await isiKotak(m.para.id))[m.kPara[0]][0];
  const p = (await admin('POST', '/api/kasir/pratinjau', { baris: [
    { produkId: m.para.id, jumlah: sisa, satuan: 'strip', rincian: [{ penanda: m.kPara[0], jumlah: sisa }] },
    { produkId: m.para.id, jumlah: 1, satuan: 'strip', rincian: [{ penanda: m.kPara[0], jumlah: 1 }] },
  ] })).isi;
  assert.equal(p.siap, false);
  assert.equal(p.baris[0].siap, true);
  assert.equal(p.baris[1].siap, false);
  assert.equal(p.total, (sisa + 1) * 5000);
});

test('retur: isi kembali persis ke kotak asal (strip yang dibuka kembali utuh), hanya apoteker/admin', async () => {
  await admin('POST', '/api/pengguna', { username: 'kasir2', nama: 'Kasir Dua', peran: 'kasir', sandi: 'kasir-sandi-2' });
  const kasir = await uji.masukSebagai('kasir2', 'kasir-sandi-2');
  assert.equal((await kasir('POST', `/api/penjualan/${m.nomorMulti}/retur`, { alasan: 'salah input' })).status, 403);
  assert.equal((await admin('POST', `/api/penjualan/${m.nomorMulti}/retur`, {})).status, 400);

  const r = await admin('POST', `/api/penjualan/${m.nomorMulti}/retur`, { alasan: 'Pembeli batal, obat belum dibawa' });
  assert.equal(r.status, 200);
  assert.equal(r.isi.status, 'diretur');
  assert.deepEqual(await isiKotak(m.para.id), m.sebelumMulti.para);
  assert.deepEqual(await isiKotak(m.amox.id), m.sebelumMulti.amox);
  assert.equal((await admin('POST', `/api/penjualan/${m.nomorMulti}/retur`, { alasan: 'lagi' })).status, 409);
});

test('kartu stok: masuk, jual, retur, dan saldo akhir sama dengan rak', async () => {
  const k = (await admin('GET', `/api/kartu-stok?produkId=${m.para.id}`)).isi;
  const jenis = k.baris.map((b) => b.jenis);
  assert.deepEqual(jenis, ['masuk', 'masuk', 'jual', 'retur']);
  assert.match(k.baris[0].referensi, /Faktur INV-001 · PBF Sehat Sentosa/);
  assert.equal(k.baris.at(-1).saldo, k.saldoAkhir);
  assert.equal(k.saldoAkhir, 200);
});

test('ubah harga: penjualan baru memakai harga baru, struk lama tidak berubah', async () => {
  const ubah = await admin('PUT', `/api/produk/${m.para.id}`, { hargaJual: { strip: 5500 } });
  assert.equal(ubah.status, 200);
  assert.equal(ubah.isi.hargaJual.strip, 5500);
  const r = await jual('para-2', [[m.para.id, 2, 'strip', [[m.kPara[0], 2]]]], { pembayaran: { metode: 'nontunai' } });
  assert.equal(r.isi.total, 11000);
  assert.equal(r.isi.metodeBayar, 'nontunai');
  assert.equal((await admin('GET', `/api/penjualan/${m.nomorMulti}`)).isi.struk[0].hargaSatuan, 5000);
  assert.ok((await admin('GET', '/api/audit')).isi.some((a) => a.aksi === 'ubah produk' && a.rincian.hargaSebelum.strip === 5000));
});

test('laporan penjualan: pendapatan, HPP, laba; struk diretur tidak dihitung', async () => {
  const l = (await admin('GET', `/api/laporan/penjualan?dari=${hari(-1)}&sampai=${hari(1)}`)).isi;
  // Tersimpan: alprazolam 1 strip (20.000, HPP 15.000) dan paracetamol 2 strip (11.000, HPP 8.000). Multi-1 diretur.
  assert.equal(l.ringkasan.transaksi, 2);
  assert.equal(l.ringkasan.pendapatan, 31000);
  assert.equal(l.ringkasan.hpp, 23000);
  assert.equal(l.ringkasan.laba, 8000);
  assert.equal(l.ringkasan.retur.jumlah, 1);
  assert.equal(l.ringkasan.retur.nilai, 23000);
  assert.deepEqual(l.perProduk.map((p) => [p.nama, p.pendapatan, p.laba]), [['Alprazolam 0,5 mg', 20000, 5000], ['Paracetamol 500 mg', 11000, 3000]]);
  assert.deepEqual(l.perMetode.map((x) => x.metode).sort(), ['nontunai', 'tunai']);
  const kasir = await uji.masukSebagai('kasir2', 'kasir-sandi-2');
  assert.equal((await kasir('GET', '/api/laporan/penjualan')).status, 403);
});

test('laporan kedaluwarsa dan persediaan/defekta', async () => {
  await admin('POST', '/api/penerimaan', { produkId: m.amox.id, penanda: 'AMX-LEWAT', lot: 'OLD', kedaluwarsa: hari(-1), rak: 'R1', hargaBeli: 100000 });
  await admin('POST', '/api/penerimaan', { produkId: m.amox.id, penanda: 'AMX-SEGERA', lot: 'SOON', kedaluwarsa: hari(30), rak: 'R1', hargaBeli: 100000 });
  const ed = (await admin('GET', '/api/laporan/kedaluwarsa?hari=90')).isi;
  const status = Object.fromEntries(ed.baris.map((b) => [b.penanda, [b.status, b.nilai]]));
  assert.deepEqual(status['AMX-LEWAT'], ['lewat', 100000]);
  assert.deepEqual(status['AMX-SEGERA'], ['segera', 100000]);
  assert.equal(status[m.kAmox], undefined, 'ED 2027-12-31 di luar 90 hari');

  const ps = (await admin('GET', '/api/laporan/persediaan')).isi;
  const amox = ps.produk.find((p) => p.nama.startsWith('Amox'));
  // Layak: kotak faktur (10 strip) + AMX-SEGERA (10 strip) = 20 strip, sama dengan minimum → bukan defekta.
  assert.equal(amox.stokTengah, 20);
  assert.equal(amox.butirTidakLayak, 100);
  assert.equal(amox.defekta, false);
  await admin('PUT', `/api/produk/${m.amox.id}`, { stokMinimum: 35 });
  const ps2 = (await admin('GET', '/api/laporan/persediaan')).isi;
  assert.deepEqual(ps2.defekta.map((p) => [p.nama, p.saranPesanKemasan]), [['Amoxicillin 500 mg', 2]]);
});

test('migrasi: basis data penjualan format lama dipindah ke header + baris tanpa kehilangan riwayat', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jejakstok-migrasi-'));
  const jalur = join(dir, 'lama.db');
  const lama = new DatabaseSync(jalur);
  lama.exec(`
    CREATE TABLE produk (id INTEGER PRIMARY KEY, nama TEXT NOT NULL UNIQUE, strip_per_kotak INTEGER NOT NULL, butir_per_strip INTEGER NOT NULL);
    CREATE TABLE kotak (id INTEGER PRIMARY KEY AUTOINCREMENT, produk_id INTEGER NOT NULL, penanda TEXT NOT NULL UNIQUE, lot TEXT NOT NULL,
      kedaluwarsa TEXT NOT NULL, rak TEXT NOT NULL, strip_utuh INTEGER NOT NULL, diterima_pada TEXT NOT NULL);
    CREATE TABLE penjualan (id INTEGER PRIMARY KEY AUTOINCREMENT, nomor TEXT UNIQUE, kunci_idempoten TEXT NOT NULL UNIQUE, sidik TEXT NOT NULL,
      produk_id INTEGER NOT NULL, jumlah INTEGER NOT NULL, satuan TEXT NOT NULL, usulan_json TEXT NOT NULL, disimpan_pada TEXT NOT NULL);
    CREATE TABLE rincian_penjualan (id INTEGER PRIMARY KEY AUTOINCREMENT, penjualan_id INTEGER NOT NULL, urutan INTEGER NOT NULL, kotak_id INTEGER NOT NULL,
      penanda_kotak TEXT NOT NULL, lot TEXT NOT NULL, kedaluwarsa TEXT NOT NULL, rak TEXT NOT NULL, jumlah INTEGER NOT NULL, satuan TEXT NOT NULL,
      butir INTEGER NOT NULL, kemasan_json TEXT NOT NULL);
    INSERT INTO produk VALUES (1, 'P', 10, 10);
    INSERT INTO kotak VALUES (1, 1, 'B', 'L', '2028-01-01', 'R1', 8, '2026-11-01');
    INSERT INTO penjualan VALUES (1, 'TRX-00001', 'k1', 's', 1, 2, 'strip', '[]', '2026-11-02T01:00:00Z');
    INSERT INTO rincian_penjualan VALUES (1, 1, 1, 1, 'B', 'L', '2028-01-01', 'R1', 2, 'strip', 20, '{"stripUtuhKeluar":2}');`);
  lama.close();
  const db = bukaDb(jalur);
  assert.deepEqual(db.prepare('SELECT nomor, status FROM penjualan').all().map((r) => ({ ...r })), [{ nomor: 'TRX-00001', status: 'selesai' }]);
  assert.deepEqual({ ...db.prepare('SELECT penjualan_id, produk_id, jumlah, satuan FROM baris_penjualan').get() }, { penjualan_id: 1, produk_id: 1, jumlah: 2, satuan: 'strip' });
  assert.equal(db.prepare('SELECT baris_id FROM rincian_penjualan').get().baris_id, 1);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
  db.close();
  rmSync(dir, { recursive: true, force: true });
});
