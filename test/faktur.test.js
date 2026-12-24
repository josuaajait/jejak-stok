// Koreksi faktur dengan persetujuan, faktur dari surat pesanan, pencarian riwayat, dan panduan pemulihan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { siapkanUji } from './bantu.js';
import { bukaGudang } from '../src/gudang.js';

let uji;
let admin;
let ttk;
let apoteker;
const m = {};
const hariIni = () => new Date().toLocaleDateString('sv-SE');

before(async () => {
  uji = await siapkanUji({ sandbox: false });
  admin = uji.api;
  for (const peran of ['ttk', 'apoteker']) await admin('POST', '/api/pengguna', { username: peran, nama: peran, peran, sandi: `sandi-${peran}-1` });
  ttk = await uji.masukSebagai('ttk', 'sandi-ttk-1');
  apoteker = await uji.masukSebagai('apoteker', 'sandi-apoteker-1');
  await admin('POST', '/api/lokasi', { kode: 'R1', nama: 'Rak', jenis: 'rak' });
  const produk = (nama) => admin('POST', '/api/produk', { nama, golongan: 'bebas', stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 5000, butir: 600 } }).then((r) => r.isi);
  m.para = await produk('Parasetamol');
  m.vit = await produk('Vitamin C');
  m.pbf = (await admin('POST', '/api/pemasok', { nama: 'PBF Satu' })).isi;
  m.pbf2 = (await admin('POST', '/api/pemasok', { nama: 'PBF Dua' })).isi;
});
after(() => uji.tutup());

const barang = (produk, jumlahKotak, x = {}) => ({ produkId: produk.id, jumlahKotak, lot: 'L1', kedaluwarsa: '2030-01-31', rak: 'R1', hargaBeli: 30000, ...x });
const faktur = (nomor, baris, x = {}) => admin('POST', '/api/faktur', { pemasokId: m.pbf.id, nomor, tanggal: hariIni(), baris, ...x });
const usulan = async (jumlah = 1) => (await admin('POST', '/api/kasir/usulan', { produkId: m.para.id, jumlah, satuan: 'strip' })).isi.rincian;
const jual = async () => (await admin('POST', '/api/penjualan', { kunciIdempoten: `k${Math.random()}`, produkId: m.para.id, jumlah: 1, satuan: 'strip',
  rincian: (await usulan()).map((r) => ({ ...r, dicocokkan: true })) })).isi;

test('koreksi: kotak baru berubah setelah disetujui orang lain, dan FEFO ikut menyesuaikan', async () => {
  const f = (await faktur('F-1', [barang(m.para, 2, { kedaluwarsa: '2031-01-31', lot: 'SALAH' }), barang(m.para, 1)])).isi;
  const [salah, benar] = f.baris.map((b) => b.penanda);
  assert.equal((await usulan())[0].penanda, benar[0]);
  const isi = { penanda: salah, lot: 'BENAR', kedaluwarsa: '2029-01-31', hargaBeli: 25000, alasan: 'salah ketik' };

  assert.equal((await ttk('POST', `/api/faktur/${f.id}/koreksi`, { ...isi, alasan: '' })).status, 400);
  assert.equal((await ttk('POST', `/api/faktur/${f.id}/koreksi`, { ...isi, penanda: [...salah, ...benar] })).status, 400, 'isi awal berbeda');
  assert.equal((await ttk('POST', `/api/faktur/${f.id}/koreksi`, { ...isi, penanda: ['K99999'] })).status, 400);
  assert.equal((await ttk('POST', `/api/faktur/${f.id}/koreksi`, { ...isi, lot: 'SALAH', kedaluwarsa: '2031-01-31', hargaBeli: 30000 })).status, 400, 'tidak ada perubahan');

  const c = await ttk('POST', `/api/faktur/${f.id}/koreksi`, isi);
  assert.equal(c.status, 201);
  assert.equal((await usulan())[0].penanda, benar[0], 'belum disetujui = belum berlaku');
  assert.equal((await ttk('POST', `/api/faktur/${f.id}/koreksi`, isi)).status, 409, 'masih menunggu');
  assert.equal((await ttk('POST', `/api/koreksi/${c.isi.id}/setujui`, {})).status, 403);

  const lama = await jual(); // dari kotak yang benar; struk ini tidak boleh berubah
  assert.equal((await apoteker('POST', `/api/koreksi/${c.isi.id}/setujui`, {})).isi.status, 'disetujui');
  assert.equal((await usulan())[0].penanda, salah[0]);
  const sesudah = (await admin('GET', `/api/faktur/${f.id}`)).isi;
  assert.equal(sesudah.total, 2 * 25000 + 30000);
  assert.deepEqual(sesudah.kotak.map((k) => k.lot), ['BENAR', 'BENAR', 'L1']);
  assert.equal((await admin('GET', `/api/penjualan/${lama.nomor}`)).isi.rincian[0].lot, 'L1');
  assert.equal((await apoteker('POST', `/api/koreksi/${c.isi.id}/tolak`, {})).status, 409, 'sudah diputus');
  const audit = (await admin('GET', '/api/audit')).isi.find((a) => a.aksi === 'setujui koreksi faktur');
  assert.equal(audit.rincian.sebelum.kedaluwarsa, '2031-01-31');
  assert.equal(audit.rincian.sesudah.kedaluwarsa, '2029-01-31');
});

test('koreksi: admin pun tidak bisa menyetujui ajuannya sendiri, tetapi bisa menolaknya', async () => {
  const f = (await faktur('F-2', [barang(m.vit, 1)])).isi;
  const c = (await admin('POST', `/api/faktur/${f.id}/koreksi`, { penanda: f.baris[0].penanda, lot: 'L1', kedaluwarsa: '2035-01-31', hargaBeli: 30000, alasan: 'coba' })).isi;
  assert.equal((await admin('POST', `/api/koreksi/${c.id}/setujui`, {})).status, 403);
  assert.equal((await admin('POST', `/api/koreksi/${c.id}/tolak`, {})).isi.status, 'ditolak');
  assert.equal((await admin('GET', `/api/faktur/${f.id}`)).isi.kotak[0].kedaluwarsa, '2030-01-31');
});

test('SP ke faktur: kiriman sebagian membiarkan SP terbuka, lengkap menutupnya', async () => {
  const sp = (await admin('POST', '/api/sp', { pemasokId: m.pbf.id, tanggal: hariIni(), baris: [{ produkId: m.vit.id, jumlah: 3 }] })).isi;
  assert.equal((await faktur('S-0', [barang(m.vit, 1)], { spId: sp.id })).status, 409, 'SP masih draf');
  await admin('PUT', `/api/sp/${sp.id}/status`, { status: 'dikirim' });
  assert.equal((await faktur('S-0', [barang(m.vit, 1)], { spId: sp.id, pemasokId: m.pbf2.id })).status, 400, 'pemasok berbeda');

  assert.deepEqual((await faktur('S-1', [barang(m.vit, 2)], { spId: sp.id })).isi.sp, { nomor: sp.nomor, status: 'dikirim' });
  assert.equal((await admin('GET', `/api/sp/${sp.id}`)).isi.baris[0].diterima, 2);
  assert.equal((await faktur('S-2', [barang(m.vit, 1)], { spId: sp.id })).isi.sp.status, 'diterima');
  assert.equal((await faktur('S-3', [barang(m.vit, 1)], { spId: sp.id })).status, 409, 'SP sudah selesai');
});

test('riwayat: cari nomor, obat, lot, kotak, dan tanggal setempat', async () => {
  const t = await jual();
  const cari = async (q) => (await admin('GET', `/api/penjualan?${new URLSearchParams(q)}`)).isi.map((x) => x.nomor);
  for (const teks of [t.nomor.toLowerCase(), 'PARASET', t.rincian[0].lot, t.rincian[0].penanda]) assert.ok((await cari({ cari: teks })).includes(t.nomor), teks);
  assert.deepEqual(await cari({ cari: 'vitamin' }), []);
  assert.deepEqual(await cari({ cari: '%' }), []);
  assert.ok((await cari({ dari: hariIni(), sampai: hariIni() })).includes(t.nomor));
  assert.deepEqual(await cari({ sampai: '2020-01-01' }), []);
  assert.equal((await admin('GET', '/api/penjualan?dari=2026-02-01&sampai=2026-01-01')).status, 400);
  assert.equal((await admin('GET', '/api/penjualan?dari=kemarin')).status, 400);
});

test('panduan pemulihan di README: berkas cadangan yang disalin menjadi utama.db bisa dibuka', async () => {
  const { nama } = (await admin('POST', '/api/cadangan', {})).isi;
  const dir = mkdtempSync(join(tmpdir(), 'jejakstok-pulih-'));
  copyFileSync(uji.app.gudang.jalurCadangan(nama), join(dir, 'utama.db'));
  const g = bukaGudang(dir);
  try {
    assert.equal(g.utama.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.ok(g.utama.prepare('SELECT COUNT(*) n FROM penjualan').get().n > 0);
  } finally { g.tutup(); rmSync(dir, { recursive: true, force: true }); }
});
