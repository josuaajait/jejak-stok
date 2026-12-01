import { transaksi } from './db.js';
import { GalatPengguna, ambilProduk, muatKotak, ambilTanggalSimulasi } from './repo.js';
import {
  SATUAN, usulkanAlokasi, periksaRincian, terapkanRincian, kapasitas, alasanDilewati, bentukKemasan,
} from './domain/stok.js';

function periksaPesanan({ produkId, jumlah, satuan }) {
  const galat = [];
  if (!Number.isInteger(produkId)) galat.push({ kolom: 'produkId', pesan: 'Pilih produk' });
  if (!Number.isInteger(jumlah) || jumlah <= 0) galat.push({ kolom: 'jumlah', pesan: 'Jumlah harus bilangan bulat positif' });
  if (!SATUAN.includes(satuan)) galat.push({ kolom: 'satuan', pesan: 'Pilih satuan strip atau butir' });
  if (galat.length) throw new GalatPengguna(400, 'Pesanan belum lengkap', galat);
}

// Semua kotak produk beserta kapasitasnya untuk satuan pesanan (bahan koreksi asal).
function daftarSumber(kotak, produk, { satuan, tanggalSimulasi }) {
  return kotak.map((k) => {
    const alasan = alasanDilewati(k, produk, { satuan, tanggalSimulasi });
    return {
      penanda: k.penanda, lot: k.lot, kedaluwarsa: k.kedaluwarsa, rak: k.rak,
      kapasitas: alasan ? 0 : kapasitas(k, produk, satuan),
      bentuk: bentukKemasan(k),
      bisaDipilih: !alasan,
      alasan,
    };
  });
}

function ringkasKotak(k) {
  return { penanda: k.penanda, stripUtuh: k.stripUtuh, stripTerbuka: k.stripTerbuka.map(({ penanda, sisaButir }) => ({ penanda, sisaButir })) };
}

// P4: usulan FEFO tanpa menulis apa pun.
export function usulan(db, masukan) {
  periksaPesanan(masukan ?? {});
  const { produkId, jumlah, satuan } = masukan;
  const produk = ambilProduk(db, produkId);
  const kotak = muatKotak(db, produkId);
  const tanggalSimulasi = ambilTanggalSimulasi(db);
  const u = usulkanAlokasi(kotak, produk, { satuan, jumlah, tanggalSimulasi });
  return {
    produk, jumlah, satuan, tanggalSimulasi,
    ...u,
    cukup: u.kurang === 0,
    sumber: daftarSumber(kotak, produk, { satuan, tanggalSimulasi }),
  };
}

// Pratinjau rincian aktual: galat, perubahan kemasan, dan saldo sesudah. Tidak menulis apa pun.
export function pratinjau(db, masukan) {
  periksaPesanan(masukan ?? {});
  const { produkId, jumlah, satuan, rincian } = masukan;
  const produk = ambilProduk(db, produkId);
  const kotak = muatKotak(db, produkId);
  const tanggalSimulasi = ambilTanggalSimulasi(db);
  const galat = periksaRincian(kotak, produk, { satuan, jumlah, tanggalSimulasi, rincian: normalRincian(rincian) });
  if (galat.length) return { siap: false, galat };
  const hasil = terapkanRincian(kotak, produk, { satuan, rincian: normalRincian(rincian), waktu: new Date().toISOString() });
  return {
    siap: true,
    galat: [],
    rincian: hasil.rincian,
    saldoSesudah: hasil.rincian.map((r) => ringkasKotak(hasil.kotakSesudah.find((k) => k.penanda === r.penanda))),
  };
}

const normalRincian = (rincian) => (Array.isArray(rincian) ? rincian.map((r) => ({ penanda: r?.penanda, jumlah: r?.jumlah })) : rincian);
const sidikDari = ({ produkId, jumlah, satuan, rincian }) =>
  JSON.stringify({ produkId, jumlah, satuan, rincian: normalRincian(rincian) });

// P5: simpan sekali. opsi.gagalSetelahRincian hanya untuk uji kegagalan di tengah (U6).
export function simpanPenjualan(db, masukan, opsi = {}) {
  periksaPesanan(masukan ?? {});
  const { kunciIdempoten, produkId, jumlah, satuan, rincian } = masukan;
  if (typeof kunciIdempoten !== 'string' || !kunciIdempoten.trim() || kunciIdempoten.length > 100) {
    throw new GalatPengguna(400, 'Kunci idempoten wajib dikirim');
  }
  if (!Array.isArray(rincian) || rincian.length === 0 || rincian.some((r) => r?.dicocokkan !== true)) {
    throw new GalatPengguna(400, 'Pesanan masih draf: cocokkan setiap rincian dengan kotak fisik sebelum menyimpan');
  }
  const sidik = sidikDari(masukan);

  return transaksi(db, () => {
    const lama = db.prepare('SELECT nomor, sidik FROM penjualan WHERE kunci_idempoten = ?').get(kunciIdempoten);
    if (lama) {
      if (lama.sidik !== sidik) throw new GalatPengguna(409, 'Kunci idempoten ini sudah dipakai untuk pesanan lain');
      return { ...ambilPenjualan(db, lama.nomor), diulang: true };
    }

    const produk = ambilProduk(db, produkId);
    const kotak = muatKotak(db, produkId);
    const tanggalSimulasi = ambilTanggalSimulasi(db);
    const bersih = normalRincian(rincian);
    const galat = periksaRincian(kotak, produk, { satuan, jumlah, tanggalSimulasi, rincian: bersih });
    if (galat.some((g) => g.jenis === 'input')) throw new GalatPengguna(400, 'Rincian asal belum benar', galat);
    if (galat.length) {
      throw new GalatPengguna(409, 'Stok sumber berubah atau tidak layak. Cocokkan ulang rincian dengan rak.', galat);
    }

    const waktu = new Date().toISOString();
    const usulanFefo = usulkanAlokasi(kotak, produk, { satuan, jumlah, tanggalSimulasi }).rincian;
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO penjualan (kunci_idempoten, sidik, produk_id, jumlah, satuan, usulan_json, disimpan_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(kunciIdempoten, sidik, produk.id, jumlah, satuan, JSON.stringify(usulanFefo), waktu);
    const penjualanId = Number(lastInsertRowid);
    const nomor = `TRX-${String(penjualanId).padStart(5, '0')}`;
    db.prepare('UPDATE penjualan SET nomor = ? WHERE id = ?').run(nomor, penjualanId);

    const hasil = terapkanRincian(kotak, produk, { satuan, rincian: bersih, waktu });
    const sesudah = new Map(hasil.kotakSesudah.map((k) => [k.penanda, k]));
    hasil.rincian.forEach((r, i) => {
      const k = sesudah.get(r.penanda);
      tulisKotak(db, k);
      db.prepare(`
        INSERT INTO rincian_penjualan
          (penjualan_id, urutan, kotak_id, penanda_kotak, lot, kedaluwarsa, rak, jumlah, satuan, butir, kemasan_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(penjualanId, i + 1, k.id, k.penanda, k.lot, k.kedaluwarsa, k.rak, r.jumlah, satuan,
          satuan === 'strip' ? r.jumlah * produk.butirPerStrip : r.jumlah,
          JSON.stringify({ ...r.kemasan, keterangan: r.keterangan }));
      if (opsi.gagalSetelahRincian === i + 1) throw new Error('Simulasi gagal di tengah penyimpanan');
    });
    return { ...ambilPenjualan(db, nomor), diulang: false };
  });
}

function tulisKotak(db, k) {
  db.prepare('UPDATE kotak SET strip_utuh = ?, strip_dibuka = ? WHERE id = ?').run(k.stripUtuh, k.jumlahStripDibuka, k.id);
  db.prepare('DELETE FROM strip_terbuka WHERE kotak_id = ?').run(k.id);
  const tambah = db.prepare('INSERT INTO strip_terbuka (kotak_id, penanda, sisa_butir, dibuka_pada) VALUES (?, ?, ?, ?)');
  for (const s of k.stripTerbuka) tambah.run(k.id, s.penanda, s.sisaButir, s.dibukaPada);
}

// P6: dari nomor transaksi ke struk dan rincian per kotak.
export function ambilPenjualan(db, nomor) {
  const p = db.prepare(`
    SELECT p.*, pr.nama AS produk_nama FROM penjualan p JOIN produk pr ON pr.id = p.produk_id
    WHERE p.nomor = ?`).get(nomor);
  if (!p) throw new GalatPengguna(404, `Transaksi ${nomor} tidak ditemukan`);
  const rincian = db.prepare('SELECT * FROM rincian_penjualan WHERE penjualan_id = ? ORDER BY urutan').all(p.id)
    .map((r) => {
      const kemasan = JSON.parse(r.kemasan_json);
      return {
        penanda: r.penanda_kotak, lot: r.lot, kedaluwarsa: r.kedaluwarsa, rak: r.rak,
        jumlah: r.jumlah, satuan: r.satuan, butir: r.butir, keterangan: kemasan.keterangan, kemasan,
      };
    });
  const usulanFefo = JSON.parse(p.usulan_json);
  const kunci = (xs) => xs.map((r) => `${r.penanda}:${r.jumlah}`).join(',');
  return {
    nomor: p.nomor,
    disimpanPada: p.disimpan_pada,
    produk: { id: p.produk_id, nama: p.produk_nama },
    struk: [{ produk: p.produk_nama, jumlah: p.jumlah, satuan: p.satuan }],
    rincian,
    usulanFefo,
    dikoreksi: kunci(usulanFefo) !== kunci(rincian),
  };
}

export function daftarPenjualan(db) {
  return db.prepare(`
    SELECT p.nomor, p.disimpan_pada, p.jumlah, p.satuan, pr.nama AS produk,
      (SELECT group_concat(penanda_kotak || ' ' || jumlah, ', ') FROM
        (SELECT penanda_kotak, jumlah FROM rincian_penjualan r WHERE r.penjualan_id = p.id ORDER BY urutan)) AS asal
    FROM penjualan p JOIN produk pr ON pr.id = p.produk_id
    ORDER BY p.id DESC LIMIT 100`).all()
    .map((r) => ({ nomor: r.nomor, disimpanPada: r.disimpan_pada, produk: r.produk, jumlah: r.jumlah, satuan: r.satuan, asal: r.asal }));
}
