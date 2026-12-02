import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { siapkanUji, SANDI_ADMIN } from './bantu.js';
import { pulihkanLewatKonsol } from '../src/akun.js';

let uji;
let admin;
const m = {};
const hariIni = () => new Date().toLocaleDateString('sv-SE');

before(async () => {
  uji = await siapkanUji({ sandbox: false });
  admin = uji.api;
  m.kasir = (await admin('POST', '/api/pengguna', { username: 'kasir4', nama: 'Kasir Empat', peran: 'kasir', sandi: 'kasir-sandi-4' })).isi;
  m.ttk = (await admin('POST', '/api/pengguna', { username: 'ttk4', nama: 'TTK Empat', peran: 'ttk', sandi: 'ttk-sandi-44' })).isi;
});
after(() => uji.tutup());

test('ganti sandi sendiri: sandi lama wajib benar, sesi lain diakhiri', async () => {
  const hp = await uji.masukSebagai('kasir4', 'kasir-sandi-4');
  const pc = await uji.masukSebagai('kasir4', 'kasir-sandi-4');
  assert.equal((await pc('PUT', '/api/akun/sandi', { sandiLama: 'salah-sekali', sandiBaru: 'kasir-baru-44' })).status, 400);
  assert.equal((await pc('PUT', '/api/akun/sandi', { sandiLama: 'kasir-sandi-4', sandiBaru: 'pendek' })).status, 400);
  assert.equal((await pc('PUT', '/api/akun/sandi', { sandiLama: 'kasir-sandi-4', sandiBaru: 'kasir-baru-44' })).status, 200);
  assert.equal((await pc('GET', '/api/produk')).status, 200, 'sesi yang mengganti tetap berlaku');
  assert.equal((await hp('GET', '/api/produk')).status, 401, 'sesi di perangkat lain berakhir');
  await uji.masukSebagai('kasir4', 'kasir-baru-44');
});

test('reset sandi oleh admin: sandi sementara sekali tampil, wajib diganti sebelum tindakan lain', async () => {
  const lama = await uji.masukSebagai('ttk4', 'ttk-sandi-44');
  const r = await admin('PUT', `/api/pengguna/${m.ttk.id}/sandi`, {});
  assert.equal(r.status, 200);
  assert.ok(r.isi.sandiSementara?.length >= 8);
  assert.equal(r.isi.wajibGantiSandi, true);
  assert.equal((await lama('GET', '/api/produk')).status, 401);
  assert.ok(!JSON.stringify((await admin('GET', '/api/audit')).isi).includes(r.isi.sandiSementara), 'sandi tidak masuk jejak audit');

  const ttk = await uji.masukSebagai('ttk4', r.isi.sandiSementara);
  assert.equal((await ttk('GET', '/api/sesi')).isi.pengguna.wajibGantiSandi, true);
  const tolak = await ttk('GET', '/api/produk');
  assert.equal(tolak.status, 403);
  assert.match(tolak.isi.galat, /Ganti kata sandi sementara/);
  assert.equal((await ttk('PUT', '/api/akun/sandi', { sandiLama: r.isi.sandiSementara, sandiBaru: 'ttk-baru-sandi' })).status, 200);
  assert.equal((await ttk('GET', '/api/produk')).status, 200);
  assert.equal((await (await uji.masukSebagai('kasir4', 'kasir-baru-44'))('PUT', `/api/pengguna/${m.ttk.id}/sandi`, {})).status, 403, 'hanya admin');
});

test('pemulihan lewat konsol untuk admin yang lupa sandi', async () => {
  const sementara = pulihkanLewatKonsol(uji.utama, 'admin');
  const a = await uji.masukSebagai('admin', sementara);
  assert.equal((await a('GET', '/api/sesi')).isi.pengguna.wajibGantiSandi, true);
  assert.equal((await a('PUT', '/api/akun/sandi', { sandiLama: sementara, sandiBaru: SANDI_ADMIN + '-baru' })).status, 200);
  admin = await uji.masukSebagai('admin', SANDI_ADMIN + '-baru');
  assert.ok((await admin('GET', '/api/audit')).isi.some((x) => x.aksi === 'pemulihan sandi lewat konsol server'));
});

test('percobaan masuk dibatasi: 5 kali salah mengunci akun sementara, walau sandi lalu benar', async () => {
  const k = uji.klien();
  const hasil = [];
  for (let i = 0; i < 5; i += 1) hasil.push((await k('POST', '/api/masuk', { username: 'kasir4', sandi: `salah-${i}` })).status);
  assert.deepEqual(hasil, [401, 401, 401, 401, 429]);
  const benar = await k('POST', '/api/masuk', { username: 'kasir4', sandi: 'kasir-baru-44' });
  assert.equal(benar.status, 429);
  assert.match(benar.isi.galat, /Coba lagi dalam \d+ menit/);
  assert.ok((await admin('GET', '/api/audit')).isi.some((x) => x.aksi === 'masuk diblokir sementara'));
  // Reset oleh admin membuka kunci.
  const r = await admin('PUT', `/api/pengguna/${m.kasir.id}/sandi`, {});
  assert.equal((await k('POST', '/api/masuk', { username: 'kasir4', sandi: r.isi.sandiSementara })).status, 200);
});

test('profil apotek: diatur admin, dibaca semua peran', async () => {
  assert.equal((await admin('PUT', '/api/profil', { nama: '' })).status, 400);
  const p = await admin('PUT', '/api/profil', { nama: 'Apotek Sehat', alamat: 'Jl. Merdeka 1', nomorSia: 'SIA/123', apoteker: 'apt. Rina', nomorSipa: 'SIPA/9', lebarStruk: 80 });
  assert.equal(p.status, 200);
  const ttk = await uji.masukSebagai('ttk4', 'ttk-baru-sandi');
  assert.equal((await ttk('GET', '/api/profil')).isi.lebarStruk, 80);
  assert.equal((await ttk('PUT', '/api/profil', { nama: 'X' })).status, 403);
  assert.equal((await ttk('GET', '/struk-cetak.html')).status, 200);
});

test('cadangan juga disalin ke folder kedua; jalur relatif ditolak', async () => {
  const luar = mkdtempSync(join(tmpdir(), 'jejakstok-luar-'));
  assert.equal((await admin('PUT', '/api/cadangan/folder', { folder: 'relatif/saja' })).status, 400);
  assert.equal((await admin('PUT', '/api/cadangan/folder', { folder: join(luar, 'tidak-ada') })).status, 400);
  assert.equal((await admin('PUT', '/api/cadangan/folder', { folder: luar })).isi.folder, luar);
  const { nama } = (await admin('POST', '/api/cadangan', {})).isi;
  assert.ok(readdirSync(luar).includes(nama));
  const s = (await admin('GET', '/api/cadangan/folder')).isi;
  assert.equal(s.terakhir.ok, true);
  assert.equal(s.terakhir.berkas, nama);
  rmSync(luar, { recursive: true, force: true });
});

test('surat pesanan: satu jenis per SP, narkotika satu produk, dari defekta, alur status', async () => {
  const produk = (isi) => admin('POST', '/api/produk', { stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 1000, butir: 100 }, stokMinimum: 5, ...isi }).then((r) => r.isi);
  m.para = await produk({ nama: 'Paracetamol 500 mg', golongan: 'bebas' });
  m.amox = await produk({ nama: 'Amoxicillin 500 mg', golongan: 'keras' });
  m.alpra = await produk({ nama: 'Alprazolam 0,5 mg', golongan: 'psikotropika' });
  m.kode1 = await produk({ nama: 'Kodein 10 mg', golongan: 'narkotika' });
  m.kode2 = await produk({ nama: 'Kodein 20 mg', golongan: 'narkotika' });
  const pbf = (await admin('POST', '/api/pemasok', { nama: 'PBF Uji 4', alamat: 'Jl. Gudang 2' })).isi;

  const campur = await admin('POST', '/api/sp', { pemasokId: pbf.id, tanggal: hariIni(), baris: [{ produkId: m.para.id, jumlah: 2 }, { produkId: m.alpra.id, jumlah: 1 }] });
  assert.equal(campur.status, 400);
  assert.match(campur.isi.galat, /satu jenis/);
  const narko = await admin('POST', '/api/sp', { pemasokId: pbf.id, tanggal: hariIni(), baris: [{ produkId: m.kode1.id, jumlah: 1 }, { produkId: m.kode2.id, jumlah: 1 }] });
  assert.match(narko.isi.galat, /narkotika hanya boleh berisi satu produk/);

  const dari = await admin('POST', '/api/sp/dari-defekta', { pemasokId: pbf.id, tanggal: hariIni() });
  assert.equal(dari.status, 201);
  const ringkas = dari.isi.map((s) => [s.jenis, s.baris.map((b) => `${b.nama}:${b.jumlah}`).join(',')]).sort();
  assert.deepEqual(ringkas, [
    ['narkotika', 'Kodein 10 mg:1'], ['narkotika', 'Kodein 20 mg:1'],
    ['psikotropika', 'Alprazolam 0,5 mg:1'],
    ['reguler', 'Amoxicillin 500 mg:1,Paracetamol 500 mg:1'],
  ]);
  const sp = dari.isi.find((s) => s.jenis === 'psikotropika');
  assert.match(sp.nomor, /^SP-\d{5}$/);
  assert.equal(sp.status, 'draf');

  const ttk = await uji.masukSebagai('ttk4', 'ttk-baru-sandi');
  assert.equal((await ttk('PUT', `/api/sp/${sp.id}/status`, { status: 'dikirim' })).status, 403, 'dikirim = ditandatangani apoteker');
  assert.equal((await admin('PUT', `/api/sp/${sp.id}/status`, { status: 'diterima' })).status, 409, 'draf tidak bisa langsung diterima');
  assert.equal((await admin('PUT', `/api/sp/${sp.id}/status`, { status: 'dikirim' })).isi.status, 'dikirim');
  assert.equal((await ttk('PUT', `/api/sp/${sp.id}/status`, { status: 'diterima' })).isi.status, 'diterima');
  assert.equal((await admin('PUT', `/api/sp/${sp.id}/status`, { status: 'batal' })).status, 409);
});
