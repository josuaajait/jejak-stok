import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urutanFefo, tampilanRak, totalButir } from '../src/domain/stok.js';

const produk = { stripPerKotak: 10, butirPerStrip: 10 };
const tanggalSimulasi = '2026-12-01';
const kotak = (id, penanda, kedaluwarsa, stripUtuh, stripTerbuka = []) =>
  ({ id, penanda, lot: `LOT-${penanda}`, kedaluwarsa, rak: 'R1', stripUtuh, stripTerbuka });

test('saldo disimpan bulat: 2 strip utuh + 3 butir = 23 butir', () => {
  const k = kotak(1, 'X', '2027-01-01', 2, [{ penanda: 'X-s1', sisaButir: 3, dibukaPada: 't' }]);
  assert.equal(totalButir(k, produk), 23);
});

test('U1 · kiriman lebih dekat kedaluwarsa mengambil prioritas, A disisihkan utuh', () => {
  const A = kotak(1, 'A', '2027-11-30', 5);
  const B = kotak(2, 'B', '2027-06-30', 10);
  const rak = tampilanRak([A, B], produk, { tanggalSimulasi });
  assert.equal(rak.prioritas, 'B');
  assert.deepEqual(rak.disisihkan, ['A']);
  assert.equal(rak.kotak.find((k) => k.penanda === 'A').stripUtuh, 5);
  assert.equal(rak.kotak.find((k) => k.penanda === 'A').lot, 'LOT-A');
  assert.equal(rak.totalLayak.stripUtuh, 15);
});

test('U5 · strip terbuka tidak memenuhi pesanan strip, alasan ditampilkan', () => {
  const B = kotak(2, 'B', '2027-06-30', 0, [
    { penanda: 'B-s1', sisaButir: 6, dibukaPada: 't1' },
    { penanda: 'B-s2', sisaButir: 4, dibukaPada: 't2' },
  ]);
  const strip = urutanFefo([B], produk, { satuan: 'strip', tanggalSimulasi });
  assert.deepEqual(strip.memenuhi, []);
  assert.match(strip.dilewati[0].alasan, /Tidak ada strip utuh/);

  const A = kotak(1, 'A', '2027-11-30', 1);
  assert.deepEqual(urutanFefo([A, B], produk, { satuan: 'strip', tanggalSimulasi }).memenuhi.map((k) => k.penanda), ['A']);
  assert.deepEqual(urutanFefo([A, B], produk, { satuan: 'butir', tanggalSimulasi }).memenuhi.map((k) => k.penanda), ['B', 'A']);
});

test('hanya kedaluwarsa setelah tanggal simulasi yang layak', () => {
  const pas = kotak(1, 'P', tanggalSimulasi, 10);
  const lewat = kotak(2, 'L', '2026-11-30', 10);
  const baik = kotak(3, 'G', '2026-12-02', 10);
  const hasil = urutanFefo([pas, lewat, baik], produk, { satuan: 'strip', tanggalSimulasi });
  assert.deepEqual(hasil.memenuhi.map((k) => k.penanda), ['G']);
  assert.equal(hasil.dilewati.length, 2);
});

test('tanggal sama: kotak terbuka dulu, lalu urutan terima, lalu penanda', () => {
  const tgl = '2027-03-31';
  const utuhLama = kotak(1, 'C', tgl, 10);
  const terbukaBaru = kotak(2, 'D', tgl, 7);
  const utuhBaru = kotak(3, 'E', tgl, 10);
  const urut = urutanFefo([utuhBaru, utuhLama, terbukaBaru], produk, { satuan: 'strip', tanggalSimulasi });
  assert.deepEqual(urut.memenuhi.map((k) => k.penanda), ['D', 'C', 'E']);
});

test('kotak terbuka yang tidak memenuhi satuan tidak didahulukan', () => {
  const tgl = '2027-03-31';
  const hanyaButir = kotak(1, 'H', tgl, 0, [{ penanda: 'H-s1', sisaButir: 5, dibukaPada: 't' }]);
  const utuh = kotak(2, 'U', tgl, 10);
  assert.deepEqual(
    urutanFefo([utuh, hanyaButir], produk, { satuan: 'strip', tanggalSimulasi }).memenuhi.map((k) => k.penanda),
    ['U'],
  );
});

test('strip baru dinomori lanjut dari strip yang pernah dibuka; sisa strip terbuka dipakai lebih dulu', async () => {
  const { keluarkanDariKotak } = await import('../src/domain/stok.js');
  const B = { ...kotak(2, 'B', '2027-06-30', 2, [{ penanda: 'B-s1', sisaButir: 3, dibukaPada: 't1' }]), jumlahStripDibuka: 1 };
  const { kotak: sesudah, kemasan } = keluarkanDariKotak(B, produk, { satuan: 'butir', jumlah: 15, waktu: 't9' });
  assert.deepEqual(kemasan.dariStripTerbuka, [{ penanda: 'B-s1', butir: 3, sisa: 0 }]);
  assert.deepEqual(kemasan.stripDibuka.map((s) => [s.penanda, s.butir, s.sisa]), [['B-s2', 10, 0], ['B-s3', 2, 8]]);
  assert.equal(sesudah.stripUtuh, 0);
  assert.deepEqual(sesudah.stripTerbuka.map((s) => [s.penanda, s.sisaButir]), [['B-s3', 8]]);
  assert.equal(B.stripUtuh, 2, 'kotak asal tidak diubah');
});
