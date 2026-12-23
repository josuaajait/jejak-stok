import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { siapkanUji } from './bantu.js';
import { KATALOG_OBAT } from '../src/data/katalog-obat.js';
import { GOLONGAN } from '../src/db.js';

let uji;
let api;
let hasil;

before(async () => {
  uji = await siapkanUji();
  api = uji.api;
  const r = await api('POST', '/api/skenario/SINTETIS');
  assert.equal(r.status, 200, JSON.stringify(r.isi));
  hasil = r.isi;
});
after(() => uji.tutup());

test('katalog: golongan valid, nama unik, konversi bilangan bulat positif', () => {
  const nama = new Set();
  for (const o of KATALOG_OBAT) {
    assert.ok(GOLONGAN.includes(o.golongan), o.generik);
    assert.ok(o.isi.every((n) => Number.isInteger(n) && n > 0), o.generik);
    const n = `${o.generik} ${o.kekuatan} ${o.bentuk}`;
    assert.ok(!nama.has(n), `duplikat ${n}`);
    nama.add(n);
  }
});

test('skenario SINTETIS muncul di daftar dan mengisi master, faktur, serta struk', async () => {
  const daftar = (await api('GET', '/api/skenario')).isi;
  assert.ok(daftar.some((s) => s.nama === 'SINTETIS'));
  assert.equal(hasil.produk, KATALOG_OBAT.length);
  assert.ok(hasil.faktur >= 3);
  assert.ok(hasil.kotak > hasil.produk * 2);
  assert.ok(hasil.struk >= 15, `struk ${hasil.struk}`);
});

test('setiap golongan terwakili, dan narkotika/psikotropika disimpan di lemari khusus', () => {
  const db = uji.db();
  const golongan = db.prepare('SELECT DISTINCT golongan FROM produk').all().map((r) => r.golongan);
  assert.deepEqual(golongan.sort(), [...GOLONGAN].sort());
  const salah = db.prepare(`
    SELECT p.nama, k.rak FROM kotak k JOIN produk p ON p.id = k.produk_id JOIN lokasi l ON l.kode = k.rak
    WHERE p.golongan IN ('narkotika', 'psikotropika') AND l.jenis <> 'lemari_khusus'`).all();
  assert.deepEqual(salah, []);
});

test('ada lot kedaluwarsa dan tidak pernah terjual (FEFO melewatinya)', () => {
  const db = uji.db();
  const tanggal = db.prepare("SELECT nilai FROM pengaturan WHERE kunci = 'tanggal_simulasi'").get().nilai;
  assert.ok(db.prepare('SELECT COUNT(*) n FROM kotak WHERE kedaluwarsa < ?').get(tanggal).n > 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM rincian_penjualan WHERE kedaluwarsa < ?').get(tanggal).n, 0);
});

test('struk obat keras ke atas punya resep; psikotropika/narkotika punya data pasien', () => {
  const db = uji.db();
  const baris = db.prepare(`
    SELECT pj.resep_json, p.golongan FROM penjualan pj
    JOIN baris_penjualan b ON b.penjualan_id = pj.id JOIN produk p ON p.id = b.produk_id`).all();
  for (const b of baris) {
    if (['keras', 'oot', 'psikotropika', 'narkotika'].includes(b.golongan)) assert.ok(b.resep_json, b.golongan);
    if (['psikotropika', 'narkotika'].includes(b.golongan)) assert.ok(JSON.parse(b.resep_json).pasien);
  }
});

test('deterministik: muat ulang menghasilkan lot dan struk yang sama', async () => {
  const db = uji.db();
  const potret = () => ({
    lot: db.prepare('SELECT lot, kedaluwarsa, rak FROM kotak ORDER BY id').all(),
    struk: db.prepare('SELECT total FROM penjualan ORDER BY id').all(),
  });
  const pertama = potret();
  const r = await api('POST', '/api/skenario/SINTETIS');
  assert.equal(r.status, 200);
  assert.deepEqual(potret(), pertama);
});

test('laporan bawaan memuat transaksi sandbox walau tanggal simulasi jauh dari hari ini', async () => {
  await api('PUT', '/api/pengaturan', { tanggalSimulasi: '2025-01-15' });
  const jual = (await api('GET', '/api/laporan/penjualan')).isi;
  assert.equal(jual.ringkasan.transaksi, hasil.struk);
  const mutasi = (await api('GET', '/api/laporan/mutasi')).isi;
  assert.ok(mutasi.produk.some((p) => p.masuk > 0));
});

test('tidak bisa dimuat di data asli', async () => {
  await api('PUT', '/api/mode', { mode: 'utama' });
  const r = await api('POST', '/api/skenario/SINTETIS');
  assert.equal(r.status, 403);
  await api('PUT', '/api/mode', { mode: 'sandbox' });
});
