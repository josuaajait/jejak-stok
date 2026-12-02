import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { siapkanUji, SANDI_ADMIN } from './bantu.js';

let uji;
let admin;

before(async () => {
  uji = await siapkanUji({ sandbox: false }); // admin berada di data asli
  admin = uji.api;
});
after(() => uji.tutup());

const hariIni = () => new Date().toLocaleDateString('sv-SE');

async function siapkanMaster() {
  await admin('POST', '/api/lokasi', { kode: 'R1', nama: 'Rak obat bebas', jenis: 'rak' });
  await admin('POST', '/api/lokasi', { kode: 'LK1', nama: 'Lemari narkotika', jenis: 'lemari_khusus' });
  const para = (await admin('POST', '/api/produk', {
    nama: 'Paracetamol 500 mg', namaGenerik: 'Parasetamol', golongan: 'bebas', stripPerKotak: 10, butirPerStrip: 10,
    hargaJual: { strip: 5000, butir: 600 },
  })).isi;
  const amox = (await admin('POST', '/api/produk', {
    nama: 'Amoxicillin 500 mg', golongan: 'keras', bentuk: 'kapsul', stripPerKotak: 10, butirPerStrip: 10,
    satuan: { kemasan: 'kotak', strip: 'strip', butir: 'kapsul' }, stokMinimum: 20, hargaJual: { strip: 15000, butir: 1600 },
  })).isi;
  const obh = (await admin('POST', '/api/produk', {
    nama: 'OBH sirup 100 ml', golongan: 'bebas_terbatas', bentuk: 'sirup', stripPerKotak: 12, butirPerStrip: 1,
    satuan: { kemasan: 'dus', strip: 'botol', butir: 'botol' }, hargaJual: { strip: 12000 },
  })).isi;
  return { para, amox, obh };
}

let master;

test('setup, masuk, dan sesi', async () => {
  const tamu = uji.klien();
  assert.equal((await tamu('GET', '/api/sesi')).isi.masuk, false);
  assert.equal((await tamu('GET', '/api/sesi')).isi.perluSetup, false, 'admin pertama sudah dibuat');
  assert.equal((await tamu('POST', '/api/setup', { username: 'lain', nama: 'Lain', sandi: 'sandi-panjang' })).status, 409);
  assert.equal((await tamu('GET', '/api/produk')).status, 401);
  assert.equal((await tamu('POST', '/api/masuk', { username: 'admin', sandi: 'salah-sandi' })).status, 401);
  assert.equal((await tamu('POST', '/api/masuk', { username: 'ADMIN', sandi: SANDI_ADMIN })).status, 200);
  const s = (await tamu('GET', '/api/sesi')).isi;
  assert.equal(s.masuk, true);
  assert.equal(s.pengguna.peran, 'admin');
  assert.equal(s.mode, 'utama');
  assert.equal((await tamu('POST', '/api/keluar', {})).status, 200);
  assert.equal((await tamu('GET', '/api/produk')).status, 401);
});

test('produk dengan kemasan berbeda: kapsul, dan sirup yang tidak dijual eceran', async () => {
  master = await siapkanMaster();
  assert.deepEqual(master.amox.satuan, { kemasan: 'kotak', strip: 'strip', butir: 'kapsul' });
  assert.equal(master.amox.golongan, 'keras');
  assert.equal(master.obh.bisaEcer, false);

  await admin('POST', '/api/penerimaan', { produkId: master.obh.id, penanda: 'OBH-1', lot: 'S2601', kedaluwarsa: '2028-01-31', rak: 'R1', hargaBeli: 108000 });
  const ecer = await admin('POST', '/api/kasir/usulan', { produkId: master.obh.id, jumlah: 1, satuan: 'butir' });
  assert.equal(ecer.status, 400);
  assert.match(ecer.isi.galat, /tidak dijual per botol/);

  const jual = await admin('POST', '/api/penjualan', {
    kunciIdempoten: 'obh-1', produkId: master.obh.id, jumlah: 2, satuan: 'strip',
    rincian: [{ penanda: 'OBH-1', jumlah: 2, dicocokkan: true }],
  });
  assert.equal(jual.status, 201);
  assert.deepEqual(jual.isi.struk, [{ produkId: master.obh.id, produk: 'OBH sirup 100 ml', jumlah: 2, satuan: 'strip', satuanLabel: 'botol', hargaSatuan: 12000, subtotal: 24000 }]);
  assert.equal(jual.isi.total, 24000);
  assert.equal(jual.isi.dicatatOleh, 'Admin Uji');
});

test('penerimaan wajib memakai lokasi terdaftar', async () => {
  const r = await admin('POST', '/api/penerimaan', { produkId: master.para.id, penanda: 'P-X', lot: 'L1', kedaluwarsa: '2028-01-01', rak: 'RAK-TAK-ADA', hargaBeli: 1000 });
  assert.equal(r.status, 400);
  assert.equal(r.isi.rincian[0].kolom, 'rak');
});

test('data asli aman: skenario dan tanggal simulasi ditolak; tanggal = hari ini', async () => {
  assert.equal((await admin('POST', '/api/skenario/U1', {})).status, 403);
  assert.equal((await admin('PUT', '/api/pengaturan', { tanggalSimulasi: '2030-01-01' })).status, 403);
  assert.equal((await admin('GET', '/api/pengaturan')).isi.tanggalSimulasi, hariIni());
  assert.ok((await admin('GET', '/api/produk')).isi.length >= 3, 'produk asli tetap ada');
});

test('sandbox adalah salinan terpisah: perubahan di sandbox tidak menyentuh data asli', async () => {
  await admin('POST', '/api/penerimaan', { produkId: master.para.id, penanda: 'P-1', lot: 'LP1', kedaluwarsa: '2028-06-30', rak: 'R1', hargaBeli: 40000 });
  const asli = async () => (await admin('GET', `/api/rak?produkId=${master.para.id}`)).isi.kotak.map((k) => [k.penanda, k.stripUtuh]);
  const sebelum = await asli();
  const riwayatSebelum = (await admin('GET', '/api/penjualan')).isi.length;

  assert.equal((await admin('PUT', '/api/mode', { mode: 'sandbox' })).isi.mode, 'sandbox');
  assert.equal((await admin('POST', '/api/sandbox/reset', {})).status, 200);
  assert.deepEqual(await asli(), sebelum, 'sandbox berisi salinan data asli');

  // Ubah sandbox habis-habisan.
  await admin('POST', '/api/penjualan', {
    kunciIdempoten: 'sbx-1', produkId: master.para.id, jumlah: 4, satuan: 'strip',
    rincian: [{ penanda: 'P-1', jumlah: 4, dicocokkan: true }],
  });
  assert.equal((await admin('PUT', '/api/pengaturan', { tanggalSimulasi: '2029-01-01' })).status, 200);
  assert.equal((await admin('POST', '/api/skenario/U2', {})).status, 200);
  assert.equal(uji.db().prepare('SELECT COUNT(*) n FROM pengguna').get().n, 0, 'akun tidak ikut disalin ke sandbox');

  await admin('PUT', '/api/mode', { mode: 'utama' });
  assert.deepEqual(await asli(), sebelum);
  assert.equal((await admin('GET', '/api/penjualan')).isi.length, riwayatSebelum);
  assert.equal((await admin('GET', '/api/pengaturan')).isi.tanggalSimulasi, hariIni());
});

test('peran: kasir hanya bisa menjual dan melihat', async () => {
  const buat = await admin('POST', '/api/pengguna', { username: 'kasir1', nama: 'Kasir Satu', peran: 'kasir', sandi: 'kasir-sandi-1' });
  assert.equal(buat.status, 201);
  const kasir = await uji.masukSebagai('kasir1', 'kasir-sandi-1');

  assert.equal((await kasir('GET', '/api/produk')).status, 200);
  assert.equal((await kasir('POST', '/api/kasir/usulan', { produkId: master.para.id, jumlah: 1, satuan: 'strip' })).status, 200);
  assert.equal((await kasir('POST', '/api/produk', { nama: 'X', stripPerKotak: 1, butirPerStrip: 1, hargaJual: { strip: 1 } })).status, 403);
  assert.equal((await kasir('POST', '/api/penerimaan', { produkId: master.para.id, penanda: 'Z', lot: 'Z', kedaluwarsa: '2028-01-01', rak: 'R1', hargaBeli: 1 })).status, 403);
  assert.equal((await kasir('GET', '/api/pengguna')).status, 403);
  assert.equal((await kasir('GET', '/api/cadangan')).status, 403);

  const id = buat.isi.id;
  assert.equal((await admin('PUT', `/api/pengguna/${id}`, { aktif: false })).status, 200);
  assert.equal((await kasir('GET', '/api/produk')).status, 401, 'sesi pengguna nonaktif langsung berakhir');
  assert.equal((await uji.klien()('POST', '/api/masuk', { username: 'kasir1', sandi: 'kasir-sandi-1' })).status, 401);
});

test('jejak audit mencatat siapa dan di mode apa, dan tidak bisa diubah atau dihapus', async () => {
  const audit = (await admin('GET', '/api/audit')).isi;
  const terima = audit.find((a) => a.aksi === 'terima kotak' && a.rincian.kotak === 'P-1');
  assert.equal(terima.pengguna, 'Admin Uji');
  assert.equal(terima.mode, 'utama');
  assert.ok(audit.some((a) => a.aksi === 'muat skenario' && a.mode === 'sandbox'));
  assert.throws(() => uji.utama.prepare('DELETE FROM audit').run(), /tidak boleh dihapus/);
  assert.throws(() => uji.utama.prepare("UPDATE audit SET aksi = 'x'").run(), /tidak boleh diubah/);
});

test('cadangan: dibuat, didaftar, dan diunduh admin', async () => {
  const buat = await admin('POST', '/api/cadangan', {});
  assert.equal(buat.status, 201);
  const daftar = (await admin('GET', '/api/cadangan')).isi;
  assert.ok(daftar.some((c) => c.nama === buat.isi.nama));
  const unduh = await fetch(`${uji.base}/api/cadangan/${buat.isi.nama}`, {
    headers: { cookie: (await (async () => {
      const r = await fetch(`${uji.base}/api/masuk`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin', sandi: SANDI_ADMIN }) });
      return r.headers.get('set-cookie').split(';')[0];
    })()) },
  });
  assert.equal(unduh.status, 200);
  const bita = Buffer.from(await unduh.arrayBuffer());
  assert.equal(bita.subarray(0, 15).toString(), 'SQLite format 3');
  assert.equal((await admin('GET', '/api/cadangan/../utama.db')).status, 404);
});

test('permintaan pengubah data tanpa JSON ditolak (CSRF)', async () => {
  const r = await admin('POST', '/api/lokasi', undefined, { header: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.status, 415);
});
