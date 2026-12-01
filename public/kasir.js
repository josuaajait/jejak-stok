// Layar Kasir: pesanan → usulan FEFO → cocokkan asal aktual → Simpan penjualan → struk.
// Semua perhitungan (usulan, pemeriksaan, perubahan kemasan) dilakukan server.
import { $, esc, ikon, pasangIkon, api, tampilPesan, pasangAppbar, htmlTransaksi, htmlKotak, munculkan } from './umum.js';

const st = {
  pesanan: null, // { produkId, jumlah, satuan }
  usulan: null, // hasil /api/kasir/usulan
  baris: [], // [{ penanda, jumlah, dicocokkan }]
  kunci: null, // kunci idempoten draf ini
  pratinjau: null,
  urutPratinjau: 0,
  menyimpan: false,
};

const kunciBaru = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const satuanLabel = (s) => (s === 'strip' ? 'strip' : 'butir');
const bulatPositif = (v) => Number.isInteger(v) && v > 0;

/* ---------- Pesanan ---------- */
async function muatProduk() {
  const produk = await api('GET', '/api/produk');
  $('f-produkId').innerHTML = produk.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
}

function bacaPesanan() {
  const nilai = $('f-jumlah').value.trim();
  return {
    produkId: Number($('f-produkId').value),
    jumlah: nilai === '' ? NaN : Number(nilai),
    satuan: document.querySelector('input[name="satuan"]:checked')?.value,
  };
}

function aturGalatKolom(kolom, pesan) {
  const msg = $(`f-${kolom}-msg`);
  const control = $(`f-${kolom}`);
  if (control && pesan) control.setAttribute('aria-invalid', 'true');
  else control?.removeAttribute('aria-invalid');
  msg.innerHTML = pesan ? `${ikon('x')}<span>${esc(pesan)}</span>` : '';
}

function tampilGalatPesanan(galat) {
  ['produkId', 'jumlah', 'satuan'].forEach((k) => aturGalatKolom(k, galat.find((g) => g.kolom === k)?.pesan));
  const pertama = galat[0]?.kolom;
  if (pertama) (pertama === 'satuan' ? document.querySelector('input[name="satuan"]') : $(`f-${pertama}`)).focus();
}

async function lihatUsulan(ev) {
  ev.preventDefault();
  const p = bacaPesanan();
  const galat = [];
  if (!p.produkId) galat.push({ kolom: 'produkId', pesan: 'Pilih produk' });
  if (!bulatPositif(p.jumlah)) galat.push({ kolom: 'jumlah', pesan: 'Isi jumlah berupa bilangan bulat positif' });
  if (!p.satuan) galat.push({ kolom: 'satuan', pesan: 'Pilih satuan' });
  tampilGalatPesanan(galat);
  tampilPesan($('pesanPesanan'), 'ok', '');
  if (galat.length) return;

  $('tombolUsulan').disabled = true;
  try {
    const u = await api('POST', '/api/kasir/usulan', p);
    st.pesanan = p;
    st.usulan = u;
    st.kunci = kunciBaru();
    st.baris = u.rincian.map((r) => ({ penanda: r.penanda, jumlah: r.jumlah, dicocokkan: false }));
    if (!st.baris.length) st.baris.push({ penanda: '', jumlah: null, dicocokkan: false });
    tampilKartu('cocok');
    renderUsulan();
    renderBaris();
    jadwalPratinjau(0);
    $('judulCocok').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } catch (e) {
    tampilGalatPesanan(e.rincian.filter((g) => g.kolom));
    if (!e.rincian.length) tampilPesan($('pesanPesanan'), 'galat', e.message);
  } finally {
    $('tombolUsulan').disabled = false;
  }
}

function resetDraf(pesan) {
  st.pesanan = null;
  st.usulan = null;
  st.baris = [];
  st.kunci = null;
  st.pratinjau = null;
  tampilKartu('kosong');
  tampilPesan($('pesanSimpan'), 'ok', '');
  tampilPesan($('pesanPesanan'), pesan ? 'info' : 'ok', pesan ?? '');
}

// Mengubah pesanan setelah usulan membuat draf tidak lagi cocok.
function pesananBerubah() {
  ['produkId', 'jumlah', 'satuan'].forEach((k) => aturGalatKolom(k, null));
  if (st.usulan) resetDraf('Pesanan diubah. Tekan Lihat usulan FEFO lagi.');
}

function tampilKartu(nama) {
  for (const [id, kartu] of [['kartuKosong', 'kosong'], ['kartuCocok', 'cocok'], ['kartuStruk', 'struk']]) {
    if (kartu === nama) munculkan($(id));
    else $(id).classList.add('tersembunyi');
  }
}

/* ---------- Cocokkan asal ---------- */
function renderUsulan() {
  const u = st.usulan;
  const s = satuanLabel(u.satuan);
  const teksUsulan = u.rincian.map((r) => `${r.penanda} ${r.jumlah}`).join(' + ') || 'tidak ada';
  $('descCocok').innerHTML = `Pesanan <b>${u.jumlah} ${s}</b> ${esc(u.produk.nama)}. Usulan FEFO: <b class="data">${esc(teksUsulan)}</b>.`;
  if (u.cukup) {
    tampilPesan($('pesanUsulan'), 'info', 'Bandingkan usulan dengan yang benar-benar diambil. Ubah kotak atau jumlah bila berbeda, lalu centang setiap rincian.');
  } else {
    tampilPesan($('pesanUsulan'), 'peringatan',
      `Stok layak tidak cukup: kurang ${u.kurang} ${s}. Pesanan tetap dalam peninjauan dan tidak bisa disimpan sampai rincian sama dengan pesanan.`);
  }
  const langkah = u.langkah.map((l) => `<li>${ikon('check')}<span>${esc(l.teks)}</span></li>`).join('');
  const lewati = u.dilewati.map((d) => `<li>${ikon('info')}<span>Lewati <b class="data">${esc(d.penanda)}</b>: ${esc(d.alasan)}</span></li>`).join('');
  $('alasan').innerHTML = `<ul class="daftar-kecil">${langkah}${lewati}</ul>
    <p class="field__desc" style="margin-top: var(--space-md)">Urutan: kedaluwarsa terdekat, lalu kotak terbuka, lalu urutan terima. Butir memakai sisa strip terbuka lebih dulu.</p>`;
}

function opsiKotak(pilihan) {
  const s = satuanLabel(st.usulan.satuan);
  const opsi = st.usulan.sumber.map((k) => {
    const teks = k.bisaDipilih
      ? `${k.penanda} · ${k.lot} · exp ${k.kedaluwarsa} · bisa ${k.kapasitas} ${s}`
      : `${k.penanda} · ${k.lot} · tidak bisa: ${k.alasan}`;
    return `<option value="${esc(k.penanda)}" ${k.penanda === pilihan ? 'selected' : ''} ${k.bisaDipilih ? '' : 'disabled'}>${esc(teks)}</option>`;
  });
  return `<option value="" ${pilihan ? '' : 'selected'}>Pilih kotak…</option>${opsi.join('')}`;
}

function teksUsulanBaris(b) {
  const u = st.usulan.rincian.find((r) => r.penanda === b.penanda);
  if (!b.penanda) return '<span>Pilih kotak tempat obat diambil.</span>';
  if (!u) return `<span class="badge badge--disisihkan">${ikon('alert')}Di luar usulan FEFO</span>`;
  if (u.jumlah !== b.jumlah) return `<span>Usulan FEFO: ${u.jumlah}</span><span class="badge badge--disisihkan">${ikon('alert')}Dikoreksi</span>`;
  return `<span>${ikon('check')} Sama dengan usulan FEFO</span>`;
}

function renderBaris() {
  const s = satuanLabel(st.usulan.satuan);
  $('rincian').innerHTML = st.baris.map((b, i) => `
    <div class="rincian__baris" data-i="${i}">
      <div class="field">
        <label class="field__label" for="r-kotak-${i}">Kotak asal ${i + 1}</label>
        <select class="control data" id="r-kotak-${i}" data-kolom="penanda">${opsiKotak(b.penanda)}</select>
      </div>
      <div class="field">
        <label class="field__label" for="r-jumlah-${i}">Jumlah (${s})</label>
        <input class="control data" id="r-jumlah-${i}" data-kolom="jumlah" type="number" min="1" step="1" inputmode="numeric" value="${b.jumlah ?? ''}">
      </div>
      <label class="cek"><input type="checkbox" data-kolom="dicocokkan" ${b.dicocokkan ? 'checked' : ''}>Cocok dengan kotak fisik</label>
      <button type="button" class="btn btn--ikon" data-hapus="${i}" aria-label="Hapus kotak asal ${i + 1}" ${st.baris.length === 1 ? 'disabled' : ''}>${ikon('trash')}</button>
      <div class="rincian__usulan" id="r-usulan-${i}">${teksUsulanBaris(b)}</div>
    </div>`).join('');
  perbaruiRingkas();
}

function ubahBaris(ev) {
  const el = ev.target;
  const baris = el.closest('[data-i]');
  if (!baris || !el.dataset.kolom) return;
  const i = Number(baris.dataset.i);
  const b = st.baris[i];
  if (el.dataset.kolom === 'dicocokkan') {
    b.dicocokkan = el.checked;
  } else {
    if (el.dataset.kolom === 'penanda') b.penanda = el.value;
    if (el.dataset.kolom === 'jumlah') b.jumlah = el.value.trim() === '' ? null : Number(el.value);
    // Asal berubah = harus dicocokkan ulang dengan kotak fisik.
    b.dicocokkan = false;
    baris.querySelector('[data-kolom="dicocokkan"]').checked = false;
    $(`r-usulan-${i}`).innerHTML = teksUsulanBaris(b);
    jadwalPratinjau();
  }
  tampilPesan($('pesanSimpan'), 'ok', '');
  perbaruiRingkas();
}

function totalRincian() {
  return st.baris.reduce((n, b) => n + (bulatPositif(b.jumlah) ? b.jumlah : 0), 0);
}

function dikoreksi() {
  const kunci = (xs) => xs.map((r) => `${r.penanda}:${r.jumlah}`).join(',');
  return kunci(st.baris) !== kunci(st.usulan.rincian);
}

function perbaruiRingkas() {
  const { jumlah, satuan } = st.usulan;
  const total = totalRincian();
  const selisih = total - jumlah;
  const ok = selisih === 0;
  const status = ok ? `${ikon('check')}Sama dengan pesanan`
    : `${ikon('alert')}${selisih < 0 ? `Kurang ${-selisih}` : `Lebih ${selisih}`}`;
  $('total').className = `total ${ok ? 'is-ok' : 'is-galat'}`;
  $('total').innerHTML = `<span>Total rincian <b>${total}</b> / <b>${jumlah}</b> ${satuanLabel(satuan)}</span><span>${status}</span>`;

  const syarat = [];
  if (!ok) syarat.push('Total rincian harus sama dengan jumlah pesanan.');
  if (st.baris.some((b) => !b.penanda || !bulatPositif(b.jumlah))) syarat.push('Lengkapi kotak dan jumlah di setiap rincian.');
  if (st.pratinjau && !st.pratinjau.siap && ok) syarat.push('Perbaiki rincian yang ditandai.');
  if (!st.baris.every((b) => b.dicocokkan)) syarat.push('Centang “Cocok dengan kotak fisik” pada setiap rincian. Bila asal belum jelas, biarkan pesanan sebagai draf.');
  if (dikoreksi() && ok) syarat.unshift('Rincian dikoreksi dari usulan FEFO. Pastikan sesuai pengambilan aktual.');

  const siap = Boolean(st.pratinjau?.siap) && st.baris.every((b) => b.dicocokkan) && !st.menyimpan;
  $('tombolSimpan').disabled = !siap;
  $('syaratSimpan').innerHTML = siap && !dikoreksi() ? '' : syarat.map((t) => `<li>${ikon('info')}<span>${esc(t)}</span></li>`).join('');
}

let pewaktu = null;
function jadwalPratinjau(tunda = 250) {
  clearTimeout(pewaktu);
  st.pratinjau = null;
  perbaruiRingkas();
  pewaktu = setTimeout(muatPratinjau, tunda);
}

async function muatPratinjau() {
  const urut = ++st.urutPratinjau;
  const lengkap = st.baris.every((b) => b.penanda && bulatPositif(b.jumlah));
  if (!lengkap) {
    st.pratinjau = { siap: false, galat: [] };
    renderPratinjau();
    return;
  }
  try {
    const hasil = await api('POST', '/api/kasir/pratinjau', { ...st.pesanan, rincian: st.baris.map(({ penanda, jumlah }) => ({ penanda, jumlah })) });
    if (urut !== st.urutPratinjau || !st.usulan) return;
    st.pratinjau = hasil;
  } catch (e) {
    st.pratinjau = { siap: false, galat: [{ pesan: e.message }] };
  }
  renderPratinjau();
}

// Gambar kotak ringkas. Bila ada catatan kemasan, isi yang keluar ditandai merah putus-putus.
function htmlSaldo(k, produk, kemasan = null) {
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
  document.querySelectorAll('.rincian__baris').forEach((el) => el.classList.remove('is-galat'));
  if (!p || p.siap || !p.galat.length) {
    tampilPesan($('galatPratinjau'), 'ok', '');
  } else {
    p.galat.forEach((g) => {
      if (g.baris !== undefined) document.querySelector(`.rincian__baris[data-i="${g.baris}"]`)?.classList.add('is-galat');
    });
    const el = $('galatPratinjau');
    el.className = 'alert alert--galat';
    el.innerHTML = `${ikon('x')}<div><b>Rincian belum bisa disimpan</b><ul>${p.galat.map((g) => `<li>${esc(g.pesan)}</li>`).join('')}</ul></div>`;
  }
  $('pratinjauKemasan').innerHTML = p?.siap ? `
    <h3 class="subjudul">Jika disimpan</h3>
    <ul class="daftar-kecil">${p.rincian.map((r) => `<li>${ikon('arrow')}<span><b class="data">${esc(r.penanda)}</b> keluar ${r.jumlah} ${satuanLabel(st.pesanan.satuan)}: ${esc(r.keterangan)}</span></li>`).join('')}</ul>
    <h3 class="subjudul">Isi kotak sesudah simpan <span class="muted" style="font-weight:400">· merah putus-putus = keluar</span></h3>
    <div class="saldo-grid">${p.saldoSesudah.map((k, i) => htmlSaldo(k, st.usulan.produk, p.rincian[i]?.kemasan)).join('')}</div>` : '';
  perbaruiRingkas();
}

/* ---------- Simpan ---------- */
async function simpan() {
  st.menyimpan = true;
  perbaruiRingkas();
  $('tombolSimpan').innerHTML = `${ikon('receipt')}Menyimpan…`;
  tampilPesan($('pesanSimpan'), 'ok', '');
  try {
    const t = await api('POST', '/api/penjualan', {
      kunciIdempoten: st.kunci,
      ...st.pesanan,
      rincian: st.baris.map(({ penanda, jumlah, dicocokkan }) => ({ penanda, jumlah, dicocokkan })),
    });
    await tampilStruk(t);
  } catch (e) {
    await tanganiGagalSimpan(e);
  } finally {
    st.menyimpan = false;
    $('tombolSimpan').innerHTML = `${ikon('receipt')}Simpan penjualan`;
    if (st.usulan) perbaruiRingkas();
  }
}

async function tanganiGagalSimpan(e) {
  if (e.status === undefined) {
    tampilPesan($('pesanSimpan'), 'galat', 'Koneksi terputus. Tekan Simpan penjualan lagi; transaksi yang sama tidak akan tercatat dua kali.');
    return;
  }
  const el = $('pesanSimpan');
  el.className = 'alert alert--galat';
  el.innerHTML = `${ikon('x')}<div><b>${esc(e.message)}</b>${e.rincian.length ? `<ul>${e.rincian.map((g) => `<li>${esc(g.pesan)}</li>`).join('')}</ul>` : ''}</div>`;
  if (e.status === 409) {
    // Sumber berubah sejak pratinjau: muat ulang kondisi rak, minta cocokkan ulang rincian terdampak.
    const berubah = new Set(e.rincian.map((g) => g.penanda).filter(Boolean));
    st.usulan = await api('POST', '/api/kasir/usulan', st.pesanan);
    st.baris.forEach((b) => { if (berubah.has(b.penanda)) b.dicocokkan = false; });
    renderUsulan();
    renderBaris();
    jadwalPratinjau(0);
  }
}

async function tampilStruk(t) {
  $('isiStruk').innerHTML = htmlTransaksi(t);
  $('tautanRiwayat').href = `/riwayat.html?nomor=${encodeURIComponent(t.nomor)}`;
  const rak = await api('GET', `/api/rak?produkId=${t.produk.id}`);
  $('saldoSekarang').innerHTML = t.rincian
    .map((r) => rak.kotak.find((k) => k.penanda === r.penanda)).filter(Boolean)
    .map((k) => htmlSaldo(k, rak.produk)).join('');
  st.pesanan = null;
  st.usulan = null;
  st.kunci = null;
  st.baris = [];
  tampilKartu('struk');
  $('judulStruk').focus();
}

/* ---------- Pasang ---------- */
$('formPesanan').addEventListener('submit', lihatUsulan);
['f-produkId', 'f-jumlah'].forEach((id) => $(id).addEventListener('input', pesananBerubah));
document.querySelectorAll('input[name="satuan"]').forEach((r) => r.addEventListener('change', pesananBerubah));
$('rincian').addEventListener('input', ubahBaris);
$('rincian').addEventListener('change', ubahBaris);
$('rincian').addEventListener('click', (ev) => {
  const tombol = ev.target.closest('[data-hapus]');
  if (!tombol) return;
  st.baris.splice(Number(tombol.dataset.hapus), 1);
  renderBaris();
  jadwalPratinjau();
});
$('tambahBaris').onclick = () => {
  st.baris.push({ penanda: '', jumlah: null, dicocokkan: false });
  renderBaris();
  jadwalPratinjau();
  $(`r-kotak-${st.baris.length - 1}`).focus();
};
$('tombolSimpan').onclick = simpan;
$('tombolBatal').onclick = () => resetDraf('Pesanan dibatalkan. Saldo tidak berubah dan tidak ada struk.');
$('tombolBaru').onclick = () => {
  resetDraf();
  $('f-jumlah').value = '';
  $('f-jumlah').focus();
};

(async () => {
  pasangIkon();
  await pasangAppbar({
    aktif: 'kasir',
    saatBerubah: async () => {
      resetDraf();
      await muatProduk();
    },
  });
  await muatProduk();
})();
