// Dipisah dari HTML karena Content-Security-Policy menolak skrip inline.
import { api, esc, rupiah, formatWaktu } from './umum.js';

document.getElementById('cetak').onclick = () => window.print();
document.getElementById('tutup').onclick = () => window.close();

const q = new URLSearchParams(location.search);
const [sesi, profil, t] = await Promise.all([api('GET', '/api/sesi'), api('GET', '/api/profil'), api('GET', `/api/penjualan/${encodeURIComponent(q.get('nomor'))}`)]);
document.documentElement.style.setProperty('--lebar', `${profil.lebarStruk}mm`);
const metode = { tunai: 'Tunai', nontunai: 'Non-tunai' }[t.metodeBayar] ?? t.metodeBayar;
document.title = `Struk ${t.nomor}`;
document.getElementById('struk').innerHTML = `
  ${sesi.mode === 'sandbox' ? '<div class="cap">SANDBOX - BUKAN STRUK ASLI</div>' : ''}
  <div class="tengah">
    <div class="nama">${esc(profil.nama || 'Apotek')}</div>
    ${profil.alamat ? `<div>${esc(profil.alamat)}</div>` : ''}
    ${profil.telepon ? `<div>Telp ${esc(profil.telepon)}</div>` : ''}
    ${profil.nomorSia ? `<div class="kecil">SIA ${esc(profil.nomorSia)}</div>` : ''}
  </div>
  <div class="garis"></div>
  <div class="baris"><span>${esc(t.nomor)}</span><span>${esc(formatWaktu(t.disimpanPada))}</span></div>
  ${t.dicatatOleh ? `<div>Kasir: ${esc(t.dicatatOleh)}</div>` : ''}
  ${t.status === 'diretur' ? '<div class="cap">DIRETUR / BATAL</div>' : ''}
  <div class="garis"></div>
  ${t.struk.map((b) => `<div class="item"><div>${esc(b.produk)}</div>
    <div class="baris"><span>${b.jumlah} ${esc(b.satuanLabel)} x ${rupiah(b.hargaSatuan)}</span><span>${rupiah(b.subtotal)}</span></div></div>`).join('')}
  <div class="garis"></div>
  <div class="baris total"><span>TOTAL</span><span>${rupiah(t.total)}</span></div>
  <div class="baris"><span>${esc(metode)}</span><span>${rupiah(t.dibayar)}</span></div>
  ${t.kembalian ? `<div class="baris"><span>Kembali</span><span>${rupiah(t.kembalian)}</span></div>` : ''}
  ${t.resep ? `<div class="garis"></div><div class="kecil">Resep ${esc(t.resep.nomor)} · ${esc(t.resep.dokter)}</div>` : ''}
  <div class="garis"></div>
  ${profil.apoteker ? `<div class="kecil tengah">Apoteker: ${esc(profil.apoteker)}${profil.nomorSipa ? ` (SIPA ${esc(profil.nomorSipa)})` : ''}</div>` : ''}
  ${profil.catatanStruk ? `<div class="tengah">${esc(profil.catatanStruk)}</div>` : ''}`;
// @page tidak menerima tinggi "auto", jadi panjang kertas dihitung dari isi struk (96px = 25,4mm).
const tinggi = Math.ceil(document.getElementById('struk').offsetHeight * 25.4 / 96) + 2;
document.getElementById('ukuranKertas').textContent = `@page { size: ${profil.lebarStruk}mm ${Math.max(tinggi, profil.lebarStruk)}mm; margin: 0; }`;
if (q.get('cetak') === '1') setTimeout(() => window.print(), 300);
