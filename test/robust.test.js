// Lima masalah dari audit: alamat rusak, mode beda tab, harga berubah, butir lepas di opname, golongan diawasi.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { siapkanUji } from './bantu.js';

let uji;
let admin;
const m = {};
const hariIni = () => new Date().toLocaleDateString('sv-SE');
const kotak = async (produkId, penanda) => (await admin('GET', `/api/rak?produkId=${produkId}`)).isi.kotak.find((k) => k.penanda === penanda);
const jual = (kunci, extra = {}, opsi) => admin('POST', '/api/penjualan', {
  kunciIdempoten: kunci, produkId: m.para.id, jumlah: 1, satuan: 'strip',
  rincian: [{ penanda: 'P-1', jumlah: 1, dicocokkan: true }], ...extra,
}, opsi);

before(async () => {
  uji = await siapkanUji({ sandbox: false });
  admin = uji.api;
  await admin('POST', '/api/lokasi', { kode: 'R1', nama: 'Rak', jenis: 'rak' });
  await admin('POST', '/api/lokasi', { kode: 'LK1', nama: 'Lemari khusus', jenis: 'lemari_khusus' });
  const produk = async (nama, golongan) => (await admin('POST', '/api/produk', { nama, golongan, stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 5000, butir: 600 } })).isi;
  m.para = await produk('Paracetamol', 'bebas');
  m.kodein = await produk('Kodein', 'narkotika');
  const terima = (produkId, penanda, rak) => admin('POST', '/api/penerimaan', { produkId, penanda, lot: 'L', kedaluwarsa: '2099-12-31', rak, hargaBeli: 40000 });
  assert.equal((await terima(m.para.id, 'P-1', 'R1')).status, 201);
  assert.equal((await terima(m.kodein.id, 'K-1', 'LK1')).status, 201);
});
after(() => uji.tutup());

test('alamat permintaan rusak dibalas 400 dan server tetap hidup', async () => {
  const balasan = await new Promise((ok, gagal) => {
    let isi = '';
    const s = connect(Number(new URL(uji.base).port), 'localhost', () => s.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
    s.on('data', (d) => { isi += d; }).on('end', () => ok(isi)).on('error', gagal);
  });
  assert.match(balasan, /^HTTP\/1\.1 400/);
  assert.equal((await admin('GET', '/api/sesi')).status, 200);
});

test('tab yang menampilkan mode lama ditolak, ke dua arah, tanpa transaksi tersimpan', async () => {
  for (const [sesi, layar] of [['sandbox', 'utama'], ['utama', 'sandbox']]) {
    // Pindah mode tetap bisa dari tab yang modenya sudah lama.
    assert.equal((await admin('PUT', '/api/mode', { mode: sesi }, { header: { 'x-mode': layar } })).status, 200);
    const r = await jual(`mode-${sesi}`, {}, { header: { 'x-mode': layar } });
    assert.equal(r.status, 412);
    assert.deepEqual((await admin('GET', '/api/penjualan', undefined, { header: { 'x-mode': sesi } })).isi, []);
  }
});

test('harga berubah selagi struk terbuka: ditolak, lalu bisa disimpan dengan total baru', async () => {
  await admin('PUT', `/api/produk/${m.para.id}`, { hargaJual: { strip: 9000 } });
  const bayar = { pembayaran: { metode: 'nontunai' } };
  const lama = await jual('harga', { total: 5000, ...bayar });
  assert.equal(lama.status, 409);
  assert.match(lama.isi.galat, /Rp9\.000/);
  assert.equal((await kotak(m.para.id, 'P-1')).stripUtuh, 10);
  assert.equal((await jual('harga', { total: 9000, ...bayar })).status, 201);
  assert.equal((await kotak(m.para.id, 'P-1')).stripUtuh, 9);
});

async function opname(baris) {
  const o = (await admin('POST', '/api/opname', { lokasi: 'R1' })).isi;
  const kotakId = o.baris[0].kotakId;
  const isi = (b) => admin('PUT', `/api/opname/${o.id}`, { baris: [{ kotakId, ...b }], ajukan: true });
  return { o, kotakId, isi, r: await isi(baris) };
}

test('opname: butir lepas yang belum dikenal sistem ikut dihitung dan menjadi strip terbuka', async () => {
  const { o, kotakId, isi, r } = await opname({ stripUtuh: 7, strip: {}, butirLain: 31 });
  assert.equal(r.status, 400, '70 + 31 melebihi isi kotak 100');
  assert.equal(r.isi.rincian[0].kolom, `kotak.${kotakId}.butirLain`);
  for (const salah of [-1, 1.5, '7']) assert.equal((await isi({ stripUtuh: 7, strip: {}, butirLain: salah })).status, 400);
  assert.equal((await isi({ stripUtuh: 7, strip: {}, butirLain: 17 })).status, 200);
  const tinjau = (await admin('GET', `/api/opname/${o.id}`)).isi.baris[0];
  assert.deepEqual([tinjau.butirFisik, tinjau.selisih], [87, -3]);
  assert.equal((await admin('POST', `/api/opname/${o.id}/setujui`, { alasan: { [kotakId]: 'Strip dibuka tanpa dicatat' } })).status, 200);
  const k = await kotak(m.para.id, 'P-1');
  assert.equal(k.stripUtuh, 7);
  assert.deepEqual(k.stripTerbuka.map((s) => [s.penanda, s.sisaButir]), [['P-1-s1', 10], ['P-1-s2', 7]]);
  assert.equal((await admin('GET', `/api/kartu-stok?produkId=${m.para.id}`)).isi.saldoAkhir, 87);
});

test('opname: susunan berbeda dengan total sama tetap disesuaikan', async () => {
  const { o, r } = await opname({ stripUtuh: 8, strip: { 'P-1-s1': 0, 'P-1-s2': 7 } });
  assert.equal(r.status, 200);
  assert.equal((await admin('POST', `/api/opname/${o.id}/setujui`, {})).status, 200, 'tanpa selisih tidak perlu alasan');
  const k = await kotak(m.para.id, 'P-1');
  assert.deepEqual([k.stripUtuh, k.stripTerbuka.map((s) => [s.penanda, s.sisaButir])], [8, [['P-1-s2', 7]]]);
});

test('golongan narkotika/psikotropika terkunci setelah ada stok; perubahan lain tetap bisa', async () => {
  const ubah = (id, isi) => admin('PUT', `/api/produk/${id}`, isi);
  assert.equal((await ubah(m.kodein.id, { golongan: 'bebas' })).status, 409);
  assert.equal((await ubah(m.para.id, { golongan: 'narkotika' })).status, 409);
  assert.equal((await ubah(m.para.id, { golongan: 'bebas_terbatas' })).status, 200);
  assert.equal((await ubah(m.kodein.id, { golongan: 'narkotika', stokMinimum: 3 })).status, 200);
  const l = (await admin('GET', `/api/laporan/mutasi?bulan=${hariIni().slice(0, 7)}`)).isi;
  assert.deepEqual(l.produk.map((p) => p.nama), ['Kodein']);
});
