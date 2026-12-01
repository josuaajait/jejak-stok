---
name: stok-apotek-fefo
description: Use when implementing or reviewing the practicum's FEFO shelf, strip or tablet sales, actual lot allocations, packaging balances, or inventory simulator in Node.js.
---

# JejakStok — Alokasi stok eceran untuk praktikum apotek

Gunakan aturan ini ketika perubahan menyentuh pilihan kotak, bentuk kemasan, saldo, atau transaksi latihan. Untuk perilaku layar dan skenario penerimaan, lihat [PRD proyek](../../../PRD.md).

## Telusuri satu transaksi

1. Tulis kondisi awal per kotak. Cantumkan produk, penanda kotak, lot, kedaluwarsa, rak, jumlah strip utuh, dan sisa butir per strip terbuka. Ambil konversi dari produk. Dua kotak dengan lot yang sama tetap memiliki saldo masing-masing.
2. Saring stok menurut kelayakan dan satuan pesanan. Urutkan sumber yang memenuhi syarat dengan FEFO. Dahulukan sisa strip terbuka untuk pesanan butir di dalam kotak terpilih. Untuk pesanan strip, ambil strip utuh. Pertahankan isi kotak lama ketika kiriman baru mengubah prioritas rak.
3. Keluarkan usulan tanpa menulis perubahan stok. Petugas sudah mengambil barang sebelum memasukkan jumlah. Beri ruang untuk mencocokkan atau memperbaiki asal fisiknya. Jika asal belum jelas, pertahankan pesanan dalam peninjauan.
4. Saat simpan, validasi sumber aktual, satuan, jumlah, kemasan, dan saldo terkini. Catat satu penjualan, rincian mutasi aktual, dan perubahan kemasan secara atomik. Tangani pengiriman ulang agar penjualan yang sama mengurangi stok tepat sekali.
5. Cocokkan tiga bukti: baris struk per produk dan satuan, rincian per kotak dan lot, serta saldo fisik sesudah transaksi. Simulator memakai perhitungan yang sama pada salinan kondisi awal. Pratinjau, pembahasan dan pengulangan latihan menjaga buku stok kasir tetap utuh.

## Contoh pemeriksaan

B kedaluwarsa lebih dekat dan tinggal 3 butir. A punya satu strip utuh berisi 10. Pembeli meminta 5 butir. Usulan FEFO adalah B 3 dan A 2. Pengambilan aktual ternyata B 2 dan A 3. Setelah dikonfirmasi, satu baris struk memuat 5 butir, mutasi mencatat B 2 dan A 3, sisa B 1 dan A 7 butir dalam strip terbuka. A kini punya nol strip utuh.

Saat memeriksa kasus baru, hitung dua hal secara terpisah: jumlah butir ekuivalen dan jumlah strip yang masih utuh. Jumlah butir bisa cukup untuk pesanan, tetapi bentuk kemasannya belum tentu sesuai. Bandingkan prediksi peserta dengan FEFO jika soal menanyakan prioritas, dan dengan sumber aktual jika soal menanyakan saldo transaksi.
