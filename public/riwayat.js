// Layar Riwayat: daftar transaksi dan penelusuran satu nomor (deep link ?nomor=TRX-00001).
import { $, esc, pasangIkon, api, pasangAppbar, htmlTransaksi, formatWaktu, rupiah } from './umum.js';

let terpilih = new URLSearchParams(location.search).get('nomor');
let sesi = null;

async function muatDaftar() {
  const daftar = await api('GET', '/api/penjualan');
  $('daftar').innerHTML = daftar.length
    ? daftar.map((t) => `
      <tr class="bisa-dipilih" data-nomor="${esc(t.nomor)}" aria-selected="${t.nomor === terpilih}">
        <td data-label="Nomor"><a class="tautan data" href="?nomor=${encodeURIComponent(t.nomor)}">${esc(t.nomor)}</a>
          <span class="sub">${esc(formatWaktu(t.disimpanPada))}</span></td>
        <td data-label="Struk">${esc(t.isi ?? '—')}<span class="sub data">${rupiah(t.total)}${t.status === 'diretur' ? ' · diretur' : ''}${t.dicatatOleh ? ` · ${esc(t.dicatatOleh)}` : ''}</span></td>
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
    const bolehRetur = sesi?.izin.includes('retur') && t.status === 'selesai';
    $('detail').innerHTML = `<div class="aksi" style="margin-bottom: var(--space-md)"><button type="button" class="btn btn--outline btn--kecil" id="cetakStruk">Cetak struk</button></div>`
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
      if (!confirm(`Retur ${t.nomor}? Isi kembali ke rak dan pemasukan dibatalkan.`)) return;
      try {
        await api('POST', `/api/penjualan/${encodeURIComponent(t.nomor)}/retur`, { alasan: $('retur-alasan').value });
        await muatDaftar();
        await muatDetail();
      } catch (e) {
        $('retur-alasan').setAttribute('aria-invalid', 'true');
        $('retur-msg').innerHTML = `<span>${esc(e.message)}</span>`;
      }
    });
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
