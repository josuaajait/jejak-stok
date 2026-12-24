import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname, normalize, extname } from 'node:path';
import { bukaGudang } from './gudang.js';
import {
  GalatPengguna, daftarProduk, tambahProduk, terimaKotak, lihatRak,
  ambilTanggalSimulasi, aturTanggalSimulasi, daftarLokasi, tambahLokasi, LABEL_GOLONGAN, JENIS_LOKASI, ubahProduk,
} from './repo.js';
import { daftarPemasok, tambahPemasok, simpanFaktur, daftarFaktur, ambilFaktur, daftarKoreksi, ajukanKoreksi, putuskanKoreksi } from './faktur.js';
import { laporanPenjualan, laporanKedaluwarsa, laporanPersediaan, kartuStok, laporanMutasi, telusurLot } from './laporan.js';
import { daftarSp, ambilSp, buatSp, spDariDefekta, ubahStatusSp, JENIS_SP } from './sp.js';
import {
  daftarOpname, lihatOpname, mulaiOpname, isiOpname, kembalikanOpname, batalkanOpname, setujuiOpname,
  pindahKotak, keluarkanKotak, daftarDokumen, ambilDokumen,
} from './pengendalian.js';
import { SKENARIO, muatSkenario } from './skenario.js';
import { totalButir, layak } from './domain/stok.js';
import { muatKotak } from './repo.js';
import {
  usulan, pratinjau, simpanPenjualan, ambilPenjualan, daftarPenjualan, returPenjualan, METODE_BAYAR, WAJIB_RESEP, produkKasir,
} from './kasir.js';
import { BANK_SOAL, buatLatihan, lihatLatihan, jawabLatihan } from './latihan.js';
import {
  IZIN, LABEL_PERAN, adaPengguna, buatPengguna, daftarPengguna, aturAktif, masuk, sesiDari, keluar,
  aturMode, boleh, catatAudit, daftarAudit, gantiSandi, resetSandi,
} from './akun.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const COOKIE = 'jejakstok_sesi';

async function bacaJson(req) {
  let isi = '';
  for await (const potong of req) isi += potong;
  if (!isi) return {};
  try { return JSON.parse(isi); } catch { throw new GalatPengguna(400, 'Isi permintaan bukan JSON yang valid'); }
}

// Skrip hanya dari berkas sendiri: kode yang menyusup lewat innerHTML tidak akan dijalankan peramban.
// shortcut: gaya inline masih diizinkan (atribut style di template), ganti ke kelas bila ingin lebih ketat.
const HEADER_KEAMANAN = {
  'content-security-policy': [
    "default-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'x-content-type-options': 'nosniff',
};

function kirim(res, status, data, header = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...header });
  res.end(JSON.stringify(data));
}

function bacaCookie(req, nama) {
  for (const bagian of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = bagian.trim().split('=');
    if (k === nama) return decodeURIComponent(v.join('='));
  }
  return null;
}

const cookieSesi = (token, umur) => `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${umur}`;

class Dibuat { constructor(isi) { this.isi = isi; } }

/* ---------- Profil apotek ---------- */
const PROFIL_KOSONG = { nama: '', alamat: '', telepon: '', nomorSia: '', apoteker: '', nomorSipa: '', lebarStruk: 58, catatanStruk: 'Terima kasih. Semoga lekas sembuh.' };
function ambilProfil(gudang) {
  return { ...PROFIL_KOSONG, ...JSON.parse(gudang.ambilAtur('profil_apotek') ?? '{}') };
}
function simpanProfil(gudang, masukan) {
  const t = (v, n = 200) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const p = {
    nama: t(masukan?.nama, 80), alamat: t(masukan?.alamat), telepon: t(masukan?.telepon, 40),
    nomorSia: t(masukan?.nomorSia, 80), apoteker: t(masukan?.apoteker, 80), nomorSipa: t(masukan?.nomorSipa, 80),
    lebarStruk: [58, 80].includes(masukan?.lebarStruk) ? masukan.lebarStruk : 58, catatanStruk: t(masukan?.catatanStruk, 120),
  };
  if (!p.nama) throw new GalatPengguna(400, 'Nama apotek wajib diisi', [{ kolom: 'nama', pesan: 'Nama apotek wajib diisi' }]);
  gudang.simpanAtur('profil_apotek', JSON.stringify(p));
  return p;
}

export function buatApp({ dataDir }) {
  const gudang = bukaGudang(dataDir);
  const utama = gudang.utama;

  // Setiap rute: metode, pola, izin (null = publik), opsi { sandbox: hanya di sandbox }.
  const rute = [
    /* ---------- Sesi (publik) ---------- */
    ['GET', '/api/sesi', null, ({ sesi }) => (sesi
      ? { masuk: true, pengguna: sesi.pengguna, peranLabel: LABEL_PERAN[sesi.pengguna.peran], mode: sesi.mode,
        izin: Object.keys(IZIN).filter((k) => boleh(sesi, k)) }
      : { masuk: false, perluSetup: !adaPengguna(utama) })],
    ['POST', '/api/setup', null, async ({ req, res }) => {
      if (adaPengguna(utama)) throw new GalatPengguna(409, 'Akun admin pertama sudah dibuat. Silakan masuk.');
      const isi = await bacaJson(req);
      // Periksa ulang setelah await: permintaan lain bisa sudah membuat admin selama isi dibaca.
      // Dari sini sampai buatPengguna tidak ada await, jadi tidak bisa disela.
      if (adaPengguna(utama)) throw new GalatPengguna(409, 'Akun admin pertama sudah dibuat. Silakan masuk.');
      const admin = buatPengguna(utama, { ...isi, peran: 'admin' });
      const m = masuk(utama, isi, { ip: req.socket.remoteAddress });
      catatAudit(utama, { pengguna: admin, mode: 'utama' }, 'buat admin pertama', { username: admin.username });
      res.setHeader('set-cookie', cookieSesi(m.token, m.maksUmurDetik));
      return new Dibuat({ pengguna: m.pengguna });
    }],
    ['POST', '/api/masuk', null, async ({ req, res }) => {
      const isi = await bacaJson(req);
      let m;
      try {
        m = masuk(utama, isi, { ip: req.socket.remoteAddress });
      } catch (e) {
        if (e.status === 401 || e.status === 429) catatAudit(utama, null, e.status === 429 ? 'masuk diblokir sementara' : 'masuk gagal', { username: String(isi?.username ?? '').slice(0, 40) });
        throw e;
      }
      catatAudit(utama, { pengguna: m.pengguna, mode: 'utama' }, 'masuk', {});
      res.setHeader('set-cookie', cookieSesi(m.token, m.maksUmurDetik));
      return { pengguna: m.pengguna };
    }],
    ['POST', '/api/keluar', 'lihat', ({ sesi, res }) => {
      keluar(utama, sesi);
      catatAudit(utama, sesi, 'keluar', {});
      res.setHeader('set-cookie', cookieSesi('', 0));
      return { keluar: true };
    }],

    ['PUT', '/api/akun/sandi', 'lihat', async ({ req, sesi, catat }) => {
      const p = gantiSandi(utama, sesi, await bacaJson(req));
      catat('ganti kata sandi sendiri', {});
      return p;
    }],

    /* ---------- Mode data asli / sandbox ---------- */
    ['PUT', '/api/mode', 'sandbox', async ({ req, sesi, catat }) => {
      const mode = aturMode(utama, sesi, (await bacaJson(req)).mode);
      if (mode === 'sandbox') gudang.db('sandbox');
      catat(`pindah ke ${mode === 'sandbox' ? 'sandbox' : 'data asli'}`, {});
      return { mode };
    }],
    ['POST', '/api/sandbox/reset', 'sandbox', ({ catat }) => {
      gudang.resetSandbox();
      catat('reset sandbox dari data asli', {});
      return { reset: true };
    }],

    /* ---------- Master data ---------- */
    ['GET', '/api/produk', 'lihat', ({ db }) => daftarProduk(db)],
    ['POST', '/api/produk', 'master', async ({ req, db, catat }) => {
      const p = tambahProduk(db, await bacaJson(req));
      catat('tambah produk', { produk: p.nama });
      return new Dibuat(p);
    }],
    ['GET', '/api/lokasi', 'lihat', ({ db }) => daftarLokasi(db)],
    ['POST', '/api/lokasi', 'master', async ({ req, db, catat }) => {
      const l = tambahLokasi(db, await bacaJson(req));
      catat('tambah lokasi', { lokasi: l.kode });
      return new Dibuat(l);
    }],
    ['PUT', /^\/api\/produk\/(\d+)$/, 'master', async ({ req, db, cocok, catat }) => {
      const { sebelum, sesudah } = ubahProduk(db, Number(cocok[1]), await bacaJson(req));
      catat('ubah produk', { produk: sesudah.nama, hargaSebelum: sebelum.hargaJual, hargaSesudah: sesudah.hargaJual, stokMinimum: sesudah.stokMinimum, golongan: sesudah.golongan });
      return sesudah;
    }],
    ['GET', '/api/referensi', 'lihat', () => ({
      golongan: LABEL_GOLONGAN, jenisLokasi: JENIS_LOKASI, peran: LABEL_PERAN, metodeBayar: METODE_BAYAR, wajibResep: WAJIB_RESEP, jenisSp: JENIS_SP,
    })],

    /* ---------- Pemasok dan faktur ---------- */
    ['GET', '/api/pemasok', 'lihat', ({ db }) => daftarPemasok(db)],
    ['POST', '/api/pemasok', 'penerimaan', async ({ req, db, catat }) => {
      const p = tambahPemasok(db, await bacaJson(req));
      catat('tambah pemasok', { pemasok: p.nama });
      return new Dibuat(p);
    }],
    /* ---------- Surat pesanan ---------- */
    ['GET', '/api/sp', 'penerimaan', ({ db }) => daftarSp(db)],
    ['GET', /^\/api\/sp\/(\d+)$/, 'penerimaan', ({ db, cocok }) => ambilSp(db, Number(cocok[1]))],
    ['POST', '/api/sp', 'penerimaan', async ({ req, db, sesi, catat }) => {
      const sp = buatSp(db, await bacaJson(req), sesi.pengguna);
      catat('buat surat pesanan', { nomor: sp.nomor, jenis: sp.jenis, pemasok: sp.pemasok.nama });
      return new Dibuat(sp);
    }],
    ['POST', '/api/sp/dari-defekta', 'penerimaan', async ({ req, db, sesi, catat }) => {
      const daftar = spDariDefekta(db, await bacaJson(req), sesi.pengguna);
      catat('buat surat pesanan dari defekta', { nomor: daftar.map((s) => s.nomor) });
      return new Dibuat(daftar);
    }],
    // Mengirim SP berarti ditandatangani apoteker penanggung jawab.
    ['PUT', /^\/api\/sp\/(\d+)\/status$/, 'penerimaan', async ({ req, db, sesi, cocok, catat }) => {
      const { status } = await bacaJson(req);
      if (status === 'dikirim' && !boleh(sesi, 'setujui')) throw new GalatPengguna(403, 'SP harus disetujui dan dikirim oleh Apoteker atau Admin');
      const sp = ubahStatusSp(db, Number(cocok[1]), status, sesi.pengguna);
      catat('ubah status surat pesanan', { nomor: sp.nomor, status });
      return sp;
    }],
    ['GET', '/api/faktur', 'penerimaan', ({ db }) => daftarFaktur(db)],
    ['GET', /^\/api\/faktur\/(\d+)$/, 'penerimaan', ({ db, cocok }) => ambilFaktur(db, Number(cocok[1]))],
    ['POST', '/api/faktur', 'penerimaan', async ({ req, db, sesi, catat }) => {
      const f = simpanFaktur(db, await bacaJson(req), sesi.pengguna);
      catat('terima faktur', { faktur: f.nomor, total: f.total, kotak: f.baris.flatMap((b) => b.penanda), ...(f.sp && { sp: f.sp.nomor }) });
      return new Dibuat(f);
    }],
    ['GET', '/api/koreksi', 'penerimaan', ({ db }) => daftarKoreksi(db)],
    ['POST', /^\/api\/faktur\/(\d+)\/koreksi$/, 'penerimaan', async ({ req, db, sesi, cocok, catat }) => {
      const c = ajukanKoreksi(db, Number(cocok[1]), await bacaJson(req), sesi.pengguna);
      catat('ajukan koreksi faktur', { faktur: c.faktur, kotak: c.penanda, sebelum: c.sebelum, sesudah: c.sesudah, alasan: c.alasan });
      return new Dibuat(c);
    }],
    ['POST', /^\/api\/koreksi\/(\d+)\/(setujui|tolak)$/, 'setujui', ({ db, sesi, cocok, catat }) => {
      const c = putuskanKoreksi(db, Number(cocok[1]), cocok[2] === 'setujui', sesi.pengguna);
      catat(`${cocok[2]} koreksi faktur`, { faktur: c.faktur, kotak: c.penanda, sebelum: c.sebelum, sesudah: c.sesudah, diajukanOleh: c.diajukanOleh });
      return c;
    }],

    /* ---------- Rak dan penerimaan ---------- */
    ['POST', '/api/penerimaan', 'penerimaan', async ({ req, db, sesi, catat }) => {
      const k = terimaKotak(db, await bacaJson(req), sesi.pengguna);
      catat('terima kotak', { kotak: k.penanda, lot: k.lot, kedaluwarsa: k.kedaluwarsa, lokasi: k.rak });
      return new Dibuat(k);
    }],
    ['GET', '/api/rak', 'lihat', ({ db, sesi, url }) => lihatRak(db, Number(url.searchParams.get('produkId')), { tampilTerkunci: boleh(sesi, 'setujui') })],
    ['GET', '/api/pengaturan', 'lihat', ({ db, sesi }) => ({ tanggalSimulasi: ambilTanggalSimulasi(db), mode: sesi.mode })],
    ['PUT', '/api/pengaturan', 'sandbox', async ({ req, db, catat }) => {
      const tanggalSimulasi = aturTanggalSimulasi(db, (await bacaJson(req)).tanggalSimulasi);
      catat('ubah tanggal simulasi', { tanggalSimulasi });
      return { tanggalSimulasi };
    }, { sandbox: true }],
    ['GET', '/api/skenario', 'lihat', () => Object.entries(SKENARIO)
      .map(([nama, s]) => ({ nama, judul: s.judul }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }))],
    ['POST', /^\/api\/skenario\/([\w-]+)$/, 'sandbox', ({ db, cocok, catat }) => {
      const hasil = muatSkenario(db, cocok[1]);
      if (!hasil) throw new GalatPengguna(404, `Skenario ${cocok[1]} tidak dikenal`);
      catat('muat skenario', { skenario: cocok[1] });
      return hasil;
    }, { sandbox: true }],

    /* ---------- Kasir ---------- */
    ['GET', '/api/kasir/produk', 'penjualan', ({ db }) => produkKasir(db)],
    ['POST', '/api/kasir/usulan', 'penjualan', async ({ req, db }) => usulan(db, await bacaJson(req))],
    ['POST', '/api/kasir/pratinjau', 'penjualan', async ({ req, db }) => pratinjau(db, await bacaJson(req))],
    ['POST', '/api/penjualan', 'penjualan', async ({ req, db, sesi, catat }) => {
      const hasil = simpanPenjualan(db, await bacaJson(req), { oleh: sesi.pengguna });
      if (hasil.diulang) return hasil;
      catat('simpan penjualan', { nomor: hasil.nomor, struk: hasil.struk, asal: hasil.rincian.map((r) => `${r.penanda} ${r.jumlah}`) });
      return new Dibuat(hasil);
    }],
    ['GET', '/api/penjualan', 'lihat', ({ db, url }) => daftarPenjualan(db, {
      cari: url.searchParams.get('cari') ?? '', dari: url.searchParams.get('dari') || undefined, sampai: url.searchParams.get('sampai') || undefined,
    })],
    ['GET', /^\/api\/penjualan\/([\w-]+)$/, 'lihat', ({ db, cocok }) => ambilPenjualan(db, cocok[1])],
    ['POST', /^\/api\/penjualan\/([\w-]+)\/retur$/, 'retur', async ({ req, db, sesi, cocok, catat }) => {
      const masukan = await bacaJson(req);
      const t = returPenjualan(db, cocok[1], masukan, sesi.pengguna);
      catat('retur penjualan', { nomor: t.nomor, total: t.total, alasan: t.retur.alasan });
      return t;
    }],

    /* ---------- Kartu stok dan laporan ---------- */
    ['GET', '/api/kartu-stok', 'lihat', ({ db, sesi, url }) => kartuStok(db, Number(url.searchParams.get('produkId')), {
      tolakBilaTerkunci: !boleh(sesi, 'setujui'),
      dari: url.searchParams.get('dari') || undefined, sampai: url.searchParams.get('sampai') || undefined,
    })],
    ['GET', '/api/telusur-lot', 'lihat', ({ db, sesi, url }) => telusurLot(db, { lot: url.searchParams.get('lot'), tolakBilaTerkunci: !boleh(sesi, 'setujui') })],
    ['GET', '/api/laporan/penjualan', 'laporan', ({ db, url }) => laporanPenjualan(db, {
      dari: url.searchParams.get('dari') || undefined, sampai: url.searchParams.get('sampai') || undefined,
    })],
    ['GET', '/api/laporan/kedaluwarsa', 'laporan', ({ db, url }) => laporanKedaluwarsa(db, { hari: url.searchParams.get('hari') ?? undefined })],
    ['GET', '/api/laporan/persediaan', 'laporan', ({ db }) => laporanPersediaan(db)],
    ['GET', '/api/laporan/mutasi', 'laporan', ({ db, url }) => laporanMutasi(db, { bulan: url.searchParams.get('bulan') || undefined })],

    /* ---------- Stok opname ---------- */
    ['GET', '/api/opname', 'opname', ({ db }) => daftarOpname(db)],
    ['POST', '/api/opname', 'opname', async ({ req, db, sesi, catat }) => {
      const o = mulaiOpname(db, await bacaJson(req), sesi.pengguna);
      catat('mulai stok opname', { nomor: o.nomor, lokasi: o.lokasi, kotak: o.baris.length });
      return new Dibuat(o);
    }],
    ['GET', /^\/api\/opname\/(\d+)$/, 'opname', ({ db, sesi, cocok }) => lihatOpname(db, Number(cocok[1]), { tampilSistem: boleh(sesi, 'setujui') })],
    ['PUT', /^\/api\/opname\/(\d+)$/, 'opname', async ({ req, db, sesi, cocok, catat }) => {
      const masukan = await bacaJson(req);
      const o = isiOpname(db, Number(cocok[1]), masukan, sesi.pengguna);
      if (masukan.ajukan) catat('ajukan stok opname', { nomor: o.nomor });
      return o;
    }],
    ['POST', /^\/api\/opname\/(\d+)\/setujui$/, 'setujui', async ({ req, db, sesi, cocok, catat }) => {
      const o = setujuiOpname(db, Number(cocok[1]), await bacaJson(req), sesi.pengguna);
      const selisih = o.baris.filter((b) => b.selisih);
      catat('setujui stok opname', { nomor: o.nomor, lokasi: o.lokasi, selisih: selisih.map((b) => `${b.penanda} ${b.selisih > 0 ? '+' : ''}${b.selisih}`), nilai: selisih.reduce((n, b) => n + b.nilai, 0) });
      return o;
    }],
    ['POST', /^\/api\/opname\/(\d+)\/kembalikan$/, 'setujui', ({ db, cocok, catat }) => {
      const o = kembalikanOpname(db, Number(cocok[1]));
      catat('kembalikan stok opname untuk dihitung ulang', { nomor: o.nomor });
      return o;
    }],
    ['POST', /^\/api\/opname\/(\d+)\/batal$/, 'setujui', ({ db, sesi, cocok, catat }) => {
      const o = batalkanOpname(db, Number(cocok[1]), sesi.pengguna);
      catat('batalkan stok opname', { nomor: o.nomor });
      return o;
    }],

    /* ---------- Pindah lokasi, retur pemasok, pemusnahan ---------- */
    // Semua kotak berisi lintas produk (untuk pindah lokasi, retur pemasok, pemusnahan).
    ['GET', '/api/kotak', 'lihat', ({ db, sesi }) => {
      const sembunyi = !boleh(sesi, 'setujui');
      const tanggal = ambilTanggalSimulasi(db);
      return daftarProduk(db).flatMap((p) => muatKotak(db, p.id).map((k) => ({
        penanda: k.penanda, produk: p.nama, golongan: p.golongan, lot: k.lot, kedaluwarsa: k.kedaluwarsa, rak: k.rak,
        stripUtuh: k.stripUtuh, butir: totalButir(k, p), satuan: p.satuan, layak: layak(k, tanggal), terkunci: k.terkunci,
        nilai: Math.round((k.hargaBeli * totalButir(k, p)) / (p.stripPerKotak * p.butirPerStrip)),
      }))).filter((k) => k.butir > 0)
        .map((k) => (sembunyi && k.terkunci ? { ...k, stripUtuh: null, butir: null, nilai: null } : k)).sort((a, b) => a.kedaluwarsa.localeCompare(b.kedaluwarsa));
    }],
    ['POST', '/api/pindah', 'penerimaan', async ({ req, db, sesi, catat }) => {
      const hasil = pindahKotak(db, await bacaJson(req), sesi.pengguna);
      catat('pindah lokasi', { kotak: hasil.map((h) => `${h.penanda} ${h.dari}→${h.ke}`) });
      return hasil;
    }],
    ['GET', '/api/dokumen-keluar', 'penerimaan', ({ db }) => daftarDokumen(db)],
    ['GET', /^\/api\/dokumen-keluar\/(\d+)$/, 'penerimaan', ({ db, cocok }) => ambilDokumen(db, Number(cocok[1]))],
    ['POST', '/api/dokumen-keluar', 'setujui', async ({ req, db, sesi, catat }) => {
      const d = keluarkanKotak(db, await bacaJson(req), sesi.pengguna);
      catat(d.jenis === 'pemusnahan' ? 'pemusnahan' : 'retur ke pemasok', { nomor: d.nomor, kotak: d.item.map((i) => i.penanda), nilai: d.totalNilai });
      return new Dibuat(d);
    }],

    /* ---------- Latihan ---------- */
    ['GET', '/api/latihan/soal', 'latihan', () => BANK_SOAL.map(({ id, judul, cerita, pesanan, aktual }) => ({ id, judul, cerita, pesanan, adaAktual: Boolean(aktual) }))],
    ['POST', '/api/latihan', 'latihan', async ({ req, db }) => new Dibuat(buatLatihan(db, await bacaJson(req)))],
    ['GET', /^\/api\/latihan\/(\d+)$/, 'latihan', ({ db, cocok }) => lihatLatihan(db, Number(cocok[1]))],
    ['POST', /^\/api\/latihan\/(\d+)\/jawab$/, 'latihan', async ({ req, db, cocok }) => jawabLatihan(db, Number(cocok[1]), await bacaJson(req))],

    /* ---------- Pengguna, audit, cadangan ---------- */
    ['GET', '/api/pengguna', 'pengguna', () => daftarPengguna(utama)],
    ['POST', '/api/pengguna', 'pengguna', async ({ req, catat }) => {
      const p = buatPengguna(utama, await bacaJson(req));
      catat('buat pengguna', { username: p.username, peran: p.peran });
      return new Dibuat(p);
    }],
    ['PUT', /^\/api\/pengguna\/(\d+)\/sandi$/, 'pengguna', async ({ req, cocok, catat }) => {
      const p = resetSandi(utama, Number(cocok[1]), await bacaJson(req));
      catat('reset kata sandi pengguna', { username: p.username });
      return p;
    }],
    ['PUT', /^\/api\/pengguna\/(\d+)$/, 'pengguna', async ({ req, sesi, cocok, catat }) => {
      const p = aturAktif(utama, Number(cocok[1]), (await bacaJson(req)).aktif === true, sesi.pengguna.id);
      catat(p.aktif ? 'aktifkan pengguna' : 'nonaktifkan pengguna', { username: p.username });
      return p;
    }],
    ['GET', '/api/audit', 'audit', ({ url }) => daftarAudit(utama, { batas: Number(url.searchParams.get('batas') ?? 100) })],
    ['GET', '/api/cadangan', 'cadangan', () => gudang.daftarCadangan()],
    ['GET', '/api/cadangan/folder', 'cadangan', () => gudang.statusLuar()],
    ['PUT', '/api/cadangan/folder', 'cadangan', async ({ req, catat }) => {
      try {
        const s = gudang.aturFolderLuar((await bacaJson(req)).folder);
        catat('atur folder cadangan luar', { folder: s.folder });
        return s;
      } catch (e) {
        if (e.status) throw new GalatPengguna(e.status, e.message, [{ kolom: 'folder', pesan: e.message }]);
        throw e;
      }
    }],
    ['GET', '/api/profil', 'lihat', () => ambilProfil(gudang)],
    ['PUT', '/api/profil', 'pengguna', async ({ req, catat }) => {
      const p = simpanProfil(gudang, await bacaJson(req));
      catat('ubah profil apotek', { nama: p.nama });
      return p;
    }],
    ['POST', '/api/cadangan', 'cadangan', ({ catat }) => {
      const nama = gudang.buatCadangan({ paksa: true });
      catat('buat cadangan', { berkas: nama });
      return new Dibuat({ nama });
    }],
    ['GET', /^\/api\/cadangan\/([\w.-]+)$/, 'cadangan', ({ res, cocok, catat }) => {
      const jalur = gudang.jalurCadangan(cocok[1]);
      if (!jalur) throw new GalatPengguna(404, 'Berkas cadangan tidak ditemukan');
      catat('unduh cadangan', { berkas: cocok[1] });
      res.writeHead(200, {
        'content-type': 'application/vnd.sqlite3',
        'content-disposition': `attachment; filename="${cocok[1]}"`,
      });
      createReadStream(jalur).pipe(res);
      return Symbol.for('terkirim');
    }],
  ];

  const handler = async (req, res) => {
    for (const [nama, nilai] of Object.entries(HEADER_KEAMANAN)) res.setHeader(nama, nilai);
    try {
      const url = URL.parse(req.url, 'http://localhost');
      if (!url) throw new GalatPengguna(400, 'Alamat permintaan tidak valid');
      if (url.pathname.startsWith('/api/')) {
        const cari = rute.map(([m, pola, izin, fn, opsi]) => {
          if (m !== req.method) return null;
          if (typeof pola === 'string') return pola === url.pathname ? { izin, fn, opsi, cocok: null } : null;
          const cocok = url.pathname.match(pola);
          return cocok ? { izin, fn, opsi, cocok } : null;
        }).find(Boolean);
        if (!cari) throw new GalatPengguna(404, 'Tidak ditemukan');

        // Permintaan yang mengubah data wajib JSON: menutup celah CSRF lewat form lintas situs.
        if (req.method !== 'GET' && !(req.headers['content-type'] ?? '').startsWith('application/json')) {
          throw new GalatPengguna(415, 'Permintaan harus berformat JSON');
        }

        const sesi = sesiDari(utama, bacaCookie(req, COOKIE));
        if (cari.izin) {
          if (!sesi) throw new GalatPengguna(401, 'Silakan masuk terlebih dahulu');
          if (!boleh(sesi, cari.izin)) throw new GalatPengguna(403, 'Peran kamu tidak punya akses untuk tindakan ini');
          // Sandi sementara (hasil reset) harus diganti dulu sebelum tindakan lain.
          if (sesi.pengguna.wajibGantiSandi && !['/api/akun/sandi', '/api/keluar', '/api/sesi'].includes(url.pathname)) {
            throw new GalatPengguna(403, 'Ganti kata sandi sementara terlebih dahulu');
          }
          if (cari.opsi?.sandbox && sesi.mode !== 'sandbox') {
            throw new GalatPengguna(403, 'Tindakan ini hanya bisa di sandbox, agar data asli tetap aman');
          }
          // Mode disimpan per sesi, jadi tab lain bisa mengubahnya. Tab yang masih menampilkan mode lama ditolak.
          const modeLayar = req.headers['x-mode'];
          if (modeLayar && modeLayar !== sesi.mode && !['/api/mode', '/api/keluar', '/api/sesi'].includes(url.pathname)) {
            const label = (m) => (m === 'sandbox' ? 'Sandbox' : 'Data asli');
            throw new GalatPengguna(412, `Mode sudah diubah ke ${label(sesi.mode)} di tab lain, sedangkan halaman ini masih ${label(modeLayar)}. Tidak ada yang disimpan. Muat ulang halaman ini.`);
          }
        }
        const ctx = {
          req, res, url, sesi, cocok: cari.cocok,
          db: gudang.db(sesi?.mode ?? 'utama'),
          catat: (aksi, rincian) => catatAudit(utama, sesi, aksi, rincian),
        };
        const hasil = await cari.fn(ctx);
        if (hasil === Symbol.for('terkirim')) return undefined;
        return hasil instanceof Dibuat ? kirim(res, 201, hasil.isi) : kirim(res, 200, hasil);
      }

      if (req.method === 'GET') {
        const berkas = normalize(join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
        if (!berkas.startsWith(PUBLIC)) throw new GalatPengguna(404, 'Tidak ditemukan');
        try {
          const isi = await readFile(berkas);
          res.writeHead(200, { 'content-type': MIME[extname(berkas)] ?? 'application/octet-stream' });
          return res.end(isi);
        } catch { /* lanjut ke 404 */ }
      }
      throw new GalatPengguna(404, 'Tidak ditemukan');
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof GalatPengguna) return kirim(res, e.status, { galat: e.message, rincian: e.rincian });
      console.error(e);
      return kirim(res, 500, { galat: 'Terjadi kesalahan di server' });
    }
  };
  handler.gudang = gudang;
  return handler;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Opsi: --data <folder> (bawaan: data) dan --port <angka> (bawaan: 3000), atau DATA_DIR / PORT.
  const arg = (nama) => { const i = process.argv.indexOf(`--${nama}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const app = buatApp({ dataDir: arg('data') ?? process.env.DATA_DIR ?? 'data' });
  // Cadangan harian data asli: saat mulai, lalu dicek tiap 6 jam.
  const cadangkan = () => {
    try {
      const nama = app.gudang.buatCadangan();
      if (nama) console.log(`Cadangan dibuat: ${nama}`);
    } catch (e) { console.error('Cadangan gagal:', e); }
  };
  cadangkan();
  setInterval(cadangkan, 6 * 3600 * 1000).unref();
  const port = Number(arg('port') ?? process.env.PORT ?? 3000);
  createServer(app).listen(port, () => {
    console.log(`JejakStok berjalan di http://localhost:${port}`);
  });
}
