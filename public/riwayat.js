// Layar Riwayat: daftar transaksi dan penelusuran satu nomor (deep link ?nomor=TRX-00001).
import { $, esc, ikon, ilustrasi, pasangIkon, api, konfirmasi, pasangAppbar, htmlTransaksi, formatWaktu, rupiah } from './umum.js';

let terpilih = new URLSearchParams(location.search).get('nomor');
let sesi = null;

const pesanGagal = (e) => `<div class="alert alert--galat" role="alert">${ikon('x')}<span>${esc(e.status ? e.message : 'Tidak bisa dimuat. Periksa apakah aplikasi masih berjalan, lalu muat ulang halaman.')}</span></div>`;

const BATAS = 200; // sama dengan daftarPenjualan di server
let giliran = 0;
async function muatDaftar() {
  const saring = new URLSearchParams(Object.entries({ cari: $('c-teks').value.trim(), dari: $('c-dari').value, sampai: $('c-sampai').value }).filter(([, v]) => v));
  const disaring = saring.size > 0;
  const ini = giliran += 1; // jawaban pencarian lama tidak menimpa yang baru
  $('hapusCari').classList.toggle('tersembunyi', !disaring);
  let daftar;
  try {
    daftar = await api('GET', `/api/penjualan?${saring}`);
    if (ini !== giliran) return;
    $('ketDaftar').textContent = daftar.length === BATAS ? `Menampilkan ${BATAS} struk terbaru. Persempit tanggalnya untuk melihat yang lebih lama.`
      : disaring && daftar.length ? `${daftar.length} struk ditemukan.` : '';
  } catch (e) {
    if (ini !== giliran) return;
    $('ketDaftar').textContent = '';
    $('daftar').innerHTML = `<tr><td colspan="3" class="empty">${pesanGagal(e)}</td></tr>`;
    return;
  }
  $('daftar').innerHTML = daftar.length
    ? daftar.map((t) => `
      <tr class="bisa-dipilih" data-nomor="${esc(t.nomor)}" aria-selected="${t.nomor === terpilih}">
        <td data-label="Nomor"><a class="tautan data" href="?nomor=${encodeURIComponent(t.nomor)}">${esc(t.nomor)}</a>
          <span class="sub">${esc(formatWaktu(t.disimpanPada))}</span></td>
        <td data-label="Isi"><span>${esc(t.isi ?? '—')}</span><span class="sub data">Dari ${esc(t.asal ?? '—')}</span></td>
        <td class="num" data-label="Total"><b>${rupiah(t.total)}</b>${t.status === 'diretur' ? '<span class="sub"><span class="badge badge--disisihkan">Diretur</span></span>' : ''}${t.dicatatOleh ? `<span class="sub riwayat__petugas">${esc(t.dicatatOleh)}</span>` : ''}</td>
      </tr>`).join('')
    : disaring ? '<tr><td colspan="3" class="empty">Tidak ada struk yang cocok. Periksa ejaan atau longgarkan tanggalnya.</td></tr>'
    : `<tr><td colspan="3" class="empty"><div class="kosong-besar">${ilustrasi('struk')}<b>Belum ada penjualan</b><p>Struk yang disimpan di Kasir muncul di sini.</p></div></td></tr>`;
}

async function muatDetail() {
  $('riwayat').classList.toggle('is-terpilih', Boolean(terpilih));
  if (!terpilih) {
    $('detail').innerHTML = `<div class="kosong-besar">${ilustrasi('struk')}<b>Pilih satu transaksi</b><p>Struk, kotak asal, dan lotnya tampil di sini.</p></div>`;
    return;
  }
  try {
    const t = await api('GET', `/api/penjualan/${encodeURIComponent(terpilih)}`);
    const bolehRetur = sesi?.izin.includes('retur') && t.status === 'selesai';
    $('detail').innerHTML = `<div class="aksi riwayat__aksi"><button type="button" class="btn btn--outline btn--kecil" id="cetakStruk">Cetak struk</button></div>`
      + htmlTransaksi(t) + (bolehRetur ? `
      <details class="alasan" id="bagianRetur">
        <summary>Retur / batalkan transaksi ini</summary>
        <form class="form" id="formRetur" novalidate>
          <p class="field__desc">Semua isi dikembalikan ke kotak asal dan struk ditandai diretur. Pemasukan ${rupiah(t.total)} tidak lagi dihitung di laporan. Tindakan ini tercatat di jejak audit.</p>
          <div class="field"><label class="field__label" for="retur-alasan">Alasan</label>
            <input class="control" id="retur-alasan" aria-describedby="retur-msg"><p class="field__msg" id="retur-msg"></p></div>
          <button type="submit" class="btn btn--outline btn--bahaya">Retur transaksi</button>
        </form>
      </details>` : '');
    $('cetakStruk').onclick = () => window.open(`/struk-cetak.html?nomor=${encodeURIComponent(t.nomor)}&cetak=1`, 'cetak-struk', 'width=420,height=640');
    $('formRetur')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!await konfirmasi({ judul: `Retur ${t.nomor}?`, isi: 'Isi kembali ke rak dan pemasukan dibatalkan.', aksi: 'Retur transaksi' })) return;
      try {
        await api('POST', `/api/penjualan/${encodeURIComponent(t.nomor)}/retur`, { alasan: $('retur-alasan').value });
        await muatDaftar();
        await muatDetail();
      } catch (e) {
        $('retur-alasan').setAttribute('aria-invalid', 'true');
        $('retur-alasan').focus();
        $('retur-msg').innerHTML = `${ikon('x')}<span>${esc(e.message)}</span>`;
      }
    });
  } catch (e) {
    $('detail').innerHTML = pesanGagal(e);
  }
}

async function pilih(nomor) {
  terpilih = nomor;
  history.pushState(null, '', `?nomor=${encodeURIComponent(nomor)}`);
  document.querySelectorAll('#daftar tr[data-nomor]').forEach((tr) => tr.setAttribute('aria-selected', String(tr.dataset.nomor === nomor)));
  await muatDetail();
  $('judulDetail').focus();
}

$('daftar').addEventListener('click', (ev) => {
  const tr = ev.target.closest('tr[data-nomor]');
  if (!tr) return;
  ev.preventDefault();
  pilih(tr.dataset.nomor);
});

$('formCari').addEventListener('submit', (ev) => { ev.preventDefault(); muatDaftar(); });
$('hapusCari').onclick = () => { $('formCari').reset(); $('c-teks').focus(); muatDaftar(); };

window.addEventListener('popstate', async () => {
  terpilih = new URLSearchParams(location.search).get('nomor');
  await muatDaftar();
  await muatDetail();
});

(async () => {
  pasangIkon();
  sesi = await pasangAppbar({
    aktif: 'riwayat',
    saatBerubah: async () => {
      terpilih = null;
      history.replaceState(null, '', location.pathname);
      await muatDaftar();
      await muatDetail();
    },
  });
  await muatDaftar();
  await muatDetail();
})();
