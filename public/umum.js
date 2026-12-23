// Bagian bersama semua layar: API, ikon, pesan, app bar, dan tampilan transaksi.
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ikon SVG (Lucide, ISC). Dekoratif: selalu didampingi teks.
const PATH = {
  apotek: '<path d="M4 9a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4a1 1 0 0 1 1 1v4a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-4a1 1 0 0 1 1-1h4a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-4a1 1 0 0 1-1-1V4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4a1 1 0 0 1-1 1z"/>',
  labu: '<path d="M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2"/><path d="M6.453 15h11.094"/><path d="M8.5 2h7"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  calendarX: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/>',
  minus: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  x: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  shelf: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  cap: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  ciut: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="m16 15-3-3 3-3"/>',
  terang: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  gelap: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sistem: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  unduh: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  keluar: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  truk: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  grafik: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  data: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
};
export const ikon = (nama) => `<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATH[nama]}</svg>`;
// Ilustrasi garis untuk keadaan kosong dan sukses. Dekoratif: selalu didampingi teks.
const ILUSTRASI = {
  // Struk kosong, kotak obat, dan kapsul
  struk: '<path class="isi" d="M44 18h56v84l-9-6-9 6-10-6-9 6-10-6-9 6z"/><path d="M56 38h32M56 52h20"/><rect class="isi" x="96" y="62" width="44" height="40" rx="5"/><path d="M96 74h44M114 88h8M118 84v8"/><g transform="rotate(-32 28 86)"><rect x="8" y="78" width="40" height="16" rx="8"/><path class="aksen" d="M28 78v16"/></g><path d="M4 110h148"/>',
  // Rak dua papan: kotak obat, botol, dan strip
  rak: '<path d="M10 8v104M146 8v104M10 54h136M10 104h136"/><path class="isi" d="M22 20h36v34H22zM64 30h22v24H64z"/><path d="M40 30v14M33 37h14"/><path class="isi" d="M102 28h28v26h-28z"/><path d="M106 18h20v10h-20zM102 38h28"/><rect class="isi" x="24" y="74" width="54" height="30" rx="5"/><path class="aksen" d="M36 84h.01M51 84h.01M66 84h.01M36 95h.01M51 95h.01M66 95h.01" stroke-width="6"/><path class="isi" d="M94 70h36v34H94zM94 82h36"/>',
  // Kotak obat dengan tanda centang
  sukses: '<path class="isi" d="M24 40h84v62a6 6 0 0 1-6 6H30a6 6 0 0 1-6-6z"/><path d="M24 40l12-18h60l12 18M66 22v18"/><path d="M58 74h16M66 66v16"/><circle class="isi" cx="114" cy="34" r="20"/><path d="m105 34 7 7 12-13"/>',
};
export const ilustrasi = (nama) => `<svg class="ilustrasi" viewBox="0 0 156 116" aria-hidden="true" focusable="false">${ILUSTRASI[nama]}</svg>`;
export const pasangIkon = (root = document) => {
  root.querySelectorAll('[data-ikon]').forEach((el) => { el.outerHTML = ikon(el.dataset.ikon); });
  root.querySelectorAll('[data-ilustrasi]').forEach((el) => { el.outerHTML = ilustrasi(el.dataset.ilustrasi); });
};

export async function api(metode, path, data) {
  const res = await fetch(path, {
    method: metode,
    // Mode yang sedang ditampilkan halaman ini; server menolak bila tab lain sudah mengubahnya.
    headers: { 'content-type': 'application/json', ...(document.documentElement.dataset.mode && { 'x-mode': document.documentElement.dataset.mode }) },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => { throw Object.assign(new Error('Tidak bisa menghubungi aplikasi. Periksa apakah aplikasi masih berjalan, lalu coba lagi.'), { rincian: [] }); });
  const isi = await res.json();
  if (res.status === 401 && !location.pathname.startsWith('/masuk')) {
    location.href = `/masuk.html?kembali=${encodeURIComponent(location.pathname + location.search)}`;
    return new Promise(() => {}); // berhenti di sini sampai halaman berpindah
  }
  if (res.status === 412 && $('pesanGlobal')) tampilPesan($('pesanGlobal'), 'galat', isi.galat);
  if (!res.ok) throw Object.assign(new Error(isi.galat), { status: res.status, rincian: isi.rincian ?? [] });
  return isi;
}

export function tampilPesan(el, jenis, teks) {
  const ik = { ok: 'check', galat: 'x', peringatan: 'alert', info: 'info' }[jenis];
  el.className = `alert alert--${jenis}`;
  el.innerHTML = teks ? `${ikon(ik)}<span>${esc(teks)}</span>` : '';
}

// Pengganti confirm(): selesai dengan true hanya jika tombol aksi ditekan. Fokus awal di "Kembali".
// Matikan `sandbox` untuk data yang selalu asli walau sedang di sandbox (mis. akun pengguna).
export function konfirmasi({ judul, isi, aksi, sandbox = document.documentElement.dataset.mode === 'sandbox' }) {
  const d = document.createElement('dialog');
  d.className = 'dialog';
  d.setAttribute('aria-labelledby', 'dialogJudul');
  d.setAttribute('aria-describedby', 'dialogIsi');
  d.innerHTML = `
    ${sandbox ? `<p class="dialog__mode">${ikon('labu')}Sandbox</p>` : ''}
    <h2 class="card__title" id="dialogJudul">${esc(judul)}</h2>
    <p id="dialogIsi">${esc(isi)}</p>
    <form method="dialog" class="aksi">
      <button class="btn btn--outline" value="" autofocus>Kembali</button>
      <button class="btn btn--bahaya-isi" value="ya">${esc(aksi)}</button>
    </form>`;
  d.addEventListener('click', (ev) => ev.stopPropagation()); // jangan dianggap klik di luar panel simulasi
  document.body.append(d);
  d.showModal();
  return new Promise((selesai) => {
    d.addEventListener('close', () => { d.remove(); selesai(d.returnValue === 'ya'); }, { once: true });
  });
}

export function formatWaktu(iso) {
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' });
}

export const rupiah = (n) => `${Number(n ?? 0) < 0 ? '−' : ''}Rp${Math.abs(Number(n ?? 0)).toLocaleString('id-ID')}`;

export function formatTanggal(ymd) {
  return new Date(`${ymd}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

const MENU = [
  ['Harian', [
    { id: 'beranda', href: '/', label: 'Beranda', ikon: 'home', izin: ['lihat'] },
    { id: 'kasir', href: '/kasir.html', label: 'Kasir', ikon: 'cart', izin: ['penjualan'] },
    { id: 'rak', href: '/rak.html', label: 'Rak', ikon: 'shelf', izin: ['lihat'] },
    { id: 'penerimaan', href: '/penerimaan.html', label: 'Penerimaan', ikon: 'truk', izin: ['penerimaan'] },
  ]],
  ['Kelola', [
    { id: 'stok', href: '/stok.html', label: 'Stok', ikon: 'package', izin: ['opname', 'penerimaan'] },
    { id: 'riwayat', href: '/riwayat.html', label: 'Riwayat', ikon: 'history', izin: ['lihat'] },
    { id: 'laporan', href: '/laporan.html', label: 'Laporan', ikon: 'grafik', izin: ['lihat'] },
    { id: 'master', href: '/master.html', label: 'Master data', ikon: 'data', izin: ['master', 'pengguna', 'cadangan', 'audit'] },
  ]],
  ['Belajar', [
    { id: 'latihan', href: '/latihan.html', label: 'Latihan', ikon: 'cap', izin: ['latihan'] },
  ]],
];

function htmlSidebar(aktif, izin) {
  const kelompok = MENU
    .map(([judul, isi]) => [judul, isi.filter((h) => h.izin.some((i) => izin.includes(i)))])
    .filter(([, isi]) => isi.length)
    .map(([judul, isi]) => `<p class="nav__kelompok">${judul}</p>${isi.map((h) =>
      `<a href="${h.href}" title="${h.label}" ${h.id === aktif ? 'aria-current="page"' : ''}>${ikon(h.ikon)}<span>${h.label}</span></a>`).join('')}`);
  // popover: di layar sempit menjadi menu geser; Esc, klik di luar, dan pengembalian fokus ditangani peramban.
  return `<div class="sisi" id="sisi" popover>
    <a class="brand" href="/"><span class="brand__tanda">${ikon('apotek')}</span><span class="brand__nama">JejakStok</span></a>
    <nav class="nav" aria-label="Halaman">${kelompok.join('')}</nav>
    <button type="button" class="sisi__ciut" id="tombolCiut">${ikon('ciut')}<span></span></button>
  </div>`;
}

function pasangCiut() {
  const tombol = $('tombolCiut');
  const akar = document.documentElement;
  const segarkan = () => {
    const ciut = akar.dataset.sisi === 'ciut';
    tombol.setAttribute('aria-expanded', String(!ciut));
    tombol.title = ciut ? 'Lebarkan menu' : 'Ciutkan menu';
    tombol.querySelector('span').textContent = tombol.title;
  };
  tombol.onclick = () => {
    if (akar.dataset.sisi === 'ciut') delete akar.dataset.sisi; else akar.dataset.sisi = 'ciut';
    try { localStorage.setItem('sisi', akar.dataset.sisi ?? 'lebar'); } catch { /* abaikan */ }
    segarkan();
  };
  segarkan();
}

const TEMA = { terang: 'Terang', gelap: 'Gelap', sistem: 'Ikut sistem' };
function pasangTema() {
  const segarkan = () => {
    const t = window.temaPilihan();
    $('tombolTema').innerHTML = ikon(t);
    $('tombolTema').setAttribute('aria-label', `Tema: ${TEMA[t]}`);
    $('tombolTema').title = `Tema: ${TEMA[t]}`;
  };
  $('menuTema').innerHTML = `<fieldset><legend>Tema tampilan</legend>${Object.entries(TEMA).map(([id, label]) =>
    `<label><input type="radio" name="tema" value="${id}" ${id === window.temaPilihan() ? 'checked' : ''}>${ikon(id)}${label}</label>`).join('')}</fieldset>`;
  $('menuTema').onchange = (ev) => { window.pilihTema(ev.target.value); segarkan(); };
  segarkan();
}

// Kerangka bersama: sidebar, bar atas (judul, tanggal, mode, tema, akun), dan pita sandbox berisi tanggal & skenario.
// Mengembalikan sesi agar halaman bisa menyesuaikan diri dengan peran.
export async function pasangAppbar({ aktif, saatBerubah }) {
  const sesi = await api('GET', '/api/sesi');
  if (!sesi.masuk) {
    location.href = `/masuk.html?kembali=${encodeURIComponent(location.pathname + location.search)}`;
    return new Promise(() => {});
  }
  // Sandi sementara dari reset admin harus diganti dulu.
  if (sesi.pengguna.wajibGantiSandi && aktif !== 'akun') {
    location.href = '/akun.html';
    return new Promise(() => {});
  }
  const sandbox = sesi.mode === 'sandbox';
  document.documentElement.dataset.mode = sesi.mode;
  try { localStorage.setItem('mode', sesi.mode); } catch { /* abaikan; lihat tema.js */ }
  const el = $('appbar');
  const judul = MENU.flatMap(([, isi]) => isi).find((h) => h.id === aktif)?.label ?? 'Akun saya';
  const nama = sesi.pengguna.nama;
  el.innerHTML = `
  ${htmlSidebar(aktif, sesi.izin)}
  <div class="atas">
    <button type="button" class="btn btn--ikon atas__menu" popovertarget="sisi" aria-label="Buka menu">${ikon('menu')}</button>
    <span class="atas__judul">${judul}</span>
    ${sandbox ? '' : '<span class="atas__tanggal" id="tanggalHariIni"></span>'}
    <button type="button" class="btn btn--outline" id="tombolMode">${ikon('labu')}<span>${sandbox ? 'Keluar dari sandbox' : 'Buka sandbox'}</span></button>
    <button type="button" class="btn btn--ikon" id="tombolTema" popovertarget="menuTema"></button>
    <button type="button" class="btn btn--polos atas__akun" popovertarget="menuAkun" aria-label="Akun ${esc(nama)}"><span class="inisial" aria-hidden="true">${esc([...nama.trim()][0]?.toUpperCase() ?? '?')}</span><span>${esc(nama)}</span></button>
  </div>
  <div class="menu" id="menuTema" popover></div>
  <div class="menu" id="menuAkun" popover>
    <p class="menu__judul"><b>${esc(nama)}</b>${esc(sesi.peranLabel)}</p>
    <a href="/akun.html">${ikon('user')}Akun saya</a>
    <button type="button" id="tombolKeluar">${ikon('keluar')}Keluar</button>
  </div>
  ${sandbox ? `<div class="pita" role="note"><b>${ikon('labu')}SANDBOX</b><span>Salinan untuk latihan. Stok asli tidak berubah.</span>
    <details class="simulasi" id="simulasi">
      <summary id="ringkasSimulasi">Tanggal &amp; skenario</summary>
      <div class="simulasi__isi">
        <div class="field">
          <label class="field__label" for="tanggal">Tanggal simulasi</label>
          <input class="control data" type="date" id="tanggal" aria-describedby="tanggal-desc">
          <p class="field__desc" id="tanggal-desc">Hanya stok yang kedaluwarsa setelah tanggal ini yang layak jual.</p>
        </div>
        <div class="field">
          <label class="field__label" for="skenario">Skenario</label>
          <select class="control" id="skenario"></select>
        </div>
        <button type="button" class="btn btn--primary" id="muatSkenario">Muat skenario</button>
        <button type="button" class="btn btn--outline" id="resetSandbox">Salin ulang data asli</button>
      </div>
    </details>
  </div>` : ''}
  <div class="alert" id="pesanGlobal" role="status" aria-live="polite"></div>`;
  pasangCiut();
  pasangTema();

  $('tombolKeluar').onclick = async () => {
    await api('POST', '/api/keluar', {});
    sessionStorageSet('draf-kasir', ''); // draf struk bisa memuat data pasien
    location.href = '/masuk.html';
  };
  $('tombolMode').onclick = async () => {
    await api('PUT', '/api/mode', { mode: sandbox ? 'utama' : 'sandbox' });
    location.reload();
  };

  // Dengan sandi sementara, server menolak semua permintaan selain ganti sandi.
  if (sesi.pengguna.wajibGantiSandi) {
    if (aktif !== 'akun') location.href = '/akun.html';
    return aktif === 'akun' ? sesi : new Promise(() => {});
  }

  const pengaturan = await api('GET', '/api/pengaturan');
  if (!sandbox) {
    $('tanggalHariIni').textContent = formatTanggal(pengaturan.tanggalSimulasi);
    $('tanggalHariIni').title = 'Kelayakan stok dihitung per hari ini';
    return sesi;
  }

  const simulasi = $('simulasi');
  document.addEventListener('click', (ev) => { if (!simulasi.contains(ev.target)) simulasi.open = false; });
  simulasi.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !simulasi.open) return;
    simulasi.open = false;
    $('ringkasSimulasi').focus();
  });
  const pasangTanggal = (ymd) => {
    $('tanggal').value = ymd;
    $('ringkasSimulasi').textContent = `Tanggal simulasi ${formatTanggal(ymd)}`;
  };

  const skenario = await api('GET', '/api/skenario');
  $('skenario').innerHTML = skenario
    .map((s) => `<option value="${s.nama}">${s.nama} · ${esc(s.judul)}</option>`).join('');
  $('skenario').value = sessionStorageGet('skenario') ?? 'U1';
  pasangTanggal(pengaturan.tanggalSimulasi);

  $('tanggal').onchange = async () => {
    try {
      await api('PUT', '/api/pengaturan', { tanggalSimulasi: $('tanggal').value });
      pasangTanggal($('tanggal').value);
      tampilPesan($('pesanGlobal'), 'ok', '');
    } catch (e) {
      tampilPesan($('pesanGlobal'), 'galat', e.message);
    }
    await saatBerubah?.();
  };
  $('muatSkenario').onclick = async () => {
    const nama = $('skenario').value;
    if (!await konfirmasi({ judul: `Muat skenario ${nama}?`, isi: 'Isi sandbox diganti kondisi awal skenario. Data asli tidak tersentuh.', aksi: 'Muat skenario' })) return;
    const hasil = await api('POST', `/api/skenario/${nama}`, {});
    sessionStorageSet('skenario', nama);
    pasangTanggal((await api('GET', '/api/pengaturan')).tanggalSimulasi);
    simulasi.open = false;
    tampilPesan($('pesanGlobal'), 'ok', `Skenario ${nama} dimuat: ${hasil.judul}`);
    await saatBerubah?.();
  };
  $('resetSandbox').onclick = async () => {
    if (!await konfirmasi({ judul: 'Salin ulang data asli?', isi: 'Semua percobaan di sandbox diganti salinan data asli saat ini.', aksi: 'Salin ulang' })) return;
    await api('POST', '/api/sandbox/reset', {});
    pasangTanggal((await api('GET', '/api/pengaturan')).tanggalSimulasi);
    simulasi.open = false;
    tampilPesan($('pesanGlobal'), 'ok', 'Sandbox berisi salinan data asli terbaru.');
    await saatBerubah?.();
  };
  return sesi;
}

export function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
export function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch { /* abaikan */ } }

// Struk (harga, total, pembayaran, resep, retur) + rincian pengeluaran per kotak (kasir dan riwayat).
export function htmlTransaksi(t) {
  const metode = { tunai: 'Tunai', nontunai: 'Non-tunai' }[t.metodeBayar] ?? t.metodeBayar;
  const resep = t.resep ? `<p class="struk__resep">Resep ${esc(t.resep.nomor)} · ${esc(t.resep.dokter)} · ${esc(formatTanggal(t.resep.tanggal))}${t.resep.pasien ? ` · Pasien ${esc(t.resep.pasien)}, ${esc(t.resep.alamat)}` : ''}</p>` : '';
  const koreksi = t.baris.filter((b) => b.dikoreksi);
  return `
    ${t.status === 'diretur' ? `<div class="alert alert--peringatan">${ikon('rotate')}<span><b>Diretur</b> ${esc(formatWaktu(t.retur.waktu))} oleh ${esc(t.retur.oleh ?? '—')}: ${esc(t.retur.alasan)}. Isi sudah kembali ke kotak asal.</span></div>` : ''}
    <div class="struk${t.status === 'diretur' ? ' is-diretur' : ''}">
      <div class="struk__kepala">
        <span class="data struk__nomor">${esc(t.nomor)}</span>
        <span class="muted">${esc(formatWaktu(t.disimpanPada))}${t.dicatatOleh ? ` · ${esc(t.dicatatOleh)}` : ''}</span>
      </div>
      <table class="struk__baris">
        <thead><tr><th scope="col">Produk</th><th scope="col" class="num">Jumlah</th><th scope="col" class="num">Harga</th><th scope="col" class="num">Subtotal</th></tr></thead>
        <tbody>${t.struk.map((b) => `<tr><td>${esc(b.produk)}</td><td class="num">${b.jumlah} ${esc(b.satuanLabel ?? b.satuan)}</td>
          <td class="num">${rupiah(b.hargaSatuan)}</td><td class="num">${rupiah(b.subtotal)}</td></tr>`).join('')}</tbody>
        <tfoot>
          <tr class="struk__total"><td colspan="3">Total</td><td class="num">${rupiah(t.total)}</td></tr>
          <tr><td colspan="3">${esc(metode)}${t.metodeBayar === 'tunai' ? ' · dibayar' : ''}</td><td class="num">${rupiah(t.dibayar)}</td></tr>
          ${t.kembalian ? `<tr><td colspan="3">Kembalian</td><td class="num">${rupiah(t.kembalian)}</td></tr>` : ''}
        </tfoot>
      </table>
      ${resep}
    </div>
    <h3 class="subjudul">Rincian pengeluaran per kotak</h3>
    <div class="table-wrap">
      <table class="table">
        <thead><tr>
          <th scope="col">Produk</th><th scope="col">Kotak, lot, rak</th><th scope="col">Kedaluwarsa</th>
          <th scope="col" class="num">Keluar</th><th scope="col">Perubahan kemasan</th>
        </tr></thead>
        <tbody>${t.baris.flatMap((b) => b.rincian.map((r) => `<tr>
          <td data-label="Produk">${esc(b.produk)}</td>
          <td data-label="Kotak"><span class="kotak-id">${esc(r.penanda)}</span><span class="sub data nowrap">${esc(r.lot)} · ${esc(r.rak)}</span></td>
          <td class="data nowrap" data-label="Kedaluwarsa">${esc(formatTanggal(r.kedaluwarsa))}</td>
          <td class="num" data-label="Keluar">${r.jumlah} ${esc(r.satuanLabel ?? r.satuan)}</td>
          <td data-label="Kemasan">${esc(r.keterangan)}</td>
        </tr>`)).join('')}</tbody>
      </table>
    </div>
    <p class="catatan">${koreksi.length
      ? `<span><b>Dikoreksi dari usulan FEFO</b> sesuai pengambilan aktual: ${koreksi.map((b) => `${esc(b.produk)} (usulan ${esc(b.usulanFefo.map((r) => `${r.penanda} ${r.jumlah}`).join(', ') || '—')})`).join('; ')}.</span>`
      : `<span>Semua baris sesuai usulan FEFO.</span>`}</p>`;
}

/* ---------- Gambar kemasan ---------- */
const STATUS_KOTAK = {
  prioritas: 'Ambil dulu',
  disisihkan: 'Terbuka, disisihkan',
  antre: 'Antre',
  'tidak layak': 'Tidak layak',
  habis: 'Habis',
  gudang: 'Di gudang',
  opname: 'Sedang opname',
};
export const kelasStatus = (status) => status.replace(' ', '-');
export function badgeStatus(status) {
  return `<span class="badge badge--${kelasStatus(status)}">${STATUS_KOTAK[status]}</span>`;
}

// Gambar isi satu kotak: strip (utuh, terbuka, kosong) dan butir di strip terbuka.
// opsi.keluarStrip / opsi.keluarButir menandai isi yang keluar pada transaksi (dipakai pratinjau kasir).
export function htmlIsi(k, produk, { keluarStrip = 0, keluarButir = {} } = {}) {
  const n = produk.stripPerKotak;
  const per = produk.butirPerStrip;
  const terbuka = k.stripTerbuka ?? [];
  const totalButir = k.stripUtuh * per + terbuka.reduce((a, s) => a + s.sisaButir, 0);
  const kosong = Math.max(0, n - k.stripUtuh - terbuka.length - keluarStrip);

  const slot = [
    ...Array.from({ length: k.stripUtuh }, () => '<span class="slot"></span>'),
    ...Array.from({ length: keluarStrip }, () => '<span class="slot slot--keluar"></span>'),
    ...terbuka.map((s) => `<span class="slot slot--terbuka" style="--isi:${s.sisaButir / per}"></span>`),
    ...Array.from({ length: kosong }, () => '<span class="slot slot--kosong"></span>'),
  ].join('');

  const baris = [
    ...terbuka.map((s) => ({ penanda: s.penanda, sisa: s.sisaButir })),
    ...Object.keys(keluarButir).filter((p) => !terbuka.some((s) => s.penanda === p)).map((p) => ({ penanda: p, sisa: 0 })),
  ];
  const butir = baris.map((b) => {
    const kel = keluarButir[b.penanda] ?? 0;
    const habis = Math.max(0, per - b.sisa - kel);
    return `<div class="butir-baris">
      <span class="data butir-baris__id">${esc(b.penanda)}</span>
      <span class="butir-titik" aria-hidden="true">${'<i class="butir"></i>'.repeat(b.sisa)}${'<i class="butir butir--keluar"></i>'.repeat(kel)}${'<i class="butir butir--habis"></i>'.repeat(habis)}</span>
      <span class="data butir-baris__n">${b.sisa}</span>
    </div>`;
  }).join('');

  const aria = `Kotak ${k.penanda}: ${k.stripUtuh} strip utuh, ${terbuka.length} strip terbuka, total ${totalButir} butir`
    + (keluarStrip ? `, ${keluarStrip} strip keluar` : '');
  return `<div class="slot-strip" style="--kolom:${Math.min(n, 10)}" role="img" aria-label="${esc(aria)}">${slot}</div>
    ${butir ? `<div class="butir-daftar">${butir}</div>` : ''}`;
}

const butirKotak = (k, produk) => k.stripUtuh * produk.butirPerStrip + (k.stripTerbuka ?? []).reduce((a, s) => a + s.sisaButir, 0);
// Sidik isi kotak, untuk mengenali kotak yang berubah (lihat tandaiPerubahan).
export const sidikKotak = (k) => `${k.stripUtuh}|${(k.stripTerbuka ?? []).map((s) => `${s.penanda}:${s.sisaButir}`).join(',')}|${k.status ?? ''}`;

// Satu kotak lepas, untuk latihan dan pratinjau kasir.
export function htmlKotak(k, produk, { ringkas = false, ...isi } = {}) {
  return `<article class="kotak">
    <div class="kotak__identitas">
      <span class="kotak__id">${esc(k.penanda)}</span>
      ${k.lot && !ringkas ? `<span class="kotak__lot data">${esc(k.lot)} · ${esc(k.rak)} · exp ${esc(formatTanggal(k.kedaluwarsa))}</span>` : ''}
    </div>
    <div>${htmlIsi(k, produk, isi)}</div>
    <div class="kotak__angka">
      <span><b class="data">${k.stripUtuh}</b> ${esc(produk.satuan?.strip ?? 'strip')} utuh</span>
      <span><b class="data">${butirKotak(k, produk)}</b> ${esc(produk.satuan?.butir ?? 'butir')}</span>
    </div>
  </article>`;
}

// Tandai kotak baru dan kotak yang isinya berubah sejak tampilan sebelumnya (animasi singkat).
export function tandaiPerubahan(wadah, sebelum) {
  const sesudah = new Map();
  wadah.querySelectorAll('[data-sig]').forEach((el) => {
    const { penanda, sig } = el.dataset;
    sesudah.set(penanda, sig);
    if (!sebelum?.size) return;
    if (!sebelum.has(penanda)) el.classList.add('is-baru');
    else if (sebelum.get(penanda) !== sig) el.classList.add('is-berubah');
  });
  return sesudah;
}

// Baris tab: panah kiri/kanan berpindah tab, dan tab aktif selalu terlihat saat barisnya digeser di ponsel.
export function tandaiTab(wadah, id) {
  wadah.querySelectorAll('[role="tab"]').forEach((b) => {
    const aktif = b.dataset.tab === id;
    b.setAttribute('aria-selected', String(aktif));
    b.tabIndex = aktif ? 0 : -1;
    if (aktif) wadah.scrollLeft = b.offsetLeft - wadah.offsetLeft - 24;
  });
  wadah.onkeydown = (ev) => {
    const arah = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
    if (!arah) return;
    const semua = [...wadah.querySelectorAll('[role="tab"]')];
    const tuju = semua[(semua.indexOf(ev.target) + arah + semua.length) % semua.length];
    tuju.focus();
    tuju.click();
  };
}

export const munculkan = (el) => el.classList.remove('tersembunyi');
