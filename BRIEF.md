# JejakStok — Aplikasi Praktikum Inventori Apotek dengan FEFO dan Penjualan Eceran

**Proyek unggulan untuk portofolio backend/fullstack Node.js.** Klien pertama adalah istri pengembang, mahasiswa ERP yang sedang mempelajari alur bisnis apotek. Targetnya, ia dapat menjelaskan bagaimana penjualan tiga strip bisa muncul sebagai satu baris di struk dan tetap terlacak ke dua kotak dengan tanggal kedaluwarsa berbeda.

## Masalah dan versi pertama

Petugas membeli stok per kotak, tetapi menjualnya per strip atau butir. Saat kiriman yang lebih cepat kedaluwarsa datang, kotak terbuka yang lama disisihkan. Sisa isinya harus tetap bisa ditelusuri ketika penjualan berpindah ke kotak lain.

- **Penerimaan dan rak.** Catat produk, kotak, lot, kedaluwarsa, rak, dan konversi kemasan. Urutkan stok yang memenuhi satuan pesanan berdasarkan tanggal kedaluwarsa terdekat (FEFO).
- **Kasir eceran.** Petugas mengambil obat, mengisi jumlah, membandingkan usulan FEFO dengan pengambilan aktual, lalu menyimpan sekali. Struk memuat satu baris per produk dan satuan. Riwayat menyimpan rincian aktual per kotak. Pesanan strip membutuhkan strip utuh.
- **Simulator.** Mahasiswa memprediksi asal dan saldo, lalu membandingkannya dengan hasil perhitungan yang juga dipakai kasir. Setiap latihan berjalan pada stok tersendiri dan dapat diulang.

## Eksperimen termurah dan ukuran keberhasilan

Gunakan dua kartu kotak berlabel A dan B serta potongan kertas sebagai strip dan butir. B lebih dekat kedaluwarsa. Pendamping mencatat pengambilan sebenarnya. Setelah mengambil, klien pindah ke meja kasir dan mencoba mencatat sumbernya.

| Putaran | Tugas dan hasil pembanding |
|---|---|
| Strip | B tersisa 2 strip utuh dan A 5. Ambil 3 strip sesuai FEFO. Catatan yang benar memuat B 2 dan A 1. Saldo akhir B 0 dan A 4 strip. |
| Butir | Atur ulang kartu. B punya 3 butir dan A satu strip utuh berisi 10. Ambil 2 dari B dan 3 dari A. Di kasir, koreksi usulan B 3 dan A 2 agar sesuai pengambilan aktual. Sisa B 1 dan A 7 butir. |

**Target awal:** pada 2 dari 2 putaran, asal, jumlah, dan sisa fisik cocok dengan catatan pendamping. Klien mengenali perbedaan pada putaran butir sebelum menyimpan. Hasil uji belum tersedia. Jika klien harus menebak kotak asal setelah meninggalkan rak, ulangi dengan mencatat penanda kotak saat pengambilan.

## Bukti studi kasus

Tampilkan kartu awal, catatan uji klien, dan satu keputusan yang dipengaruhi hasilnya. Dalam demo dua menit, perlihatkan urutan rak, penjualan 3 strip, satu baris struk, dua rincian pengeluaran, serta saldo akhir. Akhiri dengan mengulang kasus di simulator dan memperlihatkan saldo kasir tetap sama.
