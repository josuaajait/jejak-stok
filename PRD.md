# JejakStok — Aplikasi Praktikum Inventori Apotek dengan FEFO dan Penjualan Eceran

**PRD versi 1 · 1 Desember 2026 · Spesifikasi untuk prototipe Node.js**

Mahasiswa bisa mengikuti perjalanan satu kotak obat dari penerimaan di rak sampai penjualan strip atau butir terakhir. Petugas melihat asal stok sampai ke kotak dan lot. Pembeli melihat jumlah yang dibelinya. Mode latihan memakai kejadian yang sama untuk menguji pemahaman mahasiswa.

## Pengguna dan masalah

Klien pertama adalah mahasiswa ERP yang mempelajari kasus apotek. Ia memahami urutan langkah praktikum, tetapi kesulitan menghubungkan tiga hal ketika mencatat penjualan eceran: kotak yang dibuka, tanggal kedaluwarsa lot, dan sisa kemasan setelah obat diambil. Ia memakai aplikasi dalam dua peran, sebagai petugas yang menjalankan transaksi dan sebagai peserta latihan yang memprediksi hasilnya.

Praktikum *Warehouse Management in Odoo* memberi konteks yang sudah ia kenal. Halaman 8–9 memperlihatkan stok per lokasi dan nomor lot. Halaman 10 menelusuri perpindahan yang telah divalidasi. Kasus apotek mengembangkan konsep itu untuk penjualan eceran. Versi pertama dirancang sebagai aplikasi praktikum mandiri yang bisa diuji dengan kartu stok dan data contoh.

## Cakupan versi pertama

| Bagian | Tindakan pengguna | Hasil yang harus terlihat |
|---|---|---|
| Penerimaan dan rak | Terima kotak, pilih produk, isi lot, kedaluwarsa, dan rak. | Posisi pengambilan yang disarankan, kotak yang masih terbuka, dan saldo per kotak. |
| Kasir dan riwayat | Ambil barang secara fisik, masukkan jumlah dan satuan, cocokkan usulan dengan pengambilan aktual, lalu simpan. | Satu baris struk per produk dan satuan serta riwayat pengeluaran per kotak dan lot. |
| Simulator | Baca kondisi rak, prediksi asal barang dan saldo akhir, lalu buka pembahasan. | Alokasi FEFO, alasan pemilihan, dan perbedaan pertama antara prediksi dan hasil. Latihan bisa diulang. |

Alur pertama cukup memakai **satu produk contoh, satu rak, dan beberapa kotak**. Rasio kemasan mengikuti produk. Data demo menggunakan 10 strip per kotak dan 10 butir per strip. Penerimaan memakai kotak, penjualan memakai strip atau butir. Integrasi Odoo, pembayaran, penetapan harga, dan penggunaan operasional di apotek berada di luar cakupan versi ini.

## Perilaku produk

**P1 · Identitas stok.** Setiap kotak mempunyai penanda yang bisa dikenali petugas dan dihubungkan ke produk, lot, tanggal kedaluwarsa, dan rak. Dua kotak dari lot yang sama tetap bisa dibedakan. Saat satu strip dibuka, simpan asal kotak dan sisa butir pada strip tersebut. Membuka kotak atau strip hanya mengubah bentuk kemasan. Jumlah butir ekuivalen berkurang ketika transaksi penjualan disimpan.

**P2 · Urutan rak.** FEFO (*first expired, first out*) memprioritaskan stok layak jual yang paling dekat kedaluwarsa. Saat kiriman baru lebih dekat kedaluwarsa, rak menampilkan kotak yang kini diprioritaskan dan kotak terbuka yang perlu disisihkan. Kotak yang disisihkan mempertahankan lokasi, lot, dan sisa isinya. Hanya satu kotak menjadi prioritas pada satu langkah pengambilan. Petugas bisa berpindah ke kotak berikutnya untuk melengkapi satu pesanan.

**P3 · Satuan menentukan stok yang bisa diambil.** Untuk pesanan strip, cari strip utuh. Sepuluh butir dari dua strip terbuka tidak bisa memenuhi pesanan satu strip. Untuk pesanan butir, pilih tanggal paling dekat di antara stok yang memenuhi syarat, gunakan sisa strip terbuka pada kotak terpilih, kemudian buka strip utuh bila perlu. Petugas melihat alasan ketika sistem melewati kotak yang isinya tidak memenuhi satuan pesanan.

**P4 · Pengambilan fisik dan usulan.** Setelah mengambil obat, petugas mengisi produk, jumlah bulat positif, dan satuan. Aplikasi menampilkan usulan FEFO dengan penanda kotak, lot, kedaluwarsa, jumlah, dan rak. Sampai tahap ini, saldo transaksi tetap seperti sebelum pesanan dibuat. Jika pengambilan aktual berbeda, petugas mengubah rincian asal sebelum menekan **Simpan penjualan**. Aplikasi mengizinkan koreksi ke stok yang layak dan cukup. Jika asal fisik belum bisa dikenali, biarkan pesanan dalam draf. Simpan penjualan hanya setelah petugas mencocokkan semua rincian. Draf tanpa asal terverifikasi tidak menghasilkan mutasi atau struk.

**P5 · Simpan sekali.** Saat disimpan, periksa kembali kelayakan, kondisi kemasan, dan saldo sumber aktual. Jumlah semua rincian harus tepat sama dengan baris pesanan setelah konversi. Simpan penjualan, perubahan kemasan, mutasi, dan saldo dalam satu transaksi. Jika salah satu sumber sudah terpakai, tampilkan sumber yang berubah dan minta petugas mencocokkan ulang. Kegagalan di tengah atau pengiriman ulang permintaan yang sama tidak boleh menghasilkan penjualan setengah jadi atau pengurangan ganda.

**P6 · Struk dan penelusuran.** Baris struk memuat nama produk, kuantitas, dan satuan. Dari nomor transaksi, petugas dapat melihat rincian aktual per kotak, lot, rak asal, jumlah dan satuan yang keluar, serta waktu simpan. Koreksi alokasi pada pesanan tidak mengubah saldo awal kotak secara terpisah. Selisih stok fisik yang perlu penyesuaian inventori adalah kejadian tersendiri.

**P7 · Belajar dari transaksi.** Mode latihan memakai mesin alokasi dan konversi yang sama dengan kasir. Untuk setiap soal, simpan kondisi awal tersendiri. Peserta memprediksi rincian dan sisa, kemudian melihat langkah per langkah mengapa sebuah kotak dipilih atau dilewati. Jika soal menyebut pengambilan aktual yang berbeda, tampilkan usulan FEFO dan saldo berdasarkan pengambilan aktual sebagai dua jawaban yang berbeda. Mengulang latihan memulihkan kondisi awal soal dan tidak menulis penjualan ke buku stok praktikum.

## Keputusan rancangan untuk prototipe

Berikut usulan teknis agar kasus uji memberi hasil yang konsisten. Uji alur bersama klien sebelum menjadikannya aturan permanen.

- Gunakan satu layanan domain Node.js untuk rak, pratinjau, penyimpanan, dan simulator. Pisahkan perhitungan alokasi dari operasi yang menyimpan perubahan. Pilihan basis data dan kerangka antarmuka terbuka selama penyimpanan mendukung transaksi atomik.
- Urutkan tanggal yang sama dengan mendahulukan kotak terbuka yang memenuhi satuan, kemudian urutan penerimaan dan penanda kotak. Jika ada beberapa strip terbuka pada kotak terpilih, usulkan strip yang dibuka lebih dulu, dengan penanda strip sebagai pembeda jika waktunya sama. Gunakan penanda yang sama di kartu fisik dan di layar.
- Gunakan tanggal simulasi yang eksplisit. Untuk data latihan, hanya stok dengan tanggal kedaluwarsa **setelah** tanggal simulasi yang layak. Ini konvensi uji perangkat lunak. Tentukan interpretasi label tanggal bersama klien jika kelak diperlukan untuk penggunaan lain.
- Simpan konversi dan saldo sebagai bilangan bulat. Pada contoh 10 butir per strip, 2 strip utuh dan 3 butir tersisa setara 23 butir. Tampilan juga harus menyebut bentuk fisiknya agar petugas tahu ada berapa strip utuh.

## Skenario penerimaan

Gunakan stok awal tersendiri untuk setiap baris. A dan B adalah kotak berlabel dari produk yang sama. Kecuali disebut lain, keduanya layak jual dan B lebih dekat kedaluwarsa. Boleh memakai kartu sebagai pembanding manual.

| ID | Kondisi dan tindakan | Hasil yang harus bisa diperiksa |
|---|---|---|
| U1 | A terbuka, sisa 5 strip utuh. Terima B berisi 10 strip utuh. | Prioritas pindah ke B. A tetap 5 strip dari lot asal. Total 15 strip. |
| U2 | B tersisa 2 strip utuh, A tersisa 5 strip utuh. Jual 3 strip sesuai usulan. | Struk 1 baris × 3 strip. Rincian B 2 dan A 1. Saldo B 0 dan A 4 strip. |
| U3 | B tersisa 3 butir. A memiliki satu strip utuh berisi 10 butir. Jual 5 butir sesuai usulan. | B keluar 3, A keluar 2. B habis. A memiliki satu strip terbuka sisa 8 butir dan 0 strip utuh. |
| U4 | Pakai kondisi awal U3. Petugas ternyata mengambil 2 butir dari B dan 3 dari A. | Setelah koreksi, struk tetap 5 butir. Riwayat menyimpan B 2 dan A 3. Sisa fisik B 1 dan A 7 butir. |
| U5 | Kotak B memiliki dua strip terbuka berisi 6 dan 4 butir. Pesan 1 strip, A kosong. | Pesanan tidak bisa disimpan. Jika A menyediakan 1 strip utuh yang layak, usulkan A dan pertahankan sisa B. |
| U6 | Batalkan pada pratinjau. Pada percobaan lain, paksa penyimpanan rincian kedua gagal, lalu coba kembali. Kirim ulang transaksi yang sudah berhasil. | Batal atau gagal mempertahankan saldo awal dan tidak membuat struk. Penyimpanan yang berhasil mengeluarkan stok sekali. Pengiriman ulang mengembalikan transaksi yang sama. |
| U7 | Dua pesanan memakai strip utuh terakhir. Keduanya sudah melihat pratinjau sebelum salah satu disimpan. | Hanya satu penyimpanan dapat mengambil strip. Pesanan lain diminta ditinjau. Saldo akhir nol dan satu pengeluaran tercatat. |
| U8 | Jalankan U2 di simulator dengan prediksi “3 dari B”, lalu ulangi. | Pembahasan menunjukkan B hanya punya 2. Pengulangan memulihkan B 2 dan A 5. Saldo dan riwayat kasir tidak berubah. |
| U9 | Pada tanggal simulasi, satu lot telah melewati batas kelayakan. Coba pilih lot itu saat koreksi. | Lot tidak dapat disimpan sebagai sumber. Jika stok layak tidak cukup, seluruh pesanan tetap dalam peninjauan. |

## Uji dengan klien dan keputusan lanjut

**Asumsi paling berisiko:** setelah mengambil barang lebih dulu, petugas masih bisa mengenali asal setiap strip atau butir. Sebelum menulis aplikasi, siapkan dua kartu kotak berisi lot, tanggal, jumlah strip utuh, dan sisa butir. Catat pengambilan yang benar secara terpisah. Lakukan tepat dua putaran awal dengan kondisi stok yang diatur ulang sebelum setiap putaran. Putaran strip memakai U2. Putaran butir memakai U4, termasuk koreksi ketika pengambilan aktual berbeda dari usulan. U3 tetap menjadi kasus uji perangkat lunak. Amati kapan ia perlu melihat kembali label atau meminta bantuan.

Target awal adalah asal dan kuantitas setiap rincian sesuai catatan pengamat pada kedua jenis penjualan, hasil per kotak cocok, dan total struk sama dengan total yang diambil. Jika asal sering tertukar atau hanya bisa ditebak, uji pencatatan penanda kotak saat diambil, lalu ulangi percobaannya. Jika pelabelan juga gagal, tinjau kembali kelayakan alur kasir dan pertimbangkan menjadikan simulator sebagai fokus proyek.

**Bukti portofolio yang direncanakan:** kartu stok awal, prediksi klien, hasil pengamatan dengan jumlah percobaan, satu contoh koreksi, serta demo dua menit yang menghubungkan rak, satu baris struk, rincian lot, dan saldo akhir. Laporkan hasil aktual setelah uji. Jika mengklaim alurnya lebih cepat, bandingkan tugas yang sama dari mulai mengambil sampai saldo per kotak selesai diverifikasi, dengan cara klien sekarang dan dengan prototipe.
