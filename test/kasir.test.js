import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { siapkanUji } from './bantu.js';
import { simpanPenjualan } from '../src/kasir.js';

let db;
let uji;
let api;

before(async () => {
  uji = await siapkanUji();
  api = uji.api;
  db = uji.db();
});
after(() => uji.tutup());

async function muat(skenario) {
  return (await api('POST', `/api/skenario/${skenario}`)).isi.produkId;
}

async function saldo(produkId) {
  const rak = (await api('GET', `/api/rak?produkId=${produkId}`)).isi;
  return Object.fromEntries(rak.kotak.map((k) => [k.penanda, {
    stripUtuh: k.stripUtuh,
    terbuka: k.stripTerbuka.map((s) => [s.penanda, s.sisaButir]),
    butir: k.totalButir,
  }]));
}

const pesanan = (produkId, jumlah, satuan, rincian, kunci = randomUUID()) => ({
  kunciIdempoten: kunci, produkId, jumlah, satuan,
  rincian: rincian.map(([penanda, j]) => ({ penanda, jumlah: j, dicocokkan: true })),
});

const ringkas = (rincian) => rincian.map((r) => [r.penanda, r.jumlah]);

test('U2 · jual 3 strip sesuai usulan: struk 1 baris, rincian B 2 + A 1, saldo B 0 dan A 4', async () => {
  const id = await muat('U2');
  const u = (await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 3, satuan: 'strip' })).isi;
  assert.deepEqual(ringkas(u.rincian), [['B', 2], ['A', 1]]);
  assert.equal(u.cukup, true);

  const r = await api('POST', '/api/penjualan', pesanan(id, 3, 'strip', [['B', 2], ['A', 1]]));
  assert.equal(r.status, 201);
  assert.deepEqual(r.isi.struk.map(({ produk, jumlah, satuan, hargaSatuan, subtotal }) => ({ produk, jumlah, satuan, hargaSatuan, subtotal })),
    [{ produk: 'Paracetamol 500 mg', jumlah: 3, satuan: 'strip', hargaSatuan: 5000, subtotal: 15000 }]);
  assert.deepEqual(ringkas(r.isi.rincian), [['B', 2], ['A', 1]]);
  assert.equal(r.isi.rincian[0].lot, 'LOT-B-2706');
  assert.equal(r.isi.dikoreksi, false);

  const s = await saldo(id);
  assert.equal(s.B.stripUtuh, 0);
  assert.equal(s.A.stripUtuh, 4);
});

test('U3 · jual 5 butir sesuai usulan: B keluar 3, A buka strip dan sisa 8', async () => {
  const id = await muat('U3');
  const u = (await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 5, satuan: 'butir' })).isi;
  assert.deepEqual(ringkas(u.rincian), [['B', 3], ['A', 2]]);

  const r = await api('POST', '/api/penjualan', pesanan(id, 5, 'butir', [['B', 3], ['A', 2]]));
  assert.equal(r.status, 201);
  const s = await saldo(id);
  assert.equal(s.B.butir, 0);
  assert.deepEqual(s.A, { stripUtuh: 0, terbuka: [['A-s1', 8]], butir: 8 });
});

test('U4 · koreksi ke pengambilan aktual B 2 + A 3: struk tetap 5 butir, sisa B 1 dan A 7', async () => {
  const id = await muat('U4');
  const awal = await saldo(id);
  const p = (await api('POST', '/api/kasir/pratinjau', pesanan(id, 5, 'butir', [['B', 2], ['A', 3]]))).isi;
  assert.equal(p.siap, true);
  assert.deepEqual(p.saldoSesudah.find((k) => k.penanda === 'A').stripTerbuka, [{ penanda: 'A-s1', sisaButir: 7 }]);
  assert.deepEqual(await saldo(id), awal, 'pratinjau tidak mengubah saldo');

  const r = await api('POST', '/api/penjualan', pesanan(id, 5, 'butir', [['B', 2], ['A', 3]]));
  assert.equal(r.status, 201);
  assert.deepEqual(r.isi.struk.map(({ produk, jumlah, satuan, subtotal }) => ({ produk, jumlah, satuan, subtotal })),
    [{ produk: 'Paracetamol 500 mg', jumlah: 5, satuan: 'butir', subtotal: 3000 }]);
  assert.deepEqual(ringkas(r.isi.rincian), [['B', 2], ['A', 3]]);
  assert.deepEqual(ringkas(r.isi.usulanFefo), [['B', 3], ['A', 2]]);
  assert.equal(r.isi.dikoreksi, true);

  const s = await saldo(id);
  assert.deepEqual(s.B.terbuka, [['B-s1', 1]]);
  assert.deepEqual(s.A, { stripUtuh: 0, terbuka: [['A-s1', 7]], butir: 7 });
});

test('U5 · dua strip terbuka tidak memenuhi pesanan 1 strip; bila A punya strip utuh, usulkan A', async () => {
  const id = await muat('U5');
  const u = (await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 1, satuan: 'strip' })).isi;
  assert.equal(u.cukup, false);
  assert.deepEqual(u.rincian, []);
  assert.match(u.dilewati.find((d) => d.penanda === 'B').alasan, /Tidak ada strip utuh/);

  const tolak = await api('POST', '/api/penjualan', pesanan(id, 1, 'strip', [['B', 1]]));
  assert.equal(tolak.status, 409);

  db.prepare("UPDATE kotak SET strip_utuh = 1 WHERE penanda = 'A'").run();
  const u2 = (await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 1, satuan: 'strip' })).isi;
  assert.deepEqual(ringkas(u2.rincian), [['A', 1]]);
  assert.equal((await api('POST', '/api/penjualan', pesanan(id, 1, 'strip', [['A', 1]]))).status, 201);
  assert.deepEqual((await saldo(id)).B.terbuka, [['B-s1', 6], ['B-s2', 4]]);
});

test('U6 · batal dan gagal di tengah tidak mengubah saldo; simpan ulang mengeluarkan stok sekali', async () => {
  const id = await muat('U6');
  const awal = await saldo(id);

  await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 3, satuan: 'strip' });
  assert.deepEqual(await saldo(id), awal, 'batal pada pratinjau');

  const isi = pesanan(id, 3, 'strip', [['B', 2], ['A', 1]]);
  assert.throws(() => simpanPenjualan(db, isi, { gagalSetelahRincian: 1 }), /gagal di tengah/);
  assert.deepEqual(await saldo(id), awal, 'gagal di tengah tidak menyisakan perubahan');
  assert.deepEqual((await api('GET', '/api/penjualan')).isi, [], 'tidak ada struk');

  const pertama = await api('POST', '/api/penjualan', isi);
  assert.equal(pertama.status, 201);
  const ulang = await api('POST', '/api/penjualan', isi);
  assert.equal(ulang.status, 200);
  assert.equal(ulang.isi.diulang, true);
  assert.equal(ulang.isi.nomor, pertama.isi.nomor);

  const s = await saldo(id);
  assert.equal(s.B.stripUtuh, 0);
  assert.equal(s.A.stripUtuh, 4);
  assert.equal((await api('GET', '/api/penjualan')).isi.length, 1);

  const lain = await api('POST', '/api/penjualan', { ...pesanan(id, 1, 'strip', [['A', 1]]), kunciIdempoten: isi.kunciIdempoten });
  assert.equal(lain.status, 409);
});

test('U7 · dua pesanan berebut strip utuh terakhir: hanya satu tersimpan', async () => {
  const id = await muat('U7');
  const u1 = (await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 1, satuan: 'strip' })).isi;
  const u2 = (await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 1, satuan: 'strip' })).isi;
  assert.deepEqual(ringkas(u1.rincian), [['B', 1]]);
  assert.deepEqual(ringkas(u2.rincian), [['B', 1]]);

  const hasil = await Promise.all([
    api('POST', '/api/penjualan', pesanan(id, 1, 'strip', [['B', 1]])),
    api('POST', '/api/penjualan', pesanan(id, 1, 'strip', [['B', 1]])),
  ]);
  assert.deepEqual(hasil.map((h) => h.status).sort(), [201, 409]);
  const ditolak = hasil.find((h) => h.status === 409).isi;
  assert.equal(ditolak.rincian[0].penanda, 'B');

  assert.equal((await saldo(id)).B.stripUtuh, 0);
  assert.equal((await api('GET', '/api/penjualan')).isi.length, 1);
});

test('U9 · lot lewat batas tidak bisa jadi sumber; stok layak kurang = pesanan tetap ditinjau', async () => {
  const id = await muat('U9');
  const awal = await saldo(id);
  const u = (await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: 2, satuan: 'strip' })).isi;
  assert.deepEqual(ringkas(u.rincian), [['A', 1]]);
  assert.equal(u.kurang, 1);
  assert.match(u.dilewati[0].alasan, /Kedaluwarsa 2026-11-30/);
  assert.equal(u.sumber.find((s) => s.penanda === 'B').bisaDipilih, false);

  const koreksi = await api('POST', '/api/penjualan', pesanan(id, 2, 'strip', [['A', 1], ['B', 1]]));
  assert.equal(koreksi.status, 409);
  assert.match(koreksi.isi.rincian[0].pesan, /^B: Kedaluwarsa/);
  assert.deepEqual(await saldo(id), awal);
  assert.deepEqual((await api('GET', '/api/penjualan')).isi, []);
});

test('draf tanpa asal terverifikasi dan total yang tidak cocok ditolak tanpa mutasi', async () => {
  const id = await muat('U2');
  const awal = await saldo(id);

  const draf = pesanan(id, 3, 'strip', [['B', 2], ['A', 1]]);
  draf.rincian[1].dicocokkan = false;
  assert.equal((await api('POST', '/api/penjualan', draf)).status, 400);

  const selisih = await api('POST', '/api/penjualan', pesanan(id, 3, 'strip', [['B', 2]]));
  assert.equal(selisih.status, 400);
  assert.match(selisih.isi.rincian.at(-1).pesan, /Total rincian 2 strip, pesanan 3 strip/);

  assert.deepEqual(await saldo(id), awal);
});

test('penelusuran: dari nomor transaksi ke rincian kotak, lot, rak, dan waktu simpan', async () => {
  const id = await muat('U2');
  const { isi } = await api('POST', '/api/penjualan', pesanan(id, 3, 'strip', [['B', 2], ['A', 1]]));
  const t = await api('GET', `/api/penjualan/${isi.nomor}`);
  assert.equal(t.status, 200);
  assert.deepEqual(t.isi.rincian.map((r) => [r.penanda, r.lot, r.rak, r.jumlah, r.satuan]), [
    ['B', 'LOT-B-2706', 'R1', 2, 'strip'],
    ['A', 'LOT-A-2711', 'R1', 1, 'strip'],
  ]);
  assert.ok(t.isi.disimpanPada);
  assert.equal((await api('GET', '/api/penjualan/TRX-99999')).status, 404);
});

test('produk yang sama dua kali di struk: usulan kedua memperhitungkan baris pertama', async () => {
  const id = await muat('U2'); // B 2 strip, A 5 strip
  const minta = (jumlah, sebelumnya) => api('POST', '/api/kasir/usulan', { produkId: id, jumlah, satuan: 'strip', sebelumnya }).then((r) => r.isi);
  const pertama = [{ satuan: 'strip', rincian: [{ penanda: 'B', jumlah: 2 }] }];

  const u = await minta(3, pertama);
  assert.deepEqual(ringkas(u.rincian), [['A', 3]]);
  assert.equal(u.sumber.find((k) => k.penanda === 'B').bisaDipilih, false);
  assert.equal((await minta(6, pertama)).kurang, 1);

  const r = await api('POST', '/api/kasir/pratinjau', { baris: [
    { produkId: id, jumlah: 2, ...pertama[0] },
    { produkId: id, jumlah: 3, satuan: 'strip', rincian: u.rincian },
  ] });
  assert.equal(r.isi.siap, true, 'usulan kedua bisa langsung disimpan');

  // Isian rusak dilewati, bukan menjatuhkan permintaan; stok tersimpan tidak berubah.
  assert.deepEqual(ringkas((await minta(2, [null, { satuan: 'strip', rincian: [null] }, { rincian: 'x' }])).rincian), [['B', 2]]);
  assert.equal((await saldo(id)).B.stripUtuh, 2);
});

test('pencarian kasir hanya menghitung stok yang layak jual', async () => {
  const id = await muat('U9'); // B sudah kedaluwarsa, A 1 strip utuh
  const p = (await api('GET', '/api/kasir/produk')).isi.find((x) => x.id === id);
  assert.deepEqual(p.stok, { strip: 1, butir: 10 });
});
