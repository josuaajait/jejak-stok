# JejakStok v2 — Inventori apotek dengan FEFO, data nyata, dan sandbox

**Draf rencana · 1 Desember 2026 · menggantikan batas cakupan PRD v1**

Versi 1 adalah aplikasi praktikum: satu produk, satu rak, data contoh, dan tombol skenario yang menghapus seluruh stok. Versi 2 dipakai untuk **stok apotek sungguhan**. Aturan inti v1 tetap berlaku dan tidak ditulis ulang di sini: FEFO, satuan menentukan stok yang bisa diambil (P3), koreksi asal aktual (P4), simpan sekali yang atomik dan idempoten (P5), serta penelusuran dari struk ke kotak dan lot (P6). Lihat [PRD v1](PRD.md).

## Yang berubah dari v1

| v1 (praktikum) | v2 (apotek nyata) |
|---|---|
| Satu produk contoh, konversi 10×10 | Katalog produk dengan konversi kemasan masing-masing |
| Satu rak | Banyak lokasi: rak, etalase, gudang, lemari khusus |
| Skenario menghapus seluruh stok | Data asli tidak pernah bisa dihapus massal; skenario hanya di sandbox |
| Tanpa pengguna | Login, peran, dan jejak audit per transaksi |
| Satu baris struk per transaksi | Satu struk berisi banyak produk dan satuan |
| Latihan pada soal tetap | Latihan dan sandbox bisa memakai salinan data asli |

## Prinsip keselamatan data

1. **Data asli dan sandbox terpisah secara fisik.** Sandbox adalah salinan berkas basis data (`VACUUM INTO`), bukan tanda di tabel yang sama. Transaksi sandbox tidak mungkin bocor ke stok asli.
2. **Mode selalu terlihat.** Saat di sandbox, seluruh layar diberi pita warna berbeda bertuliskan "SANDBOX — tidak memengaruhi stok asli".
3. **Tidak ada penghapusan transaksi.** Kesalahan dikoreksi lewat transaksi pembalik (retur, penyesuaian) yang tercatat siapa dan kapan.
4. **Cadangan otomatis harian** ke berkas terpisah, dan bisa diunduh admin.

## Fitur yang diusulkan

### A. Master data
- **Produk**: nama dagang, nama generik, kekuatan, bentuk sediaan, golongan (bebas, bebas terbatas, keras, OOT, psikotropika, narkotika), stok minimum, dan barcode (opsional).
- **Konversi kemasan bertingkat per produk**: kotak → strip → butir, kotak → botol, atau satuan tunggal (salep, sirup). FEFO dan aturan P3 berlaku pada tingkat kemasan apa pun.
- **Lokasi**: rak, etalase, gudang, dan lemari khusus narkotika/psikotropika.
- **Pemasok** (PBF): nama, alamat, kontak.

### B. Penerimaan
- **Penerimaan per faktur**: pemasok, nomor dan tanggal faktur, lalu banyak baris berisi produk, lot/batch, kedaluwarsa, jumlah kotak, dan lokasi.
- Peringatan bila kedaluwarsa yang diterima sudah dekat (mis. < 6 bulan).
- Setiap kotak tetap punya penanda sendiri (P1); label penanda bisa dicetak.

### C. Penjualan
- **Struk multi-produk**: satu transaksi berisi banyak baris produk dan satuan; setiap baris punya rincian asal per kotak dan lot (P4–P6).
- **Penjualan dengan resep** untuk obat keras dan di atasnya: nomor resep, nama dokter, dan tanggal resep. Untuk psikotropika dan narkotika, nama dan alamat pasien wajib diisi.
- **Batal atau retur penjualan** sebagai transaksi pembalik yang mengembalikan isi ke kotak asalnya.

### D. Pengendalian stok
- **Kartu stok** per produk dan per lot: setiap masuk dan keluar beserta saldo berjalan, seperti kartu stok fisik di apotek.
- **Stok opname**: hitung fisik per lokasi; selisih dicatat sebagai penyesuaian beserta alasannya (P6 v1).
- **Retur ke pemasok** dan **pemusnahan** obat kedaluwarsa atau rusak, dengan berita acara.
- **Pindah lokasi** antar rak atau gudang tanpa mengubah lot.

### E. Laporan
- **Kedaluwarsa**: lot yang sudah lewat, akan lewat dalam 1, 3, atau 6 bulan, beserta nilai stoknya bila harga diaktifkan.
- **Stok minimum / defekta**: produk di bawah stok minimum, sebagai saran pesanan ke pemasok.
- **Penjualan harian** per produk dan per petugas.
- **Mutasi narkotika dan psikotropika** bulanan (saldo awal, masuk, keluar, saldo akhir) sebagai bahan pelaporan. Aplikasi menyiapkan data; pengiriman resmi tetap lewat kanal pemerintah.

### F. Pengguna dan peran
| Peran | Boleh |
|---|---|
| Admin | Kelola pengguna, master data, cadangan |
| Apoteker | Semua transaksi, opname, pemusnahan, laporan narkotika/psikotropika |
| TTK / asisten | Penerimaan, penjualan, pindah lokasi |
| Kasir | Penjualan non-resep |

Setiap transaksi menyimpan siapa yang mencatat dan kapan (jejak audit yang tidak bisa diubah).

### G. Sandbox dan latihan
- **Masuk sandbox** = salin data asli saat itu ke basis data sandbox. Di sandbox semua fitur bisa dipakai bebas, lalu **reset** (salin ulang dari data asli) atau **muat skenario** U1–U9.
- Latihan (P7) bisa membuat soal dari kondisi sandbox atau dari salinan data asli.
- Pemilih skenario dan tombol "Muat ulang" **hanya muncul di sandbox**.

## Usulan fase

| Fase | Isi | Hasil yang bisa dicoba |
|---|---|---|
| **1. Fondasi aman** | Sandbox (dua berkas basis data + pita mode), login dan peran, jejak audit, produk dan lokasi banyak dengan konversi per produk, cadangan harian | Admin membuat akun, menambah 3 produk dengan kemasan berbeda; skenario U1–U9 tetap lulus di sandbox; data asli tidak bisa dihapus massal |
| **2. Transaksi nyata** | Penerimaan per faktur, struk multi-produk, resep untuk obat keras, retur penjualan, kartu stok | Faktur 3 baris diterima; satu struk 3 produk dengan rincian per lot; kartu stok cocok dengan saldo |
| **3. Pengendalian** | Stok opname, retur pemasok, pemusnahan, pindah lokasi, golongan narkotika/psikotropika | Selisih opname tercatat sebagai penyesuaian; mutasi narkotika bulanan seimbang |
| **4. Laporan** | Kedaluwarsa, defekta, penjualan harian, mutasi narkotika/psikotropika, ekspor CSV | Laporan cocok dengan kartu stok untuk periode yang sama |

## Keputusan yang masih terbuka

- **Harga dan margin.** PRD v1 mengecualikan harga. Untuk apotek nyata, struk dan nilai stok biasanya butuh harga beli dan jual. Usulan: masukkan di fase 2 sebagai opsional.
- **Satu apotek atau banyak cabang.** Rencana ini mengasumsikan satu apotek dengan banyak lokasi di dalamnya.
- **Tempat berjalan.** Satu komputer di apotek (SQLite tetap cukup) atau server bersama yang diakses beberapa perangkat (perlu HTTPS dan mungkin PostgreSQL).
- **Batasan.** Aplikasi ini membantu pencatatan; kepatuhan regulasi (resep, pelaporan narkotika dan psikotropika) tetap tanggung jawab apoteker penanggung jawab.
