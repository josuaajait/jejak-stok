// Telusur lot: dari nomor lot ke pemasok, sisa stok, dan struk yang memuatnya.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { siapkanUji } from './bantu.js';

let uji;
let admin;
let kasir;
let a;
let b;
const cari = async (lot, api = admin) => api('GET', `/api/telusur-lot?${new URLSearchParams({ lot })}`);
const jual = async (kunci, rincian) => {
  const r = await admin('POST', '/api/penjualan', {
    kunciIdempoten: kunci, produkId: a.id, satuan: 'strip', jumlah: rincian.reduce((n, x) => n + x[1], 0),
    rincian: rincian.map(([penanda, jumlah]) => ({ penanda, jumlah, dicocokkan: true })), pembayaran: { metode: 'nontunai' },
  });
  assert.equal(r.status, 201, JSON.stringify(r.isi));
  return r.isi.nomor;
};
let k1;
let k2;
let lain;

before(async () => {
  uji = await siapkanUji({ sandbox: false });
  admin = uji.api;
  await admin('POST', '/api/lokasi', { kode: 'R1', nama: 'Rak', jenis: 'rak' });
  const produk = async (nama) => (await admin('POST', '/api/produk', { nama, stripPerKotak: 10, butirPerStrip: 10, hargaJual: { strip: 5000, butir: 600 } })).isi;
  a = await produk('Obat A');
  b = await produk('Obat B');
  const pbf = (await admin('POST', '/api/pemasok', { nama: 'PBF Uji' })).isi;
  const baris = (produkId, lot, jumlahKotak) => ({ produkId, lot, jumlahKotak, kedaluwarsa: '2099-12-31', rak: 'R1', hargaBeli: 40000 });
  const f = await admin('POST', '/api/faktur', { pemasokId: pbf.id, nomor: 'F-1', tanggal: '2026-01-02', baris: [baris(a.id, 'Tarik-1', 2), baris(a.id, 'AMAN', 1), baris(b.id, 'TARIK-1', 1)] });
  [[k1, k2], [lain]] = f.isi.baris.map((x) => x.penanda);
  await admin('POST', '/api/pengguna', { username: 'kasir1', nama: 'Kasir', peran: 'kasir', sandi: 'kasir-sandi-123' });
  kasir = await uji.masukSebagai('kasir1', 'kasir-sandi-123');
});
after(() => uji.tutup());

test('satu struk dari dua kotak dihitung sekali, lot lain tidak ikut, dan retur tidak dihitung di pembeli', async () => {
  const campur = await jual('campur', [[k1, 10], [k2, 1], [lain, 1]]);
  const diretur = await jual('retur', [[k2, 2]]);
  await jual('lain', [[lain, 1]]);
  assert.equal((await admin('POST', `/api/penjualan/${diretur}/retur`, { alasan: 'salah obat' })).status, 200);

  const { status, isi } = await cari(' tarik-1 ');
  assert.equal(status, 200);
  assert.deepEqual(isi.produk.map((p) => p.nama), ['Obat A', 'Obat B'], 'lot sama di dua produk dipisah');
  const [p, q] = isi.produk;
  assert.deepEqual(p.struk.map((s) => [s.nomor, s.butir, s.status]), [[diretur, 20, 'diretur'], [campur, 110, 'selesai']]);
  assert.deepEqual([p.terjualButir, p.sisaButir], [110, 90]);
  assert.deepEqual(p.kotak.map((k) => [k.penanda, k.sisaButir, k.pemasok, k.faktur]), [[k1, 0, 'PBF Uji', 'F-1'], [k2, 90, 'PBF Uji', 'F-1']]);
  assert.deepEqual([q.struk.length, q.terjualButir, q.sisaButir], [0, 0, 100]);
});

test('kotak yang dimusnahkan menampilkan nomor dokumennya', async () => {
  const d = await admin('POST', '/api/dokumen-keluar', { jenis: 'pemusnahan', tanggal: '2026-01-03', alasan: 'ditarik', penanda: [k2], saksi: ['X', 'Y'], metode: 'dibakar' });
  assert.equal(d.status, 201, JSON.stringify(d.isi));
  const k = (await cari('TARIK-1')).isi.produk[0].kotak.find((x) => x.penanda === k2);
  assert.deepEqual([k.sisaButir, k.dokumen], [0, d.isi.nomor]);
});

test('lot kosong ditolak; lot tak ditemukan memberi saran', async () => {
  assert.equal((await cari('  ')).status, 400);
  const r = (await cari('ama')).isi;
  assert.deepEqual([r.produk, r.mirip], [[], ['AMAN']]);
});

test('selama opname, hanya yang berhak menyetujui yang bisa menelusuri', async () => {
  assert.equal((await cari('AMAN', kasir)).status, 200);
  assert.equal((await admin('POST', '/api/opname', { lokasi: 'R1' })).status, 201);
  assert.equal((await cari('AMAN', kasir)).status, 409);
  assert.equal((await cari('AMAN')).status, 200);
});
