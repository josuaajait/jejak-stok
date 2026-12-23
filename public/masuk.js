// Masuk, atau buat akun admin pertama bila aplikasi baru dipasang.
import { $, esc, ikon, pasangIkon, api, tampilPesan } from './umum.js';

let setup = false;
const KOLOM = ['nama', 'username', 'sandi', 'ulang'];

// Hanya alamat di aplikasi ini yang boleh jadi tujuan kembali.
function tujuanKembali() {
  const k = new URLSearchParams(location.search).get('kembali') ?? '/';
  return k.startsWith('/') && !k.startsWith('//') ? k : '/';
}

function tandai(galat) {
  KOLOM.forEach((k) => {
    const g = galat.find((x) => x.kolom === k);
    const c = $(`f-${k}`);
    if (g) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid');
    $(`f-${k}-msg`).innerHTML = g ? `${ikon('x')}<span>${esc(g.pesan)}</span>` : '';
  });
  const pertama = galat.find((g) => KOLOM.includes(g.kolom));
  if (pertama) $(`f-${pertama.kolom}`).focus();
}

$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const data = {
    nama: $('f-nama').value.trim(),
    username: $('f-username').value.trim(),
    sandi: $('f-sandi').value,
  };
  const galat = [];
  if (setup && !data.nama) galat.push({ kolom: 'nama', pesan: 'Isi nama lengkap' });
  if (!data.username) galat.push({ kolom: 'username', pesan: 'Isi username' });
  if (!data.sandi) galat.push({ kolom: 'sandi', pesan: 'Isi kata sandi' });
  if (setup && data.sandi !== $('f-ulang').value) galat.push({ kolom: 'ulang', pesan: 'Kata sandi tidak sama' });
  tandai(galat);
  tampilPesan($('pesan'), 'ok', '');
  if (galat.length) return;

  $('tombol').disabled = true;
  try {
    await api('POST', setup ? '/api/setup' : '/api/masuk', data);
    try { localStorage.removeItem('mode'); } catch { /* abaikan; lihat tema.js */ } // sesi baru selalu mulai di data asli
    location.href = tujuanKembali();
  } catch (e) {
    const perKolom = e.rincian.filter((g) => g.kolom);
    tandai(perKolom);
    if (!perKolom.length) tampilPesan($('pesan'), 'galat', e.message);
    $('tombol').disabled = false;
  }
});

(async () => {
  pasangIkon();
  const sesi = await api('GET', '/api/sesi');
  if (sesi.masuk) {
    location.href = tujuanKembali();
    return;
  }
  setup = sesi.perluSetup;
  if (setup) {
    $('judul').textContent = 'Buat akun admin pertama';
    $('desc').textContent = 'Aplikasi belum punya pengguna. Akun ini mengelola pengguna lain, master data, dan cadangan.';
    ['bidangNama', 'bidangUlang', 'f-sandi-desc'].forEach((id) => $(id).classList.remove('tersembunyi'));
    $('f-sandi').autocomplete = 'new-password';
    $('tombol').textContent = 'Buat akun dan masuk';
    $('f-nama').focus();
  } else {
    $('f-username').focus();
  }
})();
