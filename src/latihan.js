// Latihan: soal dengan salinan kondisi awal sendiri. Tidak pernah menulis ke stok atau riwayat kasir.
import { GalatPengguna, ambilProduk, muatKotak, ambilTanggalSimulasi } from './repo.js';
import { PRODUK, kotakDariSkenario } from './skenario.js';
import { TANGGAL_SIMULASI_AWAL } from './db.js';
import { SATUAN, totalButir, bentukKemasan, terbuka } from './domain/stok.js';
import { kunciJawaban, nilaiPrediksi } from './domain/latihan.js';

// Bank soal dari skenario PRD. Kondisi diambil dari definisi skenario yang sama dengan kasir.
export const BANK_SOAL = [
  { id: 'U2', judul: 'Strip lintas kotak', pesanan: { jumlah: 3, satuan: 'strip' },
    cerita: 'Pembeli meminta 3 strip. Petugas mengambil sesuai usulan FEFO.' },
  { id: 'U3', judul: 'Butir dari strip terbuka', pesanan: { jumlah: 5, satuan: 'butir' },
    cerita: 'Pembeli meminta 5 butir. Petugas mengambil sesuai usulan FEFO.' },
  { id: 'U4', judul: 'Pengambilan aktual berbeda', pesanan: { jumlah: 5, satuan: 'butir' },
    aktual: [{ penanda: 'B', jumlah: 2 }, { penanda: 'A', jumlah: 3 }],
    cerita: 'Pembeli meminta 5 butir. Petugas ternyata mengambil 2 butir dari B dan 3 butir dari A.' },
  { id: 'U5', judul: 'Strip terbuka bukan strip utuh', pesanan: { jumlah: 1, satuan: 'strip' },
    cerita: 'Pembeli meminta 1 strip.' },
  { id: 'U9', judul: 'Lot lewat batas kelayakan', pesanan: { jumlah: 2, satuan: 'strip' },
    cerita: 'Pembeli meminta 2 strip pada tanggal simulasi.' },
];

function pertanyaan(soal) {
  return soal.aktual
    ? 'Tulis usulan FEFO (kotak dan jumlah, berurutan). Lalu tulis sisa tiap kotak berdasarkan pengambilan aktual.'
    : 'Tulis kotak asal dan jumlahnya sesuai FEFO (berurutan), lalu sisa tiap kotak sesudah penjualan disimpan.';
}

function simpanLatihan(db, sumber, soal) {
  const { lastInsertRowid } = db.prepare('INSERT INTO latihan (sumber, soal_json, dibuat_pada) VALUES (?, ?, ?)')
    .run(sumber, JSON.stringify(soal), new Date().toISOString());
  return lihatLatihan(db, Number(lastInsertRowid));
}

export function buatLatihan(db, masukan) {
  if (masukan?.soalId) {
    const b = BANK_SOAL.find((s) => s.id === masukan.soalId);
    if (!b) throw new GalatPengguna(404, `Soal ${masukan.soalId} tidak dikenal`);
    return simpanLatihan(db, `bank:${b.id}`, {
      judul: `${b.id} · ${b.judul}`,
      cerita: b.cerita,
      produk: PRODUK,
      tanggalSimulasi: TANGGAL_SIMULASI_AWAL,
      pesanan: b.pesanan,
      aktual: b.aktual ?? null,
      kotak: kotakDariSkenario(b.id),
    });
  }
  const k = masukan?.dariKasir;
  if (k) {
    const galat = [];
    if (!Number.isInteger(k.produkId)) galat.push({ kolom: 'produkId', pesan: 'Pilih produk' });
    if (!Number.isInteger(k.jumlah) || k.jumlah <= 0) galat.push({ kolom: 'jumlah', pesan: 'Jumlah harus bilangan bulat positif' });
    if (!SATUAN.includes(k.satuan)) galat.push({ kolom: 'satuan', pesan: 'Pilih satuan strip atau butir' });
    if (galat.length) throw new GalatPengguna(400, 'Soal belum lengkap', galat);
    const produk = ambilProduk(db, k.produkId);
    const kotak = muatKotak(db, k.produkId);
    if (kotak.some((x) => x.terkunci)) throw new GalatPengguna(409, 'Produk ini sedang stok opname. Buat soal dari rak kasir setelah opname selesai.');
    if (!kotak.length) throw new GalatPengguna(400, 'Rak kasir masih kosong untuk produk ini');
    return simpanLatihan(db, 'kasir', {
      judul: `Rak kasir · ${k.jumlah} ${k.satuan}`,
      cerita: `Salinan rak kasir saat soal dibuat. Pembeli meminta ${k.jumlah} ${k.satuan}.`,
      produk: { nama: produk.nama, stripPerKotak: produk.stripPerKotak, butirPerStrip: produk.butirPerStrip },
      tanggalSimulasi: ambilTanggalSimulasi(db),
      pesanan: { jumlah: k.jumlah, satuan: k.satuan },
      aktual: null,
      kotak,
    });
  }
  throw new GalatPengguna(400, 'Pilih soal dari bank atau buat dari rak kasir');
}

function muatSoal(db, id) {
  const r = db.prepare('SELECT * FROM latihan WHERE id = ?').get(id);
  if (!r) throw new GalatPengguna(404, `Latihan ${id} tidak ditemukan`);
  return { r, soal: JSON.parse(r.soal_json) };
}

// Kondisi awal selalu dibaca dari salinan soal, sehingga "ulangi" memulihkan kondisi yang sama.
export function lihatLatihan(db, id) {
  const { r, soal } = muatSoal(db, id);
  const percobaan = db.prepare('SELECT benar, dibuat_pada FROM percobaan_latihan WHERE latihan_id = ? ORDER BY id').all(id)
    .map((p) => ({ benar: Boolean(p.benar), waktu: p.dibuat_pada }));
  return {
    id: r.id,
    sumber: r.sumber,
    judul: soal.judul,
    cerita: soal.cerita,
    pertanyaan: pertanyaan(soal),
    produk: soal.produk,
    tanggalSimulasi: soal.tanggalSimulasi,
    pesanan: soal.pesanan,
    aktual: soal.aktual,
    kondisiAwal: soal.kotak.map((k) => ({
      penanda: k.penanda, lot: k.lot, kedaluwarsa: k.kedaluwarsa, rak: k.rak,
      stripUtuh: k.stripUtuh,
      stripTerbuka: k.stripTerbuka.map(({ penanda, sisaButir }) => ({ penanda, sisaButir })),
      totalButir: totalButir(k, soal.produk),
      terbuka: terbuka(k, soal.produk),
      bentuk: bentukKemasan(k),
    })),
    percobaan,
  };
}

const bulatTakNegatif = (v) => Number.isInteger(v) && v >= 0;

function periksaPrediksi(prediksi, soal) {
  const galat = [];
  const tidakBisa = prediksi?.tidakBisa === true;
  const rincian = Array.isArray(prediksi?.rincian) ? prediksi.rincian : [];
  if (!tidakBisa) {
    if (!rincian.length) galat.push({ kolom: 'rincian', pesan: 'Isi minimal satu rincian asal, atau tandai pesanan tidak bisa dipenuhi' });
    rincian.forEach((r, i) => {
      if (!soal.kotak.some((k) => k.penanda === r?.penanda)) galat.push({ kolom: `rincian.${i}.penanda`, pesan: `Rincian ${i + 1}: pilih kotak` });
      if (!Number.isInteger(r?.jumlah) || r.jumlah <= 0) galat.push({ kolom: `rincian.${i}.jumlah`, pesan: `Rincian ${i + 1}: jumlah harus bilangan bulat positif` });
    });
  }
  for (const k of soal.kotak) {
    const s = prediksi?.sisa?.[k.penanda];
    if (!bulatTakNegatif(s?.stripUtuh)) galat.push({ kolom: `sisa.${k.penanda}.stripUtuh`, pesan: `Sisa ${k.penanda}: isi jumlah strip utuh` });
    if (!bulatTakNegatif(s?.butir)) galat.push({ kolom: `sisa.${k.penanda}.butir`, pesan: `Sisa ${k.penanda}: isi total butir` });
  }
  if (galat.length) throw new GalatPengguna(400, 'Prediksi belum lengkap', galat);
  return {
    tidakBisa,
    rincian: tidakBisa ? [] : rincian.map((r) => ({ penanda: r.penanda, jumlah: r.jumlah })),
    sisa: Object.fromEntries(soal.kotak.map((k) => [k.penanda, {
      stripUtuh: prediksi.sisa[k.penanda].stripUtuh, butir: prediksi.sisa[k.penanda].butir,
    }])),
  };
}

export function jawabLatihan(db, id, masukan) {
  const { soal } = muatSoal(db, id);
  const prediksi = periksaPrediksi(masukan?.prediksi, soal);
  const konteks = { kotak: soal.kotak, produk: soal.produk, satuan: soal.pesanan.satuan, tanggalSimulasi: soal.tanggalSimulasi };
  const kunci = kunciJawaban({ kotak: soal.kotak, produk: soal.produk, tanggalSimulasi: soal.tanggalSimulasi, pesanan: soal.pesanan, aktual: soal.aktual });
  const nilai = nilaiPrediksi(kunci, prediksi, konteks);
  db.prepare('INSERT INTO percobaan_latihan (latihan_id, prediksi_json, benar, dibuat_pada) VALUES (?, ?, ?, ?)')
    .run(id, JSON.stringify(prediksi), nilai.benar ? 1 : 0, new Date().toISOString());
  return { ...nilai, prediksi, kunci, latihan: lihatLatihan(db, id) };
}
