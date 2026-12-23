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
  for (const [kode, nama, jenis] of [['R1', 'Rak bebas', 'rak'], ['GDG', 'Gudang', 'gudang'], ['LK1', 'Lemari psikotropika', 'lemari_khusus']]) {
    await admin('POST', '/api/lokasi', { kode, nama, jenis });
  }
  m.para = (await admin('POST', '/api/produk', { nama: 'Paracetamol 500 mg', stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 5000, butir: 600 } })).isi;
  m.alpra = (await admin('POST', '/api/produk', { nama: 'Alprazolam 0,5 mg', golongan: 'psikotropika', stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 20000, butir: 2500 } })).isi;
  m.pbf = (await admin('POST', '/api/pemasok', { nama: 'PBF Uji' })).isi;
  const f = (await admin('POST', '/api/faktur', { pemasokId: m.pbf.id, nomor: 'F-1', tanggal: hariIni(), baris: [
    { produkId: m.para.id, jumlahKotak: 2, lot: 'R-LOT', kedaluwarsa: '2028-12-31', rak: 'R1', hargaBeli: 40000 },
    { produkId: m.para.id, jumlahKotak: 1, lot: 'G-LOT', kedaluwarsa: '2027-06-30', rak: 'GDG', hargaBeli: 40000 },
    { produkId: m.alpra.id, jumlahKotak: 1, lot: 'X-LOT', kedaluwarsa: '2028-03-31', rak: 'LK1', hargaBeli: 150000 },
  ] })).isi;
  [m.r1a, m.r1b] = f.baris[0].penanda;
  [m.gdg] = f.baris[1].penanda;
  [m.alprak] = f.baris[2].penanda;
  await admin('POST', '/api/pengguna', { username: 'ttk1', nama: 'TTK Satu', peran: 'ttk', sandi: 'ttk-sandi-123' });
  ttk = await uji.masukSebagai('ttk1', 'ttk-sandi-123');
});
after(() => uji.tutup());

const usulan = (produkId, jumlah = 1, satuan = 'strip') => admin('POST', '/api/kasir/usulan', { produkId, jumlah, satuan }).then((r) => r.isi);
const kartu = (produkId) => admin('GET', `/api/kartu-stok?produkId=${produkId}`).then((r) => r.isi);

test('FEFO tidak mengusulkan kotak di gudang walau kedaluwarsanya lebih dekat', async () => {
  const u = await usulan(m.para.id);
  assert.deepEqual(u.rincian.map((r) => r.penanda), [m.r1a]);
  assert.match(u.dilewati.find((d) => d.penanda === m.gdg).alasan, /Di gudang/);
  const rak = (await admin('GET', `/api/rak?produkId=${m.para.id}`)).isi;
  assert.equal(rak.kotak.find((k) => k.penanda === m.gdg).status, 'gudang');
});

test('pindah lokasi: isi tidak berubah, tercatat di kartu stok; psikotropika hanya ke lemari khusus', async () => {
  const p = await ttk('POST', '/api/pindah', { penanda: [m.gdg], ke: 'R1', alasan: 'Stok rak menipis' });
  assert.equal(p.status, 200);
  assert.deepEqual(p.isi, [{ penanda: m.gdg, produk: 'Paracetamol 500 mg', dari: 'GDG', ke: 'R1' }]);
  assert.deepEqual((await usulan(m.para.id)).rincian.map((r) => r.penanda), [m.gdg], 'kini ED terdekat dipakai lebih dulu');
  const k = await kartu(m.para.id);
  const pindah = k.baris.find((b) => b.jenis === 'pindah');
  assert.equal(pindah.masuk + pindah.keluar, 0);
  assert.equal(k.saldoAkhir, 300);

  const salah = await admin('POST', '/api/pindah', { penanda: [m.alprak], ke: 'R1' });
  assert.equal(salah.status, 400);
  assert.match(salah.isi.galat, /wajib disimpan di lemari khusus/);
  const terima = await admin('POST', '/api/penerimaan', { produkId: m.alpra.id, penanda: 'ALP-X', lot: 'L', kedaluwarsa: '2028-01-01', rak: 'R1', hargaBeli: 1 });
  assert.equal(terima.status, 400);
});

test('stok opname: lokasi terkunci, hitungan buta, persetujuan apoteker dengan alasan, penyesuaian di kartu stok', async () => {
  const mulai = await ttk('POST', '/api/opname', { lokasi: 'R1' });
  assert.equal(mulai.status, 201);
  m.opname = mulai.isi;
  assert.equal(m.opname.baris.length, 3);
  assert.equal((await ttk('POST', '/api/opname', { lokasi: 'R1' })).status, 409);

  // Terkunci: tidak bisa dijual, menerima, atau dipindah.
  const u = await usulan(m.para.id);
  assert.equal(u.cukup, false);
  assert.match(u.dilewati[0].alasan, /sedang stok opname/);
  assert.equal((await admin('POST', '/api/penerimaan', { produkId: m.para.id, penanda: 'P-Z', lot: 'Z', kedaluwarsa: '2028-01-01', rak: 'R1', hargaBeli: 1 })).status, 400);
  assert.equal((await admin('POST', '/api/pindah', { penanda: [m.r1a], ke: 'GDG' })).status, 409);

  // Hitungan buta: TTK tidak melihat angka sistem.
  const lembar = (await ttk('GET', `/api/opname/${m.opname.id}`)).isi;
  assert.equal(lembar.baris[0].sistem, undefined);

  const fisik = { [m.r1a]: 10, [m.r1b]: 8, [m.gdg]: 10 };
  const isi = (kotakId, penanda) => ({ kotakId, stripUtuh: fisik[penanda], strip: {} });
  const sebagian = await ttk('PUT', `/api/opname/${m.opname.id}`, { baris: [isi(lembar.baris[0].kotakId, lembar.baris[0].penanda)], ajukan: true });
  assert.equal(sebagian.status, 400);
  assert.match(sebagian.isi.galat, /belum dihitung/);
  const ajukan = await ttk('PUT', `/api/opname/${m.opname.id}`, { baris: lembar.baris.map((b) => isi(b.kotakId, b.penanda)), ajukan: true });
  assert.equal(ajukan.isi.status, 'menunggu');

  assert.equal((await ttk('POST', `/api/opname/${m.opname.id}/setujui`, {})).status, 403);
  const tinjau = (await admin('GET', `/api/opname/${m.opname.id}`)).isi;
  const kurang = tinjau.baris.find((b) => b.penanda === m.r1b);
  assert.equal(kurang.selisih, -20);
  assert.equal(kurang.nilai, -8000);
  const tanpaAlasan = await admin('POST', `/api/opname/${m.opname.id}/setujui`, {});
  assert.equal(tanpaAlasan.status, 400);
  assert.equal(tanpaAlasan.isi.rincian[0].kolom, `alasan.${kurang.kotakId}`);

  const setuju = await admin('POST', `/api/opname/${m.opname.id}/setujui`, { alasan: { [kurang.kotakId]: '2 strip rusak terkena air' } });
  assert.equal(setuju.isi.status, 'disetujui');
  const rak = (await admin('GET', `/api/rak?produkId=${m.para.id}`)).isi;
  assert.equal(rak.kotak.find((k) => k.penanda === m.r1b).stripUtuh, 8);
  assert.equal((await usulan(m.para.id)).cukup, true, 'kunci lepas setelah disetujui');
  const k = await kartu(m.para.id);
  const sesuai = k.baris.find((b) => b.jenis === 'penyesuaian');
  assert.equal(sesuai.keluar, 20);
  assert.match(sesuai.referensi, /OPN-00001 · 2 strip rusak/);
  assert.equal(k.saldoAkhir, 280);
  assert.equal(k.baris.at(-1).saldo, 280);
});

test('opname yang dibatalkan melepas kunci tanpa mengubah stok', async () => {
  const o = (await ttk('POST', '/api/opname', { lokasi: 'R1' })).isi;
  assert.equal((await usulan(m.para.id)).cukup, false);
  assert.equal((await admin('POST', `/api/opname/${o.id}/batal`, {})).isi.status, 'dibatalkan');
  assert.equal((await usulan(m.para.id)).cukup, true);
  assert.equal((await kartu(m.para.id)).saldoAkhir, 280);
});

test('retur ke pemasok: kotak dikosongkan, dokumen bernomor, tercatat keluar', async () => {
  assert.equal((await ttk('POST', '/api/dokumen-keluar', { jenis: 'retur_pemasok', penanda: [m.r1a], tanggal: hariIni(), alasan: 'Kemasan cacat', pemasokId: m.pbf.id })).status, 403);
  const d = await admin('POST', '/api/dokumen-keluar', { jenis: 'retur_pemasok', penanda: [m.r1a], tanggal: hariIni(), alasan: 'Kemasan cacat dari pabrik', pemasokId: m.pbf.id });
  assert.equal(d.status, 201);
  assert.match(d.isi.nomor, /^RTP-\d{5}$/);
  assert.deepEqual(d.isi.item.map((i) => [i.penanda, i.butir, i.nilai]), [[m.r1a, 100, 40000]]);
  assert.equal(d.isi.pemasok, 'PBF Uji');
  const k = await kartu(m.para.id);
  assert.equal(k.baris.find((b) => b.jenis === 'retur_pemasok').keluar, 100);
  assert.equal(k.saldoAkhir, 180);
});

test('pemusnahan butuh 2 saksi dan cara; laporan mutasi psikotropika seimbang dengan rincian resep', async () => {
  const jual = await admin('POST', '/api/penjualan', {
    kunciIdempoten: 'alp-1', baris: [{ produkId: m.alpra.id, jumlah: 1, satuan: 'strip', rincian: [{ penanda: m.alprak, jumlah: 1, dicocokkan: true }] }],
    resep: { nomor: 'R/77', dokter: 'dr. Sp.KJ', tanggal: hariIni(), pasien: 'Ny. B', alamat: 'Jl. C 3' },
  });
  assert.equal(jual.status, 201);

  const kurang = await admin('POST', '/api/dokumen-keluar', { jenis: 'pemusnahan', penanda: [m.alprak], tanggal: hariIni(), alasan: 'Kedaluwarsa', saksi: ['Apt. A'] });
  assert.equal(kurang.status, 400);
  assert.deepEqual(kurang.isi.rincian.map((g) => g.kolom).sort(), ['metode', 'saksi']);
  const bap = await admin('POST', '/api/dokumen-keluar', { jenis: 'pemusnahan', penanda: [m.alprak], tanggal: hariIni(), alasan: 'Rusak',
    saksi: ['Apt. A', 'Petugas Dinkes B'], metode: 'Dihancurkan dan dilarutkan' });
  assert.match(bap.isi.nomor, /^BAP-\d{5}$/);
  assert.equal(bap.isi.item[0].butir, 90);

  const l = (await admin('GET', `/api/laporan/mutasi?bulan=${hariIni().slice(0, 7)}`)).isi;
  assert.deepEqual(l.produk.map((p) => p.nama), ['Alprazolam 0,5 mg'], 'hanya golongan yang diawasi');
  const a = l.produk[0];
  assert.deepEqual([a.saldoAwal, a.masuk, a.keluarResep, a.pemusnahan, a.saldoAkhir], [0, 100, 10, 90, 0]);
  assert.equal(a.seimbang, true);
  assert.equal(l.seimbang, true);
  assert.equal(a.pengeluaran[0].resep.pasien, 'Ny. B');
  assert.equal(a.pengeluaran[0].butir, 10);
  assert.match(a.pemasukan[0].referensi, /Faktur F-1/);
  assert.equal((await ttk('GET', '/api/laporan/mutasi')).status, 403);
});

// Diletakkan terakhir: memakai opname, mutasi, dan dokumen dari uji di atas, lalu pindah ke sandbox.
test('skenario bisa dimuat di sandbox yang disalin dari data asli berisi opname, mutasi, dan dokumen', async () => {
  const jumlah = (db) => ['opname', 'opname_baris', 'mutasi_stok', 'dokumen_keluar'].map((t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n);
  const asli = jumlah(uji.utama);
  assert.ok(asli.every((n) => n > 0), `data asli harus berisi catatan: ${asli}`);
  await admin('PUT', '/api/mode', { mode: 'sandbox' });
  for (const nama of ['U1', 'SINTETIS']) {
    assert.equal((await admin('POST', '/api/sandbox/reset', {})).status, 200);
    const r = await admin('POST', `/api/skenario/${nama}`, {});
    assert.equal(r.status, 200, JSON.stringify(r.isi));
    assert.deepEqual(jumlah(uji.db()), [0, 0, 0, 0], 'catatan stok lama ikut dikosongkan');
  }
  assert.deepEqual(jumlah(uji.utama), asli, 'data asli tidak tersentuh');
});
