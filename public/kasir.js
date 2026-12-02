// Kasir: struk berisi banyak produk. Tiap baris punya usulan FEFO dan rincian asal yang dicocokkan
// dengan kotak fisik. Semua perhitungan (usulan, pemeriksaan, kemasan, harga) dilakukan server.
import {
  $, esc, ikon, pasangIkon, api, tampilPesan, pasangAppbar, htmlTransaksi, htmlKotak, munculkan, rupiah,
} from './umum.js';

const st = {
  baris: [], // [{ id, produk, jumlah, satuan, usulan, rincian: [{ penanda, jumlah, dicocokkan }] }]
  kunci: null,
  pratinjau: null,
  urut: 0,
  menyimpan: false,
};
let produkList = [];
let ref = null;
let idBerikut = 1;

const kunciBaru = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const bulatPositif = (v) => Number.isInteger(v) && v > 0;
const angka = (v) => (String(v).trim() === '' ? null : Number(v));
const produkPilihan = () => produkList.find((p) => p.id === Number($('f-produkId').value));
const label = (produk, satuan) => produk?.satuan?.[satuan] ?? satuan;
const kapital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------- Form tambah ---------- */
async function muatProduk() {
  produkList = await api('GET', '/api/produk');
  $('f-produkId').innerHTML = produkList.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
  perbaruiSatuan();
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
    + (ref?.wajibResep.includes(p.golongan) ? ` · <span class="badge badge--${esc(p.golongan)}">${esc(ref.golongan[p.golongan])}: perlu resep</span>` : '');
}

async function tambahBaris(ev) {
  ev.preventDefault();
  const p = produkPilihan();
  const jumlah = angka($('f-jumlah').value);
  const satuan = document.querySelector('input[name="satuan"]:checked').value;
  const msg = $('f-jumlah-msg');
  if (!bulatPositif(jumlah)) {
    $('f-jumlah').setAttribute('aria-invalid', 'true');
    msg.innerHTML = `${ikon('x')}<span>Isi jumlah berupa bilangan bulat positif</span>`;
    $('f-jumlah').focus();
    return;
  }
  $('f-jumlah').removeAttribute('aria-invalid');
  msg.innerHTML = '';
  $('tombolTambah').disabled = true;
  try {
    const usulan = await api('POST', '/api/kasir/usulan', { produkId: p.id, jumlah, satuan });
    const rincian = usulan.rincian.map((r) => ({ penanda: r.penanda, jumlah: r.jumlah, dicocokkan: false }));
    if (!rincian.length) rincian.push({ penanda: '', jumlah: null, dicocokkan: false });
    st.baris.push({ id: idBerikut++, produk: usulan.produk, jumlah, satuan, usulan, rincian });
    st.kunci ??= kunciBaru();
    $('f-jumlah').value = '';
    tampilPesan($('pesanTambah'), 'ok', '');
    renderSemua();
    jadwalPratinjau(0);
    document.querySelector(`[data-baris="${st.baris.at(-1).id}"]`)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (e) {
    tampilPesan($('pesanTambah'), 'galat', e.message);
  } finally {
    $('tombolTambah').disabled = false;
  }
}

/* ---------- Baris struk ---------- */
function opsiKotak(b, pilihan) {
  const s = label(b.produk, b.satuan);
  return `<option value="" ${pilihan ? '' : 'selected'}>Pilih kotak…</option>${b.usulan.sumber.map((k) => {
    const teks = k.bisaDipilih ? `${k.penanda} · ${k.lot} · exp ${k.kedaluwarsa} · bisa ${k.kapasitas} ${s}` : `${k.penanda} · ${k.lot} · tidak bisa: ${k.alasan}`;
    return `<option value="${esc(k.penanda)}" ${k.penanda === pilihan ? 'selected' : ''} ${k.bisaDipilih ? '' : 'disabled'}>${esc(teks)}</option>`;
  }).join('')}`;
}

function teksUsulanRincian(b, r) {
  const u = b.usulan.rincian.find((x) => x.penanda === r.penanda);
  if (!r.penanda) return '<span>Pilih kotak tempat obat diambil.</span>';
  if (!u) return `<span class="badge badge--disisihkan">${ikon('alert')}Di luar usulan FEFO</span>`;
  if (u.jumlah !== r.jumlah) return `<span>Usulan FEFO: ${u.jumlah}</span><span class="badge badge--disisihkan">${ikon('alert')}Dikoreksi</span>`;
  return `<span>${ikon('check')} Sama dengan usulan FEFO</span>`;
}

function htmlBaris(b, nomor) {
  const s = label(b.produk, b.satuan);
  const u = b.usulan;
  const teksUsulan = u.rincian.map((r) => `${r.penanda} ${r.jumlah}`).join(' + ') || 'tidak ada';
  const alasan = [...u.langkah.map((l) => `<li>${ikon('check')}<span>${esc(l.teks)}</span></li>`),
    ...u.dilewati.map((d) => `<li>${ikon('info')}<span>Lewati <b class="data">${esc(d.penanda)}</b>: ${esc(d.alasan)}</span></li>`)].join('');
  return `<section class="card baris-struk animasi-muncul" data-baris="${b.id}" aria-labelledby="judul-b${b.id}">
    <div class="card__header baris-struk__kepala">
      <div>
        <h2 class="card__title" id="judul-b${b.id}">${nomor}. ${esc(b.produk.nama)} · ${b.jumlah} ${esc(s)}</h2>
        <p class="card__desc">${rupiah(u.hargaSatuan)} / ${esc(s)} = <b>${rupiah(u.subtotal)}</b> · Usulan FEFO: <b class="data">${esc(teksUsulan)}</b></p>
      </div>
      <button type="button" class="btn btn--ikon" data-hapus-baris="${b.id}" aria-label="Hapus ${esc(b.produk.nama)} dari struk">${ikon('trash')}</button>
    </div>
    <div class="card__body form">
      ${u.cukup ? '' : `<div class="alert alert--peringatan">${ikon('alert')}<span>Stok layak tidak cukup: kurang ${u.kurang} ${esc(s)}. Baris ini tidak bisa disimpan sampai rincian sama dengan pesanan.</span></div>`}
      <div class="rincian">${b.rincian.map((r, i) => `
        <div class="rincian__baris" data-i="${i}">
          <div class="field"><label class="field__label" for="r-${b.id}-${i}-k">Kotak asal ${i + 1}</label>
            <select class="control data" id="r-${b.id}-${i}-k" data-kolom="penanda">${opsiKotak(b, r.penanda)}</select></div>
          <div class="field"><label class="field__label" for="r-${b.id}-${i}-j">Jumlah (${esc(s)})</label>
            <input class="control data" id="r-${b.id}-${i}-j" data-kolom="jumlah" type="number" min="1" step="1" inputmode="numeric" value="${r.jumlah ?? ''}"></div>
          <label class="cek"><input type="checkbox" data-kolom="dicocokkan" ${r.dicocokkan ? 'checked' : ''}>Cocok dengan kotak fisik</label>
          <button type="button" class="btn btn--ikon" data-hapus-rincian="${i}" aria-label="Hapus kotak asal ${i + 1}" ${b.rincian.length === 1 ? 'disabled' : ''}>${ikon('trash')}</button>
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
  $('kartuBayar').classList.toggle('tersembunyi', !ada);
  $('daftarBaris').innerHTML = st.baris.map((b, i) => htmlBaris(b, i + 1)).join('');
  perbaruiRingkas();
}

const barisDari = (el) => st.baris.find((b) => b.id === Number(el.closest('[data-baris]')?.dataset.baris));

function ubahRincian(ev) {
  const el = ev.target;
  const b = barisDari(el);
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
  }
  tampilPesan($('pesanSimpan'), 'ok', '');
  perbaruiRingkas();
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
  if (tambah) document.getElementById(`r-${b.id}-${b.rincian.length - 1}-k`)?.focus();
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

function perbaruiRingkas() {
  if (!st.baris.length) return;
  st.baris.forEach((b) => {
    const el = document.querySelector(`[data-baris="${b.id}"] [data-total]`);
    if (!el) return;
    const jml = b.rincian.reduce((n, r) => n + (bulatPositif(r.jumlah) ? r.jumlah : 0), 0);
    const selisih = jml - b.jumlah;
    el.className = `total ${selisih === 0 ? 'is-ok' : 'is-galat'}`;
    el.innerHTML = `<span>Total rincian <b>${jml}</b> / <b>${b.jumlah}</b> ${esc(label(b.produk, b.satuan))}</span>
      <span>${selisih === 0 ? `${ikon('check')}Sama dengan pesanan` : `${ikon('alert')}${selisih < 0 ? `Kurang ${-selisih}` : `Lebih ${selisih}`}`}</span>`;
  });

  const t = total();
  $('ringkasStruk').innerHTML = `<tbody>${st.baris.map((b) => `<tr><td>${esc(b.produk.nama)}</td>
      <td class="num">${b.jumlah} ${esc(label(b.produk, b.satuan))}</td><td class="num">${rupiah(b.usulan.subtotal)}</td></tr>`).join('')}</tbody>
    <tfoot><tr class="struk__total"><td colspan="2">Total</td><td class="num">${rupiah(t)}</td></tr></tfoot>`;

  const resep = perluResep();
  $('bagianResep').classList.toggle('tersembunyi', !resep);
  $('bagianPasien').classList.toggle('tersembunyi', !perluPasien());
  $('resepUntuk').textContent = resep ? st.baris.filter((b) => ref.wajibResep.includes(b.produk.golongan)).map((b) => b.produk.nama).join(', ') : '';
  $('bagianTunai').classList.toggle('tersembunyi', metode() !== 'tunai');
  const dibayar = angka($('b-dibayar').value);
  $('kembalian').innerHTML = metode() === 'tunai' && dibayar !== null
    ? (dibayar >= t ? `Kembalian <b class="data">${rupiah(dibayar - t)}</b>` : `<span style="color:var(--color-destructive)">Kurang ${rupiah(t - dibayar)}</span>`) : '';

  const syarat = [];
  const semuaCocok = st.baris.every((b) => b.rincian.every((r) => r.dicocokkan));
  if (st.baris.some((b) => b.rincian.reduce((n, r) => n + (bulatPositif(r.jumlah) ? r.jumlah : 0), 0) !== b.jumlah)) syarat.push('Total rincian setiap baris harus sama dengan jumlah pesanan.');
  if (st.pratinjau && !st.pratinjau.siap) syarat.push('Perbaiki rincian yang ditandai merah.');
  if (!semuaCocok) syarat.push('Centang “Cocok dengan kotak fisik” di setiap rincian. Bila asal belum jelas, biarkan sebagai draf.');
  if (metode() === 'tunai' && (dibayar === null || dibayar < t)) syarat.push('Isi uang yang diterima (minimal sama dengan total).');
  const r = bacaResep();
  const resepKurang = r && (!r.nomor || !r.dokter || !r.tanggal || (perluPasien() && (!r.pasien || !r.alamat)));
  if (resepKurang) syarat.push(`Lengkapi data resep${perluPasien() ? ' dan pasien' : ''}.`);
  const siap = Boolean(st.pratinjau?.siap) && semuaCocok && !st.menyimpan && !resepKurang
    && !(metode() === 'tunai' && (dibayar === null || dibayar < t));
  $('tombolSimpan').disabled = !siap;
  $('syaratSimpan').innerHTML = siap ? '' : syarat.map((x) => `<li>${ikon('info')}<span>${esc(x)}</span></li>`).join('');
}

function bacaResep() {
  if (!perluResep()) return undefined;
  const r = { nomor: $('r-nomor').value.trim(), dokter: $('r-dokter').value.trim(), tanggal: $('r-tanggal').value };
  if (perluPasien()) Object.assign(r, { pasien: $('r-pasien').value.trim(), alamat: $('r-alamat').value.trim() });
  return r;
}

function tandaiBayar(galat) {
  document.querySelectorAll('#kartuBayar [data-kolom]').forEach((el) => el.removeAttribute('aria-invalid'));
  document.querySelectorAll('#kartuBayar [data-msg]').forEach((el) => { el.innerHTML = ''; });
  let pertama = null;
  for (const g of galat) {
    const el = document.querySelector(`#kartuBayar [data-kolom="${g.kolom}"]`);
    const msg = document.querySelector(`#kartuBayar [data-msg="${g.kolom}"]`);
    if (el) { el.setAttribute('aria-invalid', 'true'); pertama ??= el; }
    if (msg) msg.innerHTML = `${ikon('x')}<span>${esc(g.pesan)}</span>`;
  }
  pertama?.focus();
}

/* ---------- Simpan ---------- */
async function simpan() {
  st.menyimpan = true;
  perbaruiRingkas();
  $('tombolSimpan').innerHTML = `${ikon('receipt')}Menyimpan…`;
  tampilPesan($('pesanSimpan'), 'ok', '');
  tandaiBayar([]);
  try {
    const t = await api('POST', '/api/penjualan', {
      kunciIdempoten: st.kunci,
      baris: st.baris.map((b) => ({ produkId: b.produk.id, jumlah: b.jumlah, satuan: b.satuan, rincian: b.rincian.map(({ penanda, jumlah, dicocokkan }) => ({ penanda, jumlah, dicocokkan })) })),
      resep: bacaResep(),
      pembayaran: { metode: metode(), dibayar: metode() === 'tunai' ? angka($('b-dibayar').value) : undefined },
    });
    await tampilStruk(t);
  } catch (e) {
    await tanganiGagal(e);
  } finally {
    st.menyimpan = false;
    $('tombolSimpan').innerHTML = `${ikon('receipt')}Simpan penjualan`;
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
    for (const b of st.baris) {
      b.usulan = await api('POST', '/api/kasir/usulan', { produkId: b.produk.id, jumlah: b.jumlah, satuan: b.satuan });
      b.rincian.forEach((r) => { if (berubah.has(r.penanda)) r.dicocokkan = false; });
    }
    renderSemua();
    jadwalPratinjau(0);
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
  munculkan($('kartuStruk'));
  $('judulStruk').focus();
}

function resetStruk() {
  st.baris = [];
  st.kunci = null;
  st.pratinjau = null;
  $('daftarBaris').innerHTML = '';
  $('kartuBayar').classList.add('tersembunyi');
  ['r-nomor', 'r-dokter', 'r-tanggal', 'r-pasien', 'r-alamat', 'b-dibayar'].forEach((id) => { $(id).value = ''; });
  tampilPesan($('pesanSimpan'), 'ok', '');
}

/* ---------- Pasang ---------- */
$('formTambah').addEventListener('submit', tambahBaris);
$('f-produkId').addEventListener('change', perbaruiSatuan);
$('daftarBaris').addEventListener('input', ubahRincian);
$('daftarBaris').addEventListener('change', ubahRincian);
$('daftarBaris').addEventListener('click', klikDaftar);
$('kartuBayar').addEventListener('input', (ev) => { ev.target.removeAttribute?.('aria-invalid'); perbaruiRingkas(); });
document.querySelectorAll('input[name="metode"]').forEach((r) => r.addEventListener('change', perbaruiRingkas));
$('tombolSimpan').onclick = simpan;
$('tombolBatal').onclick = () => {
  if (st.baris.length && !confirm('Batalkan seluruh struk ini? Saldo tidak berubah dan tidak ada struk tersimpan.')) return;
  resetStruk();
  $('kartuKosong').classList.remove('tersembunyi');
  tampilPesan($('pesanTambah'), 'info', 'Struk dibatalkan. Saldo tidak berubah.');
};
$('tombolBaru').onclick = () => {
  $('kartuStruk').classList.add('tersembunyi');
  $('kartuKosong').classList.remove('tersembunyi');
  $('f-jumlah').focus();
};

(async () => {
  pasangIkon();
  await pasangAppbar({ aktif: 'kasir', saatBerubah: async () => { resetStruk(); $('kartuKosong').classList.remove('tersembunyi'); await muatProduk(); } });
  ref = await api('GET', '/api/referensi');
  await muatProduk();
})();
