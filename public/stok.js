// Pengendalian stok: stok opname (hitungan buta + persetujuan), pindah lokasi, retur ke pemasok, pemusnahan.
import { $, esc, ikon, pasangIkon, api, tampilPesan, konfirmasi, pasangAppbar, formatWaktu, formatTanggal, rupiah, tandaiTab } from './umum.js';

let sesi;
let lokasi = [];
const boleh = (izin) => sesi.izin.includes(izin);
const angka = (v) => (String(v).trim() === '' ? null : Number(v));
const TAB = [
  { id: 'opname', label: 'Stok opname', izin: 'opname', muat: muatOpname },
  { id: 'pindah', label: 'Pindah lokasi', izin: 'penerimaan', muat: muatPindah },
  { id: 'keluar', label: 'Retur pemasok & pemusnahan', izin: 'penerimaan', muat: muatKeluar },
];
const STATUS_OPNAME = {
  berjalan: ['Sedang dihitung', 'badge--disisihkan'], menunggu: ['Menunggu persetujuan', 'badge--prioritas'],
  disetujui: ['Disetujui', 'badge--ok'], dibatalkan: ['Dibatalkan', ''],
};
const badgeOpname = (s) => `<span class="badge ${STATUS_OPNAME[s][1]}">${STATUS_OPNAME[s][0]}</span>`;
const tabel = (kepala, isi, kosong) => `<thead><tr>${kepala.map(([j, num]) => `<th scope="col"${num ? ' class="num"' : ''}>${j}</th>`).join('')}</tr></thead>
  <tbody>${isi || `<tr><td colspan="${kepala.length}" class="empty">${esc(kosong)}</td></tr>`}</tbody>`;

function tandai(wadah, galat) {
  wadah.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  wadah.querySelectorAll('[data-msg]').forEach((el) => { el.replaceChildren(); });
  let pertama = null;
  for (const g of galat) {
    const el = wadah.querySelector(`[data-kolom="${g.kolom}"]`);
    const msg = wadah.querySelector(`[data-msg="${g.kolom}"]`);
    if (el) { el.setAttribute('aria-invalid', 'true'); pertama ??= el; }
    if (msg) msg.innerHTML = `${ikon('x')}<span>${esc(g.pesan)}</span>`;
  }
  pertama?.focus();
  return galat.filter((g) => !wadah.querySelector(`[data-msg="${g.kolom}"]`));
}

/* ======================= Stok opname ======================= */
async function muatOpname() {
  const daftar = await api('GET', '/api/opname');
  $('daftarOpname').innerHTML = tabel([['Nomor'], ['Lokasi'], ['Status'], ['Kotak', 1], ['Nilai selisih', 1], ['Dimulai']],
    daftar.map((o) => `<tr class="bisa-dipilih" data-opname="${o.id}">
      <td data-label="Nomor"><a class="tautan data" href="#opname-${o.id}">${esc(o.nomor)}</a></td><td class="data" data-label="Lokasi">${esc(o.lokasi)}</td>
      <td data-label="Status">${badgeOpname(o.status)}</td><td class="num" data-label="Kotak">${o.jumlahKotak}</td>
      <td class="num" data-label="Nilai selisih">${o.status === 'disetujui' ? rupiah(o.nilaiSelisih) : '—'}</td>
      <td data-label="Dimulai"><span class="sub">${esc(formatWaktu(o.dimulaiPada))} · ${esc(o.dimulaiOleh ?? '—')}</span></td></tr>`).join(''),
    'Belum ada stok opname.');
  const aktif = Number(location.hash.match(/opname-(\d+)/)?.[1]) || daftar.find((o) => ['berjalan', 'menunggu'].includes(o.status))?.id;
  if (aktif) await tampilOpname(aktif); else $('detailOpname').replaceChildren();
}

async function tampilOpname(id) {
  const o = await api('GET', `/api/opname/${id}`);
  history.replaceState(null, '', `#opname-${id}`);
  const kepala = `<div class="card__header"><h2 class="card__title" id="judulDetailOpname" tabindex="-1">${esc(o.nomor)} · lokasi <span class="nowrap">${esc(o.lokasi)}</span> ${badgeOpname(o.status)}</h2>
    <p class="card__desc">Dimulai ${esc(formatWaktu(o.dimulaiPada))} oleh ${esc(o.dimulaiOleh ?? '—')}${o.dihitungOleh ? ` · dihitung ${esc(o.dihitungOleh)}` : ''}${o.disetujuiOleh ? ` · ${o.status === 'disetujui' ? 'disetujui' : 'ditutup'} ${esc(o.disetujuiOleh)}` : ''}</p></div>`;
  let isi = '';
  if (o.status === 'berjalan') {
    isi = `<form class="form" id="formHitung" novalidate>
      <p class="langkah-info"><span>Hitung isi fisik setiap kotak. Angka di sistem sengaja tidak ditampilkan agar hitungan tidak terpengaruh.</span></p>
      <div class="saldo-grid opname-grid">${o.baris.map((b) => `<div class="kotak" data-kotak="${b.kotakId}">
        <div class="kotak__kepala"><div class="kotak__identitas"><span class="kotak__id">${esc(b.penanda)}</span>
          <span class="kotak__lot">${esc(b.produk)}<br><span class="data">${esc(b.lot)} · exp ${esc(formatTanggal(b.kedaluwarsa))}</span></span></div></div>
        <div class="field"><label class="field__label" for="h-${b.kotakId}">${esc(b.satuan.strip)} utuh (0–${b.stripPerKotak})</label>
          <input class="control data" id="h-${b.kotakId}" data-kolom="kotak.${b.kotakId}.stripUtuh" data-utuh type="number" min="0" max="${b.stripPerKotak}" step="1" inputmode="numeric" value="${b.fisik?.stripUtuh ?? ''}"></div>
        ${b.stripTerbuka.map((p) => `<div class="field"><label class="field__label" for="h-${b.kotakId}-${esc(p)}">Sisa ${esc(b.satuan.butir)} di ${esc(p)}</label>
          <input class="control data" id="h-${b.kotakId}-${esc(p)}" data-kolom="kotak.${b.kotakId}.${esc(p)}" data-strip="${esc(p)}" type="number" min="0" max="${b.butirPerStrip}" step="1" inputmode="numeric" value="${b.fisik?.strip?.[p] ?? ''}"></div>`).join('')}
        ${b.butirPerStrip > 1 ? `<div class="field"><label class="field__label" for="h-${b.kotakId}-lain">Sisa ${esc(b.satuan.butir)} di ${esc(b.satuan.strip)} lain</label>
          <input class="control data" id="h-${b.kotakId}-lain" data-kolom="kotak.${b.kotakId}.butirLain" data-lain type="number" min="0" step="1" inputmode="numeric" aria-describedby="h-${b.kotakId}-lain-desc" value="${b.fisik?.butirLain || ''}">
          <p class="field__desc" id="h-${b.kotakId}-lain-desc">Untuk ${esc(b.satuan.strip)} terbuka yang belum punya kolom di atas. Kosongkan bila tidak ada.</p>
          <p class="field__msg" data-msg="kotak.${b.kotakId}.butirLain"></p></div>` : ''}
      </div>`).join('')}</div>
      <div class="alert" id="galatHitung"></div>
      <div class="aksi">
        <button type="submit" class="btn btn--primary" data-ajukan="1"><span data-ikon="check"></span>Ajukan ke apoteker</button>
        <button type="submit" class="btn btn--outline" data-ajukan="0">Simpan sementara</button>
        ${boleh('setujui') ? '<button type="button" class="btn btn--outline btn--bahaya" id="batalOpname">Batalkan opname</button>' : ''}
      </div></form>`;
  } else if (o.status === 'menunggu' && !boleh('setujui')) {
    isi = `<div class="alert alert--info">${ikon('clock')}<span>Hasil hitung sudah diajukan. Menunggu persetujuan Apoteker atau Admin.</span></div>`;
  } else {
    const menunggu = o.status === 'menunggu';
    isi = `<form class="form" id="formSetujui" novalidate>
      <div class="table-wrap"><table class="table">${tabel([['Kotak'], ['Produk'], ['Sistem', 1], ['Fisik', 1], ['Selisih', 1], ['Nilai', 1], ['Alasan']],
    o.baris.map((b) => `<tr class="${b.selisih ? 'is-disisihkan' : ''}">
          <td data-label="Kotak" class="data"><b>${esc(b.penanda)}</b></td><td data-label="Produk">${esc(b.produk)}</td>
          <td class="num" data-label="Sistem">${b.sistem.butir}</td><td class="num" data-label="Fisik">${b.butirFisik}</td>
          <td class="num" data-label="Selisih"><b>${b.selisih > 0 ? '+' : ''}${b.selisih}</b> ${esc(b.satuan.butir)}</td>
          <td class="num" data-label="Nilai">${rupiah(b.nilai)}</td>
          <td data-label="Alasan">${!b.selisih ? '<span class="muted">Cocok</span>' : menunggu
    ? `<input class="control" data-kolom="alasan.${b.kotakId}" data-alasan="${b.kotakId}" placeholder="mis. rusak, hilang, salah hitung"><p class="field__msg" data-msg="alasan.${b.kotakId}"></p>`
    : esc(b.alasan ?? '')}</td></tr>`).join(''), '')}</table></div>
      <p class="total"><span>Total selisih <b>${rupiah(o.baris.reduce((n, b) => n + (b.nilai ?? 0), 0))}</b> (nilai HPP)</span></p>
      ${menunggu ? `<div class="aksi">
        <button type="submit" class="btn btn--primary"><span data-ikon="check"></span>Setujui &amp; sesuaikan stok</button>
        <button type="button" class="btn btn--outline" id="kembalikanOpname">Kembalikan untuk hitung ulang</button>
        <button type="button" class="btn btn--outline btn--bahaya" id="batalOpname">Batalkan opname</button></div>` : ''}
      <div class="alert" id="galatSetujui"></div></form>`;
  }
  $('detailOpname').innerHTML = `<section class="card" aria-labelledby="judulDetailOpname">${kepala}${isi}</section>`;
  pasangIkon($('detailOpname'));

  $('formHitung')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const ajukan = ev.submitter?.dataset.ajukan === '1';
    const baris = [...document.querySelectorAll('#formHitung [data-kotak]')].map((el) => ({
      kotakId: Number(el.dataset.kotak),
      stripUtuh: angka(el.querySelector('[data-utuh]').value),
      strip: Object.fromEntries([...el.querySelectorAll('[data-strip]')].map((i) => [i.dataset.strip, angka(i.value)])),
      butirLain: angka(el.querySelector('[data-lain]')?.value ?? ''),
    }));
    try {
      await api('PUT', `/api/opname/${o.id}`, { baris, ajukan });
      tampilPesan($('pesanOpname'), 'ok', ajukan ? `${o.nomor} diajukan untuk disetujui.` : 'Hasil hitung disimpan.');
      await muatOpname();
    } catch (e) {
      const lain = tandai($('formHitung'), e.rincian);
      tampilPesan($('galatHitung'), 'galat', lain.length || !e.rincian.length ? e.message : 'Periksa isian yang ditandai.');
    }
  });
  $('formSetujui')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const alasan = Object.fromEntries([...document.querySelectorAll('[data-alasan]')].map((i) => [i.dataset.alasan, i.value]));
    if (!await konfirmasi({ judul: 'Setujui hasil opname?', isi: 'Saldo kotak disesuaikan dengan hitungan fisik.', aksi: 'Setujui' })) return;
    try {
      await api('POST', `/api/opname/${o.id}/setujui`, { alasan });
      tampilPesan($('pesanOpname'), 'ok', `${o.nomor} disetujui. Stok disesuaikan dan lokasi ${o.lokasi} dibuka kembali.`);
      await muatOpname();
    } catch (e) {
      tandai($('formSetujui'), e.rincian);
      tampilPesan($('galatSetujui'), 'galat', e.message);
    }
  });
  $('kembalikanOpname')?.addEventListener('click', async () => {
    await api('POST', `/api/opname/${o.id}/kembalikan`, {});
    await muatOpname();
  });
  $('batalOpname')?.addEventListener('click', async () => {
    if (!await konfirmasi({ judul: 'Batalkan opname ini?', isi: 'Hasil hitung diabaikan dan lokasi dibuka kembali tanpa perubahan stok.', aksi: 'Batalkan opname' })) return;
    await api('POST', `/api/opname/${o.id}/batal`, {});
    tampilPesan($('pesanOpname'), 'info', `${o.nomor} dibatalkan.`);
    await muatOpname();
  });
}

/* ======================= Pindah lokasi ======================= */
// Daftar kotak panjang dan bergulir sendiri, jadi jumlah yang dicentang selalu ditulis di atasnya.
function hitungTerpilih(tabelId, ketId) {
  const n = document.querySelectorAll(`#${tabelId} input:checked`).length;
  $(ketId).textContent = n ? `${n} kotak dipilih` : 'Centang kotak di bawah ini.';
  $(ketId).classList.toggle('is-ada', n > 0);
}

let kotakSemua = [];
async function muatKotakSemua() { kotakSemua = await api('GET', '/api/kotak'); }

async function muatPindah() {
  await muatKotakSemua();
  renderPindah();
}

function renderPindah() {
  const asal = $('p-asal').value;
  const daftar = kotakSemua.filter((k) => !asal || k.rak === asal);
  $('tabelPindah').innerHTML = tabel([[''], ['Kotak'], ['Produk'], ['Lokasi'], ['Kedaluwarsa'], ['Isi', 1]],
    daftar.map((k) => `<tr class="${k.terkunci ? 'is-redup' : ''}">
      <td data-label=""><label class="cek"><input type="checkbox" value="${esc(k.penanda)}" ${k.terkunci ? 'disabled' : ''}><span class="sr-only">Pilih ${esc(k.penanda)}</span></label></td>
      <td data-label="Kotak" class="data"><b>${esc(k.penanda)}</b>${k.terkunci ? '<span class="sub">sedang opname</span>' : ''}</td>
      <td data-label="Produk">${esc(k.produk)}${['psikotropika', 'narkotika'].includes(k.golongan) ? ` <span class="badge badge--${esc(k.golongan)}">${esc(k.golongan)}</span>` : ''}</td>
      <td class="data" data-label="Lokasi">${esc(k.rak)}</td><td class="data nowrap" data-label="Kedaluwarsa">${esc(formatTanggal(k.kedaluwarsa))}</td>
      <td class="num" data-label="Isi">${k.butir === null ? '—' : `${k.butir} ${esc(k.satuan.butir)}`}</td></tr>`).join(''), 'Tidak ada kotak berisi di lokasi ini.');
  hitungTerpilih('tabelPindah', 'terpilihPindah');
}

/* ======================= Retur pemasok & pemusnahan ======================= */
const jenisKeluar = () => document.querySelector('input[name="jenis"]:checked').value;

async function muatKeluar() {
  await muatKotakSemua();
  const pemasok = await api('GET', '/api/pemasok');
  $('k-pemasok').innerHTML = pemasok.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
  $('k-tanggal').value ||= new Date().toLocaleDateString('sv-SE');
  $('tabelKeluar').innerHTML = tabel([[''], ['Kotak'], ['Produk'], ['Lokasi'], ['Kedaluwarsa'], ['Isi', 1], ['Nilai (HPP)', 1]],
    kotakSemua.map((k) => `<tr class="${k.layak ? '' : 'is-disisihkan'}${k.terkunci ? ' is-redup' : ''}">
      <td data-label=""><label class="cek"><input type="checkbox" value="${esc(k.penanda)}" ${k.terkunci ? 'disabled' : ''}><span class="sr-only">Pilih ${esc(k.penanda)}</span></label></td>
      <td data-label="Kotak" class="data"><b>${esc(k.penanda)}</b></td><td data-label="Produk">${esc(k.produk)}</td>
      <td class="data" data-label="Lokasi">${esc(k.rak)}</td>
      <td data-label="Kedaluwarsa"><span class="data nowrap">${esc(formatTanggal(k.kedaluwarsa))}</span>${k.layak ? '' : `<span class="badge badge--tidak-layak">Lewat</span>`}</td>
      <td class="num" data-label="Isi">${k.butir === null ? '—' : `${k.butir} ${esc(k.satuan.butir)}`}</td><td class="num" data-label="Nilai">${k.nilai === null ? '—' : rupiah(k.nilai)}</td></tr>`).join(''),
    'Tidak ada kotak berisi.');
  hitungTerpilih('tabelKeluar', 'terpilihKeluar');
  const dok = await api('GET', '/api/dokumen-keluar');
  $('daftarDokumen').innerHTML = tabel([['Nomor'], ['Jenis'], ['Tanggal'], ['Kotak'], ['Nilai', 1], ['Dibuat']],
    dok.map((d) => `<tr><td class="data" data-label="Nomor"><b>${esc(d.nomor)}</b></td>
      <td data-label="Jenis">${d.jenis === 'pemusnahan' ? 'Pemusnahan' : `Retur ke ${esc(d.pemasok ?? '')}`}</td>
      <td data-label="Tanggal">${esc(formatTanggal(d.tanggal))}</td><td class="data" data-label="Kotak">${esc(d.item.map((i) => i.penanda).join(', '))}</td>
      <td class="num" data-label="Nilai">${rupiah(d.totalNilai)}</td><td data-label="Dibuat"><span class="sub">${esc(d.dibuatOleh ?? '—')}</span></td></tr>`).join(''),
    'Belum ada dokumen.');
}

function htmlDokumen(d) {
  const judul = d.jenis === 'pemusnahan' ? 'Berita acara pemusnahan obat' : 'Dokumen retur ke pemasok';
  return `<div class="struk struk--lebar">
    <div class="struk__kepala"><span class="struk__nomor">${esc(judul)} · ${esc(d.nomor)}</span><span class="muted">${esc(formatTanggal(d.tanggal))}</span></div>
    <p style="margin: var(--space-md) 0">${d.pemasok ? `Pemasok: ${esc(d.pemasok)} · ` : ''}Alasan: ${esc(d.alasan)}${d.metode ? ` · Cara: ${esc(d.metode)}` : ''}</p>
    <table class="struk__baris"><thead><tr><th>Kotak</th><th>Produk</th><th>Lot · ED</th><th class="num">Jumlah</th><th class="num">Nilai</th></tr></thead>
      <tbody>${d.item.map((i) => `<tr><td>${esc(i.penanda)}</td><td>${esc(i.produk)}</td><td>${esc(i.lot)} · ${esc(formatTanggal(i.kedaluwarsa))}</td>
        <td class="num">${i.butir} ${esc(i.satuan)}</td><td class="num">${rupiah(i.nilai)}</td></tr>`).join('')}</tbody>
      <tfoot><tr class="struk__total"><td colspan="4">Total nilai</td><td class="num">${rupiah(d.totalNilai)}</td></tr></tfoot></table>
    ${d.saksi.length ? `<p style="margin-top: var(--space-md)">Saksi: ${d.saksi.map(esc).join(', ')} · Dibuat oleh ${esc(d.dibuatOleh ?? '—')}</p>` : ''}
  </div>`;
}

/* ======================= Tab & pasang ======================= */
function pilihTab(id) {
  const tampil = TAB.filter((t) => boleh(t.izin));
  const tab = tampil.find((t) => t.id === id) ?? tampil[0];
  if (!tab) { $('tab').classList.add('tersembunyi'); tampilPesan($('pesanStok'), 'info', 'Peran Anda tidak punya izin mengelola stok. Isi rak bisa dilihat di halaman Rak.'); return; }
  tandaiTab($('tab'), tab.id);
  TAB.forEach((t) => $(`panel-${t.id}`).classList.toggle('tersembunyi', t.id !== tab.id));
  if (!location.hash.startsWith(`#${tab.id}`)) history.replaceState(null, '', `#${tab.id}`);
  tampilPesan($('pesanStok'), 'galat', '');
  tab.muat().catch((e) => tampilPesan($('pesanStok'), 'galat', e.status ? e.message : 'Tidak bisa dimuat. Periksa apakah aplikasi masih berjalan, lalu buka lagi tab ini.'));
}

(async () => {
  pasangIkon();
  sesi = await pasangAppbar({ aktif: 'stok', saatBerubah: () => location.reload() });
  lokasi = await api('GET', '/api/lokasi');
  const opsi = lokasi.map((l) => `<option value="${esc(l.kode)}">${esc(l.kode)} · ${esc(l.nama)}</option>`).join('');
  $('o-lokasi').innerHTML = opsi;
  $('p-ke').innerHTML = opsi;
  $('p-asal').innerHTML = `<option value="">Semua lokasi</option>${opsi}`;
  $('tab').innerHTML = TAB.filter((t) => boleh(t.izin)).map((t) => `<button type="button" role="tab" data-tab="${t.id}" aria-controls="panel-${t.id}">${t.label}</button>`).join('');
  $('tab').addEventListener('click', (ev) => { const b = ev.target.closest('[data-tab]'); if (b) pilihTab(b.dataset.tab); });

  $('formMulai').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const o = await api('POST', '/api/opname', { lokasi: $('o-lokasi').value });
      tampilPesan($('pesanOpname'), 'ok', `${o.nomor} dimulai untuk ${o.baris.length} kotak di ${o.lokasi}.`);
      history.replaceState(null, '', `#opname-${o.id}`);
      await muatOpname();
    } catch (e) { tampilPesan($('pesanOpname'), 'galat', e.message); }
  });
  $('daftarOpname').addEventListener('click', (ev) => { const tr = ev.target.closest('[data-opname]'); if (tr) { ev.preventDefault(); tampilOpname(Number(tr.dataset.opname)).then(() => $('judulDetailOpname').focus()); } });

  $('p-asal').addEventListener('change', renderPindah);
  $('tabelPindah').addEventListener('change', () => hitungTerpilih('tabelPindah', 'terpilihPindah'));
  $('tabelKeluar').addEventListener('change', () => hitungTerpilih('tabelKeluar', 'terpilihKeluar'));
  $('formPindah').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const penanda = [...document.querySelectorAll('#tabelPindah input:checked')].map((i) => i.value);
    if (!penanda.length) { tampilPesan($('pesanPindah'), 'galat', 'Pilih minimal satu kotak.'); return; }
    try {
      const hasil = await api('POST', '/api/pindah', { penanda, ke: $('p-ke').value, alasan: $('p-alasan').value });
      tampilPesan($('pesanPindah'), 'ok', `Dipindahkan: ${hasil.map((h) => `${h.penanda} (${h.dari} → ${h.ke})`).join(', ')}.`);
      await muatPindah();
    } catch (e) { tampilPesan($('pesanPindah'), 'galat', e.message); }
  });

  document.querySelectorAll('input[name="jenis"]').forEach((r) => r.addEventListener('change', () => {
    const musnah = jenisKeluar() === 'pemusnahan';
    $('bidangPemasok').classList.toggle('tersembunyi', musnah);
    $('bidangPemusnahan').classList.toggle('tersembunyi', !musnah);
  }));
  $('formKeluar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const jenis = jenisKeluar();
    const penanda = [...document.querySelectorAll('#tabelKeluar input:checked')].map((i) => i.value);
    const data = { jenis, penanda, tanggal: $('k-tanggal').value, alasan: $('k-alasan').value };
    if (jenis === 'retur_pemasok') data.pemasokId = angka($('k-pemasok').value);
    else Object.assign(data, { saksi: ['k-saksi1', 'k-saksi2', 'k-saksi3'].map((id) => $(id).value), metode: $('k-metode').value });
    if (penanda.length && !await konfirmasi({ judul: `${jenis === 'pemusnahan' ? 'Musnahkan' : 'Retur'} seluruh isi ${penanda.length} kotak?`, isi: 'Stok berkurang dan tidak bisa dibatalkan.', aksi: jenis === 'pemusnahan' ? 'Musnahkan' : 'Retur ke pemasok' })) return;
    try {
      const d = await api('POST', '/api/dokumen-keluar', data);
      tandai($('formKeluar'), []);
      tampilPesan($('pesanKeluar'), 'ok', `${d.nomor} tersimpan.`);
      $('dokumenTerakhir').innerHTML = htmlDokumen(d);
      ['k-alasan', 'k-saksi1', 'k-saksi2', 'k-saksi3', 'k-metode'].forEach((id) => { $(id).value = ''; });
      await muatKeluar();
    } catch (e) {
      const lain = tandai($('formKeluar'), e.rincian);
      tampilPesan($('pesanKeluar'), 'galat', lain.length || !e.rincian.length ? e.message : 'Periksa isian yang ditandai.');
    }
  });

  pilihTab(location.hash.replace(/^#/, '').replace(/-\d+$/, ''));
})();
