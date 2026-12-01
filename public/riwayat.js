// Layar Riwayat: daftar transaksi dan penelusuran satu nomor (deep link ?nomor=TRX-00001).
import { $, esc, pasangIkon, api, pasangAppbar, htmlTransaksi, formatWaktu } from './umum.js';

let terpilih = new URLSearchParams(location.search).get('nomor');

async function muatDaftar() {
  const daftar = await api('GET', '/api/penjualan');
  $('daftar').innerHTML = daftar.length
    ? daftar.map((t) => `
      <tr class="bisa-dipilih" data-nomor="${esc(t.nomor)}" aria-selected="${t.nomor === terpilih}">
        <td data-label="Nomor"><a class="tautan data" href="?nomor=${encodeURIComponent(t.nomor)}">${esc(t.nomor)}</a>
          <span class="sub">${esc(formatWaktu(t.disimpanPada))}</span></td>
        <td data-label="Struk">${esc(t.produk)}<span class="sub data">${t.jumlah} ${esc(t.satuan)}</span></td>
        <td class="data" data-label="Asal">${esc(t.asal ?? '—')}</td>
      </tr>`).join('')
    : '<tr><td colspan="3" class="empty">Belum ada penjualan. Simpan penjualan dari halaman Kasir.</td></tr>';
}

async function muatDetail() {
  if (!terpilih) {
    $('detail').innerHTML = '<div class="empty">Belum ada transaksi dipilih.</div>';
    return;
  }
  try {
    const t = await api('GET', `/api/penjualan/${encodeURIComponent(terpilih)}`);
    $('detail').innerHTML = htmlTransaksi(t);
  } catch (e) {
    $('detail').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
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

window.addEventListener('popstate', async () => {
  terpilih = new URLSearchParams(location.search).get('nomor');
  await muatDaftar();
  await muatDetail();
});

(async () => {
  pasangIkon();
  await pasangAppbar({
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
