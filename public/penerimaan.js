// Penerimaan per faktur: banyak baris barang, penanda kotak otomatis untuk ditulis di kotak fisik.
import { $, esc, ikon, ilustrasi, pasangIkon, api, tampilPesan, konfirmasi, pasangAppbar, formatWaktu, formatTanggal, rupiah, munculkan } from './umum.js';

let produk = [];
let lokasi = [];
const baris = [];
const angka = (v) => (String(v).trim() === '' ? null : Number(v));
const barisKosong = () => ({ produkId: produk[0]?.id ?? null, jumlahKotak: 1, lot: '', kedaluwarsa: '', rak: lokasi[0]?.kode ?? '', hargaBeli: null });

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
      <div class="rincian__usulan">${p ? `1 ${esc(p.satuan.kemasan)} = ${p.stripPerKotak} ${esc(p.satuan.strip)}${p.bisaEcer ? ` × ${p.butirPerStrip} ${esc(p.satuan.butir)}` : ''}${b.hargaBeli ? ` · subtotal <b class="data">${rupiah((b.jumlahKotak ?? 0) * b.hargaBeli)}</b>` : ''}` : ''}</div>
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

function tandai(galat) {
  const form = $('formFaktur');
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
    $('galatFaktur').className = 'alert alert--galat';
    $('galatFaktur').innerHTML = `${ikon('x')}<div><b>Faktur belum lengkap</b><ul>${lain.map((g) => `<li>${esc(g.pesan)}</li>`).join('')}</ul></div>`;
  } else tampilPesan($('galatFaktur'), 'ok', '');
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
const AKSI_SP = { draf: [['dikirim', 'Tandai dikirim'], ['batal', 'Batalkan']], dikirim: [['diterima', 'Barang diterima'], ['batal', 'Batalkan']], diterima: [], batal: [] };

async function muatSp() {
  const daftar = await api('GET', '/api/sp');
  $('daftarSp').innerHTML = `<thead><tr><th scope="col">Nomor</th><th scope="col">Jenis</th><th scope="col">Pemasok</th><th scope="col">Isi</th><th scope="col">Status</th><th scope="col"></th></tr></thead>
    <tbody>${daftar.length ? daftar.map((s) => `<tr>
      <td data-label="Nomor"><b class="data">${esc(s.nomor)}</b><span class="sub">${esc(formatTanggal(s.tanggal))}</span></td>
      <td data-label="Jenis">${esc(s.jenisLabel)}</td><td data-label="Pemasok">${esc(s.pemasok.nama)}</td>
      <td data-label="Isi">${esc(s.baris.map((b) => `${b.nama} ${b.jumlah} ${b.kemasan}`).join(', '))}</td>
      <td data-label="Status"><span class="badge ${STATUS_SP[s.status][1]}">${STATUS_SP[s.status][0]}</span>${s.diubahOleh ? `<span class="sub">${esc(s.diubahOleh)}</span>` : ''}</td>
      <td data-label=""><div class="aksi">
        <button type="button" class="btn btn--outline btn--kecil" data-cetak-sp="${s.id}">Cetak</button>
        ${AKSI_SP[s.status].map(([st, l]) => `<button type="button" class="btn btn--outline btn--kecil${st === 'batal' ? ' btn--bahaya' : ''}" data-sp="${s.id}" data-status="${st}">${l}</button>`).join('')}
      </div></td></tr>`).join('') : '<tr><td colspan="6" class="empty">Belum ada surat pesanan. Pilih pemasok, lalu buat dari daftar obat yang perlu dipesan.</td></tr>'}</tbody>`;
}

async function muatDaftar() {
  const daftar = await api('GET', '/api/faktur');
  $('daftarFaktur').innerHTML = daftar.length ? daftar.map((f) => `<tr>
    <td data-label="Faktur"><b class="data">${esc(f.nomor)}</b><span class="sub">${esc(formatTanggal(f.tanggal))}</span></td>
    <td data-label="Pemasok">${esc(f.pemasok)}</td>
    <td class="num" data-label="Kemasan">${f.jumlahKotak}</td>
    <td class="num" data-label="Total">${rupiah(f.total)}</td>
    <td data-label="Dicatat"><span class="sub">${esc(f.dicatatOleh ?? '—')} · ${esc(formatWaktu(f.dicatatPada))}</span></td></tr>`).join('')
    : `<tr><td colspan="5" class="empty"><div class="kosong-besar">${ilustrasi('rak')}<b>Belum ada faktur</b><p>Faktur yang disimpan di atas tercatat di sini.</p></div></td></tr>`;
}

function tampilHasil(f) {
  $('suksesFaktur').innerHTML = `${ilustrasi('sukses')}<div><b>Faktur ${esc(f.nomor)} tersimpan</b><p class="muted">Stok sudah bertambah. Tinggal menandai kotaknya.</p></div>`;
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
  if (k === 'produkId') renderBaris(); else {
    el.closest('[data-i]').querySelector('.rincian__usulan').innerHTML = (() => {
      const p = produk.find((x) => x.id === baris[i].produkId);
      return p ? `1 ${esc(p.satuan.kemasan)} = ${p.stripPerKotak} ${esc(p.satuan.strip)}${p.bisaEcer ? ` × ${p.butirPerStrip} ${esc(p.satuan.butir)}` : ''}${baris[i].hargaBeli ? ` · subtotal <b class="data">${rupiah((baris[i].jumlahKotak ?? 0) * baris[i].hargaBeli)}</b>` : ''}` : '';
    })();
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
  const b = ev.target.closest('[data-status]');
  if (!b) return;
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
      pemasokId: angka($('f-pemasok').value), nomor: $('f-nomor').value, tanggal: $('f-tanggal').value, baris,
    });
    tandai([]);
    tampilHasil(f);
    $('f-nomor').value = '';
    baris.splice(0, baris.length, barisKosong());
    renderBaris();
    muatDaftar();
  } catch (e) {
    tandai(e.rincian.length ? e.rincian : [{ pesan: e.message }]);
  } finally {
    $('tombolSimpan').disabled = false;
  }
});

(async () => {
  pasangIkon();
  await pasangAppbar({ aktif: 'penerimaan', saatBerubah: () => location.reload() });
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
  } catch (e) { tampilPesan($('pesanGlobal'), 'galat', e.message); }
  if (location.hash === '#sp') $('sp').scrollIntoView();
})();
