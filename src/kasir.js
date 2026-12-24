// Kasir: struk berisi banyak baris produk, masing-masing dengan rincian asal per kotak (P4–P6),
// harga jual, resep untuk obat keras ke atas, pembayaran, dan retur sebagai transaksi pembalik.
import { transaksi } from './db.js';
import { GalatPengguna, ambilProduk, daftarProduk, muatKotak, ambilTanggalSimulasi, tanggalValid } from './repo.js';
import {
  SATUAN, usulkanAlokasi, periksaRincian, terapkanRincian, kapasitas, alasanDilewati, bentukKemasan,
  kembalikanKeKotak, totalButir,
} from './domain/stok.js';

export const WAJIB_RESEP = ['keras', 'oot', 'psikotropika', 'narkotika'];
export const WAJIB_PASIEN = ['psikotropika', 'narkotika'];
export const METODE_BAYAR = { tunai: 'Tunai', nontunai: 'Non-tunai (transfer/QRIS/kartu)' };

function periksaPesanan({ produkId, jumlah, satuan } = {}, baris = null) {
  const awal = baris === null ? '' : `baris.${baris}.`;
  const galat = [];
  if (!Number.isInteger(produkId)) galat.push({ kolom: `${awal}produkId`, baris, pesan: 'Pilih produk' });
  if (!Number.isInteger(jumlah) || jumlah <= 0) galat.push({ kolom: `${awal}jumlah`, baris, pesan: 'Jumlah harus bilangan bulat positif' });
  if (!SATUAN.includes(satuan)) galat.push({ kolom: `${awal}satuan`, baris, pesan: 'Pilih satuan' });
  if (galat.length) throw new GalatPengguna(400, 'Pesanan belum lengkap', galat);
}

function periksaEcer(produk, satuan) {
  if (satuan === 'butir' && !produk.bisaEcer) {
    throw new GalatPengguna(400, `${produk.nama} tidak dijual per ${produk.satuan.butir}`,
      [{ kolom: 'satuan', pesan: `Pilih ${produk.satuan.strip}` }]);
  }
}

const hargaSatuan = (produk, satuan) => (satuan === 'strip' ? produk.hargaJual.strip : produk.hargaJual.butir);

// Semua kotak produk beserta kapasitasnya untuk satuan pesanan (bahan koreksi asal).
function daftarSumber(kotak, produk, { satuan, tanggalSimulasi }) {
  return kotak.map((k) => {
    const alasan = alasanDilewati(k, produk, { satuan, tanggalSimulasi });
    return {
      penanda: k.penanda, lot: k.lot, kedaluwarsa: k.kedaluwarsa, rak: k.rak,
      kapasitas: alasan ? 0 : kapasitas(k, produk, satuan),
      bentuk: k.terkunci ? null : bentukKemasan(k),
      bisaDipilih: !alasan,
      alasan,
    };
  });
}

function ringkasKotak(k) {
  return { penanda: k.penanda, stripUtuh: k.stripUtuh, stripTerbuka: k.stripTerbuka.map(({ penanda, sisaButir }) => ({ penanda, sisaButir })) };
}

const normalRincian = (rincian) => (Array.isArray(rincian) ? rincian.map((r) => ({ penanda: r?.penanda, jumlah: r?.jumlah })) : rincian);

// Format baru: { baris: [...] }. Format lama (satu produk di tingkat atas) tetap diterima.
function daftarBaris(masukan) {
  if (Array.isArray(masukan?.baris)) {
    if (!masukan.baris.length) throw new GalatPengguna(400, 'Struk belum berisi produk');
    return masukan.baris;
  }
  return [{ produkId: masukan?.produkId, jumlah: masukan?.jumlah, satuan: masukan?.satuan, rincian: masukan?.rincian }];
}

// Produk untuk pencarian kasir, beserta stok yang boleh dijual (bukan gudang, opname, atau kedaluwarsa).
export function produkKasir(db) {
  const tanggalSimulasi = ambilTanggalSimulasi(db);
  return daftarProduk(db).map((p) => {
    const layak = muatKotak(db, p.id).filter((k) => !alasanDilewati(k, p, { tanggalSimulasi }));
    return { ...p, stok: {
      strip: layak.reduce((n, k) => n + k.stripUtuh, 0),
      butir: layak.reduce((n, k) => n + totalButir(k, p), 0),
    } };
  });
}

// Stok setelah dikurangi baris lain di struk yang sama. Rincian yang belum benar dilewati.
function kurangiBarisLain(kotak, produk, sebelumnya, tanggalSimulasi) {
  return (Array.isArray(sebelumnya) ? sebelumnya : []).reduce((sisa, b) => {
    const { satuan } = b ?? {};
    const rincian = normalRincian(b?.rincian);
    const jumlah = Array.isArray(rincian) ? rincian.reduce((n, r) => n + r.jumlah, 0) : 0;
    if (periksaRincian(sisa, produk, { satuan, jumlah, tanggalSimulasi, rincian }).length) return sisa;
    return terapkanRincian(sisa, produk, { satuan, rincian, waktu: new Date().toISOString() }).kotakSesudah;
  }, kotak);
}

// P4: usulan FEFO satu baris tanpa menulis apa pun.
// sebelumnya: [{ satuan, rincian }] baris produk yang sama di atas baris ini.
export function usulan(db, masukan) {
  periksaPesanan(masukan ?? {});
  const { produkId, jumlah, satuan, sebelumnya } = masukan;
  const produk = ambilProduk(db, produkId);
  periksaEcer(produk, satuan);
  const tanggalSimulasi = ambilTanggalSimulasi(db);
  const kotak = kurangiBarisLain(muatKotak(db, produkId), produk, sebelumnya, tanggalSimulasi);
  const u = usulkanAlokasi(kotak, produk, { satuan, jumlah, tanggalSimulasi });
  return {
    produk, jumlah, satuan, tanggalSimulasi,
    hargaSatuan: hargaSatuan(produk, satuan),
    subtotal: hargaSatuan(produk, satuan) * jumlah,
    ...u,
    cukup: u.kurang === 0,
    sumber: daftarSumber(kotak, produk, { satuan, tanggalSimulasi }),
  };
}

// Periksa dan terapkan semua baris secara berurutan pada satu salinan stok:
// dua baris produk yang sama berbagi kotak yang sama.
function hitungStruk(db, daftar, { tanggalSimulasi, waktu }) {
  const produkMap = new Map();
  const keadaan = new Map();
  return daftar.map((b, i) => {
    const produk = produkMap.get(b.produkId) ?? ambilProduk(db, b.produkId);
    produkMap.set(produk.id, produk);
    periksaEcer(produk, b.satuan);
    const kotak = keadaan.get(produk.id) ?? muatKotak(db, produk.id);
    const rincian = normalRincian(b.rincian);
    const usulanFefo = usulkanAlokasi(kotak, produk, { satuan: b.satuan, jumlah: b.jumlah, tanggalSimulasi }).rincian;
    const galat = periksaRincian(kotak, produk, { satuan: b.satuan, jumlah: b.jumlah, tanggalSimulasi, rincian })
      .map((g) => ({ ...g, barisStruk: i }));
    const harga = hargaSatuan(produk, b.satuan);
    const dasar = { indeks: i, produk, satuan: b.satuan, jumlah: b.jumlah, hargaSatuan: harga, subtotal: harga * b.jumlah, usulanFefo };
    if (galat.length) return { ...dasar, siap: false, galat, kotakSebelum: kotak };
    const hasil = terapkanRincian(kotak, produk, { satuan: b.satuan, rincian, waktu });
    keadaan.set(produk.id, hasil.kotakSesudah);
    return { ...dasar, siap: true, galat: [], rincian: hasil.rincian, kotakSebelum: kotak, kotakSesudah: hasil.kotakSesudah };
  });
}

function syaratResep(hasil) {
  const golongan = new Set(hasil.map((h) => h.produk.golongan));
  return {
    perluResep: WAJIB_RESEP.some((g) => golongan.has(g)),
    perluPasien: WAJIB_PASIEN.some((g) => golongan.has(g)),
    produkResep: hasil.filter((h) => WAJIB_RESEP.includes(h.produk.golongan)).map((h) => h.produk.nama),
  };
}

// Pratinjau seluruh struk: galat, perubahan kemasan, saldo sesudah, total. Tidak menulis apa pun.
export function pratinjau(db, masukan) {
  const daftar = daftarBaris(masukan);
  daftar.forEach((b, i) => periksaPesanan(b, daftar.length > 1 ? i : null));
  const hasil = hitungStruk(db, daftar, { tanggalSimulasi: ambilTanggalSimulasi(db), waktu: new Date().toISOString() });
  const baris = hasil.map((h) => ({
    siap: h.siap,
    galat: h.galat,
    hargaSatuan: h.hargaSatuan,
    subtotal: h.subtotal,
    rincian: h.rincian ?? [],
    saldoSesudah: h.siap ? h.rincian.map((r) => ringkasKotak(h.kotakSesudah.find((k) => k.penanda === r.penanda))) : [],
  }));
  return {
    ...(baris.length === 1 ? baris[0] : {}),
    siap: baris.every((b) => b.siap),
    baris,
    total: hasil.reduce((n, h) => n + h.subtotal, 0),
    ...syaratResep(hasil),
  };
}

function periksaResep(resep, { perluResep, perluPasien, produkResep }) {
  if (!perluResep) return null;
  const galat = [];
  const teks = (v) => (typeof v === 'string' ? v.trim() : '');
  const r = { nomor: teks(resep?.nomor), dokter: teks(resep?.dokter), tanggal: resep?.tanggal, pasien: teks(resep?.pasien), alamat: teks(resep?.alamat) };
  if (!r.nomor) galat.push({ kolom: 'resep.nomor', pesan: 'Isi nomor resep' });
  if (!r.dokter) galat.push({ kolom: 'resep.dokter', pesan: 'Isi nama dokter penulis resep' });
  if (!tanggalValid(r.tanggal)) galat.push({ kolom: 'resep.tanggal', pesan: 'Isi tanggal resep' });
  if (perluPasien && !r.pasien) galat.push({ kolom: 'resep.pasien', pesan: 'Isi nama pasien (wajib untuk psikotropika/narkotika)' });
  if (perluPasien && !r.alamat) galat.push({ kolom: 'resep.alamat', pesan: 'Isi alamat pasien (wajib untuk psikotropika/narkotika)' });
  if (galat.length) throw new GalatPengguna(400, `Resep wajib untuk ${produkResep.join(', ')}`, galat);
  return perluPasien ? r : { nomor: r.nomor, dokter: r.dokter, tanggal: r.tanggal };
}

function periksaBayar(pembayaran, total) {
  const metode = pembayaran?.metode ?? 'tunai';
  if (!(metode in METODE_BAYAR)) throw new GalatPengguna(400, 'Metode bayar tidak dikenal', [{ kolom: 'pembayaran.metode', pesan: 'Pilih metode bayar' }]);
  if (metode === 'nontunai') return { metode, dibayar: total };
  const dibayar = pembayaran?.dibayar ?? total;
  if (!Number.isInteger(dibayar) || dibayar < total) {
    throw new GalatPengguna(400, 'Uang yang dibayar kurang dari total', [{ kolom: 'pembayaran.dibayar', pesan: `Minimal ${total}` }]);
  }
  return { metode, dibayar };
}

const sidikDari = (daftar, resep, pembayaran) => JSON.stringify({
  baris: daftar.map((b) => ({ produkId: b.produkId, jumlah: b.jumlah, satuan: b.satuan, rincian: normalRincian(b.rincian) })),
  resep: resep ?? null,
  pembayaran: pembayaran ?? null,
});

const hppDari = (kotak, produk, butir) => Math.round((kotak.hargaBeli * butir) / (produk.stripPerKotak * produk.butirPerStrip));

// P5: simpan sekali. opsi.gagalSetelahRincian hanya untuk uji kegagalan di tengah (U6).
export function simpanPenjualan(db, masukan, opsi = {}) {
  const daftar = daftarBaris(masukan);
  daftar.forEach((b, i) => periksaPesanan(b, daftar.length > 1 ? i : null));
  const { kunciIdempoten } = masukan;
  if (typeof kunciIdempoten !== 'string' || !kunciIdempoten.trim() || kunciIdempoten.length > 100) {
    throw new GalatPengguna(400, 'Kunci idempoten wajib dikirim');
  }
  if (daftar.some((b) => !Array.isArray(b.rincian) || !b.rincian.length || b.rincian.some((r) => r?.dicocokkan !== true))) {
    throw new GalatPengguna(400, 'Pesanan masih draf: cocokkan setiap rincian dengan kotak fisik sebelum menyimpan');
  }
  const sidik = sidikDari(daftar, masukan.resep, masukan.pembayaran);

  return transaksi(db, () => {
    const lama = db.prepare('SELECT nomor, sidik FROM penjualan WHERE kunci_idempoten = ?').get(kunciIdempoten);
    if (lama) {
      if (lama.sidik !== sidik) throw new GalatPengguna(409, 'Kunci idempoten ini sudah dipakai untuk pesanan lain');
      return { ...ambilPenjualan(db, lama.nomor), diulang: true };
    }

    const waktu = new Date().toISOString();
    const hasil = hitungStruk(db, daftar, { tanggalSimulasi: ambilTanggalSimulasi(db), waktu });
    const galat = hasil.flatMap((h) => h.galat);
    if (galat.some((g) => g.jenis === 'input')) throw new GalatPengguna(400, 'Rincian asal belum benar', galat);
    if (galat.length) throw new GalatPengguna(409, 'Stok sumber berubah atau tidak layak. Cocokkan ulang rincian dengan rak.', galat);
    const tanpaHarga = hasil.filter((h) => !h.hargaSatuan).map((h) => h.produk.nama);
    if (tanpaHarga.length) throw new GalatPengguna(400, `Harga jual belum diisi: ${tanpaHarga.join(', ')}. Isi di Master data.`);

    const resep = periksaResep(masukan.resep, syaratResep(hasil));
    const total = hasil.reduce((n, h) => n + h.subtotal, 0);
    // Total yang dilihat kasir dan pembeli; berbeda bila harga diubah selagi struk terbuka.
    if (masukan.total !== undefined && masukan.total !== total) {
      throw new GalatPengguna(409, `Harga berubah: total sekarang Rp${total.toLocaleString('id-ID')}. Periksa total baru, lalu simpan lagi.`);
    }
    const bayar = periksaBayar(masukan.pembayaran, total);

    const { lastInsertRowid } = db.prepare(`
      INSERT INTO penjualan (kunci_idempoten, sidik, total, metode_bayar, dibayar, resep_json, disimpan_pada, dicatat_oleh, dicatat_nama)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(kunciIdempoten, sidik, total, bayar.metode, bayar.dibayar, resep ? JSON.stringify(resep) : null, waktu,
        opsi.oleh?.id ?? null, opsi.oleh?.nama ?? null);
    const penjualanId = Number(lastInsertRowid);
    const nomor = `TRX-${String(penjualanId).padStart(5, '0')}`;
    db.prepare('UPDATE penjualan SET nomor = ? WHERE id = ?').run(nomor, penjualanId);

    let ditulis = 0;
    for (const h of hasil) {
      const barisId = Number(db.prepare(`
        INSERT INTO baris_penjualan (penjualan_id, urutan, produk_id, jumlah, satuan, harga_satuan, subtotal, usulan_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(penjualanId, h.indeks + 1, h.produk.id, h.jumlah, h.satuan, h.hargaSatuan, h.subtotal, JSON.stringify(h.usulanFefo))
        .lastInsertRowid);
      const sesudah = new Map(h.kotakSesudah.map((k) => [k.penanda, k]));
      h.rincian.forEach((r, i) => {
        const k = sesudah.get(r.penanda);
        tulisKotak(db, k);
        const butir = h.satuan === 'strip' ? r.jumlah * h.produk.butirPerStrip : r.jumlah;
        db.prepare(`
          INSERT INTO rincian_penjualan
            (baris_id, urutan, kotak_id, penanda_kotak, lot, kedaluwarsa, rak, jumlah, satuan, butir, hpp, kemasan_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(barisId, i + 1, k.id, k.penanda, k.lot, k.kedaluwarsa, k.rak, r.jumlah, h.satuan, butir,
            hppDari(k, h.produk, butir), JSON.stringify({ ...r.kemasan, keterangan: r.keterangan }));
        ditulis += 1;
        if (opsi.gagalSetelahRincian === ditulis) throw new Error('Simulasi gagal di tengah penyimpanan');
      });
    }
    return { ...ambilPenjualan(db, nomor), diulang: false };
  });
}

export function tulisKotak(db, k) {
  db.prepare('UPDATE kotak SET strip_utuh = ?, strip_dibuka = ? WHERE id = ?').run(k.stripUtuh, k.jumlahStripDibuka, k.id);
  db.prepare('DELETE FROM strip_terbuka WHERE kotak_id = ?').run(k.id);
  const tambah = db.prepare('INSERT INTO strip_terbuka (kotak_id, penanda, sisa_butir, dibuka_pada) VALUES (?, ?, ?, ?)');
  for (const s of k.stripTerbuka) tambah.run(k.id, s.penanda, s.sisaButir, s.dibukaPada);
}

// Retur seluruh struk: isi kembali ke kotak asal (urutan terbalik), struk ditandai diretur. Tidak menghapus apa pun.
export function returPenjualan(db, nomor, masukan, oleh = null) {
  const alasan = typeof masukan?.alasan === 'string' ? masukan.alasan.trim() : '';
  if (alasan.length < 3) throw new GalatPengguna(400, 'Tulis alasan retur', [{ kolom: 'alasan', pesan: 'Alasan retur wajib diisi' }]);
  return transaksi(db, () => {
    const p = db.prepare('SELECT * FROM penjualan WHERE nomor = ?').get(nomor);
    if (!p) throw new GalatPengguna(404, `Transaksi ${nomor} tidak ditemukan`);
    if (p.status === 'diretur') throw new GalatPengguna(409, `${nomor} sudah diretur`);
    const waktu = new Date().toISOString();
    const rincian = db.prepare(`
      SELECT r.*, b.produk_id FROM rincian_penjualan r JOIN baris_penjualan b ON b.id = r.baris_id
      WHERE b.penjualan_id = ? ORDER BY b.urutan DESC, r.urutan DESC`).all(p.id);
    // Kotak yang sudah keluar fisik (retur ke PBF/dimusnahkan) setelah penjualan ini tidak boleh diisi lagi.
    const keluar = db.prepare(`
      SELECT DISTINCT k.penanda, m.referensi FROM mutasi_stok m JOIN kotak k ON k.id = m.kotak_id
      WHERE m.kotak_id IN (SELECT kotak_id FROM rincian_penjualan r JOIN baris_penjualan b ON b.id = r.baris_id WHERE b.penjualan_id = ?)
        AND m.jenis IN ('retur_pemasok', 'pemusnahan') AND m.waktu > ?`).all(p.id, p.disimpan_pada);
    if (keluar.length) {
      throw new GalatPengguna(409, `Kotak ${keluar.map((x) => `${x.penanda} (${x.referensi})`).join(', ')} sudah keluar dari apotek. `
        + 'Barang yang dikembalikan pembeli dicatat sebagai penerimaan baru, bukan retur ke kotak lama.');
    }
    const keadaan = new Map();
    for (const r of rincian) {
      const produk = ambilProduk(db, r.produk_id);
      const kotak = keadaan.get(r.kotak_id) ?? muatKotak(db, r.produk_id).find((k) => k.id === r.kotak_id);
      if (kotak.terkunci) throw new GalatPengguna(409, `Kotak ${kotak.penanda} berada di lokasi ${kotak.rak} yang sedang stok opname. Retur setelah opname selesai.`);
      const kembali = kembalikanKeKotak(kotak, produk, { satuan: r.satuan, kemasan: JSON.parse(r.kemasan_json), waktu });
      keadaan.set(r.kotak_id, kembali);
      tulisKotak(db, kembali);
    }
    db.prepare('INSERT INTO retur_penjualan (penjualan_id, alasan, waktu, oleh_id, oleh_nama) VALUES (?, ?, ?, ?, ?)')
      .run(p.id, alasan, waktu, oleh?.id ?? null, oleh?.nama ?? null);
    db.prepare("UPDATE penjualan SET status = 'diretur' WHERE id = ?").run(p.id);
    return ambilPenjualan(db, nomor);
  });
}

// P6: dari nomor transaksi ke struk, rincian per kotak, pembayaran, resep, dan retur.
export function ambilPenjualan(db, nomor) {
  const p = db.prepare('SELECT * FROM penjualan WHERE nomor = ?').get(nomor);
  if (!p) throw new GalatPengguna(404, `Transaksi ${nomor} tidak ditemukan`);
  const kunci = (xs) => xs.map((r) => `${r.penanda}:${r.jumlah}`).join(',');
  const baris = db.prepare(`
    SELECT b.*, pr.nama AS produk_nama, pr.nama_tengah, pr.nama_kecil, pr.golongan
    FROM baris_penjualan b JOIN produk pr ON pr.id = b.produk_id WHERE b.penjualan_id = ? ORDER BY b.urutan`).all(p.id)
    .map((b) => {
      const label = (s) => (s === 'strip' ? b.nama_tengah : b.nama_kecil);
      const rincian = db.prepare('SELECT * FROM rincian_penjualan WHERE baris_id = ? ORDER BY urutan').all(b.id).map((r) => {
        const kemasan = JSON.parse(r.kemasan_json);
        return {
          penanda: r.penanda_kotak, lot: r.lot, kedaluwarsa: r.kedaluwarsa, rak: r.rak, jumlah: r.jumlah,
          satuan: r.satuan, satuanLabel: label(r.satuan), butir: r.butir, hpp: r.hpp, keterangan: kemasan.keterangan, kemasan,
        };
      });
      const usulanFefo = JSON.parse(b.usulan_json);
      return {
        produkId: b.produk_id, produk: b.produk_nama, golongan: b.golongan, jumlah: b.jumlah, satuan: b.satuan,
        satuanLabel: label(b.satuan), hargaSatuan: b.harga_satuan, subtotal: b.subtotal,
        rincian, usulanFefo, dikoreksi: kunci(usulanFefo) !== kunci(rincian),
      };
    });
  const retur = db.prepare('SELECT * FROM retur_penjualan WHERE penjualan_id = ?').get(p.id);
  return {
    nomor: p.nomor,
    disimpanPada: p.disimpan_pada,
    dicatatOleh: p.dicatat_nama,
    status: p.status,
    total: p.total,
    metodeBayar: p.metode_bayar,
    dibayar: p.dibayar,
    kembalian: p.dibayar - p.total,
    resep: p.resep_json ? JSON.parse(p.resep_json) : null,
    retur: retur ? { alasan: retur.alasan, waktu: retur.waktu, oleh: retur.oleh_nama } : null,
    struk: baris.map(({ produkId, produk, jumlah, satuan, satuanLabel, hargaSatuan: h, subtotal }) =>
      ({ produkId, produk, jumlah, satuan, satuanLabel, hargaSatuan: h, subtotal })),
    baris,
    // Ringkasan lintas baris (kompatibel dengan tampilan satu produk).
    produk: baris[0] ? { id: baris[0].produkId, nama: baris[0].produk } : null,
    rincian: baris.flatMap((b) => b.rincian),
    usulanFefo: baris.flatMap((b) => b.usulanFefo),
    dikoreksi: baris.some((b) => b.dikoreksi),
  };
}

// Tanpa saringan: 200 struk terbaru. Teks dicari di nomor struk, nama obat, lot, dan penanda kotak.
export function daftarPenjualan(db, { cari = '', dari, sampai } = {}) {
  for (const [kolom, t] of [['dari', dari], ['sampai', sampai]]) {
    if (t && !tanggalValid(t)) throw new GalatPengguna(400, 'Tanggal tidak valid', [{ kolom, pesan: 'Tanggal tidak valid' }]);
  }
  if (dari && sampai && dari > sampai) throw new GalatPengguna(400, 'Tanggal awal harus sebelum atau sama dengan tanggal akhir', [{ kolom: 'dari', pesan: 'Tanggal awal melewati tanggal akhir' }]);
  // disimpan_pada berupa UTC, sedangkan tanggal yang dipilih adalah tanggal setempat.
  const awalHari = (ymd, tambah = 0) => { const d = new Date(`${ymd}T00:00:00`); d.setDate(d.getDate() + tambah); return d.toISOString(); };
  const syarat = [];
  const nilai = [];
  if (dari) { syarat.push('p.disimpan_pada >= ?'); nilai.push(awalHari(dari)); }
  if (sampai) { syarat.push('p.disimpan_pada < ?'); nilai.push(awalHari(sampai, 1)); }
  const kata = cari.trim().toLowerCase();
  if (kata) {
    syarat.push(`(instr(lower(p.nomor), ?) OR EXISTS (
      SELECT 1 FROM baris_penjualan b JOIN produk pr ON pr.id = b.produk_id JOIN rincian_penjualan r ON r.baris_id = b.id
      WHERE b.penjualan_id = p.id AND (instr(lower(pr.nama), ?) OR instr(lower(pr.nama_generik), ?) OR instr(lower(r.lot), ?) OR instr(lower(r.penanda_kotak), ?))))`);
    nilai.push(kata, kata, kata, kata, kata);
  }
  return db.prepare(`
    SELECT p.nomor, p.disimpan_pada, p.total, p.status, p.dicatat_nama,
      (SELECT group_concat(x, ', ') FROM (
        SELECT pr.nama || ' ' || b.jumlah || ' ' || CASE b.satuan WHEN 'strip' THEN pr.nama_tengah ELSE pr.nama_kecil END AS x
        FROM baris_penjualan b JOIN produk pr ON pr.id = b.produk_id WHERE b.penjualan_id = p.id ORDER BY b.urutan)) AS isi,
      (SELECT group_concat(penanda_kotak || ' ' || r.jumlah, ', ') FROM rincian_penjualan r
        JOIN baris_penjualan b ON b.id = r.baris_id WHERE b.penjualan_id = p.id) AS asal
    FROM penjualan p ${syarat.length ? `WHERE ${syarat.join(' AND ')}` : ''} ORDER BY p.id DESC LIMIT 200`).all(...nilai)
    .map((r) => ({
      nomor: r.nomor, disimpanPada: r.disimpan_pada, total: r.total, status: r.status,
      isi: r.isi, asal: r.asal, dicatatOleh: r.dicatat_nama,
    }));
}
