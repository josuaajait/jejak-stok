// Layar Rak. Semua urutan dan status dihitung di server (src/domain/stok.js).
import { $, esc, ikon, pasangIkon, api, tampilPesan, pasangAppbar, htmlIsi, badgeStatus, ilustrasi, kelasStatus, sidikKotak, formatTanggal, tandaiPerubahan } from './umum.js';

let sigSebelum = new Map();

let produkList = [];
let sesi = null;

/* ---------- Field Validation ---------- */
const KOLOM = ['produkId', 'penanda', 'lot', 'kedaluwarsa', 'rak', 'hargaBeli'];

function aturGalatKolom(kolom, pesan) {
  const control = $(`f-${kolom}`);
  const msg = $(`f-${kolom}-msg`);
  if (pesan) {
    control.setAttribute('aria-invalid', 'true');
    msg.innerHTML = `${ikon('x')}<span>${esc(pesan)}</span>`;
  } else {
    control.removeAttribute('aria-invalid');
    msg.replaceChildren();
  }
}

function validasiLokal(data) {
  const galat = [];
  if (!data.produkId) galat.push({ kolom: 'produkId', pesan: 'Pilih produk' });
  if (!data.penanda) galat.push({ kolom: 'penanda', pesan: 'Penanda kotak wajib diisi' });
  if (!data.lot) galat.push({ kolom: 'lot', pesan: 'Nomor lot wajib diisi' });
  if (!data.kedaluwarsa) galat.push({ kolom: 'kedaluwarsa', pesan: 'Isi tanggal kedaluwarsa' });
  if (!data.rak) galat.push({ kolom: 'rak', pesan: 'Pilih lokasi' });
  if (!Number.isInteger(data.hargaBeli) || data.hargaBeli < 0) galat.push({ kolom: 'hargaBeli', pesan: 'Isi harga beli (rupiah)' });
  return galat;
}

function tampilGalat(galat) {
  KOLOM.forEach((k) => aturGalatKolom(k, galat.find((g) => g.kolom === k)?.pesan));
  const pertama = galat.find((g) => KOLOM.includes(g.kolom));
  if (pertama) $(`f-${pertama.kolom}`).focus();
}

/* ---------- Data ---------- */
async function muatProduk() {
  const pilihan = $('f-produkId').value;
  const [produk, lokasi] = await Promise.all([api('GET', '/api/produk'), api('GET', '/api/lokasi')]);
  produkList = produk;
  $('f-produkId').innerHTML = produkList.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
  if (produkList.some((p) => String(p.id) === pilihan)) $('f-produkId').value = pilihan;
  $('f-rak').innerHTML = lokasi.map((l) => `<option value="${esc(l.kode)}">${esc(l.kode)} · ${esc(l.nama)}</option>`).join('');

  // Data asli yang masih kosong: arahkan ke master data.
  const kurang = [!produkList.length && 'produk', !lokasi.length && 'lokasi'].filter(Boolean);
  const bolehMaster = sesi.izin.includes('master');
  tampilPesan($('petunjukMaster'), 'info', kurang.length
    ? `Belum ada ${kurang.join(' dan ')}. ${bolehMaster ? 'Tambahkan dulu di Master data.' : 'Minta apoteker atau admin menambahkannya di Master data.'}`
    : '');
  $('formTerima').classList.toggle('tersembunyi', kurang.length > 0);
  tampilIsiKotak();
}

function tampilIsiKotak() {
  const p = produkList.find((x) => x.id === Number($('f-produkId').value));
  const s = p?.satuan;
  $('f-produkId-desc').textContent = !p ? ''
    : p.bisaEcer
      ? `1 ${s.kemasan} = ${p.stripPerKotak} ${s.strip} × ${p.butirPerStrip} ${s.butir} = ${p.stripPerKotak * p.butirPerStrip} ${s.butir}.`
      : `1 ${s.kemasan} = ${p.stripPerKotak} ${s.strip}.`;
}

function barisKotak(k, produk) {
  const redup = k.status === 'tidak layak' || k.status === 'habis';
  const alasan = k.disembunyikan ? 'Isi disembunyikan sampai opname disetujui.' : k.status !== 'habis' && k.alasanDilewati;
  return `<tr class="is-${kelasStatus(k.status)}${redup ? ' is-redup' : ''}" data-penanda="${esc(k.penanda)}" ${k.disembunyikan ? '' : `data-sig="${esc(sidikKotak(k))}"`}>
    <td data-label="Kotak"><span class="kotak-id">${esc(k.penanda)}</span></td>
    <td class="data nowrap" data-label="Lot">${esc(k.lot)}</td>
    <td class="nowrap" data-label="Lokasi">${esc(k.rak)}</td>
    <td class="nowrap data" data-label="Kedaluwarsa">${esc(formatTanggal(k.kedaluwarsa))}</td>
    <td data-label="Isi">${k.disembunyikan ? '—' : `<div>${htmlIsi(k, produk)}</div>`}</td>
    <td class="num" data-label="${esc(kapital(produk.satuan.strip))} utuh">${k.stripUtuh ?? '—'}</td>
    <td class="num" data-label="${esc(kapital(produk.satuan.butir))}">${k.totalButir ?? '—'}</td>
    <td data-label="Status">${badgeStatus(k.status)}${alasan ? `<span class="sub">${esc(alasan)}</span>` : ''}</td>
  </tr>`;
}

function barisUrutan(satuan, u, produk) {
  const [pertama, ...lain] = u.urutan.map(esc);
  return `<div class="urutan__baris">
    <p class="urutan__judul">Per ${esc(produk.satuan[satuan] ?? satuan)}</p>
    <p class="urutan__isi">${pertama ? [`<b>${pertama}</b>`, ...lain].join(' → ') : '<span class="muted">Tidak ada stok yang memenuhi</span>'}</p>
    ${u.dilewati.map((d) => `<p class="skip">${esc(d.penanda)} dilewati: ${esc(d.alasan)}</p>`).join('')}
  </div>`;
}

const kapital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

async function muatRak() {
  const produkId = $('f-produkId').value;
  if (!produkId) {
    $('hero').replaceChildren();
    $('tabelRak').innerHTML = '<tr><td colspan="8" class="empty">Belum ada produk.</td></tr>';
    $('totalRak').replaceChildren();
    $('perSatuan').replaceChildren();
    return;
  }
  const r = await api('GET', `/api/rak?produkId=${produkId}`);
  const { strip, butir } = r.produk.satuan;
  const prio = r.kotak.find((k) => k.penanda === r.prioritas);
  $('hero').innerHTML = prio ? `<dl class="ambil-dulu">
      <div class="ambil-dulu__kotak"><dt>Ambil dari kotak</dt><dd>${esc(prio.penanda)}</dd></div>
      <div><dt>Lokasi</dt><dd>${esc(prio.rak)}</dd></div>
      <div><dt>Lot</dt><dd>${esc(prio.lot)}</dd></div>
      <div><dt>Kedaluwarsa</dt><dd>${esc(formatTanggal(prio.kedaluwarsa))}</dd></div>
      <div><dt>Layak jual</dt><dd>${r.totalLayak.stripUtuh} ${esc(strip)} utuh${r.produk.bisaEcer ? `, ${r.totalLayak.butir} ${esc(butir)}` : ''}</dd></div>
    </dl>`
    : `<p class="alert alert--peringatan">${ikon('alert')}<span>Tidak ada stok layak jual di rak ini.</span></p>`;

  $('kepalaStrip').textContent = `${kapital(strip)} utuh`;
  $('kepalaButir').textContent = kapital(butir);
  $('tabelRak').innerHTML = r.kotak.length
    ? r.kotak.map((k) => barisKotak(k, r.produk)).join('')
    : `<tr><td colspan="8" class="empty"><div class="kosong-besar">${ilustrasi('rak')}<b>Rak masih kosong</b><p>Belum ada kotak untuk produk ini.</p></div></td></tr>`;
  $('totalRak').innerHTML = r.kotak.length ? `<tr>
    <td colspan="5">Total layak jual</td>
    <td class="num" data-label="${esc(kapital(strip))} utuh">${r.totalLayak.stripUtuh}</td>
    <td class="num" data-label="${esc(kapital(butir))}">${r.totalLayak.butir}</td><td class="kosong"></td></tr>` : '';
  sigSebelum = tandaiPerubahan($('tabelRak'), sigSebelum);

  $('perSatuan').innerHTML = Object.entries(r.perSatuan).map(([s, u]) => barisUrutan(s, u, r.produk)).join('');
}

/* ---------- Interaksi ---------- */
$('f-produkId').onchange = () => { sigSebelum = new Map(); tampilIsiKotak(); muatRak(); };

KOLOM.forEach((k) => $(`f-${k}`).addEventListener('input', () => aturGalatKolom(k, null)));

$('formTerima').onsubmit = async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const data = Object.fromEntries(new FormData(form));
  for (const k of ['penanda', 'lot', 'rak']) data[k] = data[k].trim();
  data.produkId = Number(data.produkId);
  data.hargaBeli = data.hargaBeli === '' ? null : Number(data.hargaBeli);

  const lokal = validasiLokal(data);
  tampilGalat(lokal);
  tampilPesan($('pesanTerima'), 'ok', '');
  if (lokal.length) return;

  const tombol = $('tombolTerima');
  tombol.disabled = true;
  try {
    const k = await api('POST', '/api/penerimaan', data);
    tampilPesan($('pesanTerima'), 'ok', `Kotak ${k.penanda} diterima: ${k.stripUtuh} strip utuh, lot ${k.lot}, kedaluwarsa ${k.kedaluwarsa}.`);
    form.penanda.value = '';
    form.lot.value = '';
    await muatRak();
  } catch (e) {
    const perKolom = e.rincian.filter((g) => g.kolom);
    tampilGalat(perKolom);
    if (!perKolom.length) tampilPesan($('pesanTerima'), 'galat', e.message);
  } finally {
    tombol.disabled = false;
  }
};

(async () => {
  pasangIkon();
  sesi = await pasangAppbar({
    aktif: 'rak',
    saatBerubah: async () => {
      tampilGalat([]);
      tampilPesan($('pesanTerima'), 'ok', '');
      await muatProduk();
      await muatRak();
    },
  });
  // Peran tanpa hak penerimaan (kasir) hanya melihat rak.
  if (!sesi.izin.includes('penerimaan')) {
    $('kartuTerima').classList.add('tersembunyi');
    document.querySelector('main.layout').classList.remove('layout--rak');
  }
  await muatProduk();
  await muatRak();
})();
