import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname, normalize, extname } from 'node:path';
import { bukaDb } from './db.js';
import {
  GalatPengguna, daftarProduk, tambahProduk, terimaKotak, lihatRak,
  ambilTanggalSimulasi, aturTanggalSimulasi,
} from './repo.js';
import { SKENARIO, muatSkenario } from './skenario.js';
import { usulan, pratinjau, simpanPenjualan, ambilPenjualan, daftarPenjualan } from './kasir.js';
import { BANK_SOAL, buatLatihan, lihatLatihan, jawabLatihan } from './latihan.js';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

async function bacaJson(req) {
  let isi = '';
  for await (const potong of req) isi += potong;
  if (!isi) return {};
  try { return JSON.parse(isi); } catch { throw new GalatPengguna(400, 'Isi permintaan bukan JSON yang valid'); }
}

function kirim(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

class Dibuat { constructor(isi) { this.isi = isi; } }

export function buatApp(db) {
  const rute = {
    'GET /api/produk': () => daftarProduk(db),
    'POST /api/produk': async (req) => new Dibuat(tambahProduk(db, await bacaJson(req))),
    'POST /api/penerimaan': async (req) => new Dibuat(terimaKotak(db, await bacaJson(req))),
    'GET /api/rak': (req, url) => lihatRak(db, Number(url.searchParams.get('produkId'))),
    'GET /api/pengaturan': () => ({ tanggalSimulasi: ambilTanggalSimulasi(db) }),
    'PUT /api/pengaturan': async (req) =>
      ({ tanggalSimulasi: aturTanggalSimulasi(db, (await bacaJson(req)).tanggalSimulasi) }),
    'GET /api/skenario': () => Object.entries(SKENARIO)
      .map(([nama, s]) => ({ nama, judul: s.judul }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true })),
    'POST /api/kasir/usulan': async (req) => usulan(db, await bacaJson(req)),
    'POST /api/kasir/pratinjau': async (req) => pratinjau(db, await bacaJson(req)),
    'POST /api/penjualan': async (req) => {
      const hasil = simpanPenjualan(db, await bacaJson(req));
      return hasil.diulang ? hasil : new Dibuat(hasil);
    },
    'GET /api/penjualan': () => daftarPenjualan(db),
    'GET /api/latihan/soal': () => BANK_SOAL.map(({ id, judul, cerita, pesanan, aktual }) => ({ id, judul, cerita, pesanan, adaAktual: Boolean(aktual) })),
    'POST /api/latihan': async (req) => new Dibuat(buatLatihan(db, await bacaJson(req))),
  };

  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      const latihan = url.pathname.match(/^\/api\/latihan\/(\d+)(\/jawab)?$/);
      if (latihan && req.method === 'GET' && !latihan[2]) return kirim(res, 200, lihatLatihan(db, Number(latihan[1])));
      if (latihan && req.method === 'POST' && latihan[2]) {
        return kirim(res, 200, jawabLatihan(db, Number(latihan[1]), await bacaJson(req)));
      }
      const nomor = url.pathname.match(/^\/api\/penjualan\/([\w-]+)$/);
      if (req.method === 'GET' && nomor) return kirim(res, 200, ambilPenjualan(db, nomor[1]));
      const muat = url.pathname.match(/^\/api\/skenario\/([\w-]+)$/);
      if (req.method === 'POST' && muat) {
        const hasil = muatSkenario(db, muat[1]);
        if (!hasil) throw new GalatPengguna(404, `Skenario ${muat[1]} tidak dikenal`);
        return kirim(res, 200, hasil);
      }
      const handler = rute[`${req.method} ${url.pathname}`];
      if (handler) {
        const hasil = await handler(req, url);
        return hasil instanceof Dibuat ? kirim(res, 201, hasil.isi) : kirim(res, 200, hasil);
      }
      if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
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
      if (e instanceof GalatPengguna) return kirim(res, e.status, { galat: e.message, rincian: e.rincian });
      console.error(e);
      return kirim(res, 500, { galat: 'Terjadi kesalahan di server' });
    }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = bukaDb(process.env.DB_PATH ?? 'data/jejakstok.db');
  if (!db.prepare('SELECT 1 FROM produk').get()) muatSkenario(db, 'U1');
  const port = Number(process.env.PORT ?? 3000);
  createServer(buatApp(db)).listen(port, () => {
    console.log(`JejakStok berjalan di http://localhost:${port}`);
  });
}
