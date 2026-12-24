# JejakStok

Aplikasi inventori apotek berbasis web dengan pengambilan stok **FEFO** (*First Expired, First Out*), penjualan eceran per strip atau butir, dan sandbox untuk latihan.

Apotek membeli obat per kotak, tetapi menjualnya per strip atau butir. JejakStok mencatat setiap kotak beserta lot dan tanggal kedaluwarsanya, sehingga penjualan 3 strip yang tampil sebagai satu baris di struk tetap bisa ditelusuri ke kotak asalnya, misalnya 2 strip dari kotak B dan 1 strip dari kotak A.

## Fitur

**Master data dan penerimaan**
- Katalog produk dengan konversi kemasan per produk (kotak → strip → butir, kotak → botol, atau satuan tunggal), golongan obat, stok minimum, dan harga.
- Koreksi lot, kedaluwarsa, dan harga beli faktur, yang baru berlaku setelah disetujui Apoteker atau Admin lain.
- Banyak lokasi: rak, etalase, gudang, dan lemari khusus narkotika/psikotropika.
- Penerimaan per faktur pemasok (PBF) dengan banyak baris. Setiap kotak mendapat penanda sendiri (`K00001`, dst.) dan ada peringatan bila kedaluwarsanya sudah dekat.

**Penjualan (kasir)**
- Usulan pengambilan FEFO dari lokasi jual. Petugas bisa mengoreksi usulan agar sesuai dengan kotak yang benar-benar diambil.
- Struk multi-produk, dengan rincian asal per kotak dan lot di setiap baris.
- Data resep wajib untuk obat keras, OOT, psikotropika, dan narkotika. Untuk psikotropika dan narkotika, nama dan alamat pasien juga wajib.
- Pembayaran tunai atau non-tunai, cetak struk thermal 58/80 mm, dan retur penjualan yang mengembalikan isi ke kotak asal.

**Pengendalian stok**
- Kartu stok per produk dengan saldo berjalan.
- Telusur lot untuk penarikan obat: sisa stok, lokasi, pemasok, dan struk yang memuat lot itu.
- Stok opname per lokasi dengan lembar hitung buta dan persetujuan apoteker.
- Pindah lokasi, retur ke pemasok, dan berita acara pemusnahan.
- Surat pesanan (reguler, OOT, psikotropika, narkotika) dari daftar defekta atau dibuat manual. Barang yang datang dicatat sebagai faktur dari SP, dengan jumlah yang dihitung sendiri.

**Laporan** (semua bisa diunduh sebagai CSV atau Excel; berkas dari sandbox berawalan `SANDBOX-`)
- Penjualan, HPP, dan laba kotor per hari, produk, petugas, dan metode bayar.
- Kedaluwarsa (sudah lewat dan segera lewat), persediaan dan nilai stok, serta defekta.
- Mutasi narkotika dan psikotropika bulanan sebagai bahan pelaporan.

**Pengguna, keamanan, dan data**
- Login dengan peran Admin, Apoteker, TTK, dan Kasir. Hak akses dibedakan per tindakan.
- Jejak audit yang hanya bisa ditambah, tidak bisa diubah atau dihapus.
- Kata sandi di-hash dengan scrypt, cookie sesi HttpOnly, dan pembatasan percobaan login.
- Cadangan otomatis harian (14 terakhir disimpan), dengan opsi salinan ke folder kedua seperti flashdisk atau folder sinkron cloud.

**Sandbox dan latihan**
- Sandbox adalah salinan terpisah dari basis data asli. Transaksi di sandbox tidak menyentuh stok asli, dan layar diberi pita penanda selama mode sandbox aktif.
- Skenario siap pakai (U1–U9) dan tanggal simulasi, hanya tersedia di sandbox.
- Simulator latihan: pengguna menebak asal pengambilan dan saldo akhir, lalu membandingkannya dengan hasil perhitungan yang juga dipakai kasir.

## Teknologi

- Node.js ≥ 22.13, tanpa dependensi eksternal (memakai `node:http` dan `node:sqlite` bawaan).
- SQLite untuk penyimpanan.
- Frontend HTML, CSS, dan JavaScript murni di folder `public/`.

## Menjalankan

```bash
git clone https://github.com/josuaajait/jejak-stok.git
cd jejak-stok
npm start
```

Buka <http://localhost:3000>. Pada pemasangan baru, aplikasi langsung meminta pembuatan akun admin pertama.

Folder data dan port bisa diganti:

```bash
node src/server.js --data <folder> --port <angka>
# atau lewat variabel lingkungan DATA_DIR dan PORT
```

Berkas data tersimpan di folder `data/`, yang tidak ikut masuk git:

| Berkas | Isi |
|---|---|
| `data/utama.db` | Data asli apotek |
| `data/sandbox.db` | Salinan untuk sandbox dan latihan |
| `data/cadangan/` | Cadangan harian data asli |

### Lupa kata sandi admin

Jalankan di komputer server:

```bash
npm run pulihkan-sandi -- <username> [--data <folder>]
```

Perintah ini mencetak sandi sementara yang wajib diganti saat masuk, dan tindakannya tercatat di jejak audit.

### Memulihkan cadangan

Ini bukan tombol undo. Semua transaksi **dan jejak audit** setelah cadangan dibuat akan hilang. Pakai hanya bila data rusak atau komputer diganti. Untuk salah transaksi pakai Retur, untuk salah faktur pakai Koreksi.

1. Hentikan JejakStok (`Ctrl+C` di terminalnya).
2. Di folder `data/`, ganti nama `utama.db` menjadi `utama-sebelum-pulih.db`. **Jangan dihapus**, karena inilah satu-satunya salinan transaksi terbaru.
3. Bila ada `utama.db-journal`, `utama.db-wal`, atau `utama.db-shm`, pindahkan juga ke luar folder `data/`. Bila tertinggal, berkas itu bisa merusak data yang dipulihkan.
4. **Salin** (bukan pindahkan) cadangan yang dipilih dari `data/cadangan/` atau folder cadangan kedua ke `data/`, lalu beri nama `utama.db`.
5. Jalankan `npm start`, masuk, lalu periksa struk terakhir di Riwayat.
6. Catat ulang transaksi yang hilang dan lakukan stok opname, karena isi rak sudah berbeda dari data.

Simpan catatan tertulis tentang siapa yang memulihkan, kapan, dan alasannya, sebab jejak audit ikut mundur.

## Pemecahan masalah

**`npm start` gagal dengan `ENOENT` atau `Could not read package.json`**

Jalankan `npm start` dari folder yang berisi `package.json`. Jika baru selesai menjalankan `git clone`, ketik `cd jejak-stok` terlebih dahulu.

**`ERR_MODULE_NOT_FOUND` menyebut `src/data/katalog-obat.js`**

Beberapa versi awal belum menyertakan katalog contoh untuk sandbox. Jika kamu memakai Git dan sedang berada di branch `main`, jalankan `git pull --ff-only`, lalu ulangi `npm start`. Jika memakai ZIP, unduh versi terbaru dan ekstrak ke folder baru. Simpan folder `data/` lama karena berisi data apotek.

**Port 3000 sudah dipakai (`EADDRINUSE`)**

Cek apakah JejakStok sudah berjalan di <http://localhost:3000>. Jika aplikasi lain memakai port tersebut, jalankan `node src/server.js --port 3001`, lalu buka <http://localhost:3001>. Biarkan terminal tetap terbuka selama memakai JejakStok.

## Pengujian

```bash
npm test
```

Pengujian memakai test runner bawaan Node (`node --test`) dan berada di folder `test/`.

## Struktur proyek

```
src/
  server.js         Server HTTP dan rute API
  gudang.js, db.js  Basis data utama/sandbox, migrasi, cadangan
  domain/           Logika inti FEFO dan latihan
  repo.js           Produk, lokasi, kotak
  faktur.js         Penerimaan per faktur
  kasir.js          Penjualan dan retur
  pengendalian.js   Opname, pindah lokasi, retur pemasok, pemusnahan
  laporan.js        Laporan dan kartu stok
  sp.js             Surat pesanan
  akun.js           Pengguna, sesi, peran, jejak audit
  skenario.js       Skenario sandbox
public/             Halaman dan aset frontend
test/               Pengujian otomatis
```

## Batasan

- Dirancang untuk satu apotek yang berjalan di satu komputer. Bila diakses lewat jaringan, pasang HTTPS di depannya.
- Aplikasi ini membantu pencatatan. Kepatuhan regulasi, seperti resep dan pelaporan narkotika/psikotropika lewat SIPNAP, tetap menjadi tanggung jawab apoteker penanggung jawab. Format surat pesanan perlu dicocokkan dengan ketentuan terbaru.
