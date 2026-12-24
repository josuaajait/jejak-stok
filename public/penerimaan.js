// Penerimaan per faktur: banyak baris barang, penanda kotak otomatis untuk ditulis di kotak fisik.
import { $, esc, ikon, ilustrasi, pasangIkon, api, tampilPesan, konfirmasi, pasangAppbar, formatWaktu, formatTanggal, rupiah, munculkan } from './umum.js';

let produk = [];
let lokasi = [];
let sesi = null;
let spAsal = null; // SP yang sedang dicatat penerimaannya
const baris = [];
const angka = (v) => (String(v).trim() === '' ? null : Number(v));
const barisKosong = () => ({ produkId: produk[0]?.id ?? null, jumlahKotak: 1, lot: '', kedaluwarsa: '', rak: lokasi[0]?.kode ?? '', hargaBeli: null });

function teksKemasan(b) {
  const p = produk.find((x) => x.id === b.produkId);
  if (!p) return '';
  return `${b.dipesan ? `<b>Dipesan ${b.dipesan} ${esc(p.satuan.kemasan)}. Hitung yang datang.</b> ` : ''}1 ${esc(p.satuan.kemasan)} = ${p.stripPerKotak} ${esc(p.satuan.strip)}${p.bisaEcer ? ` × ${p.butirPerStrip} ${esc(p.satuan.butir)}` : ''}${b.hargaBeli ? ` · subtotal <b class="data">${rupiah((b.jumlahKotak ?? 0) * b.hargaBeli)}</b>` : ''}`;
}

function renderBaris() {
  $('barisFaktur').innerHTML = baris.map((b, i) => {
    const p = produk.find((x) => x.id === b.produkId);
    return `<div class="rincian__baris baris-faktur" data-i="${i}">
      <div class="field"><label class="field__label" for="b${i}-produk">Produk</label>
        <select class="control" id="b${i}-produk" data-ubah="produkId" data-kolom="baris.${i}.produkId">${produk.map((x) => `<option value="${x.id}" ${x.id === b.produkId ? 'selected' : ''}>${esc(x.nama)}</option>`).join('')}</select><p class="field__msg" data-msg="baris.${i}.produkId"></p></div>
      <div class="field"><label class="field__label" for="b${i}-jumlah">Jumlah ${esc(p?.satuan.kemasan ?? 'kemasan')}</label>
        <input class="control data" id="b${i}-jumlah" data-ubah="jumlahKotak" data-kolom="baris.${i}.jumlahKotak" type="number" min="1" step="1" inputmode="numeric" value="${b.jumlahKotak ?? ''}"><p class="field__msg" data-msg="baris.${i}.jumlahKotak"></p></div>
      <div class="field"><label class="field__label" for="b${i}-lot">Lot / batch</label>
        <input class="control data" id="b${i}-lot" data-ubah="lot" data-kolom="baris.${i}.lot" value="${esc(b.lot)}" autocomplete="off"><p class="field__msg" data-msg="baris.${i}.lot"></p></div>
      <div class="field"><label class="field__label" for="b${i}-ed">Kedaluwarsa</label>
        <input class="control data" type="date" id="b${i}-ed" data-ubah="kedaluwarsa" data-kolom="baris.${i}.kedaluwarsa" value="${esc(b.kedaluwarsa)}"><p class="field__msg" data-msg="baris.${i}.kedaluwarsa"></p></div>
      <div class="field"><label class="field__label" for="b${i}-rak">Lokasi</label>
        <select class="control data" id="b${i}-rak" data-ubah="rak" data-kolom="baris.${i}.rak">${lokasi.map((l) => `<option value="${esc(l.kode)}" ${l.kode === b.rak ? 'selected' : ''}>${esc(l.kode)} · ${esc(l.nama)}</option>`).join('')}</select><p class="field__msg" data-msg="baris.${i}.rak"></p></div>
      <div class="field"><label class="field__label" for="b${i}-harga">Harga beli / ${esc(p?.satuan.kemasan ?? 'kemasan')}</label>
        <input class="control data" id="b${i}-harga" data-ubah="hargaBeli" data-kolom="baris.${i}.hargaBeli" type="number" min="0" step="100" inputmode="numeric" value="${b.hargaBeli ?? ''}"><p class="field__msg" data-msg="baris.${i}.hargaBeli"></p></div>
      <button type="button" class="btn btn--ikon" data-hapus="${i}" aria-label="Hapus baris ${i + 1}" ${baris.length === 1 ? 'disabled' : ''}>${ikon('trash')}</button>
      <div class="rincian__usulan"><span>${teksKemasan(b)}</span></div>
    </div>`;
  }).join('');
  perbaruiTotal();
}

function perbaruiTotal() {
  const total = baris.reduce((n, b) => n + (b.jumlahKotak ?? 0) * (b.hargaBeli ?? 0), 0);
  const kemasan = baris.reduce((n, b) => n + (b.jumlahKotak ?? 0), 0);
  $('totalFaktur').className = 'total';
  $('totalFaktur').innerHTML = `<span><b>${kemasan}</b> kemasan · ${baris.length} baris</span><span>Total faktur <b>${rupiah(total)}</b></span>`;
}

const FAKTUR = { form: 'formFaktur', pesan: 'galatFaktur', judul: 'Faktur belum lengkap' };
const KOREKSI = { form: 'formKoreksi', pesan: 'galatKoreksi', judul: 'Koreksi belum bisa diajukan' };
function tandai(galat, tujuan = FAKTUR) {
  const form = $(tujuan.form);
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('[data-msg]').forEach((el) => { el.replaceChildren(); });
  let pertama = null;
  for (const g of galat) {
    const el = form.querySelector(`[data-kolom="${g.kolom}"]`);
    const msg = form.querySelector(`[data-msg="${g.kolom}"]`);
    if (el) { el.setAttribute('aria-invalid', 'true'); pertama ??= el; }
    if (msg) msg.innerHTML = `${ikon('x')}<span>${esc(g.pesan.replace(/^Baris \d+: (.)/, (_, h) => h.toUpperCase()))}</span>`; // sudah di bawah barisnya
  }
  const lain = galat.filter((g) => !form.querySelector(`[data-msg="${g.kolom}"]`));
  if (lain.length) {
    $(tujuan.pesan).className = 'alert alert--galat';
    $(tujuan.pesan).innerHTML = `${ikon('x')}<div><b>${tujuan.judul}</b><ul>${lain.map((g) => `<li>${esc(g.pesan)}</li>`).join('')}</ul></div>`;
  } else tampilPesan($(tujuan.pesan), 'ok', '');
  pertama?.focus();
}

async function muatPemasok(pilih) {
  const pemasok = await api('GET', '/api/pemasok');
  $('sp-pemasok').innerHTML = pemasok.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
  if (!$('f-pemasok')) return;
  $('f-pemasok').innerHTML = pemasok.length
    ? pemasok.map((p) => `<option value="${p.id}" ${p.id === pilih ? 'selected' : ''}>${esc(p.nama)}</option>`).join('')
    : '<option value="">Belum ada pemasok</option>';
  if (!pemasok.length) $('detailPemasok').open = true;
}

/* ---------- Surat pesanan ---------- */
const STATUS_SP = { draf: ['Draf', 'badge--disisihkan'], dikirim: ['Dikirim', 'badge--prioritas'], diterima: ['Diterima', 'badge--ok'], batal: ['Batal', ''] };
const AKSI_SP = { draf: [['dikirim', 'Tandai dikirim'], ['batal', 'Batalkan']], dikirim: [['diterima', 'Tandai selesai'], ['batal', 'Batalkan']], diterima: [], batal: [] };

async function muatSp() {
  const daftar = await api('GET', '/api/sp');
  $('daftarSp').innerHTML = `<thead><tr><th scope="col">Nomor</th><th scope="col">Jenis</th><th scope="col">Pemasok</th><th scope="col">Isi</th><th scope="col">Status</th><th scope="col"></th></tr></thead>
    <tbody>${daftar.length ? daftar.map((s) => `<tr>
      <td data-label="Nomor"><b class="data">${esc(s.nomor)}</b><span class="sub">${esc(formatTanggal(s.tanggal))}</span></td>
      <td data-label="Jenis">${esc(s.jenisLabel)}</td><td data-label="Pemasok">${esc(s.pemasok.nama)}</td>
      <td data-label="Isi">${esc(s.baris.map((b) => `${b.nama} ${b.jumlah} ${b.kemasan}${b.diterima ? ` (datang ${b.diterima})` : ''}`).join(', '))}</td>
      <td data-label="Status"><span class="badge ${STATUS_SP[s.status][1]}">${STATUS_SP[s.status][0]}</span>${s.diubahOleh ? `<span class="sub">${esc(s.diubahOleh)}</span>` : ''}</td>
      <td data-label=""><div class="aksi">
        <button type="button" class="btn btn--outline btn--kecil" data-cetak-sp="${s.id}">Cetak</button>
        ${s.status === 'dikirim' ? `<button type="button" class="btn btn--primary btn--kecil" data-terima-sp="${s.id}">Catat faktur</button>` : ''}
        ${AKSI_SP[s.status].map(([st, l]) => `<button type="button" class="btn btn--outline btn--kecil${st === 'batal' ? ' btn--bahaya' : ''}" data-sp="${s.id}" data-status="${st}">${l}</button>`).join('')}
      </div></td></tr>`).join('') : '<tr><td colspan="6" class="empty">Belum ada surat pesanan. Pilih pemasok, lalu buat dari daftar obat yang perlu dipesan.</td></tr>'}</tbody>`;
}

/* Isi faktur dari SP. Jumlah sengaja kosong supaya barang yang datang benar-benar dihitung. */
function lepasSp() {
  spAsal = null;
  baris.forEach((b) => { b.dipesan = null; });
  $('dariSp').classList.add('tersembunyi');
}

async function isiDariSp(id) {
  const terisi = $('f-nomor').value.trim() || baris.some((b) => b.lot || b.hargaBeli !== null);
  if (terisi && !await konfirmasi({ judul: 'Ganti isi faktur yang belum disimpan?', isi: 'Isian faktur saat ini diganti barang dari surat pesanan.', aksi: 'Ganti isian' })) return;
  const sp = await api('GET', `/api/sp/${id}`);
  spAsal = sp.id;
  $('f-pemasok').value = sp.pemasok.id;
  $('f-nomor').value = '';
  const sisa = sp.baris.filter((b) => b.jumlah > b.diterima);
  baris.splice(0, baris.length, ...sisa.map((b) => ({ ...barisKosong(), produkId: b.produkId, jumlahKotak: null, dipesan: b.jumlah - b.diterima })));
  if (!baris.length) baris.push(barisKosong());
  tandai([]);
  renderBaris();
  $('dariSp').innerHTML = `${ikon('info')}<div><b>Penerimaan untuk ${esc(sp.nomor)}</b><p>Hitung barang yang datang, lalu isi jumlahnya. Hapus baris yang tidak dikirim.</p>
    <button type="button" class="btn btn--tipis" id="lepasSp">Bukan untuk SP ini</button></div>`;
  munculkan($('dariSp'));
  $('lepasSp').onclick = () => { lepasSp(); renderBaris(); $('f-pemasok').focus(); };
  $('f-nomor').focus();
}

/* ---------- Koreksi faktur ---------- */
let koreksiAktif = null; // { id, barang: [{ produk, lot, kedaluwarsa, hargaBeli, penanda: [] }] }

async function bukaKoreksi(id) {
  const f = await api('GET', `/api/faktur/${id}`);
  const barang = new Map();
  for (const k of f.kotak) {
    const kunci = JSON.stringify([k.produk, k.lot, k.kedaluwarsa, k.hargaBeli]);
    if (!barang.has(kunci)) barang.set(kunci, { ...k, penanda: [] });
    barang.get(kunci).penanda.push(k.penanda);
  }
  koreksiAktif = { id, barang: [...barang.values()] };
  $('judulKoreksi').textContent = `Koreksi faktur ${f.nomor}`;
  $('k-barang').innerHTML = koreksiAktif.barang.map((b, i) => `<option value="${i}">${esc(`${b.produk} · lot ${b.lot} · exp ${formatTanggal(b.kedaluwarsa)}`)}</option>`).join('');
  $('k-alasan').value = '';
  isiKoreksi();
  munculkan($('kartuKoreksi'));
  $('judulKoreksi').focus();
}

function isiKoreksi() {
  const b = koreksiAktif.barang[Number($('k-barang').value)];
  $('k-penanda').textContent = `Berlaku untuk ${b.penanda.length} kemasan: ${b.penanda.join(', ')}`;
  $('k-lot').value = b.lot;
  $('k-ed').value = b.kedaluwarsa;
  $('k-harga').value = b.hargaBeli;
  tandai([], KOREKSI);
}

const STATUS_KOREKSI = { menunggu: ['Menunggu', 'badge--disisihkan'], disetujui: ['Disetujui', 'badge--ok'], ditolak: ['Ditolak', ''] };
async function muatKoreksi() {
  const daftar = await api('GET', '/api/koreksi');
  $('kartuDaftarKoreksi').classList.toggle('tersembunyi', !daftar.length);
  const beda = (c, kolom, nama, tulis) => (c.sebelum[kolom] === c.sesudah[kolom] ? '' : `<li>${nama}: ${esc(tulis(c.sebelum[kolom]))} → <b>${esc(tulis(c.sesudah[kolom]))}</b></li>`);
  $('daftarKoreksi').innerHTML = daftar.map((c) => {
    const menunggu = c.status === 'menunggu';
    const sendiri = c.diajukanId === sesi.pengguna.id;
    return `<tr>
      <td data-label="Barang"><b>${esc(c.produk)}</b><span class="sub">Faktur ${esc(c.faktur)} · ${esc(c.penanda.join(', '))}</span></td>
      <td data-label="Perubahan"><ul class="daftar-kecil">${beda(c, 'lot', 'Lot', String)}${beda(c, 'kedaluwarsa', 'Kedaluwarsa', formatTanggal)}${beda(c, 'hargaBeli', 'Harga beli', rupiah)}</ul>
        ${menunggu && c.sesudah.kedaluwarsa > c.sebelum.kedaluwarsa ? '<span class="badge badge--tidak-layak">Kedaluwarsa jadi lebih lama: periksa kotaknya</span>' : ''}</td>
      <td data-label="Alasan">${esc(c.alasan)}<span class="sub">${esc(c.diajukanOleh)} · ${esc(formatWaktu(c.diajukanPada))}</span></td>
      <td data-label="Status"><span class="badge ${STATUS_KOREKSI[c.status][1]}">${STATUS_KOREKSI[c.status][0]}</span>${c.diputusOleh ? `<span class="sub">${esc(c.diputusOleh)}</span>` : ''}</td>
      <td data-label="">${menunggu && sesi.izin.includes('setujui') ? `<div class="aksi">
        ${sendiri ? '<span class="sub">Harus disetujui orang lain</span>' : `<button type="button" class="btn btn--primary btn--kecil" data-putuskan="${c.id}" data-aksi="setujui">Setujui</button>`}
        <button type="button" class="btn btn--outline btn--kecil btn--bahaya" data-putuskan="${c.id}" data-aksi="tolak">Tolak</button></div>` : ''}</td></tr>`;
  }).join('');
}

async function muatDaftar() {
  const daftar = await api('GET', '/api/faktur');
  $('daftarFaktur').innerHTML = daftar.length ? daftar.map((f) => `<tr>
    <td data-label="Faktur"><b class="data">${esc(f.nomor)}</b><span class="sub">${esc(formatTanggal(f.tanggal))}</span></td>
    <td data-label="Pemasok">${esc(f.pemasok)}</td>
    <td class="num" data-label="Kemasan">${f.jumlahKotak}</td>
    <td class="num" data-label="Total">${rupiah(f.total)}</td>
    <td data-label="Dicatat"><span class="sub">${esc(f.dicatatOleh ?? '—')} · ${esc(formatWaktu(f.dicatatPada))}</span></td>
    <td data-label=""><button type="button" class="btn btn--outline btn--kecil" data-koreksi="${f.id}" aria-label="Koreksi faktur ${esc(f.nomor)}">Koreksi</button></td></tr>`).join('')
    : `<tr><td colspan="6" class="empty"><div class="kosong-besar">${ilustrasi('rak')}<b>Belum ada faktur</b><p>Faktur yang disimpan di atas tercatat di sini.</p></div></td></tr>`;
}

function tampilHasil(f) {
  $('suksesFaktur').innerHTML = `${ilustrasi('sukses')}<div><b>Faktur ${esc(f.nomor)} tersimpan</b><p class="muted">Stok sudah bertambah. Tinggal menandai kotaknya.${f.sp ? ` ${esc(f.sp.nomor)} ${f.sp.status === 'diterima' ? 'sudah lengkap.' : 'masih terbuka karena belum semua barang datang.'}` : ''}</p></div>`;
  $('descHasil').textContent = `Faktur ${f.nomor} · ${f.baris.reduce((n, b) => n + b.penanda.length, 0)} kemasan · total ${rupiah(f.total)}`;
  $('labelKotak').innerHTML = f.baris.flatMap((b) => b.penanda.map((p) => `
    <div class="label-kotak"><span class="label-kotak__id">${esc(p)}</span>
      <span>${esc(b.produk)}</span><span class="data">Lot ${esc(b.lot)} · ED ${esc(formatTanggal(b.kedaluwarsa))} · ${esc(b.rak)}</span></div>`)).join('');
  munculkan($('kartuHasil'));
  $('judulHasil').focus();
}

$('barisFaktur').addEventListener('input', (ev) => {
  const el = ev.target;
  const i = Number(el.closest('[data-i]')?.dataset.i);
  if (!el.dataset.ubah || Number.isNaN(i)) return;
  const k = el.dataset.ubah;
  baris[i][k] = ['produkId', 'jumlahKotak', 'hargaBeli'].includes(k) ? angka(el.value) : el.value;
  el.removeAttribute('aria-invalid');
  el.parentElement.querySelector('[data-msg]').replaceChildren();
  if (k === 'produkId') { baris[i].dipesan = null; renderBaris(); } else {
    el.closest('[data-i]').querySelector('.rincian__usulan').innerHTML = `<span>${teksKemasan(baris[i])}</span>`;
    perbaruiTotal();
  }
});
$('barisFaktur').addEventListener('click', (ev) => {
  const h = ev.target.closest('[data-hapus]');
  if (!h) return;
  baris.splice(Number(h.dataset.hapus), 1);
  renderBaris();
});
$('cetakLabel').onclick = () => window.print();
$('tambahBaris').onclick = () => {
  baris.push(barisKosong());
  renderBaris();
  $(`b${baris.length - 1}-produk`).focus();
};
$('tambahPemasok').onclick = async () => {
  try {
    const p = await api('POST', '/api/pemasok', { nama: $('p-nama').value, alamat: $('p-alamat').value, telepon: $('p-telepon').value });
    await muatPemasok(p.id);
    ['p-nama', 'p-alamat', 'p-telepon'].forEach((id) => { $(id).value = ''; });
    tampilPesan($('pesanPemasok'), 'ok', `${p.nama} ditambahkan dan dipilih.`);
  } catch (e) { tampilPesan($('pesanPemasok'), 'galat', e.message); }
};
$('formSpDefekta').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  try {
    const daftar = await api('POST', '/api/sp/dari-defekta', { pemasokId: angka($('sp-pemasok').value), tanggal: $('sp-tanggal').value });
    tampilPesan($('pesanSp'), 'ok', `Draf dibuat: ${daftar.map((s) => `${s.nomor} (${s.jenisLabel})`).join(', ')}. Periksa lalu cetak untuk ditandatangani.`);
    await muatSp();
  } catch (e) { tampilPesan($('pesanSp'), 'galat', e.message); }
});
$('daftarSp').addEventListener('click', async (ev) => {
  const cetak = ev.target.closest('[data-cetak-sp]');
  if (cetak) { window.open(`/sp-cetak.html?id=${cetak.dataset.cetakSp}`, 'cetak-sp', 'width=900,height=900'); return; }
  const terima = ev.target.closest('[data-terima-sp]');
  if (terima) { isiDariSp(Number(terima.dataset.terimaSp)).catch((e) => tampilPesan($('pesanSp'), 'galat', e.message)); return; }
  const b = ev.target.closest('[data-status]');
  if (!b) return;
  if (b.dataset.status === 'diterima' && !await konfirmasi({ judul: 'Tandai SP ini selesai?', isi: 'Stok tidak bertambah dari sini. Pakai Catat faktur bila ada barang yang datang.', aksi: 'Tandai selesai' })) return;
  if (b.dataset.status === 'batal' && !await konfirmasi({ judul: 'Batalkan surat pesanan ini?', isi: 'Statusnya menjadi Batal.', aksi: 'Batalkan SP' })) return;
  try {
    await api('PUT', `/api/sp/${b.dataset.sp}/status`, { status: b.dataset.status });
    tampilPesan($('pesanSp'), 'ok', '');
  } catch (e) { tampilPesan($('pesanSp'), 'galat', e.message); }
  await muatSp();
});

$('formFaktur').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('tombolSimpan').disabled = true;
  try {
    const f = await api('POST', '/api/faktur', {
      pemasokId: angka($('f-pemasok').value), nomor: $('f-nomor').value, tanggal: $('f-tanggal').value, baris, spId: spAsal ?? undefined,
    });
    tandai([]);
    tampilHasil(f);
    $('f-nomor').value = '';
    if (spAsal) { lepasSp(); muatSp(); }
    baris.splice(0, baris.length, barisKosong());
    renderBaris();
    muatDaftar();
  } catch (e) {
    tandai(e.rincian.length ? e.rincian : [{ pesan: e.message }]);
  } finally {
    $('tombolSimpan').disabled = false;
  }
});

$('daftarFaktur').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-koreksi]');
  if (b) bukaKoreksi(Number(b.dataset.koreksi)).catch((e) => tampilPesan($('pesanGlobal'), 'galat', e.message));
});
$('k-barang').addEventListener('change', isiKoreksi);
$('tutupKoreksi').onclick = () => $('kartuKoreksi').classList.add('tersembunyi');
$('formKoreksi').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  try {
    await api('POST', `/api/faktur/${koreksiAktif.id}/koreksi`, {
      penanda: koreksiAktif.barang[Number($('k-barang').value)].penanda,
      lot: $('k-lot').value, kedaluwarsa: $('k-ed').value, hargaBeli: angka($('k-harga').value), alasan: $('k-alasan').value,
    });
    $('kartuKoreksi').classList.add('tersembunyi');
    await muatKoreksi();
    tampilPesan($('pesanKoreksi'), 'ok', 'Koreksi diajukan. Data kotak berubah setelah disetujui.');
    $('judulDaftarKoreksi').focus();
  } catch (e) { tandai(e.rincian.length ? e.rincian : [{ pesan: e.message }], KOREKSI); }
});
$('daftarKoreksi').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-putuskan]');
  if (!b) return;
  const setuju = b.dataset.aksi === 'setujui';
  if (!await konfirmasi(setuju
    ? { judul: 'Setujui koreksi ini?', isi: 'Pastikan sudah dicocokkan dengan tulisan di kotak fisik. Urutan pengambilan ikut berubah.', aksi: 'Setujui koreksi' }
    : { judul: 'Tolak koreksi ini?', isi: 'Data kotak tidak berubah.', aksi: 'Tolak koreksi' })) return;
  try {
    await api('POST', `/api/koreksi/${b.dataset.putuskan}/${b.dataset.aksi}`, {});
    tampilPesan($('pesanKoreksi'), 'ok', setuju ? 'Koreksi berlaku. Label di kotak fisik mungkin perlu ditulis ulang.' : 'Koreksi ditolak. Data kotak tidak berubah.');
  } catch (e) { tampilPesan($('pesanKoreksi'), 'galat', e.message); }
  await Promise.all([muatKoreksi(), muatDaftar()]);
  $('judulDaftarKoreksi').focus();
});

(async () => {
  pasangIkon();
  sesi = await pasangAppbar({ aktif: 'penerimaan', saatBerubah: () => location.reload() });
  try {
    [produk, lokasi] = await Promise.all([api('GET', '/api/produk'), api('GET', '/api/lokasi')]);
    $('f-tanggal').value = new Date().toLocaleDateString('sv-SE');
    $('sp-tanggal').value = $('f-tanggal').value;
    if (!produk.length || !lokasi.length) {
      $('formFaktur').innerHTML = `<div class="alert alert--info">${ikon('info')}<span>Tambahkan produk dan lokasi di Master data sebelum menerima barang.</span></div>`;
    } else {
      baris.push(barisKosong());
      renderBaris();
    }
    await muatPemasok();
    await muatSp();
    await muatDaftar();
    await muatKoreksi();
  } catch (e) { tampilPesan($('pesanGlobal'), 'galat', e.message); }
  if (location.hash === '#sp') $('sp').scrollIntoView();
})();
