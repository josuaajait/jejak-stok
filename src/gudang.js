// Dua basis data yang terpisah secara fisik:
//   utama.db   = stok apotek sungguhan (tidak pernah bisa dihapus massal)
//   sandbox.db = salinan utama untuk mencoba, latihan, dan skenario U1–U9
// Ditambah cadangan harian utama.db di folder cadangan/.
import { existsSync, rmSync, mkdirSync, readdirSync, statSync, copyFileSync, writeFileSync } from 'node:fs';
import { join, basename, isAbsolute } from 'node:path';
import { bukaDb } from './db.js';

const SIMPAN_CADANGAN = 14;

export function tanggalHariIni() {
  return new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD, zona waktu lokal
}

function hapusBerkasDb(jalur) {
  for (const akhiran of ['', '-wal', '-shm', '-journal']) rmSync(jalur + akhiran, { force: true });
}

export function bukaGudang(dataDir) {
  mkdirSync(dataDir, { recursive: true });
  const jalur = {
    utama: join(dataDir, 'utama.db'),
    sandbox: join(dataDir, 'sandbox.db'),
    cadangan: join(dataDir, 'cadangan'),
  };
  const utama = bukaDb(jalur.utama);
  utama.mode = 'utama';
  let sandbox = null;

  // Salin utama → sandbox. Akun, sesi, dan jejak audit tidak ikut disalin.
  function resetSandbox() {
    sandbox?.close();
    sandbox = null;
    hapusBerkasDb(jalur.sandbox);
    utama.prepare('VACUUM INTO ?').run(jalur.sandbox);
    const salinan = bukaDb(jalur.sandbox);
    salinan.exec(`
      DROP TRIGGER IF EXISTS audit_tanpa_hapus;
      DELETE FROM audit; DELETE FROM sesi; DELETE FROM pengguna;`);
    salinan.prepare("UPDATE pengaturan SET nilai = ? WHERE kunci = 'tanggal_simulasi'").run(tanggalHariIni());
    salinan.close();
    sandbox = bukaDb(jalur.sandbox); // membuat ulang trigger audit
    sandbox.mode = 'sandbox';
    return sandbox;
  }

  function ambilSandbox() {
    if (sandbox) return sandbox;
    if (!existsSync(jalur.sandbox)) return resetSandbox();
    sandbox = bukaDb(jalur.sandbox);
    sandbox.mode = 'sandbox';
    return sandbox;
  }

  function daftarCadangan() {
    if (!existsSync(jalur.cadangan)) return [];
    return readdirSync(jalur.cadangan)
      .filter((n) => /^utama-[\d-T]+\.db$/.test(n))
      .map((nama) => {
        const s = statSync(join(jalur.cadangan, nama));
        return { nama, ukuran: s.size, waktu: s.mtime.toISOString() };
      })
      .sort((a, b) => b.nama.localeCompare(a.nama));
  }

  // Pengaturan disimpan di utama.
  const ambilAtur = (kunci) => utama.prepare('SELECT nilai FROM pengaturan WHERE kunci = ?').get(kunci)?.nilai ?? null;
  const simpanAtur = (kunci, nilai) => utama.prepare(
    'INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai').run(kunci, nilai);

  // Folder kedua untuk salinan cadangan (flashdisk, folder sinkronisasi cloud, dll.).
  function aturFolderLuar(folder) {
    const f = typeof folder === 'string' ? folder.trim() : '';
    if (!f) { simpanAtur('folder_cadangan_luar', ''); return statusLuar(); }
    if (!isAbsolute(f)) throw Object.assign(new Error('Tulis jalur folder lengkap, mis. E:\\CadanganApotek'), { status: 400 });
    if (!existsSync(f) || !statSync(f).isDirectory()) throw Object.assign(new Error('Folder tidak ditemukan'), { status: 400 });
    const uji = join(f, `.uji-jejakstok-${Date.now()}`);
    try { writeFileSync(uji, 'ok'); rmSync(uji, { force: true }); } catch {
      throw Object.assign(new Error('Folder tidak bisa ditulisi'), { status: 400 });
    }
    simpanAtur('folder_cadangan_luar', f);
    return statusLuar();
  }

  function statusLuar() {
    return { folder: ambilAtur('folder_cadangan_luar') || null, terakhir: JSON.parse(ambilAtur('cadangan_luar_status') ?? 'null') };
  }

  function salinKeLuar(berkas) {
    const folder = ambilAtur('folder_cadangan_luar');
    if (!folder) return;
    try {
      copyFileSync(join(jalur.cadangan, berkas), join(folder, berkas));
      simpanAtur('cadangan_luar_status', JSON.stringify({ waktu: new Date().toISOString(), ok: true, berkas }));
    } catch (e) {
      simpanAtur('cadangan_luar_status', JSON.stringify({ waktu: new Date().toISOString(), ok: false, pesan: e.message }));
    }
  }

  // Cadangan harian: satu berkas per tanggal. paksa = buat sekarang walau hari ini sudah ada.
  function buatCadangan({ paksa = false } = {}) {
    mkdirSync(jalur.cadangan, { recursive: true });
    const hari = tanggalHariIni();
    const harian = join(jalur.cadangan, `utama-${hari}.db`);
    let tujuan = harian;
    if (existsSync(harian)) {
      if (!paksa) return null;
      const jam = new Date().toLocaleTimeString('sv-SE').replaceAll(':', '-');
      tujuan = join(jalur.cadangan, `utama-${hari}T${jam}.db`);
      hapusBerkasDb(tujuan);
    }
    utama.prepare('VACUUM INTO ?').run(tujuan);
    for (const lama of daftarCadangan().slice(SIMPAN_CADANGAN)) rmSync(join(jalur.cadangan, lama.nama), { force: true });
    salinKeLuar(basename(tujuan));
    return basename(tujuan);
  }

  function jalurCadangan(nama) {
    const aman = daftarCadangan().find((c) => c.nama === nama);
    return aman ? join(jalur.cadangan, aman.nama) : null;
  }

  return {
    utama,
    db: (mode) => (mode === 'sandbox' ? ambilSandbox() : utama),
    resetSandbox,
    buatCadangan,
    daftarCadangan,
    jalurCadangan,
    aturFolderLuar,
    statusLuar,
    ambilAtur,
    simpanAtur,
    tutup() { sandbox?.close(); utama.close(); },
  };
}
