// Dipisah dari HTML karena Content-Security-Policy menolak skrip inline.
import { api, esc, formatTanggal } from './umum.js';

document.getElementById('cetak').onclick = () => window.print();
document.getElementById('tutup').onclick = () => window.close();

// Terbilang bahasa Indonesia (untuk jumlah pada SP narkotika/psikotropika).
const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
function terbilang(n) {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${terbilang(n - 10)} belas`;
  if (n < 100) return `${terbilang(Math.floor(n / 10))} puluh ${terbilang(n % 10)}`.trim();
  if (n < 200) return `seratus ${terbilang(n - 100)}`.trim();
  if (n < 1000) return `${terbilang(Math.floor(n / 100))} ratus ${terbilang(n % 100)}`.trim();
  if (n < 2000) return `seribu ${terbilang(n - 1000)}`.trim();
  return `${terbilang(Math.floor(n / 1000))} ribu ${terbilang(n % 1000)}`.trim();
}

const id = new URLSearchParams(location.search).get('id');
const [sesi, profil, sp] = await Promise.all([api('GET', '/api/sesi'), api('GET', '/api/profil'), api('GET', `/api/sp/${encodeURIComponent(id)}`)]);
const diawasi = ['psikotropika', 'narkotika'].includes(sp.jenis);
const judul = { reguler: 'SURAT PESANAN', oot: 'SURAT PESANAN OBAT-OBAT TERTENTU', psikotropika: 'SURAT PESANAN PSIKOTROPIKA', narkotika: 'SURAT PESANAN NARKOTIKA' }[sp.jenis];
document.title = `${sp.nomor} ${sp.pemasok.nama}`;
document.getElementById('sp').innerHTML = `
  ${sesi.mode === 'sandbox' ? '<p class="cap">SANDBOX - BUKAN SURAT PESANAN ASLI</p>' : ''}
  ${sp.status === 'draf' ? '<p class="draf">DRAF — belum ditandatangani</p>' : ''}
  <div class="kop"><b>${esc(profil.nama || 'Apotek')}</b><br>${esc(profil.alamat)}${profil.telepon ? ` · Telp ${esc(profil.telepon)}` : ''}${profil.nomorSia ? `<br>SIA ${esc(profil.nomorSia)}` : ''}</div>
  <h1>${judul}</h1>
  <div class="nomor">Nomor: ${esc(sp.nomor)}</div>
  <p>Yang bertanda tangan di bawah ini:<br>
    Nama: ${esc(profil.apoteker || '……………………')}<br>
    Jabatan: Apoteker Penanggung Jawab${profil.nomorSipa ? `<br>Nomor SIPA: ${esc(profil.nomorSipa)}` : ''}</p>
  <p>Mengajukan pesanan ${diawasi ? sp.jenis : 'obat'} kepada:<br>
    ${esc(sp.pemasok.nama)}${sp.pemasok.alamat ? `<br>${esc(sp.pemasok.alamat)}` : ''}${sp.pemasok.telepon ? `<br>Telp ${esc(sp.pemasok.telepon)}` : ''}</p>
  <table>
    <thead><tr><th>No</th><th>Nama obat</th><th>Kekuatan / bentuk</th><th>Kemasan</th><th class="num">Jumlah</th>${diawasi ? '<th>Terbilang</th>' : ''}</tr></thead>
    <tbody>${sp.baris.map((b, i) => `<tr><td class="num">${i + 1}</td><td>${esc(b.nama)}${b.namaGenerik ? `<br><small>${esc(b.namaGenerik)}</small>` : ''}</td>
      <td>${esc([b.kekuatan, b.bentuk].filter(Boolean).join(' · '))}</td><td>${esc(b.kemasan)} (${esc(b.isi)})</td>
      <td class="num">${b.jumlah}</td>${diawasi ? `<td>${esc(terbilang(b.jumlah))} ${esc(b.kemasan)}</td>` : ''}</tr>`).join('')}</tbody>
  </table>
  ${diawasi ? `<p>Untuk keperluan apotek ${esc(profil.nama || '')}${profil.alamat ? `, ${esc(profil.alamat)}` : ''}.</p>` : ''}
  ${sp.catatan ? `<p>Catatan: ${esc(sp.catatan)}</p>` : ''}
  <div class="ttd">${esc(formatTanggal(sp.tanggal))}<br>Apoteker Penanggung Jawab<div class="ruang"></div>
    <u>${esc(profil.apoteker || '……………………')}</u>${profil.nomorSipa ? `<br>SIPA ${esc(profil.nomorSipa)}` : ''}</div>`;
