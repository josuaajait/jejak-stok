// Beranda: ringkasan hari ini. Tiap bagian dimuat sendiri, jadi satu yang gagal tidak menutup yang lain.
import { $, esc, ikon, pasangIkon, api, pasangAppbar, ilustrasi, formatTanggal, rupiah } from './umum.js';

let sesi;
const boleh = (izin) => sesi.izin.includes(izin);
const BARIS = 5;

const TOMBOL = [
  { href: '/kasir.html', label: 'Buka kasir', ikon: 'cart', izin: 'penjualan' },
  { href: '/penerimaan.html', label: 'Terima barang', ikon: 'truk', izin: 'penerimaan' },
  { href: '/rak.html', label: 'Lihat rak', ikon: 'shelf', izin: 'lihat' },
];

/* ---------- Bagian: memuat, gagal, berhasil ---------- */
const giliran = {};
async function muat(id, jalur, gambar) {
  const el = $(id);
  const ini = giliran[id] = (giliran[id] ?? 0) + 1; // jawaban lama tidak menimpa yang baru
  el.setAttribute('aria-busy', 'true');
  if (!el.innerHTML) el.innerHTML = '<p class="muted">Memuat…</p>';
  try {
    const data = await api('GET', jalur);
    if (ini === giliran[id]) el.innerHTML = gambar(data);
  } catch (e) {
    if (ini !== giliran[id]) return;
    el.innerHTML = `<div class="alert alert--galat" role="alert">${ikon('x')}<span>${esc(e.status ? e.message : 'Tidak bisa dimuat. Periksa apakah aplikasi masih berjalan.')}</span></div>
      <button type="button" class="btn btn--outline">${ikon('rotate')}Coba lagi</button>`;
    el.querySelector('button').onclick = () => muat(id, jalur, gambar);
  } finally {
    if (ini === giliran[id]) el.removeAttribute('aria-busy');
  }
}

const beres = (teks) => `<p class="beres">${ikon('check')}<span>${esc(teks)}</span></p>`;
const semua = (href, teks) => `<a class="btn btn--tipis" href="${href}">${esc(teks)}${ikon('arrow')}</a>`;

/* ---------- Hari ini ---------- */
// Struk selalu dicap jam asli, juga di sandbox. "sampai" bawaan dari server adalah hari ini.
const hariIni = (tanggalAplikasi) => (l) => {
  const h = l.perHari.find((x) => x.hari === l.sampai) ?? { pendapatan: 0, transaksi: 0 };
  return `<dl class="hari-ini__angka">
      <div><dt>Pemasukan hari ini</dt><dd>${rupiah(h.pendapatan)}</dd></div>
      <div><dt>Transaksi</dt><dd>${h.transaksi}</dd></div>
    </dl>
    ${l.sampai === tanggalAplikasi ? '' : `<p class="field__desc">Struk dicatat dengan tanggal sebenarnya, ${esc(formatTanggal(l.sampai))}.</p>`}`;
};

/* ---------- Kedaluwarsa ---------- */
const sisaHari = (n) => (n < 0 ? `Lewat ${-n} hari` : n === 0 ? 'Hari ini' : `${n} hari lagi`);
function kedaluwarsa(l) {
  if (!l.baris.length) return beres(`Tidak ada stok yang lewat atau akan kedaluwarsa dalam ${l.hari} hari.`);
  const lewat = l.baris.filter((b) => b.status === 'lewat').length;
  const segera = l.baris.length - lewat;
  return `<p class="ringkas">${lewat ? `<span class="badge badge--tidak-layak">${lewat} kotak sudah lewat</span>` : ''}
      ${segera ? `<span class="badge badge--disisihkan">${segera} kotak dalam ${l.hari} hari</span>` : ''}</p>
    <ul class="daftar">${l.baris.slice(0, BARIS).map((b) => `<li>
      <span><b>${esc(b.produk)}</b><span class="sub">${esc(b.penanda)} di ${esc(b.rak)} · sisa ${b.sisaButir} ${esc(b.labelButir)}</span></span>
      <span class="daftar__kanan"><b class="${b.status === 'lewat' ? 'teks-bahaya' : ''}">${sisaHari(b.sisaHari)}</b><span class="sub">${esc(formatTanggal(b.kedaluwarsa))}</span></span>
    </li>`).join('')}</ul>
    ${semua('/laporan.html#kedaluwarsa', `Lihat semua ${l.baris.length} kotak`)}`;
}

/* ---------- Defekta ---------- */
function defekta(l) {
  if (!l.produk.length) {
    return `<div class="kosong-besar">${ilustrasi('rak')}<b>Belum ada produk</b><p>Daftarkan obat dan lokasi rak dulu, lalu catat barang yang datang.</p>
      ${boleh('master') ? '<a class="btn btn--primary" href="/master.html">Buka Master data</a>' : ''}</div>`;
  }
  if (!l.defekta.length) return beres('Semua stok di atas batas minimum.');
  return `<ul class="daftar">${l.defekta.slice(0, BARIS).map((p) => `<li>
      <span><b>${esc(p.nama)}</b><span class="sub">Saran pesan ${p.saranPesanKemasan} ${esc(p.satuan.kemasan)}</span></span>
      <span class="daftar__kanan"><b class="${p.stokTengah ? '' : 'teks-bahaya'}">${p.stokTengah ? `Sisa ${p.stokTengah} ${esc(p.satuan.strip)}` : 'Habis'}</b><span class="sub">minimum ${p.stokMinimum}</span></span>
    </li>`).join('')}</ul>
    <div class="aksi">${boleh('penerimaan') ? '<a class="btn btn--outline" href="/penerimaan.html#sp">Buat surat pesanan</a>' : ''}
      ${semua('/laporan.html#persediaan', `Lihat semua ${l.defekta.length} produk`)}</div>`;
}

/* ---------- Penjualan terakhir ---------- */
const waktuSingkat = (iso) => new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function penjualan(daftar) {
  if (!daftar.length) {
    return `<div class="kosong-besar">${ilustrasi('struk')}<b>Belum ada penjualan</b><p>Struk yang disimpan di Kasir muncul di sini.</p></div>`;
  }
  return `<ul class="daftar">${daftar.slice(0, BARIS).map((t) => `<li>
      <span><a class="tautan data" href="/riwayat.html?nomor=${encodeURIComponent(t.nomor)}">${esc(t.nomor)}</a>${t.status === 'diretur' ? ' <span class="badge badge--disisihkan">Diretur</span>' : ''}
        <span class="sub">${esc(t.isi)}</span></span>
      <span class="daftar__kanan"><b>${rupiah(t.total)}</b><span class="sub">${esc(waktuSingkat(t.disimpanPada))}</span></span>
    </li>`).join('')}</ul>
    ${semua('/riwayat.html', 'Buka riwayat')}`;
}

/* ---------- Susun ---------- */
function sapa() {
  const jam = new Date().getHours();
  const waktu = jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam';
  $('sapaan').textContent = `Selamat ${waktu}, ${sesi.pengguna.nama}`;
}

async function muatSemua() {
  sapa();
  const kerja = [muat('isiPenjualan', '/api/penjualan', penjualan)];
  if (boleh('laporan')) {
    kerja.push(
      muat('isiEd', '/api/laporan/kedaluwarsa', kedaluwarsa),
      muat('isiDefekta', '/api/laporan/persediaan', defekta),
    );
  }
  // Tanggal aplikasi: hari ini, atau tanggal simulasi di sandbox.
  const { tanggalSimulasi } = await api('GET', '/api/pengaturan');
  const panjang = new Date(`${tanggalSimulasi}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('tanggalAplikasi').textContent = sesi.mode === 'sandbox' ? `Tanggal simulasi: ${panjang}` : panjang;
  if (boleh('laporan')) kerja.push(muat('isiHariIni', '/api/laporan/penjualan', hariIni(tanggalSimulasi)));
  await Promise.all(kerja);
}

(async () => {
  pasangIkon();
  sesi = await pasangAppbar({ aktif: 'beranda', saatBerubah: muatSemua });
  $('tombolCepat').innerHTML = TOMBOL.filter((t) => boleh(t.izin))
    .map((t, i) => `<a class="btn ${i ? 'btn--outline' : 'btn--primary'}" href="${t.href}">${ikon(t.ikon)}${t.label}</a>`).join('');
  if (boleh('laporan')) document.querySelectorAll('[data-izin="laporan"]').forEach((el) => el.classList.remove('tersembunyi'));
  else $('beranda').classList.remove('layout--beranda');
  await muatSemua();
})();
