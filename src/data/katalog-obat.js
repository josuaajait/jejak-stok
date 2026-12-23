// Katalog contoh untuk data sintetis sandbox.
//
// Sumber nama: nama generik, kekuatan, dan bentuk sediaan mengikuti penulisan obat esensial di
// Formularium Nasional (Kepmenkes HK.01.07/MENKES/2197/2023). Peraturan perundang-undangan tidak
// dilindungi hak cipta (UU 28/2014 Pasal 42), jadi nama-nama ini aman dipakai ulang.
// Nama dagang sengaja TIDAK dipakai (merek milik produsen); produk diberi nama generik.
//
// Yang SINTETIS (bukan data resmi): konversi kemasan dibuat mengikuti kemasan umum di pasaran,
// harga jual hanya perkiraan kasar untuk latihan, dan golongan dicek seperlunya — periksa ulang
// terhadap lampiran Fornas dan izin edar BPOM sebelum dipakai untuk apa pun di luar sandbox.
//
// Bentuk kemasan: kemasan → tengah → kecil. tengahPerKemasan dan kecilPerTengah memetakan ke
// strip_per_kotak dan butir_per_strip. kecilPerTengah = 1 berarti tidak dijual eceran (sirup, salep).

const tablet = { kemasan: 'kotak', tengah: 'strip', kecil: 'tablet' };
const kapsul = { kemasan: 'kotak', tengah: 'strip', kecil: 'kapsul' };
const botol = { kemasan: 'dus', tengah: 'botol', kecil: 'botol' };
const tube = { kemasan: 'dus', tengah: 'tube', kecil: 'tube' };
const sachet = { kemasan: 'kotak', tengah: 'sachet', kecil: 'sachet' };

// harga: [per kemasan tengah, per satuan kecil] dalam rupiah.
export const KATALOG_OBAT = [
  // Obat bebas
  { generik: 'Parasetamol', kekuatan: '500 mg', bentuk: 'tablet', golongan: 'bebas', satuan: tablet, isi: [10, 10], harga: [5000, 600] },
  { generik: 'Parasetamol', kekuatan: '120 mg/5 mL', bentuk: 'sirup 60 mL', golongan: 'bebas', satuan: botol, isi: [1, 1], harga: [9000, 9000] },
  { generik: 'Antasida DOEN', kekuatan: '200 mg/200 mg', bentuk: 'tablet kunyah', golongan: 'bebas', satuan: tablet, isi: [10, 10], harga: [4000, 500] },
  { generik: 'Oralit', kekuatan: '200 mL', bentuk: 'serbuk', golongan: 'bebas', satuan: sachet, isi: [10, 1], harga: [1500, 1500] },
  { generik: 'Kalsium laktat', kekuatan: '500 mg', bentuk: 'tablet', golongan: 'bebas', satuan: tablet, isi: [10, 10], harga: [3000, 400] },

  // Obat bebas terbatas
  { generik: 'Klorfeniramin maleat', kekuatan: '4 mg', bentuk: 'tablet', golongan: 'bebas_terbatas', satuan: tablet, isi: [10, 10], harga: [2500, 300] },
  { generik: 'Ibuprofen', kekuatan: '200 mg', bentuk: 'tablet', golongan: 'bebas_terbatas', satuan: tablet, isi: [10, 10], harga: [4000, 500] },
  { generik: 'Gliseril guaiakolat', kekuatan: '100 mg', bentuk: 'tablet', golongan: 'bebas_terbatas', satuan: tablet, isi: [10, 10], harga: [3000, 400] },

  // Obat keras
  { generik: 'Amoksisilin', kekuatan: '500 mg', bentuk: 'kapsul', golongan: 'keras', satuan: kapsul, isi: [10, 10], harga: [8000, 900] },
  { generik: 'Amoksisilin', kekuatan: '125 mg/5 mL', bentuk: 'sirup kering 60 mL', golongan: 'keras', satuan: botol, isi: [1, 1], harga: [12000, 12000] },
  { generik: 'Siprofloksasin', kekuatan: '500 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [10, 10], harga: [9000, 1000] },
  { generik: 'Metformin', kekuatan: '500 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [10, 10], harga: [5000, 600] },
  { generik: 'Glibenklamid', kekuatan: '5 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [10, 10], harga: [3500, 400] },
  { generik: 'Amlodipin', kekuatan: '5 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [3, 10], harga: [6000, 700] },
  { generik: 'Kaptopril', kekuatan: '25 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [10, 10], harga: [3500, 400] },
  { generik: 'Simvastatin', kekuatan: '20 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [3, 10], harga: [7000, 800] },
  { generik: 'Omeprazol', kekuatan: '20 mg', bentuk: 'kapsul', golongan: 'keras', satuan: kapsul, isi: [3, 10], harga: [9000, 1000] },
  { generik: 'Asam mefenamat', kekuatan: '500 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [10, 10], harga: [5000, 600] },
  { generik: 'Deksametason', kekuatan: '0,5 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [10, 10], harga: [2500, 300] },
  { generik: 'Salbutamol', kekuatan: '2 mg', bentuk: 'tablet', golongan: 'keras', satuan: tablet, isi: [10, 10], harga: [3000, 350] },
  { generik: 'Gentamisin', kekuatan: '0,1%', bentuk: 'salep kulit 5 g', golongan: 'keras', satuan: tube, isi: [1, 1], harga: [7000, 7000] },
  { generik: 'Hidrokortison', kekuatan: '2,5%', bentuk: 'krim 5 g', golongan: 'keras', satuan: tube, isi: [1, 1], harga: [6000, 6000] },

  // Obat-obat tertentu (OOT)
  { generik: 'Tramadol', kekuatan: '50 mg', bentuk: 'kapsul', golongan: 'oot', satuan: kapsul, isi: [10, 10], harga: [10000, 1100] },
  { generik: 'Dekstrometorfan', kekuatan: '15 mg', bentuk: 'tablet', golongan: 'oot', satuan: tablet, isi: [10, 10], harga: [3000, 350] },
  { generik: 'Triheksifenidil', kekuatan: '2 mg', bentuk: 'tablet', golongan: 'oot', satuan: tablet, isi: [10, 10], harga: [3500, 400] },

  // Psikotropika dan narkotika
  { generik: 'Diazepam', kekuatan: '2 mg', bentuk: 'tablet', golongan: 'psikotropika', satuan: tablet, isi: [10, 10], harga: [4000, 450] },
  { generik: 'Alprazolam', kekuatan: '0,5 mg', bentuk: 'tablet', golongan: 'psikotropika', satuan: tablet, isi: [10, 10], harga: [6000, 700] },
  { generik: 'Kodein', kekuatan: '10 mg', bentuk: 'tablet', golongan: 'narkotika', satuan: tablet, isi: [10, 10], harga: [8000, 900] },
];

export const LOKASI_SINTETIS = [
  { kode: 'R1', nama: 'Rak obat bebas', jenis: 'rak' },
  { kode: 'R2', nama: 'Rak obat keras', jenis: 'rak' },
  { kode: 'ETL1', nama: 'Etalase depan', jenis: 'etalase' },
  { kode: 'GDG1', nama: 'Gudang belakang', jenis: 'gudang' },
  { kode: 'LK-PSI', nama: 'Lemari khusus psikotropika', jenis: 'lemari_khusus' },
  { kode: 'LK-NAR', nama: 'Lemari khusus narkotika', jenis: 'lemari_khusus' },
];

// Nama pemasok fiktif. Jangan diganti dengan nama PBF sungguhan.
export const PEMASOK_SINTETIS = [
  { nama: 'PBF Contoh Sehat Sentosa (fiktif)', alamat: 'Jl. Contoh No. 1', telepon: '000-0001' },
  { nama: 'PBF Contoh Medika Nusantara (fiktif)', alamat: 'Jl. Contoh No. 2', telepon: '000-0002' },
  { nama: 'PBF Contoh Farma Abadi (fiktif)', alamat: 'Jl. Contoh No. 3', telepon: '000-0003' },
];
