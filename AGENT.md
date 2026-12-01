# JejakStok — Panduan agen

Proyek ini melatih mahasiswa ERP menelusuri stok dari rak sampai struk, sekaligus memperlihatkan kemampuan backend Node.js melalui transaksi yang bisa diperiksa. Gunakan Bahasa Indonesia untuk istilah yang dilihat klien, termasuk **kotak**, **lot**, **rak**, **strip utuh**, **sisa butir**, dan **Simpan penjualan**.

## Mulai dari tugas yang sedang dikerjakan

- Baca [brief](BRIEF.md) untuk tujuan dan eksperimen klien. Gunakan [PRD](PRD.md) sebagai acuan perilaku, batas versi pertama, dan contoh penerimaan U1–U9.
- Untuk perubahan yang memengaruhi alokasi, konversi, atau mutasi, baca [skill stok apotek](.agents/skills/stok-apotek-fefo/SKILL.md). Untuk perubahan tampilan, periksa istilah dan data yang memang perlu dilihat pengguna pada langkah tersebut, lalu ikuti [design system](design-system/jejakstok/MASTER.md) beserta [override layar operasional](design-system/jejakstok/pages/rak.md). Pakai token di `public/tokens.css` dan komponen di `public/ui.css`.
- Paket ini berisi spesifikasi. Saat bekerja di repositori aplikasi, periksa struktur, skrip, dan penyimpanan yang sudah ada sebelum memilih perintah atau menambah dependensi. Gunakan Node.js di backend. Pilihan framework dan basis data tetap terbuka.

## Urutan kerja yang bisa dicicil

| Potongan | Hasil yang bisa dicoba setelah satu sesi |
|---|---|
| Penerimaan | Daftarkan kotak pada rak. Masukkan lot yang lebih dekat kedaluwarsa dan periksa prioritas baru serta saldo kotak lama. |
| Kasir | Dari kondisi rak tersebut, jual strip lalu coba kasus butir. Telusuri satu nomor transaksi dari struk ke mutasi dan saldo fisik. |
| Latihan | Jalankan kasus kasir sebagai soal. Minta prediksi, tampilkan pembahasan, ulangi latihan, lalu cek saldo kasir. |

Jaga aturan alokasi dan konversi di satu tempat di backend. Layar rak, kasir, dan simulator perlu menghasilkan urutan yang sama untuk kondisi dan satuan yang sama. Simpan alokasi aktual yang dikonfirmasi agar riwayat penjualan tetap dapat dijelaskan jika prioritas rak berubah kemudian.

## Cara memeriksa hasil perubahan

Pilih contoh PRD yang langsung menyentuh perubahan. Catat kondisi awal dan hasil yang diharapkan sebelum menjalankannya lewat alur pengguna. Untuk penyimpanan penjualan, cek juga gagal di tengah, simpan ulang, dan dua permintaan yang berebut stok terakhir. Buktinya berupa struk yang tersimpan, jumlah per kotak, bentuk kemasan tersisa, serta banyaknya transaksi yang benar-benar terbentuk.

Untuk perubahan simulator, bandingkan satu kasus identik di kasir dan di latihan. Periksa buku stok kasir sebelum dan sesudah latihan diulang. Saat melaporkan pekerjaan, bedakan hasil uji perangkat lunak, hasil observasi klien, dan target yang masih harus dicoba. Bawa ke klien keputusan yang mengubah cara petugas mengenali asal pengambilan di rak.
