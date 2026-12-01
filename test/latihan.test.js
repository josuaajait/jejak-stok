import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { bukaDb } from '../src/db.js';
import { buatApp } from '../src/server.js';

let server;
let base;

before(async () => {
  server = createServer(buatApp(bukaDb(':memory:')));
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

async function api(metode, path, data) {
  const res = await fetch(base + path, {
    method: metode,
    headers: { 'content-type': 'application/json' },
    body: data && JSON.stringify(data),
  });
  return { status: res.status, isi: await res.json() };
}

const ringkas = (rincian) => rincian.map((r) => [r.penanda, r.jumlah]);
const saldoAwal = (latihan) => Object.fromEntries(latihan.kondisiAwal.map((k) => [k.penanda, [k.stripUtuh, k.totalButir]]));
const sisa = (obj) => Object.fromEntries(Object.entries(obj).map(([p, [stripUtuh, butir]]) => [p, { stripUtuh, butir }]));

async function bukuKasir(produkId) {
  const rak = (await api('GET', `/api/rak?produkId=${produkId}`)).isi;
  const riwayat = (await api('GET', '/api/penjualan')).isi;
  return { rak: rak.kotak.map((k) => [k.penanda, k.stripUtuh, k.totalButir]), riwayat };
}

test('U8 · prediksi "3 dari B" dibahas, diulang, dan buku stok kasir tidak berubah', async () => {
  const produkId = (await api('POST', '/api/skenario/U2')).isi.produkId;
  const kasirSebelum = await bukuKasir(produkId);

  const { status, isi: l } = await api('POST', '/api/latihan', { soalId: 'U2' });
  assert.equal(status, 201);
  assert.deepEqual(saldoAwal(l), { A: [5, 50], B: [2, 20] });

  const salah = (await api('POST', `/api/latihan/${l.id}/jawab`, {
    prediksi: { rincian: [{ penanda: 'B', jumlah: 3 }], sisa: sisa({ A: [5, 50], B: [0, 0] }) },
  })).isi;
  assert.equal(salah.benar, false);
  assert.match(salah.perbedaanPertama, /B hanya punya 2 strip utuh/);
  assert.deepEqual(ringkas(salah.kunci.usulan), [['B', 2], ['A', 1]]);
  assert.ok(salah.kunci.pembahasan.some((p) => /Urutan FEFO untuk pesanan strip: B \(exp 2027-06-30, terbuka\) → A/.test(p.teks)));

  // Ulangi: kondisi awal pulih dari salinan soal.
  const ulang = (await api('GET', `/api/latihan/${l.id}`)).isi;
  assert.deepEqual(saldoAwal(ulang), { A: [5, 50], B: [2, 20] });
  assert.equal(ulang.percobaan.length, 1);

  const benar = (await api('POST', `/api/latihan/${l.id}/jawab`, {
    prediksi: { rincian: [{ penanda: 'B', jumlah: 2 }, { penanda: 'A', jumlah: 1 }], sisa: sisa({ A: [4, 40], B: [0, 0] }) },
  })).isi;
  assert.equal(benar.benar, true);
  assert.equal(benar.perbedaanPertama, null);
  assert.equal(benar.latihan.percobaan.length, 2);

  assert.deepEqual(await bukuKasir(produkId), kasirSebelum);
});

test('kasus identik: usulan dan saldo latihan sama dengan hasil kasir yang tersimpan', async () => {
  const produkId = (await api('POST', '/api/skenario/U3')).isi.produkId;
  const { isi: l } = await api('POST', '/api/latihan', { soalId: 'U3' });
  const jawab = (await api('POST', `/api/latihan/${l.id}/jawab`, {
    prediksi: { rincian: [{ penanda: 'B', jumlah: 3 }, { penanda: 'A', jumlah: 2 }], sisa: sisa({ A: [0, 8], B: [0, 0] }) },
  })).isi;
  assert.equal(jawab.benar, true);

  const kasir = (await api('POST', '/api/kasir/usulan', { produkId, jumlah: 5, satuan: 'butir' })).isi;
  assert.deepEqual(ringkas(kasir.rincian), ringkas(jawab.kunci.usulan));

  await api('POST', '/api/penjualan', {
    kunciIdempoten: 'identik-u3', produkId, jumlah: 5, satuan: 'butir',
    rincian: kasir.rincian.map((r) => ({ ...r, dicocokkan: true })),
  });
  const rak = (await api('GET', `/api/rak?produkId=${produkId}`)).isi;
  assert.deepEqual(
    rak.kotak.map((k) => [k.penanda, k.stripUtuh, k.stripTerbuka.map((s) => [s.penanda, s.sisaButir])]).sort(),
    jawab.kunci.saldoFefo.map((k) => [k.penanda, k.stripUtuh, k.stripTerbuka.map((s) => [s.penanda, s.sisaButir])]).sort(),
  );
});

test('U4 di latihan: usulan FEFO dan saldo menurut pengambilan aktual adalah dua jawaban berbeda', async () => {
  const { isi: l } = await api('POST', '/api/latihan', { soalId: 'U4' });
  assert.deepEqual(ringkas(l.aktual), [['B', 2], ['A', 3]]);

  // Saldo yang ditulis menurut FEFO (B 0, A 8) dinilai salah karena soal menanyakan saldo aktual.
  const jawab = (await api('POST', `/api/latihan/${l.id}/jawab`, {
    prediksi: { rincian: [{ penanda: 'B', jumlah: 3 }, { penanda: 'A', jumlah: 2 }], sisa: sisa({ A: [0, 8], B: [0, 0] }) },
  })).isi;
  assert.deepEqual(ringkas(jawab.kunci.usulan), [['B', 3], ['A', 2]]);
  assert.equal(jawab.kunci.dasarSaldo, 'aktual');
  const aktual = Object.fromEntries(jawab.kunci.saldoAktual.map((k) => [k.penanda, [k.stripUtuh, k.butir]]));
  assert.deepEqual(aktual, { A: [0, 7], B: [0, 1] });
  assert.equal(jawab.item.filter((i) => i.bagian === 'asal').every((i) => i.benar), true);
  assert.match(jawab.perbedaanPertama, /Sisa A \(menurut pengambilan aktual\)/);
});

test('U5 dan U9 di latihan: pesanan yang tidak bisa dipenuhi', async () => {
  const { isi: u5 } = await api('POST', '/api/latihan', { soalId: 'U5' });
  const j5 = (await api('POST', `/api/latihan/${u5.id}/jawab`, {
    prediksi: { tidakBisa: true, sisa: sisa({ A: [0, 0], B: [0, 10] }) },
  })).isi;
  assert.equal(j5.benar, true);

  const { isi: u9 } = await api('POST', '/api/latihan', { soalId: 'U9' });
  const j9 = (await api('POST', `/api/latihan/${u9.id}/jawab`, {
    prediksi: { rincian: [{ penanda: 'B', jumlah: 2 }], sisa: sisa({ A: [1, 10], B: [1, 10] }) },
  })).isi;
  assert.equal(j9.benar, false);
  assert.match(j9.perbedaanPertama, /tidak bisa dipenuhi: stok layak kurang 1 strip \(B: Kedaluwarsa 2026-11-30/);
});

test('soal dari rak kasir memakai salinan; penjualan kasir sesudahnya tidak mengubah soal', async () => {
  const produkId = (await api('POST', '/api/skenario/U2')).isi.produkId;
  const { isi: l } = await api('POST', '/api/latihan', { dariKasir: { produkId, jumlah: 3, satuan: 'strip' } });
  assert.equal(l.sumber, 'kasir');
  assert.deepEqual(saldoAwal(l), { A: [5, 50], B: [2, 20] });

  await api('POST', '/api/penjualan', {
    kunciIdempoten: 'sesudah-salinan', produkId, jumlah: 3, satuan: 'strip',
    rincian: [{ penanda: 'B', jumlah: 2, dicocokkan: true }, { penanda: 'A', jumlah: 1, dicocokkan: true }],
  });
  assert.deepEqual(saldoAwal((await api('GET', `/api/latihan/${l.id}`)).isi), { A: [5, 50], B: [2, 20] });
});

test('prediksi yang belum lengkap ditolak per kolom', async () => {
  const { isi: l } = await api('POST', '/api/latihan', { soalId: 'U2' });
  const r = await api('POST', `/api/latihan/${l.id}/jawab`, { prediksi: { rincian: [{ penanda: 'X', jumlah: 0 }], sisa: {} } });
  assert.equal(r.status, 400);
  const kolom = r.isi.rincian.map((g) => g.kolom);
  assert.ok(kolom.includes('rincian.0.penanda'));
  assert.ok(kolom.includes('sisa.B.butir'));
  assert.equal((await api('GET', `/api/latihan/${l.id}`)).isi.percobaan.length, 0);
  assert.equal((await api('GET', '/api/latihan/9999')).status, 404);
});
