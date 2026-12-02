// Tes untuk perbaikan hasil tinjauan kode (nomor 1–5).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { siapkanUji } from './bantu.js';

let uji;
let admin;
let ttk;
const m = {};
const hariIni = () => new Date().toLocaleDateString('sv-SE');

before(async () => {
  uji = await siapkanUji({ sandbox: false });
  admin = uji.api;
  await admin('POST', '/api/lokasi', { kode: 'R1', nama: 'Rak', jenis: 'rak' });
  m.para = (await admin('POST', '/api/produk', { nama: 'Paracetamol 500 mg', stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 5000, butir: 600 } })).isi;
  m.pbf = (await admin('POST', '/api/pemasok', { nama: 'PBF Audit' })).isi;
  const f = (await admin('POST', '/api/faktur', { pemasokId: m.pbf.id, nomor: 'FA-1', tanggal: hariIni(), baris: [
    { produkId: m.para.id, jumlahKotak: 3, lot: 'L1', kedaluwarsa: '2028-12-31', rak: 'R1', hargaBeli: 40000 },
  ] })).isi;
  m.kotak = f.baris[0].penanda;
  await admin('POST', '/api/pengguna', { username: 'ttk-audit', nama: 'TTK Audit', peran: 'ttk', sandi: 'ttk-audit-123' });
  ttk = await uji.masukSebagai('ttk-audit', 'ttk-audit-123');
});
after(() => uji.tutup());

test('1 · indeks kolom penghubung tersedia', () => {
  const indeks = uji.utama.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'").all().map((r) => r.name);
  for (const n of ['idx_baris_penjualan', 'idx_rincian_baris', 'idx_kotak_produk', 'idx_strip_kotak', 'idx_mutasi_produk']) {
    assert.ok(indeks.includes(n), `indeks ${n} ada`);
  }
});

test('2 · simpan sementara opname menyimpan kotak yang sudah dihitung, sisanya boleh kosong', async () => {
  const o = (await ttk('POST', '/api/opname', { lokasi: 'R1' })).isi;
  const [satu, ...lain] = o.baris;
  const simpan = await ttk('PUT', `/api/opname/${o.id}`, { ajukan: false, baris: [
    { kotakId: satu.kotakId, stripUtuh: 10, strip: {} },
    ...lain.map((b) => ({ kotakId: b.kotakId, stripUtuh: null, strip: {} })),
  ] });
  assert.equal(simpan.status, 200);
  const lagi = (await ttk('GET', `/api/opname/${o.id}`)).isi;
  assert.deepEqual(lagi.baris.find((b) => b.kotakId === satu.kotakId).fisik, { stripUtuh: 10, strip: {} });
  assert.equal(lagi.baris.filter((b) => b.fisik === null).length, 2);
  // Mengajukan tetap menuntut semua kotak terisi.
  const ajukan = await ttk('PUT', `/api/opname/${o.id}`, { ajukan: true, baris: lain.map((b) => ({ kotakId: b.kotakId, stripUtuh: null, strip: {} })) });
  assert.equal(ajukan.status, 400);
  m.opname = o;
});

test('3 · selama opname, isi kotak tersembunyi bagi penghitung di rak, daftar kotak, kartu stok, usulan, dan latihan', async () => {
  const rak = (await ttk('GET', `/api/rak?produkId=${m.para.id}`)).isi;
  assert.ok(rak.kotak.every((k) => k.disembunyikan && k.stripUtuh === null && k.totalButir === null));
  const kotak = (await ttk('GET', '/api/kotak')).isi;
  assert.ok(kotak.every((k) => k.butir === null && k.nilai === null));
  assert.equal((await ttk('GET', `/api/kartu-stok?produkId=${m.para.id}`)).status, 409);
  const u = (await ttk('POST', '/api/kasir/usulan', { produkId: m.para.id, jumlah: 1, satuan: 'strip' })).isi;
  assert.ok(u.sumber.every((s) => s.bentuk === null));
  assert.equal((await ttk('POST', '/api/latihan', { dariKasir: { produkId: m.para.id, jumlah: 1, satuan: 'strip' } })).status, 409);
  // Apoteker/admin yang menyetujui tetap melihat angka sistem.
  assert.equal((await admin('GET', `/api/rak?produkId=${m.para.id}`)).isi.kotak[0].stripUtuh, 10);
  assert.equal((await admin('GET', `/api/kartu-stok?produkId=${m.para.id}`)).status, 200);
  await admin('POST', `/api/opname/${m.opname.id}/batal`, {});
  assert.equal((await ttk('GET', `/api/rak?produkId=${m.para.id}`)).isi.kotak[0].stripUtuh, 10, 'terlihat lagi setelah opname selesai');
});

test('4 · dua permintaan setup bersamaan hanya membuat satu admin', async () => {
  // Instalasi kosong (siapkanUji selalu membuat admin, jadi server dibuat langsung di sini).
  const { createServer } = await import('node:http');
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { buatApp } = await import('../src/server.js');
  const dir = mkdtempSync(join(tmpdir(), 'jejakstok-setup-'));
  const app = buatApp({ dataDir: dir });
  const server = createServer(app);
  await new Promise((r) => server.listen(0, r));
  const { request } = await import('node:http');
  // Klien lambat: header dikirim dulu, isi menyusul 100 ms kemudian. Semua permintaan sempat lolos
  // pemeriksaan pertama sebelum ada isi yang selesai dibaca.
  const kirim = (u) => new Promise((selesai, gagal) => {
    const req = request({ port: server.address().port, path: '/api/setup', method: 'POST', headers: { 'content-type': 'application/json' } },
      (res) => { res.resume(); res.on('end', () => selesai(res.statusCode)); });
    req.on('error', gagal);
    req.flushHeaders();
    setTimeout(() => req.end(JSON.stringify({ username: u, nama: u, sandi: 'sandi-panjang-1' })), 100);
  });
  try {
    const status = await Promise.all(['admin-a', 'admin-b', 'admin-c'].map(kirim));
    assert.deepEqual(status.sort(), [201, 409, 409]);
    assert.equal(app.gudang.utama.prepare('SELECT COUNT(*) n FROM pengguna').get().n, 1);
  } finally {
    server.close();
    app.gudang.tutup();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('5 · retur penjualan ditolak bila kotak asalnya sudah dimusnahkan atau diretur ke PBF', async () => {
  const k = m.kotak[0];
  const jual = (await admin('POST', '/api/penjualan', { kunciIdempoten: 'audit-5', baris: [{ produkId: m.para.id, jumlah: 1, satuan: 'strip',
    rincian: [{ penanda: k, jumlah: 1, dicocokkan: true }] }] })).isi;
  await admin('POST', '/api/dokumen-keluar', { jenis: 'pemusnahan', penanda: [k], tanggal: hariIni(), alasan: 'Rusak terkena air',
    saksi: ['Apt. A', 'Saksi B'], metode: 'Dihancurkan' });
  const r = await admin('POST', `/api/penjualan/${jual.nomor}/retur`, { alasan: 'Pembeli mengembalikan' });
  assert.equal(r.status, 409);
  assert.match(r.isi.galat, /sudah keluar dari apotek/);
  const rak = (await admin('GET', `/api/rak?produkId=${m.para.id}`)).isi;
  assert.equal(rak.kotak.find((x) => x.penanda === k).totalButir, 0, 'kotak yang dimusnahkan tetap kosong');

  // Penjualan dari kotak lain tetap bisa diretur.
  const k2 = m.kotak[1];
  const jual2 = (await admin('POST', '/api/penjualan', { kunciIdempoten: 'audit-5b', baris: [{ produkId: m.para.id, jumlah: 1, satuan: 'strip',
    rincian: [{ penanda: k2, jumlah: 1, dicocokkan: true }] }] })).isi;
  assert.equal((await admin('POST', `/api/penjualan/${jual2.nomor}/retur`, { alasan: 'Salah input' })).status, 200);
});
