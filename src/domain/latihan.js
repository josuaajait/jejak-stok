// Mode latihan (P7). Murni: memakai mesin alokasi yang sama dengan kasir pada salinan kondisi awal.
import {
  urutanFefo, usulkanAlokasi, terapkanRincian, periksaRincian, keluarkanDariKotak,
  totalButir, bentukKemasan, kapasitas, alasanDilewati, terbuka, teksKemasan,
} from './stok.js';

const WAKTU_LATIHAN = 'latihan';
const label = (satuan) => (satuan === 'strip' ? 'strip utuh' : 'butir');
const teksRincian = (rincian) => rincian.map((r) => `${r.penanda} ${r.jumlah}`).join(' + ') || 'tidak ada';

export function ringkasSaldo(kotak, produk) {
  return kotak.map((k) => ({
    penanda: k.penanda,
    stripUtuh: k.stripUtuh,
    butir: totalButir(k, produk),
    stripTerbuka: k.stripTerbuka.map(({ penanda, sisaButir }) => ({ penanda, sisaButir })),
  }));
}

// Pembahasan langkah per langkah: kotak yang dilewati, urutan FEFO, lalu pengambilan per kotak.
export function jelaskanAlokasi(daftarKotak, produk, { satuan, jumlah, tanggalSimulasi }) {
  const langkah = [];
  const { memenuhi, dilewati } = urutanFefo(daftarKotak, produk, { satuan, tanggalSimulasi });
  for (const d of dilewati) {
    langkah.push({ jenis: 'lewati', penanda: d.kotak.penanda, teks: `Lewati ${d.kotak.penanda}: ${d.alasan}.` });
  }
  if (memenuhi.length) {
    const urut = memenuhi.map((k) => `${k.penanda} (exp ${k.kedaluwarsa}${terbuka(k, produk) ? ', terbuka' : ''})`).join(' → ');
    langkah.push({ jenis: 'urut', teks: `Urutan FEFO untuk pesanan ${satuan}: ${urut}.` });
  }
  let sisa = jumlah;
  for (const k of memenuhi) {
    if (sisa === 0) {
      langkah.push({ jenis: 'tidak-perlu', penanda: k.penanda, teks: `${k.penanda} tidak disentuh: pesanan sudah terpenuhi.` });
      continue;
    }
    const ambil = Math.min(sisa, kapasitas(k, produk, satuan));
    const { kemasan } = keluarkanDariKotak(k, produk, { satuan, jumlah: ambil, waktu: WAKTU_LATIHAN });
    sisa -= ambil;
    langkah.push({
      jenis: 'ambil',
      penanda: k.penanda,
      teks: `${k.penanda} punya ${bentukKemasan(k)}. Ambil ${ambil} ${satuan}: ${teksKemasan(kemasan, satuan)}. `
        + (sisa ? `Masih kurang ${sisa} ${satuan}.` : 'Pesanan terpenuhi.'),
    });
  }
  if (sisa > 0) {
    langkah.push({ jenis: 'kurang', teks: `Stok layak tidak cukup: kurang ${sisa} ${satuan}. Pesanan tidak bisa disimpan dan tetap dalam peninjauan.` });
  }
  return langkah;
}

// Kunci jawaban satu soal. aktual (opsional) = rincian yang benar-benar diambil petugas.
export function kunciJawaban({ kotak, produk, tanggalSimulasi, pesanan, aktual }) {
  const { satuan, jumlah } = pesanan;
  const u = usulkanAlokasi(kotak, produk, { satuan, jumlah, tanggalSimulasi });
  const cukup = u.kurang === 0;
  const saldoFefo = cukup
    ? terapkanRincian(kotak, produk, { satuan, rincian: u.rincian, waktu: WAKTU_LATIHAN }).kotakSesudah
    : kotak;
  let saldoAktual = null;
  let galatAktual = null;
  if (aktual) {
    const galat = periksaRincian(kotak, produk, { satuan, jumlah, tanggalSimulasi, rincian: aktual });
    if (galat.length) galatAktual = galat.map((g) => g.pesan);
    else saldoAktual = terapkanRincian(kotak, produk, { satuan, rincian: aktual, waktu: WAKTU_LATIHAN }).kotakSesudah;
  }
  return {
    usulan: u.rincian,
    cukup,
    kurang: u.kurang,
    dilewati: u.dilewati,
    aktual: aktual ?? null,
    saldoFefo: ringkasSaldo(saldoFefo, produk),
    saldoAktual: saldoAktual && ringkasSaldo(saldoAktual, produk),
    galatAktual,
    // Saldo yang ditanyakan: menurut pengambilan aktual bila ada, selain itu menurut FEFO.
    dasarSaldo: saldoAktual ? 'aktual' : 'fefo',
    pembahasan: jelaskanAlokasi(kotak, produk, { satuan, jumlah, tanggalSimulasi }),
  };
}

function alasanUrutan(kotakBenar, kotakSalah, produk, { satuan, tanggalSimulasi }) {
  const alasan = alasanDilewati(kotakSalah, produk, { satuan, tanggalSimulasi });
  if (alasan) return `${kotakSalah.penanda} tidak memenuhi syarat: ${alasan}.`;
  if (kotakBenar.kedaluwarsa !== kotakSalah.kedaluwarsa) {
    return `${kotakBenar.penanda} kedaluwarsa ${kotakBenar.kedaluwarsa}, lebih dekat daripada ${kotakSalah.penanda} (${kotakSalah.kedaluwarsa}).`;
  }
  if (terbuka(kotakBenar, produk) !== terbuka(kotakSalah, produk)) {
    return `Kedaluwarsa sama; ${kotakBenar.penanda} didahulukan karena sudah terbuka.`;
  }
  return `Kedaluwarsa sama; ${kotakBenar.penanda} diterima lebih dulu.`;
}

function selisihRincian(i, tebak, benar, konteks) {
  const { kotak, produk, satuan } = konteks;
  const n = i + 1;
  if (!benar) return `Rincian ${n} (${tebak.penanda} ${tebak.jumlah}) tidak diperlukan; pesanan sudah terpenuhi oleh rincian sebelumnya.`;
  if (!tebak) return `Rincian ${n} terlewat: seharusnya ${benar.penanda} ${benar.jumlah}.`;
  const kTebak = kotak.find((k) => k.penanda === tebak.penanda);
  const kBenar = kotak.find((k) => k.penanda === benar.penanda);
  if (tebak.penanda === benar.penanda) {
    const ada = kapasitas(kBenar, produk, satuan);
    const sebab = tebak.jumlah > ada
      ? ` ${benar.penanda} hanya punya ${ada} ${label(satuan)}; kekurangannya diambil dari kotak berikutnya.`
      : '';
    return `Rincian ${n}: kamu menulis ${tebak.penanda} ${tebak.jumlah}, jawabannya ${benar.penanda} ${benar.jumlah}.${sebab}`;
  }
  const sebab = kTebak ? ` ${alasanUrutan(kBenar, kTebak, produk, konteks)}` : '';
  return `Rincian ${n}: seharusnya ${benar.penanda} ${benar.jumlah}, bukan ${tebak.penanda} ${tebak.jumlah}.${sebab}`;
}

const teksSaldo = (s) => `${s.stripUtuh} strip utuh, total ${s.butir} butir`;

// Bandingkan prediksi peserta dengan kunci. Mengembalikan setiap butir penilaian dan perbedaan pertama.
// prediksi = { tidakBisa, rincian: [{ penanda, jumlah }], sisa: { [penanda]: { stripUtuh, butir } } }
export function nilaiPrediksi(kunci, prediksi, konteks) {
  const { satuan } = konteks;
  const item = [];

  if (!kunci.cukup) {
    const benar = prediksi.tidakBisa === true;
    const sebab = kunci.dilewati.map((d) => `${d.penanda}: ${d.alasan}`).join('; ');
    item.push({
      bagian: 'asal', benar,
      teks: benar
        ? 'Benar: pesanan tidak bisa dipenuhi.'
        : `Pesanan ini tidak bisa dipenuhi: stok layak kurang ${kunci.kurang} ${satuan}${sebab ? ` (${sebab})` : ''}.`,
    });
  } else if (prediksi.tidakBisa) {
    item.push({ bagian: 'asal', benar: false, teks: `Pesanan ini bisa dipenuhi. Usulan FEFO: ${teksRincian(kunci.usulan)}.` });
  } else {
    const banyak = Math.max(prediksi.rincian.length, kunci.usulan.length);
    for (let i = 0; i < banyak; i += 1) {
      const tebak = prediksi.rincian[i];
      const benar = kunci.usulan[i];
      const cocok = tebak && benar && tebak.penanda === benar.penanda && tebak.jumlah === benar.jumlah;
      item.push({
        bagian: 'asal', benar: Boolean(cocok),
        teks: cocok ? `Rincian ${i + 1}: ${benar.penanda} ${benar.jumlah} benar.` : selisihRincian(i, tebak, benar, konteks),
      });
    }
  }

  const saldo = kunci.saldoAktual ?? kunci.saldoFefo;
  const dasar = kunci.dasarSaldo === 'aktual' ? ' (menurut pengambilan aktual)' : '';
  for (const s of saldo) {
    const p = prediksi.sisa?.[s.penanda];
    const benar = Boolean(p) && p.stripUtuh === s.stripUtuh && p.butir === s.butir;
    item.push({
      bagian: 'sisa', penanda: s.penanda, benar,
      teks: benar
        ? `Sisa ${s.penanda} benar: ${teksSaldo(s)}.`
        : `Sisa ${s.penanda}${dasar}: kamu menulis ${p ? teksSaldo(p) : 'kosong'}, hasilnya ${teksSaldo(s)}.`,
    });
  }

  const salah = item.filter((x) => !x.benar);
  return { benar: salah.length === 0, perbedaanPertama: salah[0]?.teks ?? null, item };
}
