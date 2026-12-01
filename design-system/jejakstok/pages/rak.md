# Override: layar Penerimaan dan rak

Aturan di sini menimpa [MASTER.md](../MASTER.md) untuk semua layar operasional JejakStok (rak, kasir, latihan).

## Tipografi
- **Fira Sans** untuk judul dan teks. MASTER menyarankan Fira Code untuk judul; diganti agar judul berbahasa Indonesia tetap mudah dibaca.
- **Fira Code** (`.data`, `--font-data`) khusus untuk data yang dicocokkan dengan kartu fisik: penanda kotak, lot, tanggal, angka saldo. Angka memakai `tabular-nums` dan rata kanan.

## Warna
- Token ada di `public/tokens.css` (salinan MASTER + tambahan). Jangan menulis hex langsung di komponen.
- Border kontrol memakai `--color-control-border` (#94A3B8), bukan `--color-border` (#DBEAFE), agar kontras kontrol ≥ 3:1.
- Mode gelap mengikuti `prefers-color-scheme`.

## Status kotak (warna tidak berdiri sendiri)
Setiap status = badge berisi ikon + teks, ditambah garis kiri pada baris.

| Status domain | Label | Ikon | Nada |
|---|---|---|---|
| `prioritas` | Prioritas ambil | target | primary |
| `disisihkan` | Terbuka · disisihkan | archive | accent/amber |
| `antre` | Antre | clock | muted |
| `tidak layak` | Tidak layak | calendar-x | destructive |
| `habis` | Habis | circle-minus | muted |

## Komponen (diadaptasi dari 21st.dev ke CSS biasa, `public/ui.css`)
- **Card Frame Table** (cnippet-dev/v-table-3): tabel dalam kartu, header redup, baris total di `tfoot`. Di bawah 640px baris menjadi kartu bertumpuk dengan label `data-label`, agar kolom Status tidak tersembunyi.
- **Data Card** (lailai0916/data-card): ikon + angka besar + label + keterangan, untuk ringkasan rak.
- **Field Validation** (ai2/field-validation): label terlihat, deskripsi, pesan galat di bawah kolom lewat `aria-describedby`, `aria-invalid` pada kontrol, fokus ke kolom galat pertama. Server mengirim `rincian: [{ kolom, pesan }]`.

## Interaksi
- Target sentuh minimal 44px (40px di app bar desktop).
- Tombol simpan dinonaktifkan selama permintaan berjalan.
- Hasil simpan diumumkan lewat `role="status"`.
- Aksi yang mengganti seluruh stok (muat ulang skenario) meminta konfirmasi.
- Transisi 150–220ms, dimatikan saat `prefers-reduced-motion`.
- Ikon: SVG Lucide inline, `aria-hidden`, selalu didampingi teks.

## Tambahan untuk Kasir dan Riwayat
- Komponen bersama ada di `public/umum.js`: app bar (navigasi Rak/Kasir/Riwayat, tanggal simulasi, skenario), ikon, `htmlTransaksi()` untuk struk + rincian.
- **Pilihan satuan**: segmented control (radio asli, fokus terlihat), bukan dropdown, karena hanya dua pilihan.
- **Baris rincian asal**: pilih kotak + jumlah + centang "Cocok dengan kotak fisik". Mengubah kotak/jumlah menghapus centang. Kotak yang tidak layak tetap tampil di daftar tapi nonaktif beserta alasannya.
- **Simpan penjualan** nonaktif sampai total sama dengan pesanan, pratinjau server lolos, dan semua rincian dicentang; alasannya ditulis di bawah tombol.
- **Struk**: kartu bergaris putus dengan Fira Code; satu baris per produk dan satuan. Rincian per kotak memakai Card Frame Table yang sama dengan rak.

## Tambahan untuk Latihan
- Kondisi awal soal ditampilkan dalam urutan kotak apa adanya (bukan urutan FEFO), agar peserta menentukan urutan sendiri.
- Prediksi dua bagian: asal berurutan (atau centang "tidak bisa dipenuhi") dan sisa tiap kotak sebagai strip utuh + total butir.
- Hasil: alert "Perbedaan pertama" di atas, lalu penilaian per butir (ikon + teks, bukan warna saja), jawaban, dan langkah FEFO bernomor.
- Soal dengan pengambilan aktual menampilkan dua kartu jawaban: "Usulan FEFO" dan "Saldo menurut pengambilan aktual".

## Revisi 2026-12-01: tampilan lebih hidup
Masukan pengguna: UI terasa "mati". Penyebab: permukaan serba biru (monokrom), tidak ada titik fokus, nol gerak, dan semua informasi berupa tabel.
- **Permukaan netral** (abu, bukan biru). Warna hanya untuk makna: biru = prioritas/aksi, amber = terbuka/disisihkan, hijau = benar, merah = keluar/galat.
- **Gambar kemasan** (`htmlKotak` di `public/umum.js`): slot strip per kotak (utuh, terbuka dengan tinggi isi, kosong putus-putus) dan titik butir per strip terbuka. Dipakai di Rak, pratinjau/struk Kasir, dan Latihan. Tabel tetap ada di "Lihat sebagai tabel".
- **Blok prioritas** di Rak: penanda kotak besar + alasan FEFO dalam satu kalimat.
- **Gerak bermakna** (tetap mati saat `prefers-reduced-motion`): kotak baru masuk dari atas, kotak yang isinya berubah berkilat amber, isi yang akan keluar berdenyut merah di pratinjau, kartu hasil/struk muncul naik.
- Latihan tidak menampilkan status/prioritas pada kondisi awal, agar peserta tetap menentukan urutan sendiri.
