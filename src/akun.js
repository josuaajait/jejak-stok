// Pengguna, sesi, peran, dan jejak audit. Semua disimpan di basis data utama.
import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { GalatPengguna } from './repo.js';

export const PERAN = ['admin', 'apoteker', 'ttk', 'kasir'];
export const LABEL_PERAN = { admin: 'Admin', apoteker: 'Apoteker', ttk: 'TTK', kasir: 'Kasir' };

// Hak akses per kelompok tindakan.
export const IZIN = {
  lihat: PERAN,
  penjualan: PERAN,
  latihan: PERAN,
  sandbox: PERAN,
  penerimaan: ['admin', 'apoteker', 'ttk'],
  master: ['admin', 'apoteker'],
  audit: ['admin', 'apoteker'],
  laporan: ['admin', 'apoteker'],
  retur: ['admin', 'apoteker'],
  opname: ['admin', 'apoteker', 'ttk'],
  setujui: ['admin', 'apoteker'],
  pengguna: ['admin'],
  cadangan: ['admin'],
};

const LAMA_SESI_JAM = 12;
const hashSandi = (sandi, garam) => scryptSync(sandi, garam, 64).toString('hex');
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const teks = (v) => (typeof v === 'string' ? v.trim() : '');

function barisPengguna(r) {
  return { id: r.id, username: r.username, nama: r.nama, peran: r.peran, aktif: Boolean(r.aktif), dibuatPada: r.dibuat_pada,
    wajibGantiSandi: Boolean(r.wajib_ganti) };
}

/* ---------- Pembatasan percobaan login ---------- */
const BATAS = { username: 5, ip: 20 };
const JENDELA_MENIT = 15;
const KUNCI_MENIT = 15;

function cekTerkunci(db, kunci) {
  const r = db.prepare('SELECT terkunci_sampai FROM percobaan_masuk WHERE kunci = ?').get(kunci);
  if (r?.terkunci_sampai && r.terkunci_sampai > new Date().toISOString()) {
    const menit = Math.ceil((new Date(r.terkunci_sampai) - new Date()) / 60000);
    throw new GalatPengguna(429, `Terlalu banyak percobaan masuk yang gagal. Coba lagi dalam ${menit} menit.`);
  }
}

function catatGagal(db, kunci, batas) {
  const sekarang = new Date();
  const r = db.prepare('SELECT * FROM percobaan_masuk WHERE kunci = ?').get(kunci);
  const jendelaLewat = !r || new Date(r.pertama) < new Date(sekarang - JENDELA_MENIT * 60000);
  const gagal = jendelaLewat ? 1 : r.gagal + 1;
  const terkunci = gagal >= batas ? new Date(sekarang.getTime() + KUNCI_MENIT * 60000).toISOString() : null;
  db.prepare(`
    INSERT INTO percobaan_masuk (kunci, gagal, pertama, terkunci_sampai) VALUES (?, ?, ?, ?)
    ON CONFLICT(kunci) DO UPDATE SET gagal = excluded.gagal, pertama = CASE WHEN ? THEN excluded.pertama ELSE pertama END, terkunci_sampai = excluded.terkunci_sampai`)
    .run(kunci, gagal, sekarang.toISOString(), terkunci, jendelaLewat ? 1 : 0);
  return Boolean(terkunci);
}

const periksaSandiBaru = (sandi, kolom = 'sandiBaru') => {
  if (typeof sandi !== 'string' || sandi.length < 8) throw new GalatPengguna(400, 'Kata sandi minimal 8 karakter', [{ kolom, pesan: 'Minimal 8 karakter' }]);
};
const garamBaru = () => randomBytes(16).toString('hex');

export const adaPengguna = (db) => Boolean(db.prepare('SELECT 1 FROM pengguna LIMIT 1').get());

export function daftarPengguna(db) {
  return db.prepare('SELECT * FROM pengguna ORDER BY nama').all().map(barisPengguna);
}

export function buatPengguna(db, masukan) {
  const username = teks(masukan?.username).toLowerCase();
  const nama = teks(masukan?.nama);
  const { peran, sandi } = masukan ?? {};
  const galat = [];
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) galat.push({ kolom: 'username', pesan: 'Username 3–32 karakter: huruf, angka, titik, minus, atau garis bawah' });
  if (!nama) galat.push({ kolom: 'nama', pesan: 'Nama wajib diisi' });
  if (!PERAN.includes(peran)) galat.push({ kolom: 'peran', pesan: 'Pilih peran' });
  if (typeof sandi !== 'string' || sandi.length < 8) galat.push({ kolom: 'sandi', pesan: 'Kata sandi minimal 8 karakter' });
  if (galat.length) throw new GalatPengguna(400, 'Data pengguna belum lengkap', galat);
  if (db.prepare('SELECT 1 FROM pengguna WHERE username = ?').get(username)) {
    throw new GalatPengguna(409, `Username "${username}" sudah dipakai`, [{ kolom: 'username', pesan: 'Username sudah dipakai' }]);
  }
  const garam = randomBytes(16).toString('hex');
  const { lastInsertRowid } = db.prepare(`
    INSERT INTO pengguna (username, nama, peran, hash, garam, dibuat_pada) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(username, nama, peran, hashSandi(sandi, garam), garam, new Date().toISOString());
  return barisPengguna(db.prepare('SELECT * FROM pengguna WHERE id = ?').get(Number(lastInsertRowid)));
}

export function aturAktif(db, id, aktif, olehId) {
  if (id === olehId && !aktif) throw new GalatPengguna(400, 'Tidak bisa menonaktifkan akun sendiri');
  const p = db.prepare('SELECT * FROM pengguna WHERE id = ?').get(id);
  if (!p) throw new GalatPengguna(404, 'Pengguna tidak ditemukan');
  if (!aktif && p.peran === 'admin') {
    const adminAktif = db.prepare("SELECT COUNT(*) n FROM pengguna WHERE peran = 'admin' AND aktif = 1").get().n;
    if (adminAktif <= 1) throw new GalatPengguna(400, 'Minimal harus ada satu admin aktif');
  }
  db.prepare('UPDATE pengguna SET aktif = ? WHERE id = ?').run(aktif ? 1 : 0, id);
  if (!aktif) db.prepare('DELETE FROM sesi WHERE pengguna_id = ?').run(id);
  return barisPengguna(db.prepare('SELECT * FROM pengguna WHERE id = ?').get(id));
}

export function masuk(db, masukan, { ip = 'tidak-diketahui' } = {}) {
  const username = teks(masukan?.username).toLowerCase();
  const sandi = typeof masukan?.sandi === 'string' ? masukan.sandi : '';
  const kunciU = `u:${username}`;
  const kunciIp = `ip:${ip}`;
  cekTerkunci(db, kunciU);
  cekTerkunci(db, kunciIp);
  const p = db.prepare('SELECT * FROM pengguna WHERE username = ?').get(username);
  // Selalu hitung hash agar waktu respons tidak membocorkan apakah username ada.
  const hitung = hashSandi(sandi, p?.garam ?? 'garam-palsu-untuk-waktu');
  const cocok = Boolean(p) && timingSafeEqual(Buffer.from(hitung, 'hex'), Buffer.from(p.hash, 'hex'));
  if (!cocok || !p.aktif) {
    const terkunciU = catatGagal(db, kunciU, BATAS.username);
    const terkunciIp = catatGagal(db, kunciIp, BATAS.ip);
    if (terkunciU || terkunciIp) throw new GalatPengguna(429, `Terlalu banyak percobaan masuk yang gagal. Coba lagi dalam ${KUNCI_MENIT} menit.`);
    throw new GalatPengguna(401, 'Username atau kata sandi salah');
  }
  db.prepare('DELETE FROM percobaan_masuk WHERE kunci = ?').run(kunciU);

  const token = randomBytes(32).toString('base64url');
  const sekarang = new Date();
  const habis = new Date(sekarang.getTime() + LAMA_SESI_JAM * 3600 * 1000);
  db.prepare('DELETE FROM sesi WHERE kedaluwarsa_pada < ?').run(sekarang.toISOString());
  db.prepare('INSERT INTO sesi (token_hash, pengguna_id, dibuat_pada, kedaluwarsa_pada) VALUES (?, ?, ?, ?)')
    .run(hashToken(token), p.id, sekarang.toISOString(), habis.toISOString());
  return { token, maksUmurDetik: LAMA_SESI_JAM * 3600, pengguna: barisPengguna(p) };
}

export function sesiDari(db, token) {
  if (!token) return null;
  const r = db.prepare(`
    SELECT s.token_hash, s.mode, s.kedaluwarsa_pada, p.* FROM sesi s JOIN pengguna p ON p.id = s.pengguna_id
    WHERE s.token_hash = ?`).get(hashToken(token));
  if (!r || !r.aktif || r.kedaluwarsa_pada < new Date().toISOString()) return null;
  return { tokenHash: r.token_hash, mode: r.mode, pengguna: barisPengguna(r) };
}

// Ganti sandi sendiri: sandi lama wajib benar; sesi lain milik pengguna ini diakhiri.
export function gantiSandi(db, sesi, masukan) {
  const p = db.prepare('SELECT * FROM pengguna WHERE id = ?').get(sesi.pengguna.id);
  const lama = typeof masukan?.sandiLama === 'string' ? masukan.sandiLama : '';
  if (!timingSafeEqual(Buffer.from(hashSandi(lama, p.garam), 'hex'), Buffer.from(p.hash, 'hex'))) {
    throw new GalatPengguna(400, 'Kata sandi lama salah', [{ kolom: 'sandiLama', pesan: 'Kata sandi lama salah' }]);
  }
  periksaSandiBaru(masukan?.sandiBaru);
  if (masukan.sandiBaru === lama) throw new GalatPengguna(400, 'Sandi baru harus berbeda', [{ kolom: 'sandiBaru', pesan: 'Harus berbeda dari sandi lama' }]);
  const garam = garamBaru();
  db.prepare('UPDATE pengguna SET hash = ?, garam = ?, wajib_ganti = 0 WHERE id = ?').run(hashSandi(masukan.sandiBaru, garam), garam, p.id);
  db.prepare('DELETE FROM sesi WHERE pengguna_id = ? AND token_hash <> ?').run(p.id, sesi.tokenHash);
  return barisPengguna(db.prepare('SELECT * FROM pengguna WHERE id = ?').get(p.id));
}

// Reset oleh admin: sandi sementara, wajib diganti saat masuk; semua sesinya diakhiri.
// Tanpa sandiBaru: server membuat sandi sementara acak dan mengembalikannya sekali (untuk diberikan ke orangnya).
export function resetSandi(db, id, masukan) {
  const p = db.prepare('SELECT * FROM pengguna WHERE id = ?').get(id);
  if (!p) throw new GalatPengguna(404, 'Pengguna tidak ditemukan');
  const dibuat = masukan?.sandiBaru === undefined;
  const sandi = dibuat ? randomBytes(9).toString('base64url') : masukan.sandiBaru;
  periksaSandiBaru(sandi);
  const garam = garamBaru();
  db.prepare('UPDATE pengguna SET hash = ?, garam = ?, wajib_ganti = 1 WHERE id = ?').run(hashSandi(sandi, garam), garam, id);
  db.prepare('DELETE FROM sesi WHERE pengguna_id = ?').run(id);
  db.prepare('DELETE FROM percobaan_masuk WHERE kunci = ?').run(`u:${p.username}`);
  return { ...barisPengguna(db.prepare('SELECT * FROM pengguna WHERE id = ?').get(id)), ...(dibuat ? { sandiSementara: sandi } : {}) };
}

// Pemulihan darurat lewat konsol server (admin lupa sandi): sandi acak sementara.
export function pulihkanLewatKonsol(db, username) {
  const p = db.prepare('SELECT * FROM pengguna WHERE username = ?').get(teks(username).toLowerCase());
  if (!p) throw new Error(`Pengguna "${username}" tidak ditemukan`);
  const { sandiSementara: sementara } = resetSandi(db, p.id, {});
  db.prepare('UPDATE pengguna SET aktif = 1 WHERE id = ?').run(p.id);
  catatAudit(db, null, 'pemulihan sandi lewat konsol server', { username: p.username });
  return sementara;
}

export function keluar(db, sesi) {
  db.prepare('DELETE FROM sesi WHERE token_hash = ?').run(sesi.tokenHash);
}

export function aturMode(db, sesi, mode) {
  if (!['utama', 'sandbox'].includes(mode)) throw new GalatPengguna(400, 'Mode harus utama atau sandbox');
  db.prepare('UPDATE sesi SET mode = ? WHERE token_hash = ?').run(mode, sesi.tokenHash);
  return mode;
}

export function boleh(sesi, izin) {
  return IZIN[izin].includes(sesi.pengguna.peran);
}

// Jejak audit (hanya tambah). Dicatat di utama, termasuk aksi di sandbox.
export function catatAudit(db, sesi, aksi, rincian = {}) {
  db.prepare(`
    INSERT INTO audit (waktu, pengguna_id, nama_pengguna, mode, aksi, rincian_json) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(new Date().toISOString(), sesi?.pengguna.id ?? null, sesi?.pengguna.nama ?? null, sesi?.mode ?? 'utama', aksi, JSON.stringify(rincian));
}

export function daftarAudit(db, { batas = 100 } = {}) {
  return db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT ?').all(Math.min(Math.max(batas, 1), 500))
    .map((r) => ({ id: r.id, waktu: r.waktu, pengguna: r.nama_pengguna, mode: r.mode, aksi: r.aksi, rincian: JSON.parse(r.rincian_json) }));
}
