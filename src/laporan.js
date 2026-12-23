// Laporan dan kartu stok. Semua angka uang dalam rupiah bulat; kuantitas dalam satuan terkecil.
import { GalatPengguna, ambilProduk, daftarProduk, muatKotak, ambilTanggalSimulasi, tanggalValid } from './repo.js';
import { totalButir, layak } from './domain/stok.js';
import { tanggalHariIni } from './gudang.js';

const tambahHari = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const selisihHari = (a, b) => Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000);

// Transaksi dicap jam asli, juga di sandbox. Jadi periode bawaan memakai hari ini, bukan tanggal simulasi.
function periode(masukan) {
  const hariIni = tanggalHariIni();
  const dari = masukan?.dari || tambahHari(hariIni, -29);
  const sampai = masukan?.sampai || hariIni;
  if (!tanggalValid(dari) || !tanggalValid(sampai) || dari > sampai) {
    throw new GalatPengguna(400, 'Periode tidak valid', [{ kolom: 'dari', pesan: 'Tanggal awal harus sebelum atau sama dengan tanggal akhir' }]);
  }
  return { dari, sampai };
}

/* ---------- Penjualan, pemasukan, dan laba kotor ---------- */
export function laporanPenjualan(db, masukan) {
  const { dari, sampai } = periode(masukan);
  const DALAM = "status = 'selesai' AND date(disimpan_pada, 'localtime') BETWEEN ? AND ?";
  const hppPenjualan = `(SELECT COALESCE(SUM(r.hpp), 0) FROM rincian_penjualan r JOIN baris_penjualan b ON b.id = r.baris_id WHERE b.penjualan_id = p.id)`;

  const ringkas = db.prepare(`
    SELECT COUNT(*) AS transaksi, COALESCE(SUM(total), 0) AS pendapatan, COALESCE(SUM(${hppPenjualan}), 0) AS hpp
    FROM penjualan p WHERE ${DALAM}`).get(dari, sampai);
  const retur = db.prepare(`
    SELECT COUNT(*) AS jumlah, COALESCE(SUM(p.total), 0) AS nilai FROM retur_penjualan rt JOIN penjualan p ON p.id = rt.penjualan_id
    WHERE date(rt.waktu, 'localtime') BETWEEN ? AND ?`).get(dari, sampai);

  const perHari = db.prepare(`
    SELECT date(disimpan_pada, 'localtime') AS hari, COUNT(*) AS transaksi, SUM(total) AS pendapatan, SUM(${hppPenjualan}) AS hpp
    FROM penjualan p WHERE ${DALAM} GROUP BY hari ORDER BY hari`).all(dari, sampai);

  const perProduk = db.prepare(`
    SELECT pr.id, pr.nama, pr.nama_tengah, pr.nama_kecil, pr.butir_per_strip,
      SUM(CASE b.satuan WHEN 'strip' THEN b.jumlah ELSE 0 END) AS qty_strip,
      SUM(CASE b.satuan WHEN 'butir' THEN b.jumlah ELSE 0 END) AS qty_butir,
      SUM(b.subtotal) AS pendapatan,
      SUM((SELECT COALESCE(SUM(r.hpp), 0) FROM rincian_penjualan r WHERE r.baris_id = b.id)) AS hpp
    FROM baris_penjualan b JOIN penjualan p ON p.id = b.penjualan_id JOIN produk pr ON pr.id = b.produk_id
    WHERE p.status = 'selesai' AND date(p.disimpan_pada, 'localtime') BETWEEN ? AND ?
    GROUP BY pr.id ORDER BY pendapatan DESC`).all(dari, sampai);

  const perPetugas = db.prepare(`
    SELECT COALESCE(dicatat_nama, '—') AS nama, COUNT(*) AS transaksi, SUM(total) AS pendapatan
    FROM penjualan p WHERE ${DALAM} GROUP BY nama ORDER BY pendapatan DESC`).all(dari, sampai);
  const perMetode = db.prepare(`
    SELECT metode_bayar AS metode, COUNT(*) AS transaksi, SUM(total) AS pendapatan
    FROM penjualan p WHERE ${DALAM} GROUP BY metode ORDER BY pendapatan DESC`).all(dari, sampai);

  const laba = (x) => ({ ...x, laba: x.pendapatan - x.hpp });
  return {
    dari, sampai,
    ringkasan: { ...laba(ringkas), retur, rataRata: ringkas.transaksi ? Math.round(ringkas.pendapatan / ringkas.transaksi) : 0 },
    perHari: perHari.map(laba),
    perProduk: perProduk.map((r) => laba({
      produkId: r.id, nama: r.nama, pendapatan: r.pendapatan, hpp: r.hpp,
      terjual: { strip: r.qty_strip, butir: r.qty_butir, labelStrip: r.nama_tengah, labelButir: r.nama_kecil },
    })),
    perPetugas,
    perMetode,
  };
}

/* ---------- Kedaluwarsa ---------- */
export function laporanKedaluwarsa(db, masukan) {
  const hari = Number(masukan?.hari ?? 180);
  if (!Number.isInteger(hari) || hari < 0 || hari > 3650) throw new GalatPengguna(400, 'Rentang hari tidak valid');
  const tanggal = ambilTanggalSimulasi(db);
  const batas = tambahHari(tanggal, hari);
  const baris = [];
  for (const p of daftarProduk(db)) {
    for (const k of muatKotak(db, p.id)) {
      const sisa = totalButir(k, p);
      if (sisa === 0 || k.kedaluwarsa > batas) continue;
      baris.push({
        produk: p.nama, penanda: k.penanda, lot: k.lot, kedaluwarsa: k.kedaluwarsa, rak: k.rak,
        sisaButir: sisa, labelButir: p.satuan.butir,
        sisaHari: selisihHari(tanggal, k.kedaluwarsa),
        status: layak(k, tanggal) ? 'segera' : 'lewat',
        nilai: Math.round((k.hargaBeli * sisa) / (p.stripPerKotak * p.butirPerStrip)),
      });
    }
  }
  baris.sort((a, b) => a.kedaluwarsa.localeCompare(b.kedaluwarsa));
  return {
    tanggal, hari, batas, baris,
    total: {
      lewat: baris.filter((b) => b.status === 'lewat').reduce((n, b) => n + b.nilai, 0),
      segera: baris.filter((b) => b.status === 'segera').reduce((n, b) => n + b.nilai, 0),
    },
  };
}

/* ---------- Persediaan dan defekta (stok di bawah minimum) ---------- */
export function laporanPersediaan(db) {
  const tanggal = ambilTanggalSimulasi(db);
  const produk = daftarProduk(db).map((p) => {
    let butirLayak = 0;
    let butirTidakLayak = 0;
    let nilaiHpp = 0;
    for (const k of muatKotak(db, p.id)) {
      const sisa = totalButir(k, p);
      if (layak(k, tanggal)) butirLayak += sisa; else butirTidakLayak += sisa;
      nilaiHpp += (k.hargaBeli * sisa) / (p.stripPerKotak * p.butirPerStrip);
    }
    const stokTengah = Math.floor(butirLayak / p.butirPerStrip);
    const kurang = Math.max(0, p.stokMinimum - stokTengah);
    return {
      produkId: p.id, nama: p.nama, golongan: p.golongan, satuan: p.satuan,
      butirLayak, butirTidakLayak, stokTengah, stokMinimum: p.stokMinimum,
      nilaiHpp: Math.round(nilaiHpp),
      nilaiJual: stokTengah * p.hargaJual.strip + (butirLayak % p.butirPerStrip) * p.hargaJual.butir,
      defekta: p.stokMinimum > 0 && stokTengah < p.stokMinimum,
      saranPesanKemasan: kurang ? Math.ceil(kurang / p.stripPerKotak) : 0,
    };
  });
  return {
    tanggal,
    produk,
    defekta: produk.filter((p) => p.defekta),
    total: { nilaiHpp: produk.reduce((n, p) => n + p.nilaiHpp, 0), nilaiJual: produk.reduce((n, p) => n + p.nilaiJual, 0) },
  };
}

/* ---------- Kartu stok per produk ---------- */
// Masuk per kotak direkonstruksi = isi sekarang + keluar − retur, sehingga saldo akhir selalu sama dengan rak.
export function kartuStok(db, produkId, masukan = {}) {
  const p = ambilProduk(db, produkId);
  const kotak = muatKotak(db, produkId);
  if (masukan.tolakBilaTerkunci && kotak.some((k) => k.terkunci)) {
    throw new GalatPengguna(409, 'Kartu stok produk ini ditutup selama stok opname berjalan agar hitungan tetap buta.');
  }
  const keluar = db.prepare(`
    SELECT p.disimpan_pada AS waktu, p.nomor, p.dicatat_nama AS oleh, r.kotak_id, r.penanda_kotak, r.lot, r.butir
    FROM rincian_penjualan r JOIN baris_penjualan b ON b.id = r.baris_id JOIN penjualan p ON p.id = b.penjualan_id
    WHERE b.produk_id = ?`).all(produkId);
  const retur = db.prepare(`
    SELECT rt.waktu, p.nomor, rt.oleh_nama AS oleh, r.kotak_id, r.penanda_kotak, r.lot, r.butir
    FROM retur_penjualan rt JOIN penjualan p ON p.id = rt.penjualan_id
    JOIN baris_penjualan b ON b.penjualan_id = p.id JOIN rincian_penjualan r ON r.baris_id = b.id
    WHERE b.produk_id = ?`).all(produkId);
  const mutasi = db.prepare('SELECT * FROM mutasi_stok WHERE produk_id = ? ORDER BY id').all(produkId);
  const faktur = new Map(db.prepare(`
    SELECT f.id, f.nomor, ps.nama AS pemasok FROM faktur f JOIN pemasok ps ON ps.id = f.pemasok_id`).all().map((f) => [f.id, f]));

  const entri = [];
  for (const k of kotak) {
    const kel = keluar.filter((x) => x.kotak_id === k.id).reduce((n, x) => n + x.butir, 0);
    const ret = retur.filter((x) => x.kotak_id === k.id).reduce((n, x) => n + x.butir, 0);
    const mut = mutasi.filter((x) => x.kotak_id === k.id).reduce((n, x) => n + x.butir, 0);
    const f = faktur.get(k.fakturId);
    entri.push({
      waktu: k.diterimaPada, jenis: 'masuk', referensi: f ? `Faktur ${f.nomor} · ${f.pemasok}` : 'Penerimaan',
      penanda: k.penanda, lot: k.lot, kedaluwarsa: k.kedaluwarsa, masuk: totalButir(k, p) + kel - ret - mut, keluar: 0,
    });
  }
  for (const x of keluar) entri.push({ waktu: x.waktu, jenis: 'jual', referensi: x.nomor, oleh: x.oleh, penanda: x.penanda_kotak, lot: x.lot, masuk: 0, keluar: x.butir });
  for (const x of retur) entri.push({ waktu: x.waktu, jenis: 'retur', referensi: x.nomor, oleh: x.oleh, penanda: x.penanda_kotak, lot: x.lot, masuk: x.butir, keluar: 0 });
  const kotakId = new Map(kotak.map((k) => [k.id, k]));
  for (const m of mutasi) {
    const k = kotakId.get(m.kotak_id);
    entri.push({
      waktu: m.waktu, jenis: m.jenis, referensi: m.referensi + (m.alasan ? ` · ${m.alasan}` : ''), oleh: m.oleh_nama,
      penanda: k?.penanda ?? '', lot: k?.lot ?? '', masuk: Math.max(m.butir, 0), keluar: Math.max(-m.butir, 0),
    });
  }
  entri.sort((a, b) => a.waktu.localeCompare(b.waktu) || (a.jenis === 'masuk' ? -1 : 1));

  const lokal = (iso) => new Date(iso).toLocaleDateString('sv-SE');
  const { dari, sampai } = masukan;
  let saldo = 0;
  let saldoAwal = 0;
  let saldoAkhirPeriode = 0;
  const baris = [];
  for (const e of entri) {
    saldo += e.masuk - e.keluar;
    if (dari && lokal(e.waktu) < dari) { saldoAwal = saldo; saldoAkhirPeriode = saldo; continue; }
    if (sampai && lokal(e.waktu) > sampai) continue;
    saldoAkhirPeriode = saldo;
    baris.push({ ...e, saldo });
  }
  return {
    produk: { id: p.id, nama: p.nama, satuan: p.satuan, butirPerStrip: p.butirPerStrip },
    saldoAwal,
    baris,
    saldoAkhirPeriode,
    saldoAkhir: kotak.reduce((n, k) => n + totalButir(k, p), 0),
  };
}

/* ---------- Telusur lot (penarikan obat) ---------- */
// Nomor lot bisa sama di produk berbeda, jadi hasil dikelompokkan per produk.
export function telusurLot(db, masukan) {
  const lot = typeof masukan?.lot === 'string' ? masukan.lot.trim() : '';
  if (!lot) throw new GalatPengguna(400, 'Isi nomor lot', [{ kolom: 'lot', pesan: 'Isi nomor lot' }]);
  const tanggal = ambilTanggalSimulasi(db);
  const produk = db.prepare('SELECT DISTINCT produk_id AS id FROM kotak WHERE lot = ? COLLATE NOCASE ORDER BY produk_id').all(lot).map(({ id }) => {
    const p = ambilProduk(db, id);
    const sumber = new Map(db.prepare(`
      SELECT k.id, f.nomor AS faktur, ps.nama AS pemasok,
        (SELECT group_concat(DISTINCT m.referensi) FROM mutasi_stok m WHERE m.kotak_id = k.id AND m.jenis IN ('retur_pemasok', 'pemusnahan')) AS dokumen
      FROM kotak k LEFT JOIN faktur f ON f.id = k.faktur_id LEFT JOIN pemasok ps ON ps.id = f.pemasok_id
      WHERE k.produk_id = ? AND k.lot = ? COLLATE NOCASE`).all(id, lot).map((s) => [s.id, s]));
    const milikLot = muatKotak(db, id).filter((k) => sumber.has(k.id));
    if (masukan.tolakBilaTerkunci && milikLot.some((k) => k.terkunci)) {
      throw new GalatPengguna(409, 'Lot ini berada di lokasi yang sedang stok opname. Minta apoteker menelusurinya, agar hitungan tetap buta.');
    }
    const kotak = milikLot.map((k) => {
      const { faktur, pemasok, dokumen } = sumber.get(k.id);
      return { penanda: k.penanda, lot: k.lot, kedaluwarsa: k.kedaluwarsa, layak: layak(k, tanggal), rak: k.rak,
        sisaButir: totalButir(k, p), diterimaPada: k.diterimaPada, faktur, pemasok, dokumen };
    });
    const struk = db.prepare(`
      SELECT p.nomor, p.disimpan_pada, p.status, p.resep_json, SUM(r.butir) AS butir, group_concat(DISTINCT r.penanda_kotak) AS penanda
      FROM rincian_penjualan r JOIN kotak k ON k.id = r.kotak_id JOIN baris_penjualan b ON b.id = r.baris_id JOIN penjualan p ON p.id = b.penjualan_id
      WHERE k.produk_id = ? AND k.lot = ? COLLATE NOCASE GROUP BY p.id ORDER BY p.id DESC`).all(id, lot)
      .map((s) => ({ nomor: s.nomor, waktu: s.disimpan_pada, status: s.status, butir: s.butir, penanda: s.penanda.split(','),
        resep: s.resep_json ? JSON.parse(s.resep_json) : null }));
    return {
      produkId: p.id, nama: p.nama, satuan: p.satuan.butir, kotak, struk,
      sisaButir: kotak.reduce((n, k) => n + k.sisaButir, 0),
      // Struk yang diretur sudah kembali ke rak, jadi tidak lagi di tangan pembeli.
      terjualButir: struk.filter((s) => s.status === 'selesai').reduce((n, s) => n + s.butir, 0),
    };
  });
  const mirip = produk.length ? [] : db.prepare('SELECT DISTINCT lot FROM kotak WHERE instr(lower(lot), lower(?)) ORDER BY lot LIMIT 5').all(lot).map((r) => r.lot);
  return { lot, produk, mirip };
}

/* ---------- Mutasi narkotika & psikotropika (bahan pelaporan SIPNAP) ---------- */
export const GOLONGAN_DIAWASI = ['psikotropika', 'narkotika'];

export function laporanMutasi(db, masukan) {
  const bulan = masukan?.bulan || tanggalHariIni().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(bulan)) throw new GalatPengguna(400, 'Bulan harus berformat YYYY-MM');
  const dari = `${bulan}-01`;
  const sampai = tambahHari(`${tambahHari(dari, 32).slice(0, 7)}-01`, -1);
  const produk = daftarProduk(db).filter((p) => GOLONGAN_DIAWASI.includes(p.golongan)).map((p) => {
    const k = kartuStok(db, p.id, { dari, sampai });
    const jumlah = (jenis, arah) => k.baris.filter((b) => b.jenis === jenis).reduce((n, b) => n + b[arah], 0);
    const m = {
      saldoAwal: k.saldoAwal,
      masuk: jumlah('masuk', 'masuk'),
      returPenjualan: jumlah('retur', 'masuk'),
      penyesuaianTambah: jumlah('penyesuaian', 'masuk'),
      keluarResep: jumlah('jual', 'keluar'),
      penyesuaianKurang: jumlah('penyesuaian', 'keluar'),
      returPemasok: jumlah('retur_pemasok', 'keluar'),
      pemusnahan: jumlah('pemusnahan', 'keluar'),
      saldoAkhir: k.saldoAkhirPeriode,
    };
    const hitung = m.saldoAwal + m.masuk + m.returPenjualan + m.penyesuaianTambah
      - m.keluarResep - m.penyesuaianKurang - m.returPemasok - m.pemusnahan;
    const resep = db.prepare(`
      SELECT p.nomor, p.disimpan_pada, p.resep_json, p.status, b.jumlah, b.satuan,
        (SELECT SUM(r.butir) FROM rincian_penjualan r WHERE r.baris_id = b.id) AS butir
      FROM baris_penjualan b JOIN penjualan p ON p.id = b.penjualan_id
      WHERE b.produk_id = ? AND date(p.disimpan_pada, 'localtime') BETWEEN ? AND ? ORDER BY p.id`).all(p.id, dari, sampai)
      .map((r) => ({ nomor: r.nomor, waktu: r.disimpan_pada, status: r.status, butir: r.butir, resep: r.resep_json ? JSON.parse(r.resep_json) : null }));
    return {
      produkId: p.id, nama: p.nama, golongan: p.golongan, satuan: p.satuan.butir,
      ...m,
      seimbang: hitung === m.saldoAkhir,
      pemasukan: k.baris.filter((b) => b.jenis === 'masuk').map((b) => ({ waktu: b.waktu, referensi: b.referensi, penanda: b.penanda, lot: b.lot, butir: b.masuk })),
      pengeluaran: resep,
      lain: k.baris.filter((b) => ['penyesuaian', 'retur_pemasok', 'pemusnahan'].includes(b.jenis))
        .map((b) => ({ waktu: b.waktu, jenis: b.jenis, referensi: b.referensi, penanda: b.penanda, masuk: b.masuk, keluar: b.keluar })),
    };
  });
  return { bulan, dari, sampai, produk, seimbang: produk.every((p) => p.seimbang) };
}
