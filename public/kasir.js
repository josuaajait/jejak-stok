// Kasir: struk berisi banyak produk. Tiap baris punya usulan FEFO dan rincian asal yang dicocokkan
// dengan kotak fisik. Semua perhitungan (usulan, pemeriksaan, kemasan, harga) dilakukan server.
import {
  $, esc, ikon, pasangIkon, api, tampilPesan, konfirmasi, pasangAppbar, htmlTransaksi, htmlKotak, munculkan, rupiah, formatTanggal,
  sessionStorageGet, sessionStorageSet,
} from './umum.js';

const st = {
  baris: [], // [{ id, produk, jumlah, satuan, usulan, rincian: [{ penanda, jumlah, dicocokkan }] }]
  kunci: null,
  pratinjau: null,
  urut: 0,
  menyimpan: false,
  segar: {}, // nomor urut pembaruan usulan per produk; jawaban lama diabaikan
  pemilik: null, // pengguna dan mode; draf milik yang lain tidak dibuka
};
const DRAF = 'draf-kasir';
let produkList = [];
let ref = null;
let idBerikut = 1;

const kunciBaru = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const bulatPositif = (v) => Number.isInteger(v) && v > 0;
const angka = (v) => (String(v).trim() === '' ? null : Number(v));
let produkId = null;
const produkPilihan = () => produkList.find((p) => p.id === produkId);
const label = (produk, satuan) => produk?.satuan?.[satuan] ?? satuan;
const kapital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------- Form tambah ---------- */
async function muatProduk() {
  produkList = await api('GET', '/api/kasir/produk');
  if (produkId === null) perbaruiSatuan(); // teks yang sedang diketik dibiarkan
  else pilihProduk(produkPilihan());
}

/* Pencarian produk: pola combobox, fokus tetap di isian dan pilihan ditandai aria-activedescendant. */
const MAKS_PILIHAN = 50;
let cocok = [];
let disorot = 0;

function pilihProduk(p) {
  produkId = p?.id ?? null;
  $('f-produk').value = p?.nama ?? '';
  galatIsian('f-produk', '');
  tutupPilihan();
  perbaruiSatuan();
}

function galatIsian(id, pesan) {
  if (pesan) $(id).setAttribute('aria-invalid', 'true');
  else $(id).removeAttribute('aria-invalid');
  $(`${id}-msg`).innerHTML = pesan ? `${ikon('x')}<span>${esc(pesan)}</span>` : '';
}

function teksStok(p) {
  if (!p.stok.butir) return '<span class="cari__stok is-habis">Habis</span>';
  return `<span class="cari__stok">Sisa ${p.stok.strip ? `${p.stok.strip} ${esc(p.satuan.strip)}` : `${p.stok.butir} ${esc(p.satuan.butir)}`}</span>`;
}

function bukaPilihan() {
  // Produk yang sudah terpilih tidak menyaring daftar, supaya mudah diganti.
  const kata = produkId === null ? $('f-produk').value.toLowerCase().split(/\s+/).filter(Boolean) : [];
  cocok = produkList.filter((p) => kata.every((k) => `${p.nama} ${p.namaGenerik ?? ''}`.toLowerCase().includes(k)));
  disorot = Math.max(0, cocok.slice(0, MAKS_PILIHAN).findIndex((p) => p.id === produkId));
  $('pilihanProduk').innerHTML = cocok.slice(0, MAKS_PILIHAN)
    .map((p, i) => `<li role="option" id="pilihan-${i}" data-pilihan="${i}" aria-selected="false"><span>${esc(p.nama)}</span>${teksStok(p)}</li>`).join('')
    + (cocok.length ? '' : '<li role="presentation" class="muted">Produk tidak ditemukan. Periksa ejaannya.</li>')
    + (cocok.length > MAKS_PILIHAN ? `<li role="presentation" class="muted">${cocok.length - MAKS_PILIHAN} produk lain. Ketik lebih lengkap.</li>` : '');
  munculkan($('pilihanProduk'));
  $('f-produk').setAttribute('aria-expanded', 'true');
  sorot(disorot);
}

function tutupPilihan() {
  $('pilihanProduk').classList.add('tersembunyi');
  $('f-produk').setAttribute('aria-expanded', 'false');
  $('f-produk').removeAttribute('aria-activedescendant');
}

function sorot(i) {
  $(`pilihan-${disorot}`)?.setAttribute('aria-selected', 'false');
  disorot = i;
  const el = $(`pilihan-${i}`);
  if (!el) { $('f-produk').removeAttribute('aria-activedescendant'); return; }
  el.setAttribute('aria-selected', 'true');
  $('f-produk').setAttribute('aria-activedescendant', el.id);
  el.scrollIntoView({ block: 'nearest' });
}

function tombolPencarian(ev) {
  if (ev.isComposing) return;
  const terbuka = $('f-produk').getAttribute('aria-expanded') === 'true';
  const n = Math.min(cocok.length, MAKS_PILIHAN);
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    if (!terbuka) bukaPilihan();
    else if (n) sorot((disorot + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n);
  } else if (ev.key === 'Enter' && terbuka) {
    ev.preventDefault();
    if (n) { pilihProduk(cocok[disorot]); $('f-jumlah').focus(); }
  } else if (ev.key === 'Escape' && terbuka) {
    ev.preventDefault();
    tutupPilihan();
  }
}

function perbaruiSatuan() {
  const p = produkPilihan();
  $('labelStrip').textContent = kapital(p?.satuan.strip ?? 'strip');
  $('labelButir').textContent = kapital(p?.satuan.butir ?? 'butir');
  const ecer = p?.bisaEcer ?? true;
  const butir = document.querySelector('input[name="satuan"][value="butir"]');
  butir.disabled = !ecer;
  butir.closest('label').classList.toggle('is-nonaktif', !ecer);
  if (!ecer && butir.checked) document.querySelector('input[name="satuan"][value="strip"]').checked = true;
  $('f-satuan-desc').textContent = !p ? '' : ecer ? `Pesanan ${p.satuan.strip} hanya dipenuhi ${p.satuan.strip} utuh.` : `${p.nama} tidak dijual per ${p.satuan.butir}.`;
  $('f-harga').innerHTML = !p ? '' : `${rupiah(p.hargaJual.strip)} / ${esc(p.satuan.strip)}${ecer ? ` · ${rupiah(p.hargaJual.butir)} / ${esc(p.satuan.butir)}` : ''}`
    + (ref?.wajibResep.includes(p.golongan) ? ` <span class="badge badge--${esc(p.golongan)}">${esc(ref.golongan[p.golongan])}: perlu resep</span>` : '');
}

async function tambahBaris(ev) {
  ev.preventDefault();
  const p = produkPilihan();
  const jumlah = angka($('f-jumlah').value);
  const satuan = document.querySelector('input[name="satuan"]:checked').value;
  galatIsian('f-produk', p ? '' : 'Pilih produk dari daftar');
  galatIsian('f-jumlah', bulatPositif(jumlah) ? '' : 'Isi jumlah berupa bilangan bulat positif');
  if (!p || !bulatPositif(jumlah)) { $(p ? 'f-jumlah' : 'f-produk').focus(); return; }
  $('tombolTambah').disabled = true;
  try {
    const usulan = await api('POST', '/api/kasir/usulan', { produkId: p.id, jumlah, satuan, sebelumnya: st.baris.filter((b) => b.produk.id === p.id).map(asalBaris) });
    const rincian = rincianDari(usulan);
    st.baris.push({ id: idBerikut++, produk: usulan.produk, jumlah, satuan, usulan, rincian });
    st.kunci ??= kunciBaru();
    $('f-jumlah').value = '';
    pilihProduk(null);
    tampilPesan($('pesanTambah'), 'ok', '');
    renderSemua();
    jadwalPratinjau(0);
    const baru = document.querySelector(`[data-baris="${st.baris.at(-1).id}"]`);
    baru.querySelector(rincian[0].penanda ? '[data-kolom="dicocokkan"]' : '[data-kolom="penanda"]').focus({ preventScroll: true });
    baru.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (e) {
    tampilPesan($('pesanTambah'), 'galat', e.message);
  } finally {
    $('tombolTambah').disabled = false;
  }
}

/* ---------- Usulan per baris ---------- */
const asalBaris = (b) => ({ satuan: b.satuan, rincian: b.rincian.map(({ penanda, jumlah }) => ({ penanda, jumlah })) });
const sidikAsal = (rincian) => rincian.filter((r) => r.penanda).map((r) => `${r.penanda} ${r.jumlah}`).join();
function rincianDari(u) {
  const rincian = u.rincian.map((r) => ({ penanda: r.penanda, jumlah: r.jumlah, dicocokkan: false }));
  return rincian.length ? rincian : [{ penanda: '', jumlah: null, dicocokkan: false }];
}

// Baris dengan produk yang sama berbagi kotak: satu berubah, usulan semuanya dihitung ulang berurutan.
// Rincian yang sudah dikoreksi petugas dibiarkan, kecuali jumlah pesanannya berubah.
async function segarkanUsulan(id) {
  const urut = st.segar[id] = (st.segar[id] ?? 0) + 1;
  const sebelumnya = [];
  try {
    for (const b of st.baris.filter((x) => x.produk.id === id)) {
      if (bulatPositif(b.jumlah)) {
        const u = await api('POST', '/api/kasir/usulan', { produkId: id, jumlah: b.jumlah, satuan: b.satuan, sebelumnya });
        if (urut !== st.segar[id]) return;
        const ikutUsulan = b.jumlahBerubah || sidikAsal(b.rincian) === sidikAsal(b.usulan.rincian);
        if (ikutUsulan && sidikAsal(b.rincian) !== sidikAsal(u.rincian)) b.rincian = rincianDari(u);
        b.usulan = u;
        b.jumlahBerubah = false;
      }
      sebelumnya.push(asalBaris(b));
    }
  } catch (e) {
    if (urut === st.segar[id]) tampilPesan($('pesanSimpan'), 'galat', e.message);
    return;
  }
  renderSemua();
  jadwalPratinjau(0);
}

/* ---------- Baris struk ---------- */
function opsiKotak(b, pilihan) {
  const s = label(b.produk, b.satuan);
  return `<option value="" ${pilihan ? '' : 'selected'}>Pilih kotak…</option>${b.usulan.sumber.map((k) => {
    const teks = k.bisaDipilih ? `${k.penanda} · exp ${formatTanggal(k.kedaluwarsa)} · bisa ${k.kapasitas} ${s} · ${k.lot}` : `${k.penanda} · ${k.lot} · tidak bisa: ${k.alasan}`;
    return `<option value="${esc(k.penanda)}" ${k.penanda === pilihan ? 'selected' : ''} ${k.bisaDipilih ? '' : 'disabled'}>${esc(teks)}</option>`;
  }).join('')}`;
}

function teksUsulanRincian(b, r) {
  const u = b.usulan.rincian.find((x) => x.penanda === r.penanda);
  if (!r.penanda) return '<span>Pilih kotak tempat obat diambil.</span>';
  if (!u) return `<span class="badge badge--disisihkan">Di luar usulan FEFO</span>`;
  if (u.jumlah !== r.jumlah) return `<span>Usulan FEFO: ${u.jumlah}</span><span class="badge badge--disisihkan">Dikoreksi</span>`;
  return `<span>Sama dengan usulan FEFO</span>`;
}

function htmlBaris(b, nomor) {
  const s = label(b.produk, b.satuan);
  const u = b.usulan;
  const usulan = u.rincian.map((r) => {
    const k = u.sumber.find((x) => x.penanda === r.penanda);
    return `<li><b class="data">${esc(r.penanda)}</b><strong class="data">${r.jumlah} ${esc(s)}</strong><span>${esc(k.rak)} · lot ${esc(k.lot)} · exp ${esc(formatTanggal(k.kedaluwarsa))}</span></li>`;
  }).join('');
  const alasan = [...u.langkah.map((l) => `<li>${esc(l.teks)}</li>`),
    ...u.dilewati.map((d) => `<li><span>Lewati <b class="data">${esc(d.penanda)}</b>: ${esc(d.alasan)}</span></li>`)].join('');
  return `<section class="card baris-struk" data-baris="${b.id}" aria-labelledby="judul-b${b.id}">
    <div class="card__header baris-struk__kepala">
      <div>
        <h2 class="card__title" id="judul-b${b.id}">${nomor}. ${esc(b.produk.nama)}</h2>
        <p class="card__desc">${rupiah(u.hargaSatuan)} / ${esc(s)}</p>
      </div>
      <span class="baris-struk__harga">${rupiah(u.subtotal)}</span>
      <button type="button" class="btn btn--ikon" data-hapus-baris="${b.id}" aria-label="Hapus ${esc(b.produk.nama)} dari struk">${ikon('trash')}</button>
    </div>
    <div class="card__body form">
      <div class="jumlah-pesanan">
        <label class="field__label" for="b-${b.id}-jumlah">Jumlah pesanan (${esc(s)})</label>
        <input class="control data" id="b-${b.id}-jumlah" data-jumlah-pesanan type="number" min="1" step="1" inputmode="numeric" value="${b.jumlah ?? ''}">
      </div>
      ${u.cukup ? '' : `<div class="alert alert--peringatan">${ikon('alert')}<span>Stok layak tidak cukup: kurang ${u.kurang} ${esc(s)}. Baris ini tidak bisa disimpan sampai rincian sama dengan pesanan.</span></div>`}
      ${usulan ? `<div class="usulan"><span class="usulan__judul">Ambil dari (usulan FEFO)</span><ol>${usulan}</ol></div>` : ''}
      <div class="rincian">${b.rincian.map((r, i) => `
        <div class="rincian__baris" data-i="${i}">
          <div class="field"><label class="field__label" for="r-${b.id}-${i}-k">Kotak asal ${i + 1}</label>
            <select class="control data" id="r-${b.id}-${i}-k" data-kolom="penanda">${opsiKotak(b, r.penanda)}</select></div>
          <div class="field"><label class="field__label" for="r-${b.id}-${i}-j">Jumlah (${esc(s)})</label>
            <input class="control data" id="r-${b.id}-${i}-j" data-kolom="jumlah" type="number" min="1" step="1" inputmode="numeric" value="${r.jumlah ?? ''}"></div>
          <label class="cek"><input type="checkbox" id="r-${b.id}-${i}-c" data-kolom="dicocokkan" ${r.dicocokkan ? 'checked' : ''}>Cocok dengan kotak fisik</label>
          <button type="button" class="btn btn--ikon" data-hapus-rincian="${i}" aria-label="Hapus kotak asal ${i + 1}" ${b.rincian.length === 1 ? 'disabled' : ''}>${ikon('trash')}</button>
          <p class="field__msg" data-msg-rincian role="alert"></p>
          <div class="rincian__usulan" data-usulan="${i}">${teksUsulanRincian(b, r)}</div>
        </div>`).join('')}
      </div>
      <button type="button" class="btn btn--tipis" data-tambah-rincian>${ikon('plus')}Tambah kotak asal</button>
      <div class="total" data-total></div>
      <div class="alert" data-galat></div>
      <div data-pratinjau></div>
      <details class="alasan"><summary>Mengapa urutan ini?</summary><ul class="daftar-kecil">${alasan}</ul></details>
    </div>
  </section>`;
}

function renderSemua() {
  const ada = st.baris.length > 0;
  $('kartuKosong').classList.toggle('tersembunyi', ada);
  if (ada) {
    $('kartuStruk').classList.add('tersembunyi');
    munculkan($('kartuBayar'));
  }
  const fokus = $('daftarBaris').contains(document.activeElement) ? document.activeElement.id : '';
  $('daftarBaris').innerHTML = st.baris.map((b, i) => htmlBaris(b, i + 1)).join('');
  if (fokus) $(fokus)?.focus({ preventScroll: true });
  perbaruiRingkas();
}

const barisDari = (el) => st.baris.find((b) => b.id === Number(el.closest('[data-baris]')?.dataset.baris));

function ubahRincian(ev) {
  const el = ev.target;
  const b = barisDari(el);
  if (b && 'jumlahPesanan' in el.dataset) { ubahJumlah(ev, b); return; }
  const baris = el.closest('[data-i]');
  if (!b || !baris || !el.dataset.kolom) return;
  const i = Number(baris.dataset.i);
  const r = b.rincian[i];
  if (el.dataset.kolom === 'dicocokkan') {
    r.dicocokkan = el.checked;
  } else {
    if (el.dataset.kolom === 'penanda') r.penanda = el.value;
    if (el.dataset.kolom === 'jumlah') r.jumlah = angka(el.value);
    r.dicocokkan = false; // asal berubah = harus dicocokkan ulang
    baris.querySelector('[data-kolom="dicocokkan"]').checked = false;
    baris.querySelector(`[data-usulan="${i}"]`).innerHTML = teksUsulanRincian(b, r);
    jadwalPratinjau();
    if (ev.type === 'change' && st.baris.filter((x) => x.produk.id === b.produk.id).length > 1) segarkanUsulan(b.produk.id);
  }
  baris.querySelector('[data-msg-rincian]').replaceChildren();
  tampilPesan($('pesanSimpan'), 'ok', '');
  perbaruiRingkas();
}

// Jumlah langsung berlaku saat diketik, jadi F9 tidak bisa menyimpan jumlah lama. Usulan baru diminta setelah selesai.
function ubahJumlah(ev, b) {
  const jumlah = angka(ev.target.value);
  if (jumlah !== b.jumlah) {
    b.jumlah = jumlah;
    b.jumlahBerubah = true;
    b.rincian.forEach((r) => { r.dicocokkan = false; });
    ev.target.closest('[data-baris]').querySelectorAll('[data-kolom="dicocokkan"]').forEach((el) => { el.checked = false; });
    st.segar[b.produk.id] = (st.segar[b.produk.id] ?? 0) + 1; // batalkan pembaruan yang masih berjalan
  }
  const sah = bulatPositif(jumlah);
  if (sah) ev.target.removeAttribute('aria-invalid');
  else ev.target.setAttribute('aria-invalid', 'true');
  tampilPesan($('pesanSimpan'), 'ok', '');
  perbaruiRingkas();
  if (ev.type === 'change' && sah && b.jumlahBerubah) segarkanUsulan(b.produk.id);
}

function klikDaftar(ev) {
  const hapusBaris = ev.target.closest('[data-hapus-baris]');
  const hapusRincian = ev.target.closest('[data-hapus-rincian]');
  const tambah = ev.target.closest('[data-tambah-rincian]');
  if (!hapusBaris && !hapusRincian && !tambah) return;
  const b = barisDari(ev.target);
  if (hapusBaris) st.baris = st.baris.filter((x) => x !== b);
  if (hapusRincian) b.rincian.splice(Number(hapusRincian.dataset.hapusRincian), 1);
  if (tambah) b.rincian.push({ penanda: '', jumlah: null, dicocokkan: false });
  if (!st.baris.length) st.kunci = null;
  renderSemua();
  jadwalPratinjau();
  if (!tambah && st.baris.some((x) => x.produk.id === b.produk.id)) segarkanUsulan(b.produk.id);
  // Tombol yang ditekan ikut digambar ulang; pindahkan fokus supaya keyboard tidak kembali ke awal halaman.
  if (hapusBaris) $('f-produk').focus();
  else document.getElementById(`r-${b.id}-${b.rincian.length - 1}-k`)?.focus();
}

/* ---------- Pratinjau seluruh struk ---------- */
let pewaktu = null;
function jadwalPratinjau(tunda = 250) {
  clearTimeout(pewaktu);
  st.pratinjau = null;
  perbaruiRingkas();
  pewaktu = setTimeout(muatPratinjau, tunda);
}

async function muatPratinjau() {
  const urut = ++st.urut;
  if (!st.baris.length) return;
  const lengkap = st.baris.every((b) => b.rincian.every((r) => r.penanda && bulatPositif(r.jumlah)));
  if (!lengkap) {
    st.pratinjau = { siap: false, baris: st.baris.map(() => ({ siap: false, galat: [] })) };
    renderPratinjau();
    return;
  }
  try {
    const hasil = await api('POST', '/api/kasir/pratinjau', {
      baris: st.baris.map((b) => ({ produkId: b.produk.id, jumlah: b.jumlah, satuan: b.satuan, rincian: b.rincian.map(({ penanda, jumlah }) => ({ penanda, jumlah })) })),
    });
    if (urut !== st.urut) return;
    st.pratinjau = hasil;
  } catch (e) {
    st.pratinjau = { siap: false, galatUmum: e.message, baris: st.baris.map(() => ({ siap: false, galat: [] })) };
  }
  renderPratinjau();
}

function htmlSaldo(k, produk, kemasan) {
  const keluarButir = {};
  let keluarStrip = 0;
  if (kemasan) {
    keluarStrip = kemasan.stripUtuhKeluar + kemasan.stripDibuka.filter((s) => s.sisa === 0).length;
    for (const s of kemasan.dariStripTerbuka) keluarButir[s.penanda] = s.butir;
    for (const s of kemasan.stripDibuka) if (s.sisa > 0) keluarButir[s.penanda] = s.butir;
  }
  return htmlKotak(k, produk, { ringkas: true, keluarStrip, keluarButir });
}

function renderPratinjau() {
  const p = st.pratinjau;
  st.baris.forEach((b, i) => {
    const el = document.querySelector(`[data-baris="${b.id}"]`);
    if (!el) return;
    const h = p?.baris?.[i];
    el.querySelectorAll('.rincian__baris').forEach((r) => r.classList.remove('is-galat'));
    const galatBox = el.querySelector('[data-galat]');
    if (h && !h.siap && h.galat.length) {
      h.galat.forEach((g) => { if (g.baris !== undefined) el.querySelector(`.rincian__baris[data-i="${g.baris}"]`)?.classList.add('is-galat'); });
      galatBox.className = 'alert alert--galat';
      galatBox.innerHTML = `${ikon('x')}<div><b>Rincian belum bisa disimpan</b><ul>${h.galat.map((g) => `<li>${esc(g.pesan)}</li>`).join('')}</ul></div>`;
    } else {
      tampilPesan(galatBox, 'ok', '');
    }
    el.querySelector('[data-pratinjau]').innerHTML = h?.siap ? `
      <h3 class="subjudul">Isi kotak sesudah simpan <span class="muted" style="font-weight:400">· merah = keluar</span></h3>
      <div class="saldo-grid">${h.saldoSesudah.map((k, j) => htmlSaldo(k, b.produk, h.rincian[j]?.kemasan)).join('')}</div>` : '';
  });
  if (p?.galatUmum) tampilPesan($('pesanSimpan'), 'galat', p.galatUmum);
  perbaruiRingkas();
}

/* ---------- Ringkasan, resep, pembayaran ---------- */
const total = () => st.baris.reduce((n, b) => n + b.usulan.subtotal, 0);
const perluResep = () => st.baris.some((b) => ref.wajibResep.includes(b.produk.golongan));
const perluPasien = () => st.baris.some((b) => ['psikotropika', 'narkotika'].includes(b.produk.golongan));
const metode = () => document.querySelector('input[name="metode"]:checked').value;

const jumlahRincian = (b) => b.rincian.reduce((n, r) => n + (bulatPositif(r.jumlah) ? r.jumlah : 0), 0);

// Yang masih kurang sebelum bisa disimpan. kolom = isian di panel pembayaran, el = isian di baris struk.
function syaratKurang() {
  const kurang = [];
  const isian = (b, i, kolom) => document.querySelector(`[data-baris="${b.id}"] [data-i="${i}"] [data-kolom="${kolom}"]`);
  st.baris.forEach((b) => {
    if (!bulatPositif(b.jumlah)) { kurang.push({ ringkas: 'Isi jumlah pesanan.', el: $(`b-${b.id}-jumlah`) }); return; }
    if (jumlahRincian(b) !== b.jumlah) kurang.push({ ringkas: 'Samakan total rincian dengan jumlah pesanan.', el: isian(b, 0, 'jumlah'), pesan: `Total rincian harus ${b.jumlah} ${label(b.produk, b.satuan)}` });
    b.rincian.forEach((r, i) => {
      if (!r.penanda) kurang.push({ ringkas: 'Pilih kotak asal.', el: isian(b, i, 'penanda'), pesan: 'Pilih kotak tempat obat diambil' });
      else if (!r.dicocokkan) kurang.push({ ringkas: 'Centang “Cocok dengan kotak fisik”.', el: isian(b, i, 'dicocokkan'), pesan: 'Cocokkan dulu dengan kotak fisik. Bila asal belum jelas, jangan disimpan.' });
    });
  });
  if (st.pratinjau && !st.pratinjau.siap && !kurang.length) kurang.push({ ringkas: 'Perbaiki rincian yang ditandai merah.', el: document.querySelector('.rincian__baris.is-galat [data-kolom="penanda"]') });
  const r = bacaResep();
  const isiResep = { nomor: 'nomor resep', tanggal: 'tanggal resep', dokter: 'nama dokter', pasien: 'nama pasien', alamat: 'alamat pasien' };
  for (const [k, nama] of Object.entries(isiResep)) {
    if (r && k in r && !r[k]) kurang.push({ ringkas: `Lengkapi data resep${perluPasien() ? ' dan pasien' : ''}.`, kolom: `resep.${k}`, pesan: `Isi ${nama}` });
  }
  const dibayar = angka($('b-dibayar').value);
  if (metode() === 'tunai' && (dibayar === null || dibayar < total())) kurang.push({ ringkas: 'Isi uang yang diterima.', kolom: 'pembayaran.dibayar', pesan: 'Minimal sama dengan total' });
  return kurang;
}

function tunjukkanSyarat(kurang) {
  tandaiBayar(kurang.filter((x) => x.kolom));
  const rincian = kurang.filter((x) => x.el);
  document.querySelectorAll('[data-msg-rincian]').forEach((m) => { m.replaceChildren(); });
  for (const { el, pesan } of rincian) {
    const msg = el.closest('[data-i]')?.querySelector('[data-msg-rincian]');
    if (pesan && msg && !msg.innerHTML) msg.innerHTML = `${ikon('x')}<span>${esc(pesan)}</span>`; // satu pesan per baris, yang pertama
  }
  rincian[0]?.el.focus();
}

function perbaruiRingkas() {
  st.baris.forEach((b) => {
    const el = document.querySelector(`[data-baris="${b.id}"] [data-total]`);
    if (!el) return;
    if (!bulatPositif(b.jumlah)) { el.className = 'total is-galat'; el.textContent = 'Isi jumlah pesanan berupa bilangan bulat positif'; return; }
    const jml = jumlahRincian(b);
    const selisih = jml - b.jumlah;
    el.className = `total ${selisih === 0 ? 'is-ok' : 'is-galat'}`;
    el.innerHTML = `<span>Total rincian <b>${jml}</b> / <b>${b.jumlah}</b> ${esc(label(b.produk, b.satuan))}</span>
      <span>${selisih === 0 ? 'Sama dengan pesanan' : selisih < 0 ? `Kurang ${-selisih}` : `Lebih ${selisih}`}</span>`;
  });

  const t = total();
  $('totalBayar').textContent = rupiah(t);
  $('tombolBatal').classList.toggle('tersembunyi', !st.baris.length);
  $('ringkasStruk').innerHTML = `<tbody>${st.baris.map((b) => `<tr><td>${esc(b.produk.nama)}</td>
      <td class="num">${b.jumlah ?? '–'} ${esc(label(b.produk, b.satuan))}</td><td class="num">${rupiah(b.usulan.subtotal)}</td></tr>`).join('')
    || '<tr><td class="muted">Belum ada produk.</td></tr>'}</tbody>`;

  const resep = perluResep();
  $('bagianResep').classList.toggle('tersembunyi', !resep);
  $('bagianPasien').classList.toggle('tersembunyi', !perluPasien());
  $('resepUntuk').textContent = resep ? st.baris.filter((b) => ref.wajibResep.includes(b.produk.golongan)).map((b) => b.produk.nama).join(', ') : '';
  $('bagianTunai').classList.toggle('tersembunyi', metode() !== 'tunai');
  const dibayar = angka($('b-dibayar').value);
  const kurangBayar = dibayar < t;
  $('kembalian').classList.toggle('is-kurang', kurangBayar);
  $('kembalian').innerHTML = st.baris.length && metode() === 'tunai' && dibayar !== null
    ? (kurangBayar ? `Kurang ${rupiah(t - dibayar)}` : `Kembalian <b class="data">${rupiah(dibayar - t)}</b>`) : '';

  // Tombol tetap bisa ditekan walau belum lengkap: menekannya menunjukkan isian yang kurang.
  $('tombolSimpan').disabled = !st.baris.length || st.menyimpan;
  const syarat = st.baris.length ? [...new Set(syaratKurang().map((x) => x.ringkas))] : [];
  $('syaratSimpan').innerHTML = syarat.map((x) => `<li><span>${esc(x)}</span></li>`).join('');
  simpanDraf();
}

/* ---------- Draf: bertahan saat pindah atau muat ulang halaman ---------- */
const ISIAN_DRAF = ['r-nomor', 'r-dokter', 'r-tanggal', 'r-pasien', 'r-alamat', 'b-dibayar'];

function simpanDraf() {
  if (!st.pemilik) return;
  // Kunci ikut disimpan: struk yang ternyata sudah terkirim tidak tercatat dua kali.
  sessionStorageSet(DRAF, st.baris.length ? JSON.stringify({
    pemilik: st.pemilik, kunci: st.kunci, baris: st.baris, metode: metode(),
    isian: Object.fromEntries(ISIAN_DRAF.map((id) => [id, $(id).value])),
  }) : '');
}

async function bukaDraf() {
  let d;
  try { d = JSON.parse(sessionStorageGet(DRAF) || 'null'); } catch { return; }
  // Isi sandbox bisa sudah diganti dari halaman lain, jadi nama produk ikut dicocokkan.
  if (d?.pemilik !== st.pemilik || !d.baris.every((b) => produkList.some((p) => p.id === b.produk.id && p.nama === b.produk.nama))) return;
  st.baris = d.baris;
  st.kunci = d.kunci;
  idBerikut = Math.max(...st.baris.map((b) => b.id)) + 1;
  for (const id of ISIAN_DRAF) $(id).value = d.isian[id] ?? '';
  document.querySelector(`input[name="metode"][value="${d.metode}"]`).checked = true;
  renderSemua();
  jadwalPratinjau(0);
  tampilPesan($('pesanTambah'), 'info', 'Struk yang belum disimpan dibuka kembali. Batalkan semua bila tidak jadi.');
  for (const id of new Set(st.baris.map((b) => b.produk.id))) await segarkanUsulan(id); // stok bisa sudah berubah
}

function bacaResep() {
  if (!perluResep()) return undefined;
  const r = { nomor: $('r-nomor').value.trim(), dokter: $('r-dokter').value.trim(), tanggal: $('r-tanggal').value };
  if (perluPasien()) Object.assign(r, { pasien: $('r-pasien').value.trim(), alamat: $('r-alamat').value.trim() });
  return r;
}

function tandaiBayar(galat) {
  document.querySelectorAll('#kartuBayar [data-kolom]').forEach((el) => el.removeAttribute('aria-invalid'));
  document.querySelectorAll('#kartuBayar [data-msg]').forEach((el) => { el.replaceChildren(); });
  let pertama = null;
  for (const g of galat) {
    const el = document.querySelector(`#kartuBayar [data-kolom="${g.kolom}"]`);
    const msg = document.querySelector(`#kartuBayar [data-msg="${g.kolom}"]`);
    if (el) { el.setAttribute('aria-invalid', 'true'); pertama ??= el; }
    if (el && msg) { msg.id = `msg-${g.kolom}`; el.setAttribute('aria-describedby', msg.id); }
    if (msg) msg.innerHTML = `${ikon('x')}<span>${esc(g.pesan)}</span>`;
  }
  pertama?.focus();
}

/* ---------- Simpan ---------- */
async function simpan() {
  if (!st.baris.length || st.menyimpan) return;
  if (!st.pratinjau || st.pratinjau.galatUmum) {
    clearTimeout(pewaktu);
    await muatPratinjau();
    if (st.menyimpan) return; // tombol ditekan dua kali selagi rincian diperiksa
  }
  const kurang = syaratKurang();
  if (kurang.length) { tunjukkanSyarat(kurang); return; }
  if (!st.pratinjau?.siap) { tampilPesan($('pesanSimpan'), 'info', 'Rincian masih diperiksa. Tekan Simpan penjualan sekali lagi.'); return; }
  st.menyimpan = true;
  perbaruiRingkas();
  const isiTombol = $('tombolSimpan').innerHTML;
  $('tombolSimpan').textContent = 'Menyimpan…';
  tampilPesan($('pesanSimpan'), 'ok', '');
  tandaiBayar([]);
  try {
    const t = await api('POST', '/api/penjualan', {
      kunciIdempoten: st.kunci,
      baris: st.baris.map((b) => ({ produkId: b.produk.id, jumlah: b.jumlah, satuan: b.satuan, rincian: b.rincian.map(({ penanda, jumlah, dicocokkan }) => ({ penanda, jumlah, dicocokkan })) })),
      total: total(),
      resep: bacaResep(),
      pembayaran: { metode: metode(), dibayar: metode() === 'tunai' ? angka($('b-dibayar').value) : undefined },
    });
    sessionStorageSet(DRAF, '');
    await tampilStruk(t);
  } catch (e) {
    await tanganiGagal(e);
    $('pesanSimpan').scrollIntoView({ block: 'nearest' });
  } finally {
    st.menyimpan = false;
    $('tombolSimpan').innerHTML = isiTombol;
    perbaruiRingkas();
  }
}

async function tanganiGagal(e) {
  if (e.status === undefined) {
    tampilPesan($('pesanSimpan'), 'galat', 'Koneksi terputus. Tekan Simpan penjualan lagi; transaksi yang sama tidak akan tercatat dua kali.');
    return;
  }
  const kolomBayar = e.rincian.filter((g) => g.kolom?.startsWith('resep.') || g.kolom?.startsWith('pembayaran.'));
  if (kolomBayar.length) tandaiBayar(kolomBayar);
  const el = $('pesanSimpan');
  el.className = 'alert alert--galat';
  el.innerHTML = `${ikon('x')}<div><b>${esc(e.message)}</b>${e.rincian.length && !kolomBayar.length ? `<ul>${e.rincian.map((g) => `<li>${esc(g.pesan)}</li>`).join('')}</ul>` : ''}</div>`;
  if (e.status === 409) {
    // Sumber berubah: muat ulang usulan tiap baris, hapus centang rincian yang terdampak.
    const berubah = new Set(e.rincian.map((g) => g.penanda).filter(Boolean));
    for (const b of st.baris) b.rincian.forEach((r) => { if (berubah.has(r.penanda)) r.dicocokkan = false; });
    for (const id of new Set(st.baris.map((b) => b.produk.id))) await segarkanUsulan(id);
  }
}

async function tampilStruk(t) {
  $('isiStruk').innerHTML = htmlTransaksi(t);
  $('tautanRiwayat').href = `/riwayat.html?nomor=${encodeURIComponent(t.nomor)}`;
  $('tombolCetak').onclick = () => window.open(`/struk-cetak.html?nomor=${encodeURIComponent(t.nomor)}&cetak=1`, 'cetak-struk', 'width=420,height=640');
  const kotak = [];
  for (const b of t.baris) {
    const rak = await api('GET', `/api/rak?produkId=${b.produkId}`);
    for (const r of b.rincian) {
      const k = rak.kotak.find((x) => x.penanda === r.penanda);
      if (k && !kotak.some((x) => x[0].penanda === k.penanda)) kotak.push([k, rak.produk]);
    }
  }
  $('saldoSekarang').innerHTML = kotak.map(([k, p]) => htmlKotak(k, p, { ringkas: true })).join('');
  resetStruk();
  $('kartuKosong').classList.add('tersembunyi');
  $('kartuBayar').classList.add('tersembunyi');
  munculkan($('kartuStruk'));
  $('judulStruk').focus();
  muatProduk().catch(() => {}); // penjualan sudah tersimpan; sisa stok di pencarian ikut berkurang
}

function resetStruk() {
  st.baris = [];
  st.kunci = null;
  st.pratinjau = null;
  $('daftarBaris').replaceChildren();
  ISIAN_DRAF.forEach((id) => { $(id).value = ''; });
  tandaiBayar([]);
  tampilPesan($('pesanSimpan'), 'ok', '');
  perbaruiRingkas();
}

function strukBaru() {
  $('kartuStruk').classList.add('tersembunyi');
  munculkan($('kartuKosong'));
  munculkan($('kartuBayar'));
}

// Pintasan kasir. Tombol fungsi dipilih karena tidak bentrok dengan mengetik angka.
const PINTASAN = {
  F2: () => { if (!st.baris.length) strukBaru(); $('f-produk').focus(); },
  F8: () => (metode() === 'tunai' ? $('b-dibayar') : document.querySelector('input[name="metode"]:checked')).focus(),
  F9: () => simpan(),
};

/* ---------- Pasang ---------- */
$('formTambah').addEventListener('submit', tambahBaris);
$('f-produk').addEventListener('input', () => { produkId = null; galatIsian('f-produk', ''); perbaruiSatuan(); bukaPilihan(); });
$('f-produk').addEventListener('click', bukaPilihan);
$('f-produk').addEventListener('keydown', tombolPencarian);
$('f-produk').addEventListener('blur', tutupPilihan);
$('pilihanProduk').addEventListener('mousedown', (ev) => ev.preventDefault()); // fokus tetap di isian
$('pilihanProduk').addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-pilihan]');
  if (!el) return;
  pilihProduk(cocok[Number(el.dataset.pilihan)]);
  $('f-jumlah').focus();
});
$('daftarBaris').addEventListener('input', ubahRincian);
$('daftarBaris').addEventListener('change', ubahRincian);
$('daftarBaris').addEventListener('click', klikDaftar);
$('kartuBayar').addEventListener('input', (ev) => {
  ev.target.removeAttribute('aria-invalid');
  const msg = ev.target.closest('.field')?.querySelector('[data-msg]');
  if (msg) msg.replaceChildren();
  perbaruiRingkas();
});
$('b-dibayar').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) simpan(); });
document.addEventListener('keydown', (ev) => {
  if (!PINTASAN[ev.key] || ev.repeat) return;
  ev.preventDefault();
  if (!document.querySelector('dialog[open]')) PINTASAN[ev.key]();
});
document.querySelectorAll('input[name="metode"]').forEach((r) => r.addEventListener('change', perbaruiRingkas));
$('tombolSimpan').onclick = simpan;
$('tombolBatal').onclick = async () => {
  if (st.baris.length && !await konfirmasi({ judul: 'Batalkan seluruh struk ini?', isi: 'Saldo tidak berubah dan tidak ada struk tersimpan.', aksi: 'Batalkan struk' })) return;
  resetStruk();
  $('kartuKosong').classList.remove('tersembunyi');
  tampilPesan($('pesanTambah'), 'info', 'Struk dibatalkan. Saldo tidak berubah.');
};
$('tombolBaru').onclick = PINTASAN.F2;

(async () => {
  pasangIkon();
  const sesi = await pasangAppbar({ aktif: 'kasir', saatBerubah: async () => { resetStruk(); strukBaru(); await muatProduk(); } });
  ref = await api('GET', '/api/referensi');
  await muatProduk();
  st.pemilik = `${sesi.pengguna.username}|${sesi.mode}`;
  await bukaDraf();
  perbaruiRingkas();
  $('f-produk').focus();
})();
