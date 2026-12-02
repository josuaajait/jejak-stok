// Aturan stok JejakStok. Fungsi murni: tidak membaca/menulis basis data.
// Rak, kasir, dan simulator wajib memakai fungsi di sini agar urutannya sama.
//
// Bentuk kotak:
// { id, penanda, lot, kedaluwarsa: 'YYYY-MM-DD', rak, stripUtuh,
//   stripTerbuka: [{ penanda, sisaButir, dibukaPada }] }
// Bentuk produk: { stripPerKotak, butirPerStrip }

export const SATUAN = ['strip', 'butir'];

export function totalButir(kotak, produk) {
  return kotak.stripUtuh * produk.butirPerStrip
    + kotak.stripTerbuka.reduce((n, s) => n + s.sisaButir, 0);
}

// Kotak dianggap terbuka bila isinya tidak lagi seperti saat diterima.
export function terbuka(kotak, produk) {
  return kotak.stripUtuh < produk.stripPerKotak || kotak.stripTerbuka.length > 0;
}

// Konvensi uji: hanya kedaluwarsa SETELAH tanggal simulasi yang layak jual.
export function layak(kotak, tanggalSimulasi) {
  return kotak.kedaluwarsa > tanggalSimulasi;
}

// Alasan kotak tidak bisa memenuhi satuan pesanan; null bila memenuhi.
// satuan null = cukup ada isi apa pun (dipakai untuk urutan rak umum).
export function alasanDilewati(kotak, produk, { satuan = null, tanggalSimulasi }) {
  // Fase 3: hanya lokasi jual yang dipakai FEFO; lokasi yang sedang diopname dikunci.
  if (kotak.lokasiJenis === 'gudang') return `Di gudang (${kotak.rak}); pindahkan ke rak jual dulu`;
  if (kotak.terkunci) return `Lokasi ${kotak.rak} sedang stok opname`;
  if (!layak(kotak, tanggalSimulasi)) {
    return `Kedaluwarsa ${kotak.kedaluwarsa}, tidak setelah tanggal simulasi ${tanggalSimulasi}`;
  }
  const butir = totalButir(kotak, produk);
  if (butir === 0) return 'Kotak kosong';
  if (satuan === 'strip' && kotak.stripUtuh === 0) {
    return `Tidak ada strip utuh; hanya ${butir} sisa butir di strip terbuka`;
  }
  return null;
}

// Pembanding FEFO: kedaluwarsa terdekat, lalu kotak terbuka, lalu urutan terima, lalu penanda.
function bandingkanFefo(produk) {
  return (a, b) =>
    a.kedaluwarsa.localeCompare(b.kedaluwarsa)
    || Number(terbuka(b, produk)) - Number(terbuka(a, produk))
    || a.id - b.id
    || a.penanda.localeCompare(b.penanda);
}

// Urutkan sumber yang memenuhi satuan dengan FEFO; sisanya dilewati beserta alasan.
export function urutanFefo(daftarKotak, produk, { satuan = null, tanggalSimulasi }) {
  const memenuhi = [];
  const dilewati = [];
  for (const kotak of daftarKotak) {
    const alasan = alasanDilewati(kotak, produk, { satuan, tanggalSimulasi });
    if (alasan) dilewati.push({ kotak, alasan });
    else memenuhi.push(kotak);
  }
  memenuhi.sort(bandingkanFefo(produk));
  return { memenuhi, dilewati };
}

// Di dalam satu kotak: strip yang dibuka lebih dulu dipakai lebih dulu.
export function urutanStripTerbuka(kotak) {
  return [...kotak.stripTerbuka].sort((a, b) =>
    a.dibukaPada.localeCompare(b.dibukaPada) || a.penanda.localeCompare(b.penanda));
}

// Tampilan rak untuk satu produk.
export function tampilanRak(daftarKotak, produk, { tanggalSimulasi }) {
  const umum = urutanFefo(daftarKotak, produk, { tanggalSimulasi });
  const prioritas = umum.memenuhi[0] ?? null;

  const status = (kotak) => {
    if (kotak.terkunci) return 'opname';
    if (kotak.lokasiJenis === 'gudang') return 'gudang';
    if (!layak(kotak, tanggalSimulasi)) return 'tidak layak';
    if (totalButir(kotak, produk) === 0) return 'habis';
    if (kotak === prioritas) return 'prioritas';
    if (terbuka(kotak, produk)) return 'disisihkan';
    return 'antre';
  };

  const urutan = [...umum.memenuhi, ...umum.dilewati.map((d) => d.kotak)];
  const kotak = urutan.map((k, i) => ({
    ...k,
    urutanFefo: i < umum.memenuhi.length ? i + 1 : null,
    terbuka: terbuka(k, produk),
    totalButir: totalButir(k, produk),
    status: status(k),
    alasanDilewati: umum.dilewati.find((d) => d.kotak === k)?.alasan ?? null,
  }));

  const perSatuan = Object.fromEntries(SATUAN.map((satuan) => {
    const { memenuhi, dilewati } = urutanFefo(daftarKotak, produk, { satuan, tanggalSimulasi });
    return [satuan, {
      urutan: memenuhi.map((k) => k.penanda),
      dilewati: dilewati
        .filter((d) => totalButir(d.kotak, produk) > 0)
        .map((d) => ({ penanda: d.kotak.penanda, alasan: d.alasan })),
    }];
  }));

  const layakJual = umum.memenuhi;
  return {
    tanggalSimulasi,
    prioritas: prioritas?.penanda ?? null,
    disisihkan: kotak.filter((k) => k.status === 'disisihkan').map((k) => k.penanda),
    perSatuan,
    kotak,
    totalLayak: {
      stripUtuh: layakJual.reduce((n, k) => n + k.stripUtuh, 0),
      butir: layakJual.reduce((n, k) => n + totalButir(k, produk), 0),
    },
  };
}

// ---------------------------------------------------------------------------
// Penjualan eceran: usulan FEFO, pemeriksaan rincian aktual, dan pengeluaran.
// Kotak juga membawa jumlahStripDibuka (penomoran strip baru: <penanda>-s<n>).

const labelSatuan = (satuan) => (satuan === 'strip' ? 'strip utuh' : 'butir');

// Berapa banyak satuan pesanan yang bisa diberikan kotak ini.
export function kapasitas(kotak, produk, satuan) {
  return satuan === 'strip' ? kotak.stripUtuh : totalButir(kotak, produk);
}

export function bentukKemasan(kotak) {
  const terbukaButir = kotak.stripTerbuka.reduce((n, s) => n + s.sisaButir, 0);
  const bagian = [`${kotak.stripUtuh} strip utuh`];
  if (kotak.stripTerbuka.length) bagian.push(`${terbukaButir} butir di ${kotak.stripTerbuka.length} strip terbuka`);
  return bagian.join(' + ');
}

// Usulan FEFO. Tidak mengubah apa pun.
export function usulkanAlokasi(daftarKotak, produk, { satuan, jumlah, tanggalSimulasi }) {
  const { memenuhi, dilewati } = urutanFefo(daftarKotak, produk, { satuan, tanggalSimulasi });
  const rincian = [];
  const langkah = [];
  let sisa = jumlah;
  for (const k of memenuhi) {
    if (sisa === 0) break;
    const ada = kapasitas(k, produk, satuan);
    const ambil = Math.min(sisa, ada);
    rincian.push({ penanda: k.penanda, jumlah: ambil });
    langkah.push({
      penanda: k.penanda,
      teks: `${k.penanda} (exp ${k.kedaluwarsa}) punya ${bentukKemasan(k)}. Ambil ${ambil} ${satuan}.`,
    });
    sisa -= ambil;
  }
  return {
    rincian,
    kurang: sisa,
    langkah,
    dilewati: dilewati
      .filter((d) => totalButir(d.kotak, produk) > 0)
      .map((d) => ({ penanda: d.kotak.penanda, alasan: d.alasan })),
  };
}

// Periksa rincian aktual terhadap stok saat ini.
// jenis 'input' = isian salah; jenis 'stok' = sumber tidak layak/tidak cukup (bisa karena stok berubah).
export function periksaRincian(daftarKotak, produk, { satuan, jumlah, tanggalSimulasi, rincian }) {
  const galat = [];
  if (!SATUAN.includes(satuan)) galat.push({ jenis: 'input', kolom: 'satuan', pesan: 'Satuan harus strip atau butir' });
  if (!Number.isInteger(jumlah) || jumlah <= 0) galat.push({ jenis: 'input', kolom: 'jumlah', pesan: 'Jumlah harus bilangan bulat positif' });
  if (!Array.isArray(rincian) || rincian.length === 0) galat.push({ jenis: 'input', pesan: 'Isi minimal satu rincian asal' });
  if (galat.length) return galat;

  const dilihat = new Set();
  rincian.forEach((r, baris) => {
    const k = daftarKotak.find((x) => x.penanda === r?.penanda);
    if (!k) return galat.push({ jenis: 'input', baris, pesan: `Kotak "${r?.penanda ?? ''}" tidak ada untuk produk ini` });
    if (dilihat.has(k.penanda)) return galat.push({ jenis: 'input', baris, pesan: `Kotak ${k.penanda} tercantum dua kali` });
    dilihat.add(k.penanda);
    if (!Number.isInteger(r.jumlah) || r.jumlah <= 0) {
      return galat.push({ jenis: 'input', baris, pesan: `Jumlah dari ${k.penanda} harus bilangan bulat positif` });
    }
    const alasan = alasanDilewati(k, produk, { satuan, tanggalSimulasi });
    if (alasan) return galat.push({ jenis: 'stok', baris, penanda: k.penanda, pesan: `${k.penanda}: ${alasan}` });
    const ada = kapasitas(k, produk, satuan);
    if (r.jumlah > ada) {
      galat.push({ jenis: 'stok', baris, penanda: k.penanda, pesan: `${k.penanda} hanya punya ${ada} ${labelSatuan(satuan)}, diminta ${r.jumlah}` });
    }
  });
  const total = rincian.reduce((n, r) => n + (Number.isInteger(r?.jumlah) ? r.jumlah : 0), 0);
  if (total !== jumlah) {
    galat.push({ jenis: 'input', pesan: `Total rincian ${total} ${satuan}, pesanan ${jumlah} ${satuan}. Keduanya harus sama.` });
  }
  return galat;
}

// Keluarkan isi dari satu kotak. Butir: sisa strip terbuka (yang dibuka lebih dulu) dipakai dulu,
// lalu buka strip utuh. Mengembalikan salinan kotak baru dan catatan perubahan kemasan.
export function keluarkanDariKotak(kotak, produk, { satuan, jumlah, waktu }) {
  const k = { ...kotak, stripTerbuka: kotak.stripTerbuka.map((s) => ({ ...s })) };
  const kemasan = { stripUtuhKeluar: 0, dariStripTerbuka: [], stripDibuka: [] };
  if (satuan === 'strip') {
    if (jumlah > k.stripUtuh) throw new Error(`Strip utuh ${k.penanda} tidak cukup`);
    k.stripUtuh -= jumlah;
    kemasan.stripUtuhKeluar = jumlah;
    return { kotak: k, kemasan };
  }
  let sisa = jumlah;
  for (const s of urutanStripTerbuka(k)) {
    if (sisa === 0) break;
    const ambil = Math.min(sisa, s.sisaButir);
    s.sisaButir -= ambil;
    sisa -= ambil;
    kemasan.dariStripTerbuka.push({ penanda: s.penanda, butir: ambil, sisa: s.sisaButir });
  }
  while (sisa > 0) {
    if (k.stripUtuh === 0) throw new Error(`Isi ${k.penanda} tidak cukup`);
    k.stripUtuh -= 1;
    k.jumlahStripDibuka += 1;
    const ambil = Math.min(sisa, produk.butirPerStrip);
    const strip = { penanda: `${k.penanda}-s${k.jumlahStripDibuka}`, sisaButir: produk.butirPerStrip - ambil, dibukaPada: waktu };
    k.stripTerbuka.push(strip);
    sisa -= ambil;
    kemasan.stripDibuka.push({ penanda: strip.penanda, butir: ambil, sisa: strip.sisaButir });
  }
  k.stripTerbuka = k.stripTerbuka.filter((s) => s.sisaButir > 0);
  return { kotak: k, kemasan };
}

export function teksKemasan(kemasan, satuan) {
  if (satuan === 'strip') return `${kemasan.stripUtuhKeluar} strip utuh keluar`;
  return [
    ...kemasan.dariStripTerbuka.map((s) => `${s.butir} butir dari ${s.penanda} (sisa ${s.sisa})`),
    ...kemasan.stripDibuka.map((s) => `buka ${s.penanda}, ambil ${s.butir} (sisa ${s.sisa})`),
  ].join('; ');
}

// Terapkan rincian yang sudah lolos periksaRincian. Murni: dipakai pratinjau, simpan, dan simulator.
export function terapkanRincian(daftarKotak, produk, { satuan, rincian, waktu }) {
  const sesudah = new Map(daftarKotak.map((k) => [k.penanda, k]));
  const hasil = rincian.map((r) => {
    const { kotak, kemasan } = keluarkanDariKotak(sesudah.get(r.penanda), produk, { satuan, jumlah: r.jumlah, waktu });
    sesudah.set(r.penanda, kotak);
    return { penanda: r.penanda, jumlah: r.jumlah, kemasan, keterangan: teksKemasan(kemasan, satuan) };
  });
  return { rincian: hasil, kotakSesudah: [...sesudah.values()] };
}

// Retur/pembatalan: kebalikan keluarkanDariKotak berdasarkan catatan kemasan transaksi.
// Butir kembali ke strip asalnya; strip yang dibuka oleh transaksi ini dan terisi penuh lagi menjadi strip utuh.
export function kembalikanKeKotak(kotak, produk, { satuan, kemasan, waktu }) {
  const k = { ...kotak, stripTerbuka: kotak.stripTerbuka.map((s) => ({ ...s })) };
  if (satuan === 'strip') {
    k.stripUtuh += kemasan.stripUtuhKeluar;
    return k;
  }
  const kembali = (penanda, butir, dibukaTransaksiIni) => {
    let s = k.stripTerbuka.find((x) => x.penanda === penanda);
    if (!s) {
      s = { penanda, sisaButir: 0, dibukaPada: waktu };
      k.stripTerbuka.push(s);
    }
    s.sisaButir += butir;
    if (dibukaTransaksiIni && s.sisaButir >= produk.butirPerStrip) {
      k.stripTerbuka = k.stripTerbuka.filter((x) => x !== s);
      k.stripUtuh += 1;
    }
  };
  for (const s of kemasan.dariStripTerbuka) kembali(s.penanda, s.butir, false);
  for (const s of kemasan.stripDibuka) kembali(s.penanda, s.butir, true);
  return k;
}
