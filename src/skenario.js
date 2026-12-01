import { transaksi, TANGGAL_SIMULASI_AWAL } from './db.js';

// Kondisi awal dari PRD. B selalu lebih dekat kedaluwarsa daripada A.
// Konversi demo: 10 strip per kotak, 10 butir per strip.
export const PRODUK = { nama: 'Paracetamol 500 mg', stripPerKotak: 10, butirPerStrip: 10 };
const A = { penanda: 'A', lot: 'LOT-A-2711', kedaluwarsa: '2027-11-30', rak: 'R1' };
const B = { penanda: 'B', lot: 'LOT-B-2706', kedaluwarsa: '2027-06-30', rak: 'R1' };

export const SKENARIO = {
  kosong: {
    judul: 'Rak kosong, hanya produk contoh',
    kotak: [],
  },
  U1: {
    judul: 'A terbuka, sisa 5 strip utuh. Siap menerima B.',
    kotak: [{ ...A, stripUtuh: 5 }],
  },
  U2: {
    judul: 'B sisa 2 strip utuh, A sisa 5 strip utuh',
    kotak: [{ ...A, stripUtuh: 5 }, { ...B, stripUtuh: 2 }],
  },
  U3: {
    judul: 'B sisa 3 butir, A satu strip utuh berisi 10 butir',
    kotak: [
      { ...A, stripUtuh: 1 },
      { ...B, stripUtuh: 0, stripTerbuka: [{ penanda: 'B-s1', sisaButir: 3 }] },
    ],
  },
  U5: {
    judul: 'B punya dua strip terbuka berisi 6 dan 4 butir, A kosong',
    kotak: [
      { ...A, stripUtuh: 0 },
      { ...B, stripUtuh: 0, stripTerbuka: [{ penanda: 'B-s1', sisaButir: 6 }, { penanda: 'B-s2', sisaButir: 4 }] },
    ],
  },
  U6: {
    judul: 'Sama dengan U2, untuk uji batal, gagal, dan kirim ulang',
    kotak: [{ ...A, stripUtuh: 5 }, { ...B, stripUtuh: 2 }],
  },
  U7: {
    judul: 'B tinggal satu strip utuh terakhir',
    kotak: [{ ...B, stripUtuh: 1 }],
  },
  U9: {
    judul: 'B sudah lewat batas pada tanggal simulasi, A satu strip utuh',
    kotak: [{ ...A, stripUtuh: 1 }, { ...B, kedaluwarsa: '2026-11-30', stripUtuh: 3 }],
  },
};
// U4 memakai kondisi awal U3; yang berbeda adalah pengambilan aktual petugas.
SKENARIO.U4 = { ...SKENARIO.U3, judul: 'Kondisi U3; petugas ternyata mengambil B 2 dan A 3 butir' };

// Hapus seluruh stok lalu pasang kondisi awal skenario. Hanya untuk praktikum.
export function muatSkenario(db, nama) {
  const s = SKENARIO[nama];
  if (!s) return null;
  return transaksi(db, () => {
    db.exec('DELETE FROM rincian_penjualan; DELETE FROM penjualan; DELETE FROM strip_terbuka; DELETE FROM kotak; DELETE FROM produk; DELETE FROM sqlite_sequence;');
    db.prepare("UPDATE pengaturan SET nilai = ? WHERE kunci = 'tanggal_simulasi'").run(TANGGAL_SIMULASI_AWAL);
    const produkId = Number(db.prepare(
      'INSERT INTO produk (nama, strip_per_kotak, butir_per_strip) VALUES (?, ?, ?)',
    ).run(PRODUK.nama, PRODUK.stripPerKotak, PRODUK.butirPerStrip).lastInsertRowid);

    s.kotak.forEach((k, i) => {
      const diterima = `2026-11-${String(10 + i).padStart(2, '0')}T08:00:00.000Z`;
      const kotakId = Number(db.prepare(`
        INSERT INTO kotak (produk_id, penanda, lot, kedaluwarsa, rak, strip_utuh, strip_dibuka, diterima_pada)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(produkId, k.penanda, k.lot, k.kedaluwarsa, k.rak, k.stripUtuh, (k.stripTerbuka ?? []).length, diterima)
        .lastInsertRowid);
      (k.stripTerbuka ?? []).forEach((st, j) => {
        db.prepare('INSERT INTO strip_terbuka (kotak_id, penanda, sisa_butir, dibuka_pada) VALUES (?, ?, ?, ?)')
          .run(kotakId, st.penanda, st.sisaButir, `2026-11-20T09:0${j}:00.000Z`);
      });
    });
    return { nama, judul: s.judul, produkId };
  });
}

// Kondisi skenario dalam bentuk kotak domain, tanpa basis data. Waktu dan urutan sama dengan muatSkenario,
// sehingga latihan dan kasir menghasilkan urutan FEFO yang identik.
export function kotakDariSkenario(nama) {
  return SKENARIO[nama].kotak.map((k, i) => ({
    id: i + 1,
    penanda: k.penanda,
    lot: k.lot,
    kedaluwarsa: k.kedaluwarsa,
    rak: k.rak,
    stripUtuh: k.stripUtuh,
    jumlahStripDibuka: (k.stripTerbuka ?? []).length,
    diterimaPada: `2026-11-${String(10 + i).padStart(2, '0')}T08:00:00.000Z`,
    stripTerbuka: (k.stripTerbuka ?? []).map((st, j) => ({
      penanda: st.penanda, sisaButir: st.sisaButir, dibukaPada: `2026-11-20T09:0${j}:00.000Z`,
    })),
  }));
}
