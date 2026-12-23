// Master data: produk, lokasi, pengguna, cadangan, jejak audit. Tab tampil sesuai peran.
import { $, esc, ikon, pasangIkon, api, tampilPesan, konfirmasi, pasangAppbar, formatWaktu, rupiah, tandaiTab } from './umum.js';

let daftarProdukCache = [];

let sesi;
let ref;

const TAB = [
  { id: 'produk', label: 'Produk', izin: 'lihat', muat: muatProduk },
  { id: 'lokasi', label: 'Lokasi', izin: 'lihat', muat: muatLokasi },
  { id: 'pengguna', label: 'Pengguna', izin: 'pengguna', muat: muatPengguna },
  { id: 'profil', label: 'Profil apotek', izin: 'pengguna', muat: muatProfil },
  { id: 'cadangan', label: 'Cadangan', izin: 'cadangan', muat: muatCadangan },
  { id: 'audit', label: 'Jejak audit', izin: 'audit', muat: muatAudit },
];

/* ---------- Form umum: data-kolom → objek, galat per kolom ---------- */
function bacaForm(form) {
  const data = {};
  form.querySelectorAll('[data-kolom]').forEach((el) => {
    const nilai = el.type === 'number' || 'angka' in el.dataset ? (el.value === '' ? null : Number(el.value)) : el.value.trim();
    const jalur = el.dataset.kolom.split('.');
    let o = data;
    jalur.slice(0, -1).forEach((k) => { o[k] ??= {}; o = o[k]; });
    o[jalur.at(-1)] = nilai;
  });
  return data;
}

function tandaiForm(form, galat) {
  form.querySelectorAll('[data-kolom]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('[data-msg]').forEach((el) => { el.replaceChildren(); });
  let pertama = null;
  for (const g of galat) {
    const el = form.querySelector(`[data-kolom="${g.kolom}"]`);
    const msg = form.querySelector(`[data-msg="${g.kolom}"]`);
    if (el) { el.setAttribute('aria-invalid', 'true'); pertama ??= el; }
    if (msg) msg.innerHTML = `${ikon('x')}<span>${esc(g.pesan)}</span>`;
  }
  pertama?.focus();
}

function pasangForm(form, kirim, sesudah) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const pesan = form.querySelector('[data-pesan]');
    const tombol = form.querySelector('[type="submit"]');
    tombol.disabled = true;
    try {
      const hasil = await kirim(bacaForm(form));
      tandaiForm(form, []);
      tampilPesan(pesan, 'ok', sesudah(hasil));
      form.querySelectorAll('input[data-kolom]:not([value])').forEach((el) => { el.value = ''; });
    } catch (e) {
      const perKolom = e.rincian.filter((g) => g.kolom);
      tandaiForm(form, perKolom);
      tampilPesan(pesan, 'galat', perKolom.length ? '' : e.message);
    } finally {
      tombol.disabled = false;
    }
  });
}

/* ---------- Produk ---------- */
const teksKemasan = (p) => (p.bisaEcer
  ? `1 ${p.satuan.kemasan} = ${p.stripPerKotak} ${p.satuan.strip} × ${p.butirPerStrip} ${p.satuan.butir}`
  : `1 ${p.satuan.kemasan} = ${p.stripPerKotak} ${p.satuan.strip} (tidak diecer)`);

async function muatProduk() {
  const produk = await api('GET', '/api/produk');
  daftarProdukCache = produk;
  const pilih = $('h-produk').value;
  $('h-produk').innerHTML = produk.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
  if (produk.some((p) => String(p.id) === pilih)) $('h-produk').value = pilih;
  isiFormHarga();
  $('daftarProduk').innerHTML = produk.length ? produk.map((p) => `<tr>
    <td data-label="Produk"><b>${esc(p.nama)}</b><span class="sub">${esc([p.namaGenerik, p.kekuatan, p.bentuk].filter(Boolean).join(' · '))}</span></td>
    <td data-label="Golongan"><span class="badge badge--${esc(p.golongan)}">${esc(ref.golongan[p.golongan] ?? p.golongan)}</span></td>
    <td data-label="Kemasan">${esc(teksKemasan(p))}</td>
    <td class="num" data-label="Harga jual">${p.hargaJual.strip ? `${rupiah(p.hargaJual.strip)} / ${esc(p.satuan.strip)}` : '<span class="badge badge--tidak-layak">Belum diisi</span>'}${p.bisaEcer && p.hargaJual.butir ? `<span class="sub">${rupiah(p.hargaJual.butir)} / ${esc(p.satuan.butir)}</span>` : ''}</td>
    <td class="num" data-label="Stok minimum">${p.stokMinimum} ${esc(p.satuan.strip)}</td></tr>`).join('')
    : '<tr><td colspan="5" class="empty">Belum ada produk.</td></tr>';
}

function perbaruiLabelKemasan() {
  const k = $('p-skemasan').value || 'kotak';
  const t = $('p-sstrip').value || 'strip';
  const b = $('p-sbutir').value || 'butir';
  $('l-spk').textContent = `Isi ${t} per ${k}`;
  $('l-bps').textContent = `Isi ${b} per ${t}`;
  $('l-hstrip').textContent = `Harga jual per ${t} (Rp)`;
  $('l-hbutir').textContent = `Harga jual per ${b} (Rp)`;
  $('bidangHbutir').classList.toggle('tersembunyi', (Number($('p-bps').value) || 0) <= 1);
  const spk = Number($('p-spk').value) || 0;
  const bps = Number($('p-bps').value) || 0;
  $('ringkasKemasan').textContent = bps > 1
    ? `1 ${k} = ${spk} ${t} × ${bps} ${b} = ${spk * bps} ${b}. Bisa dijual per ${t} atau per ${b}.`
    : `1 ${k} = ${spk} ${t}. Dijual per ${t} saja (isi ${b} per ${t} = 1).`;
}

function isiFormHarga() {
  const p = daftarProdukCache.find((x) => String(x.id) === $('h-produk').value);
  if (!p) return;
  $('h-strip').value = p.hargaJual.strip || '';
  $('h-butir').value = p.hargaJual.butir || '';
  $('h-min').value = p.stokMinimum;
  $('l-h-strip').textContent = `Harga per ${p.satuan.strip} (Rp)`;
  $('l-h-butir').textContent = `Harga per ${p.satuan.butir} (Rp)`;
  $('bidang-h-butir').classList.toggle('tersembunyi', !p.bisaEcer);
}

/* ---------- Lokasi ---------- */
async function muatLokasi() {
  const lokasi = await api('GET', '/api/lokasi');
  $('daftarLokasi').innerHTML = lokasi.length ? lokasi.map((l) => `<tr>
    <td class="data" data-label="Kode"><b>${esc(l.kode)}</b></td>
    <td data-label="Nama">${esc(l.nama)}</td>
    <td data-label="Jenis">${esc(ref.jenisLokasi[l.jenis] ?? l.jenis)}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">Belum ada lokasi. Tambahkan minimal satu agar kotak bisa diterima.</td></tr>';
}

/* ---------- Pengguna ---------- */
async function muatPengguna() {
  const pengguna = await api('GET', '/api/pengguna');
  $('daftarPengguna').innerHTML = pengguna.map((p) => `<tr>
    <td data-label="Nama"><b>${esc(p.nama)}</b><span class="sub data">${esc(p.username)}</span></td>
    <td data-label="Peran">${esc(ref.peran[p.peran])}</td>
    <td data-label="Status">${p.aktif ? '<span class="badge badge--ok">Aktif</span>' : '<span class="badge">Nonaktif</span>'}</td>
    <td data-label=""><div class="aksi">${p.id === sesi.pengguna.id ? '<span class="muted">Kamu</span>'
    : `<button type="button" class="btn btn--outline btn--kecil" data-aktif="${p.aktif ? 0 : 1}" data-id="${p.id}">${p.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
       <button type="button" class="btn btn--outline btn--kecil" data-reset="${p.id}" data-nama="${esc(p.nama)}">Reset sandi</button>`}</div>
      ${p.wajibGantiSandi ? '<span class="sub">Memakai sandi sementara</span>' : ''}</td>
  </tr>`).join('');
}

/* ---------- Profil apotek ---------- */
async function muatProfil() {
  const p = await api('GET', '/api/profil');
  const form = $('formProfil');
  for (const [k, v] of Object.entries(p)) {
    const el = form.querySelector(`[data-kolom="${k}"]`);
    if (el) el.value = v;
  }
}

/* ---------- Cadangan ---------- */
function tampilStatusLuar(s) {
  $('c-folder').value = s.folder ?? '';
  const t = s.terakhir;
  if (!s.folder) tampilPesan($('statusLuar'), 'info', 'Belum ada folder kedua. Cadangan hanya tersimpan di komputer ini.');
  else if (!t) tampilPesan($('statusLuar'), 'info', `Cadangan berikutnya juga disalin ke ${s.folder}.`);
  else if (t.ok) tampilPesan($('statusLuar'), 'ok', `Salinan terakhir ke ${s.folder}: ${t.berkas} (${formatWaktu(t.waktu)}).`);
  else tampilPesan($('statusLuar'), 'galat', `Salinan ke ${s.folder} gagal ${formatWaktu(t.waktu)}: ${t.pesan}. Pastikan flashdisk terpasang.`);
}

async function muatCadangan() {
  tampilStatusLuar(await api('GET', '/api/cadangan/folder'));
  const daftar = await api('GET', '/api/cadangan');
  $('daftarCadangan').innerHTML = daftar.length ? daftar.map((c) => `<tr>
    <td class="data" data-label="Berkas">${esc(c.nama)}</td>
    <td data-label="Waktu">${esc(formatWaktu(c.waktu))}</td>
    <td class="num" data-label="Ukuran">${(c.ukuran / 1024).toFixed(0)} KB</td>
    <td data-label=""><a class="tautan" href="/api/cadangan/${encodeURIComponent(c.nama)}" download>Unduh</a></td></tr>`).join('')
    : '<tr><td colspan="4" class="empty">Belum ada cadangan.</td></tr>';
}

/* ---------- Audit ---------- */
function ringkasRincian(r) {
  return Object.entries(r).map(([k, v]) => `${k}: ${Array.isArray(v) && v.every((x) => typeof x !== 'object') ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ');
}

async function muatAudit() {
  const daftar = await api('GET', '/api/audit?batas=200');
  $('daftarAudit').innerHTML = daftar.map((a) => `<tr>
    <td class="nowrap" data-label="Waktu">${esc(formatWaktu(a.waktu))}</td>
    <td data-label="Pengguna">${esc(a.pengguna ?? '—')}</td>
    <td data-label="Mode">${a.mode === 'sandbox' ? '<span class="badge">Sandbox</span>' : '<span class="badge">Data asli</span>'}</td>
    <td data-label="Aksi"><b>${esc(a.aksi)}</b></td>
    <td data-label="Rincian"${Object.keys(a.rincian).length ? '' : ' class="kosong"'}><span class="sub data">${esc(ringkasRincian(a.rincian))}</span></td></tr>`).join('');
}

/* ---------- Tab ---------- */
function pilihTab(id) {
  const tampil = TAB.filter((t) => sesi.izin.includes(t.izin));
  const tab = tampil.find((t) => t.id === id) ?? tampil[0];
  tandaiTab($('tab'), tab.id);
  TAB.forEach((t) => $(`panel-${t.id}`).classList.toggle('tersembunyi', t.id !== tab.id));
  history.replaceState(null, '', `#${tab.id}`);
  tampilPesan($('pesanMaster'), 'galat', '');
  tab.muat().catch((e) => tampilPesan($('pesanMaster'), 'galat', e.message));
}

(async () => {
  pasangIkon();
  sesi = await pasangAppbar({ aktif: 'master', saatBerubah: () => pilihTab(location.hash.slice(1)) });
  ref = await api('GET', '/api/referensi');
  $('descMaster').textContent = sesi.mode === 'sandbox'
    ? 'Kamu sedang di sandbox: produk dan lokasi yang ditambah di sini hanya ada di sandbox.'
    : 'Produk dan lokasi di sini adalah data asli apotek.';

  const tampil = TAB.filter((t) => sesi.izin.includes(t.izin));
  $('tab').innerHTML = tampil.map((t) => `<button type="button" role="tab" id="tab-${t.id}" data-tab="${t.id}" aria-controls="panel-${t.id}">${t.label}</button>`).join('');
  $('tab').addEventListener('click', (ev) => { const b = ev.target.closest('[data-tab]'); if (b) pilihTab(b.dataset.tab); });

  // Form tambah hanya untuk peran yang berhak.
  document.querySelectorAll('[data-izin]').forEach((f) => f.classList.toggle('tersembunyi', !sesi.izin.includes(f.dataset.izin)));
  $('p-golongan').innerHTML = Object.entries(ref.golongan).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('l-jenis').innerHTML = Object.entries(ref.jenisLokasi).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('u-peran').innerHTML = Object.entries(ref.peran).map(([k, v]) => `<option value="${k}" ${k === 'kasir' ? 'selected' : ''}>${esc(v)}</option>`).join('');
  ['p-skemasan', 'p-sstrip', 'p-sbutir', 'p-spk', 'p-bps'].forEach((id) => $(id).addEventListener('input', perbaruiLabelKemasan));
  perbaruiLabelKemasan();

  pasangForm($('formProduk'), (d) => api('POST', '/api/produk', d), (p) => { muatProduk(); return `${p.nama} ditambahkan.`; });
  $('h-produk').addEventListener('change', isiFormHarga);
  pasangForm($('formHarga'), (d) => api('PUT', `/api/produk/${$('h-produk').value}`, d), (p) => { muatProduk(); return `Harga ${p.nama} disimpan.`; });
  pasangForm($('formLokasi'), (d) => api('POST', '/api/lokasi', d), (l) => { muatLokasi(); return `Lokasi ${l.kode} ditambahkan.`; });
  pasangForm($('formPengguna'), (d) => api('POST', '/api/pengguna', d), (p) => { muatPengguna(); $('u-sandi').value = ''; return `Akun ${p.username} dibuat.`; });
  $('daftarPengguna').addEventListener('click', async (ev) => {
    const r = ev.target.closest('[data-reset]');
    if (r) {
      if (!await konfirmasi({ judul: `Reset kata sandi ${r.dataset.nama}?`, isi: 'Sesinya langsung berakhir dan ia harus masuk dengan sandi sementara.', aksi: 'Reset kata sandi', sandbox: false })) return;
      try {
        const p = await api('PUT', `/api/pengguna/${r.dataset.reset}/sandi`, {});
        const box = $('pesanReset');
        box.className = 'alert alert--peringatan';
        box.innerHTML = `${ikon('alert')}<div>Sandi sementara untuk <b>${esc(p.username)}</b>: <b class="data sandi-sementara">${esc(p.sandiSementara)}</b><br>Berikan langsung ke orangnya. Sandi ini hanya ditampilkan sekali dan wajib diganti saat masuk.</div>`;
      } catch (e) { tampilPesan($('pesanReset'), 'galat', e.message); }
      muatPengguna();
      return;
    }
    const b = ev.target.closest('[data-id]');
    if (!b) return;
    const aktif = b.dataset.aktif === '1';
    if (!aktif && !await konfirmasi({ judul: 'Nonaktifkan pengguna ini?', isi: 'Sesinya langsung berakhir dan ia tidak bisa masuk sampai diaktifkan lagi.', aksi: 'Nonaktifkan', sandbox: false })) return;
    try { await api('PUT', `/api/pengguna/${b.dataset.id}`, { aktif }); } catch (e) { tampilPesan($('pesanReset'), 'galat', e.message); }
    muatPengguna();
  });
  pasangForm($('formProfil'), (d) => api('PUT', '/api/profil', d), (p) => `Profil ${p.nama} disimpan.`);
  $('formFolderLuar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      tampilStatusLuar(await api('PUT', '/api/cadangan/folder', { folder: $('c-folder').value }));
      tandaiForm($('formFolderLuar'), []);
    } catch (e) { tandaiForm($('formFolderLuar'), e.rincian); }
  });
  $('buatCadangan').onclick = async () => {
    try {
      const { nama } = await api('POST', '/api/cadangan', {});
      tampilPesan($('pesanCadangan'), 'ok', `Cadangan ${nama} dibuat.`);
      tampilStatusLuar(await api('GET', '/api/cadangan/folder'));
    } catch (e) { tampilPesan($('pesanCadangan'), 'galat', e.message); }
    muatCadangan();
  };

  pilihTab(location.hash.slice(1));
})();
