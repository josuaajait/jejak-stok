// Pengendalian stok (Fase 3): stok opname, pindah lokasi, retur ke pemasok, pemusnahan.
// Semua perubahan isi kotak di luar jual-beli dicatat di mutasi_stok agar kartu stok dan laporan mutasi seimbang.
import { transaksi } from './db.js';
import {
  GalatPengguna, ambilProduk, muatKotak, periksaLokasiUntuk, lokasiDiopname, tanggalValid,
} from './repo.js';
import { tulisKotak } from './kasir.js';
import { totalButir } from './domain/stok.js';

const teks = (v) => (typeof v === 'string' ? v.trim() : '');
const nomorDari = (awalan, id) => `${awalan}-${String(id).padStart(5, '0')}`;
const nilaiButir = (k, p, butir) => Math.round((k.hargaBeli * butir) / (p.stripPerKotak * p.butirPerStrip));

const butirDihitung = (fisik, p) => fisik.stripUtuh * p.butirPerStrip
  + Object.values(fisik.strip ?? {}).reduce((n, x) => n + x, 0) + (fisik.butirLain ?? 0);

// Kotak (bentuk domain) beserta produknya.
function ambilKotak(db, { id, penanda }) {
  const r = id ? db.prepare('SELECT id, produk_id FROM kotak WHERE id = ?').get(id)
    : db.prepare('SELECT id, produk_id FROM kotak WHERE penanda = ?').get(penanda);
  if (!r) throw new GalatPengguna(404, `Kotak ${penanda ?? id} tidak ditemukan`);
  const produk = ambilProduk(db, r.produk_id);
  return { kotak: muatKotak(db, r.produk_id).find((k) => k.id === r.id), produk };
}

function catatMutasi(db, m) {
  db.prepare(`
    INSERT INTO mutasi_stok (waktu, jenis, kotak_id, produk_id, butir, nilai, dari_lokasi, ke_lokasi, referensi, alasan, oleh_nama)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(m.waktu, m.jenis, m.kotakId, m.produkId, m.butir, m.nilai ?? 0, m.dari ?? null, m.ke ?? null, m.referensi, m.alasan ?? '', m.oleh ?? null);
}

/* ======================= Stok opname ======================= */
function barisOpname(db, opnameId, { tampilSistem }) {
  return db.prepare('SELECT * FROM opname_baris WHERE opname_id = ? ORDER BY id').all(opnameId).map((b) => {
    const { kotak, produk } = ambilKotak(db, { id: b.kotak_id });
    const fisik = b.fisik_json ? JSON.parse(b.fisik_json) : null;
    const hasil = {
      kotakId: kotak.id, penanda: kotak.penanda, produk: produk.nama, lot: kotak.lot, kedaluwarsa: kotak.kedaluwarsa,
      satuan: produk.satuan, stripPerKotak: produk.stripPerKotak, butirPerStrip: produk.butirPerStrip,
      // Hanya penanda strip terbuka yang ditampilkan, bukan sisanya (hitungan buta).
      stripTerbuka: kotak.stripTerbuka.map((s) => s.penanda),
      fisik,
    };
    if (!tampilSistem) return hasil;
    const sistem = b.sistem_json ? JSON.parse(b.sistem_json)
      : { stripUtuh: kotak.stripUtuh, strip: Object.fromEntries(kotak.stripTerbuka.map((s) => [s.penanda, s.sisaButir])), butir: totalButir(kotak, produk) };
    const butirFisik = fisik ? butirDihitung(fisik, produk) : null;
    const selisih = b.selisih ?? (butirFisik === null ? null : butirFisik - sistem.butir);
    return { ...hasil, sistem, butirFisik, selisih, nilai: b.nilai ?? (selisih === null ? null : nilaiButir(kotak, produk, selisih)), alasan: b.alasan };
  });
}

export function daftarOpname(db) {
  return db.prepare(`
    SELECT o.*, (SELECT COUNT(*) FROM opname_baris b WHERE b.opname_id = o.id) AS jumlah,
      (SELECT COALESCE(SUM(nilai), 0) FROM opname_baris b WHERE b.opname_id = o.id) AS nilai
    FROM opname o ORDER BY o.id DESC LIMIT 100`).all()
    .map((o) => ({ id: o.id, nomor: o.nomor, lokasi: o.lokasi, status: o.status, jumlahKotak: o.jumlah, nilaiSelisih: o.nilai,
      dimulaiPada: o.dimulai_pada, dimulaiOleh: o.dimulai_nama, dihitungOleh: o.dihitung_nama, disetujuiOleh: o.disetujui_nama, selesaiPada: o.selesai_pada }));
}

export function lihatOpname(db, id, { tampilSistem = false } = {}) {
  const o = db.prepare('SELECT * FROM opname WHERE id = ?').get(id);
  if (!o) throw new GalatPengguna(404, 'Opname tidak ditemukan');
  return {
    id: o.id, nomor: o.nomor, lokasi: o.lokasi, status: o.status,
    dimulaiPada: o.dimulai_pada, dimulaiOleh: o.dimulai_nama, diajukanPada: o.diajukan_pada, dihitungOleh: o.dihitung_nama,
    selesaiPada: o.selesai_pada, disetujuiOleh: o.disetujui_nama,
    baris: barisOpname(db, id, { tampilSistem: tampilSistem && o.status !== 'berjalan' }),
  };
}

export function mulaiOpname(db, masukan, oleh) {
  const lokasi = teks(masukan?.lokasi);
  return transaksi(db, () => {
    if (!db.prepare('SELECT 1 FROM lokasi WHERE kode = ?').get(lokasi)) throw new GalatPengguna(400, 'Pilih lokasi', [{ kolom: 'lokasi', pesan: 'Pilih lokasi' }]);
    if (lokasiDiopname(db, lokasi)) throw new GalatPengguna(409, `Lokasi ${lokasi} sudah sedang diopname`);
    const kotak = db.prepare(`
      SELECT id FROM kotak k WHERE rak = ? AND (strip_utuh > 0 OR EXISTS (SELECT 1 FROM strip_terbuka s WHERE s.kotak_id = k.id)) ORDER BY id`).all(lokasi);
    if (!kotak.length) throw new GalatPengguna(400, `Tidak ada kotak berisi di lokasi ${lokasi}`);
    const id = Number(db.prepare('INSERT INTO opname (lokasi, dimulai_pada, dimulai_nama) VALUES (?, ?, ?)')
      .run(lokasi, new Date().toISOString(), oleh?.nama ?? null).lastInsertRowid);
    db.prepare('UPDATE opname SET nomor = ? WHERE id = ?').run(nomorDari('OPN', id), id);
    const tambah = db.prepare('INSERT INTO opname_baris (opname_id, kotak_id) VALUES (?, ?)');
    for (const k of kotak) tambah.run(id, k.id);
    return lihatOpname(db, id);
  });
}

// Simpan hasil hitung fisik; ajukan = kirim ke apoteker untuk disetujui.
export function isiOpname(db, id, masukan, oleh) {
  return transaksi(db, () => {
    const o = db.prepare('SELECT * FROM opname WHERE id = ?').get(id);
    if (!o) throw new GalatPengguna(404, 'Opname tidak ditemukan');
    if (o.status !== 'berjalan') throw new GalatPengguna(409, 'Opname ini tidak sedang dihitung');
    const baris = db.prepare('SELECT * FROM opname_baris WHERE opname_id = ?').all(id);
    const galat = [];
    for (const m of Array.isArray(masukan?.baris) ? masukan.baris : []) {
      const b = baris.find((x) => x.kotak_id === m?.kotakId);
      if (!b) continue;
      const { kotak, produk } = ambilKotak(db, { id: b.kotak_id });
      // Simpan sementara: kotak yang belum diisi sama sekali dilewati (hitungan lain tetap tersimpan).
      const kosong = (v) => v === null || v === undefined || v === '';
      if (!masukan?.ajukan && kosong(m.stripUtuh) && kosong(m.butirLain) && kotak.stripTerbuka.every((s) => kosong(m.strip?.[s.penanda]))) continue;
      const kol = (n) => `kotak.${kotak.id}.${n}`;
      if (!Number.isInteger(m.stripUtuh) || m.stripUtuh < 0 || m.stripUtuh > produk.stripPerKotak) {
        galat.push({ kolom: kol('stripUtuh'), pesan: `${kotak.penanda}: ${produk.satuan.strip} utuh 0–${produk.stripPerKotak}` });
      }
      const strip = {};
      for (const s of kotak.stripTerbuka) {
        const v = m.strip?.[s.penanda];
        if (!Number.isInteger(v) || v < 0 || v > produk.butirPerStrip) galat.push({ kolom: kol(s.penanda), pesan: `${s.penanda}: isi 0–${produk.butirPerStrip} ${produk.satuan.butir}` });
        strip[s.penanda] = v;
      }
      // Butir di strip terbuka yang belum dikenal sistem; kosong = tidak ada.
      const butirLain = kosong(m.butirLain) ? 0 : m.butirLain;
      const kapasitas = produk.stripPerKotak * produk.butirPerStrip;
      if (!Number.isInteger(butirLain) || butirLain < 0 || (butirLain > 0 && (!produk.bisaEcer || butirDihitung({ stripUtuh: m.stripUtuh, strip, butirLain }, produk) > kapasitas))) {
        galat.push({ kolom: kol('butirLain'), pesan: `${kotak.penanda}: ${produk.satuan.butir} di ${produk.satuan.strip} lain harus 0 atau lebih, dan isi kotak paling banyak ${kapasitas} ${produk.satuan.butir}` });
      }
      db.prepare('UPDATE opname_baris SET fisik_json = ? WHERE id = ?').run(JSON.stringify({ stripUtuh: m.stripUtuh, strip, ...(butirLain && { butirLain }) }), b.id);
    }
    if (galat.length) throw new GalatPengguna(400, 'Hasil hitung belum benar', galat);
    if (masukan?.ajukan) {
      const kosong = db.prepare('SELECT COUNT(*) n FROM opname_baris WHERE opname_id = ? AND fisik_json IS NULL').get(id).n;
      if (kosong) throw new GalatPengguna(400, `Masih ada ${kosong} kotak yang belum dihitung`);
      db.prepare("UPDATE opname SET status = 'menunggu', diajukan_pada = ?, dihitung_nama = ? WHERE id = ?").run(new Date().toISOString(), oleh?.nama ?? null, id);
    }
    return lihatOpname(db, id);
  });
}

export function kembalikanOpname(db, id) {
  const o = db.prepare('SELECT status FROM opname WHERE id = ?').get(id);
  if (!o) throw new GalatPengguna(404, 'Opname tidak ditemukan');
  if (o.status !== 'menunggu') throw new GalatPengguna(409, 'Hanya opname yang menunggu persetujuan yang bisa dikembalikan');
  db.prepare("UPDATE opname SET status = 'berjalan', diajukan_pada = NULL WHERE id = ?").run(id);
  return lihatOpname(db, id);
}

export function batalkanOpname(db, id, oleh) {
  const o = db.prepare('SELECT status FROM opname WHERE id = ?').get(id);
  if (!o) throw new GalatPengguna(404, 'Opname tidak ditemukan');
  if (!['berjalan', 'menunggu'].includes(o.status)) throw new GalatPengguna(409, 'Opname ini sudah selesai');
  db.prepare("UPDATE opname SET status = 'dibatalkan', selesai_pada = ?, disetujui_nama = ? WHERE id = ?").run(new Date().toISOString(), oleh?.nama ?? null, id);
  return lihatOpname(db, id);
}

// Persetujuan: selisih dihitung terhadap saldo saat ini (lokasi terkunci sejak opname dimulai), lalu disesuaikan.
export function setujuiOpname(db, id, masukan, oleh) {
  return transaksi(db, () => {
    const o = db.prepare('SELECT * FROM opname WHERE id = ?').get(id);
    if (!o) throw new GalatPengguna(404, 'Opname tidak ditemukan');
    if (o.status !== 'menunggu') throw new GalatPengguna(409, 'Opname belum diajukan atau sudah selesai');
    const waktu = new Date().toISOString();
    const galat = [];
    const rencana = db.prepare('SELECT * FROM opname_baris WHERE opname_id = ?').all(id).map((b) => {
      const { kotak, produk } = ambilKotak(db, { id: b.kotak_id });
      const fisik = JSON.parse(b.fisik_json);
      const sistem = { stripUtuh: kotak.stripUtuh, strip: Object.fromEntries(kotak.stripTerbuka.map((s) => [s.penanda, s.sisaButir])), butir: totalButir(kotak, produk) };
      const selisih = butirDihitung(fisik, produk) - sistem.butir;
      const alasan = teks(masukan?.alasan?.[kotak.id]);
      if (selisih !== 0 && !alasan) galat.push({ kolom: `alasan.${kotak.id}`, pesan: `${kotak.penanda}: tulis alasan selisih ${selisih > 0 ? '+' : ''}${selisih} ${produk.satuan.butir}` });
      return { b, kotak, produk, fisik, sistem, selisih, alasan };
    });
    if (galat.length) throw new GalatPengguna(400, 'Setiap selisih wajib diberi alasan', galat);
    for (const r of rencana) {
      const nilai = nilaiButir(r.kotak, r.produk, r.selisih);
      const stripTerbuka = r.kotak.stripTerbuka.map((s) => ({ ...s, sisaButir: r.fisik.strip[s.penanda] })).filter((s) => s.sisaButir > 0);
      let { jumlahStripDibuka } = r.kotak;
      // shortcut: butir lepas dibagi per strip penuh, catat tiap strip sendiri bila sisa per strip perlu persis.
      for (let sisa = r.fisik.butirLain ?? 0; sisa > 0; sisa -= r.produk.butirPerStrip) {
        jumlahStripDibuka += 1;
        stripTerbuka.push({ penanda: `${r.kotak.penanda}-s${jumlahStripDibuka}`, sisaButir: Math.min(sisa, r.produk.butirPerStrip), dibukaPada: waktu });
      }
      // Selalu ditulis: total bisa sama walau susunan strip utuh dan terbukanya berbeda.
      tulisKotak(db, { ...r.kotak, stripUtuh: r.fisik.stripUtuh, stripTerbuka, jumlahStripDibuka });
      if (r.selisih !== 0) {
        catatMutasi(db, { waktu, jenis: 'penyesuaian', kotakId: r.kotak.id, produkId: r.produk.id, butir: r.selisih, nilai,
          referensi: o.nomor, alasan: r.alasan, oleh: oleh?.nama });
      }
      db.prepare('UPDATE opname_baris SET sistem_json = ?, selisih = ?, nilai = ?, alasan = ? WHERE id = ?')
        .run(JSON.stringify(r.sistem), r.selisih, nilai, r.alasan || null, r.b.id);
    }
    db.prepare("UPDATE opname SET status = 'disetujui', selesai_pada = ?, disetujui_nama = ? WHERE id = ?").run(waktu, oleh?.nama ?? null, id);
    return lihatOpname(db, id, { tampilSistem: true });
  });
}

/* ======================= Pindah lokasi ======================= */
export function pindahKotak(db, masukan, oleh) {
  const ke = teks(masukan?.ke);
  const daftar = Array.isArray(masukan?.penanda) ? masukan.penanda.map(teks).filter(Boolean) : [];
  if (!daftar.length) throw new GalatPengguna(400, 'Pilih kotak yang dipindah', [{ kolom: 'penanda', pesan: 'Pilih minimal satu kotak' }]);
  return transaksi(db, () => {
    const waktu = new Date().toISOString();
    return daftar.map((penanda) => {
      const { kotak, produk } = ambilKotak(db, { penanda });
      if (kotak.rak === ke) throw new GalatPengguna(400, `${penanda} sudah berada di ${ke}`);
      if (lokasiDiopname(db, kotak.rak)) throw new GalatPengguna(409, `${penanda}: lokasi asal ${kotak.rak} sedang stok opname`);
      const pesan = periksaLokasiUntuk(db, produk, ke);
      if (pesan) throw new GalatPengguna(400, `${penanda}: ${pesan}`, [{ kolom: 'ke', pesan }]);
      db.prepare('UPDATE kotak SET rak = ? WHERE id = ?').run(ke, kotak.id);
      catatMutasi(db, { waktu, jenis: 'pindah', kotakId: kotak.id, produkId: produk.id, butir: 0, dari: kotak.rak, ke,
        referensi: `Pindah ${kotak.rak} → ${ke}`, alasan: teks(masukan?.alasan), oleh: oleh?.nama });
      return { penanda, produk: produk.nama, dari: kotak.rak, ke };
    });
  });
}

/* ======================= Retur ke pemasok & pemusnahan ======================= */
const AWALAN = { retur_pemasok: 'RTP', pemusnahan: 'BAP' };

export function keluarkanKotak(db, masukan, oleh) {
  const jenis = masukan?.jenis;
  const alasan = teks(masukan?.alasan);
  const daftar = Array.isArray(masukan?.penanda) ? masukan.penanda.map(teks).filter(Boolean) : [];
  const saksi = Array.isArray(masukan?.saksi) ? masukan.saksi.map(teks).filter(Boolean) : [];
  const galat = [];
  if (!(jenis in AWALAN)) galat.push({ kolom: 'jenis', pesan: 'Pilih retur ke pemasok atau pemusnahan' });
  if (!tanggalValid(masukan?.tanggal)) galat.push({ kolom: 'tanggal', pesan: 'Isi tanggal' });
  if (alasan.length < 3) galat.push({ kolom: 'alasan', pesan: 'Tulis alasan' });
  if (!daftar.length) galat.push({ kolom: 'penanda', pesan: 'Pilih minimal satu kotak' });
  if (jenis === 'retur_pemasok' && !Number.isInteger(masukan?.pemasokId)) galat.push({ kolom: 'pemasokId', pesan: 'Pilih pemasok tujuan retur' });
  if (jenis === 'pemusnahan' && saksi.length < 2) galat.push({ kolom: 'saksi', pesan: 'Pemusnahan perlu minimal 2 saksi' });
  if (jenis === 'pemusnahan' && !teks(masukan?.metode)) galat.push({ kolom: 'metode', pesan: 'Tulis cara pemusnahan' });
  if (galat.length) throw new GalatPengguna(400, 'Dokumen belum lengkap', galat);

  return transaksi(db, () => {
    if (jenis === 'retur_pemasok' && !db.prepare('SELECT 1 FROM pemasok WHERE id = ?').get(masukan.pemasokId)) {
      throw new GalatPengguna(400, 'Pemasok tidak ditemukan', [{ kolom: 'pemasokId', pesan: 'Pemasok tidak ditemukan' }]);
    }
    const waktu = new Date().toISOString();
    const id = Number(db.prepare(`
      INSERT INTO dokumen_keluar (jenis, tanggal, pemasok_id, alasan, dibuat_pada, dibuat_nama) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(jenis, masukan.tanggal, jenis === 'retur_pemasok' ? masukan.pemasokId : null, alasan, waktu, oleh?.nama ?? null).lastInsertRowid);
    const nomor = nomorDari(AWALAN[jenis], id);
    const item = daftar.map((penanda) => {
      const { kotak, produk } = ambilKotak(db, { penanda });
      const butir = totalButir(kotak, produk);
      if (!butir) throw new GalatPengguna(400, `${penanda} sudah kosong`);
      if (kotak.terkunci) throw new GalatPengguna(409, `${penanda}: lokasi ${kotak.rak} sedang stok opname`);
      const nilai = nilaiButir(kotak, produk, butir);
      tulisKotak(db, { ...kotak, stripUtuh: 0, stripTerbuka: [] });
      catatMutasi(db, { waktu, jenis, kotakId: kotak.id, produkId: produk.id, butir: -butir, nilai: -nilai, dari: kotak.rak, referensi: nomor, alasan, oleh: oleh?.nama });
      return { penanda, produk: produk.nama, golongan: produk.golongan, lot: kotak.lot, kedaluwarsa: kotak.kedaluwarsa, lokasi: kotak.rak,
        butir, satuan: produk.satuan.butir, nilai };
    });
    const totalNilai = item.reduce((n, x) => n + x.nilai, 0);
    db.prepare('UPDATE dokumen_keluar SET nomor = ?, rincian_json = ?, total_nilai = ? WHERE id = ?')
      .run(nomor, JSON.stringify({ item, saksi, metode: teks(masukan?.metode) }), totalNilai, id);
    return ambilDokumen(db, id);
  });
}

export function ambilDokumen(db, id) {
  const d = db.prepare('SELECT d.*, p.nama AS pemasok FROM dokumen_keluar d LEFT JOIN pemasok p ON p.id = d.pemasok_id WHERE d.id = ?').get(id);
  if (!d) throw new GalatPengguna(404, 'Dokumen tidak ditemukan');
  const r = JSON.parse(d.rincian_json);
  return { id: d.id, nomor: d.nomor, jenis: d.jenis, tanggal: d.tanggal, pemasok: d.pemasok, alasan: d.alasan,
    saksi: r.saksi ?? [], metode: r.metode ?? '', item: r.item ?? [], totalNilai: d.total_nilai, dibuatPada: d.dibuat_pada, dibuatOleh: d.dibuat_nama };
}

export function daftarDokumen(db) {
  return db.prepare('SELECT id FROM dokumen_keluar ORDER BY id DESC LIMIT 100').all().map((d) => ambilDokumen(db, d.id));
}
