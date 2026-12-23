// Akun saya: ganti kata sandi (wajib bila sedang memakai sandi sementara dari reset admin).
import { $, esc, ikon, pasangIkon, api, tampilPesan, pasangAppbar } from './umum.js';

function tandai(galat) {
  const form = $('formSandi');
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('[data-msg]').forEach((el) => { el.replaceChildren(); });
  let pertama = null;
  for (const g of galat) {
    const el = form.querySelector(`[data-kolom="${g.kolom}"]`);
    if (el) { el.setAttribute('aria-invalid', 'true'); pertama ??= el; }
    const msg = form.querySelector(`[data-msg="${g.kolom}"]`);
    if (msg) msg.innerHTML = `${ikon('x')}<span>${esc(g.pesan)}</span>`;
  }
  pertama?.focus();
}

(async () => {
  pasangIkon();
  const sesi = await pasangAppbar({ aktif: 'akun' });
  const { nama, username } = sesi.pengguna;
  $('infoAkun').innerHTML = `<span class="inisial" aria-hidden="true">${esc([...nama.trim()][0]?.toUpperCase() ?? '?')}</span>
    <div><b>${esc(nama)}</b><span class="sub data">${esc(username)}</span></div><span class="badge">${esc(sesi.peranLabel)}</span>`;
  if (sesi.pengguna.wajibGantiSandi) {
    tampilPesan($('wajibGanti'), 'peringatan', 'Kamu masuk dengan kata sandi sementara. Buat kata sandi baru sebelum melanjutkan.');
    $('s-lama').previousElementSibling.textContent = 'Kata sandi sementara';
  }
  $('s-lama').focus();

  $('formSandi').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if ($('s-baru').value !== $('s-ulang').value) { tandai([{ kolom: 'ulang', pesan: 'Kata sandi baru tidak sama' }]); return; }
    try {
      await api('PUT', '/api/akun/sandi', { sandiLama: $('s-lama').value, sandiBaru: $('s-baru').value });
      tandai([]);
      ['s-lama', 's-baru', 's-ulang'].forEach((id) => { $(id).value = ''; });
      if (sesi.pengguna.wajibGantiSandi) { location.href = '/'; return; }
      tampilPesan($('pesanSandi'), 'ok', 'Kata sandi diganti. Sesi di perangkat lain sudah diakhiri.');
    } catch (e) {
      tandai(e.rincian);
      if (!e.rincian.length) tampilPesan($('pesanSandi'), 'galat', e.message);
    }
  });
})();
