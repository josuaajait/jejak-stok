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

test('daftar skenario bisa dibaca', async () => {
  const { status, isi } = await api('GET', '/api/skenario');
  assert.equal(status, 200);
  assert.ok(isi.some((s) => s.nama === 'U1'));
});

test('U1 lewat API: terima B, prioritas pindah ke B, A tetap 5 strip lot asal, total 15', async () => {
  const { isi: sk } = await api('POST', '/api/skenario/U1');
  const awal = (await api('GET', `/api/rak?produkId=${sk.produkId}`)).isi;
  assert.equal(awal.prioritas, 'A');
  assert.equal(awal.totalLayak.stripUtuh, 5);

  const terima = await api('POST', '/api/penerimaan', {
    produkId: sk.produkId, penanda: 'B', lot: 'LOT-B-2706', kedaluwarsa: '2027-06-30', rak: 'R1',
  });
  assert.equal(terima.status, 201);
  assert.equal(terima.isi.stripUtuh, 10);

  const rak = (await api('GET', `/api/rak?produkId=${sk.produkId}`)).isi;
  assert.equal(rak.prioritas, 'B');
  assert.deepEqual(rak.disisihkan, ['A']);
  const A = rak.kotak.find((k) => k.penanda === 'A');
  assert.equal(A.stripUtuh, 5);
  assert.equal(A.lot, 'LOT-A-2711');
  assert.equal(A.rak, 'R1');
  assert.equal(rak.totalLayak.stripUtuh, 15);
  assert.equal(rak.totalLayak.butir, 150);
});

test('penanda kotak ganda ditolak, data tidak lengkap dijelaskan', async () => {
  const { isi: sk } = await api('POST', '/api/skenario/U1');
  const ganda = await api('POST', '/api/penerimaan', {
    produkId: sk.produkId, penanda: 'A', lot: 'LOT-X', kedaluwarsa: '2027-01-01', rak: 'R1',
  });
  assert.equal(ganda.status, 409);

  const kurang = await api('POST', '/api/penerimaan', { produkId: sk.produkId, kedaluwarsa: '2027-02-30' });
  assert.equal(kurang.status, 400);
  assert.equal(kurang.isi.rincian.length, 4);

  const rak = (await api('GET', `/api/rak?produkId=${sk.produkId}`)).isi;
  assert.equal(rak.kotak.length, 1);
});

test('mengubah tanggal simulasi membuat lot lewat batas tidak layak', async () => {
  const { isi: sk } = await api('POST', '/api/skenario/U2');
  await api('PUT', '/api/pengaturan', { tanggalSimulasi: '2027-06-30' });
  const rak = (await api('GET', `/api/rak?produkId=${sk.produkId}`)).isi;
  assert.equal(rak.prioritas, 'A');
  assert.equal(rak.kotak.find((k) => k.penanda === 'B').status, 'tidak layak');
  assert.equal(rak.totalLayak.stripUtuh, 5);
});
