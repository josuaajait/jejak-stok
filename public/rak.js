// Layar Penerimaan dan rak. Semua urutan dan status dihitung di server (src/domain/stok.js).
import { $, esc, ikon, pasangIkon, api, tampilPesan, pasangAppbar, htmlKotak, tandaiPerubahan } from './umum.js';

let sigSebelum = new Map();

const STATUS = {
  prioritas: { label: 'Prioritas ambil', ikon: 'target' },
  disisihkan: { label: 'Terbuka · disisihkan', ikon: 'archive' },
  antre: { label: 'Antre', ikon: 'clock' },
  'tidak layak': { label: 'Tidak layak', ikon: 'calendarX' },
  habis: { label: 'Habis', ikon: 'minus' },
  gudang: { label: 'Di gudang', ikon: 'archive' },
  opname: { label: 'Sedang opname', ikon: 'clock' },
};
const kelas = (status) => status.replace(' ', '-');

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
    msg.innerHTML = '';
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

function barisKotak(k) {
  const s = STATUS[k.status];
  const redup = k.status === 'tidak layak' || k.status === 'habis';
  const strip = k.stripTerbuka.length
    ? k.stripTerbuka.map((st) => `<span class="nowrap"><span class="data">${esc(st.penanda)}</span> <span class="muted">· ${st.sisaButir} butir</span></span>`).join('<br>')
    : '<span class="muted">—</span>';
  return `<tr class="is-${kelas(k.status)}${redup ? ' is-redup' : ''}">
    <td class="num" data-label="Urutan FEFO">${k.urutanFefo ?? '—'}</td>
    <td data-label="Kotak"><span class="kotak-id">${esc(k.penanda)}</span><span class="sub data nowrap">${esc(k.lot)} · ${esc(k.rak)}</span></td>
    <td class="nowrap data" data-label="Kedaluwarsa">${esc(k.kedaluwarsa)}</td>
    <td class="num" data-label="Strip utuh">${k.stripUtuh ?? '—'}</td>
    <td data-label="Strip terbuka">${strip}</td>
    <td class="num" data-label="Total butir">${k.totalButir ?? '—'}</td>
    <td data-label="Status"><span class="badge badge--${kelas(k.status)}">${ikon(s.ikon)}${s.label}</span>
      ${k.alasanDilewati && k.status !== 'habis' ? `<span class="sub">${esc(k.alasanDilewati)}</span>` : ''}</td>
  </tr>`;
}

function barisUrutan(satuan, u) {
  const chips = u.urutan.length
    ? u.urutan.map((p) => `<span class="chip">${esc(p)}</span>`).join(ikon('arrow'))
    : '<span class="muted">Tidak ada stok yang memenuhi</span>';
  const lewati = u.dilewati.map((d) =>
    `<p class="skip">${ikon('info')}<span>Lewati <b class="data">${esc(d.penanda)}</b>: ${esc(d.alasan)}</span></p>`).join('');
  return `<div class="urutan__baris">
    <p class="urutan__judul">${ikon(satuan === 'strip' ? 'layers' : 'pill')} Pesanan ${satuan}</p>
    <div class="chips" aria-label="Urutan pesanan ${satuan}">${chips}</div>
    ${lewati}
  </div>`;
}

async function muatRak() {
  const produkId = $('f-produkId').value;
  if (!produkId) {
    $('hero').innerHTML = '<div class="hero__id is-kosong">—</div><div><div class="hero__label">Ambil berikutnya dari</div><div class="hero__judul">Belum ada produk</div></div>';
    $('rakVisual').innerHTML = '<div class="empty">Belum ada stok.</div>';
    $('tabelRak').innerHTML = '';
    $('totalRak').innerHTML = '';
    $('perSatuan').innerHTML = '';
    return;
  }
  const r = await api('GET', `/api/rak?produkId=${produkId}`);
  $('judulRak').textContent = `Rak · ${r.produk.nama}`;

  const prio = r.kotak.find((k) => k.penanda === r.prioritas);
  const lainLayak = r.kotak.filter((k) => k.urutanFefo && k !== prio);
  const alasan = !prio ? 'Tidak ada stok layak jual di rak ini.'
    : lainLayak.length ? `Kedaluwarsa ${prio.kedaluwarsa}, paling dekat di antara ${lainLayak.length + 1} kotak layak jual.`
      : `Kedaluwarsa ${prio.kedaluwarsa}. Satu-satunya kotak layak jual.`;
  $('hero').innerHTML = `
    <div class="hero__id${prio ? '' : ' is-kosong'}">${esc(prio?.penanda ?? '—')}</div>
    <div>
      <div class="hero__label">Ambil berikutnya dari</div>
      <div class="hero__judul">${prio ? `Kotak ${esc(prio.penanda)} · <span class="data">${esc(prio.lot)}</span> · rak ${esc(prio.rak)}` : 'Rak kosong'}</div>
      <div class="hero__alasan">${esc(alasan)}</div>
    </div>
    <div class="hero__chip">
      <span class="chip-stat"><b>${r.totalLayak.stripUtuh}</b> ${esc(r.produk.satuan.strip)} utuh layak</span>
      ${r.produk.bisaEcer ? `<span class="chip-stat"><b>${r.totalLayak.butir}</b> ${esc(r.produk.satuan.butir)} layak</span>` : ''}
      ${r.disisihkan.length ? `<span class="chip-stat chip-stat--amber">Disisihkan <b>${esc(r.disisihkan.join(', '))}</b> · sisa isi tetap tercatat</span>` : ''}
    </div>`;

  $('rakVisual').innerHTML = r.kotak.length
    ? r.kotak.map((k, i) => (k.disembunyikan ? `<article class="kotak is-opname" data-penanda="${esc(k.penanda)}">
        <div class="kotak__kepala"><div class="kotak__identitas"><span class="kotak__id">${esc(k.penanda)}</span>
          <span class="kotak__lot data">${esc(k.lot)} · ${esc(k.rak)}<br>exp ${esc(k.kedaluwarsa)}</span></div></div>
        <p class="kotak__catatan">${ikon('clock')} Sedang stok opname. Isi disembunyikan sampai opname disetujui.</p></article>` : htmlKotak(k, r.produk, {
      status: k.status,
      pita: k.status === 'prioritas' ? 'Ambil dari sini' : null,
      catatan: k.alasanDilewati && k.status !== 'habis' ? esc(k.alasanDilewati) : '',
    }).replace('<article ', `<article style="--i:${i}" `))).join('')
    : '<div class="empty">Belum ada kotak di rak. Terima kotak pertama lewat formulir.</div>';
  sigSebelum = tandaiPerubahan($('rakVisual'), sigSebelum);

  $('tabelRak').innerHTML = r.kotak.length
    ? r.kotak.map(barisKotak).join('')
    : '<tr><td colspan="7" class="empty">Belum ada kotak di rak. Terima kotak pertama lewat formulir.</td></tr>';
  $('totalRak').innerHTML = r.kotak.length ? `<tr>
    <td colspan="3">Total layak jual</td>
    <td class="num" data-label="Strip utuh">${r.totalLayak.stripUtuh}</td><td class="kosong"></td>
    <td class="num" data-label="Butir">${r.totalLayak.butir}</td><td class="kosong"></td></tr>` : '';

  $('perSatuan').innerHTML = Object.entries(r.perSatuan).map(([s, u]) => barisUrutan(s, u)).join('');
}

/* ---------- Interaksi ---------- */
$('f-produkId').onchange = () => { tampilIsiKotak(); muatRak(); };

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
    document.querySelector('main.layout').classList.add('layout--penuh');
  }
  await muatProduk();
  await muatRak();
})();
