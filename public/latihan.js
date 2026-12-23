// Layar Latihan (P7). Server menghitung kunci jawaban dengan mesin alokasi yang sama dengan kasir.
import { $, esc, ikon, ilustrasi, pasangIkon, api, tampilPesan, pasangAppbar, htmlKotak, munculkan, formatTanggal } from './umum.js';

const st = { latihan: null, rincian: [] };
const label = (satuan) => (satuan === 'strip' ? 'strip' : 'butir');
const teksRincian = (rs) => rs.map((r) => `${r.penanda} ${r.jumlah}`).join(' + ') || 'tidak ada';
const angka = (v) => (v.trim() === '' ? null : Number(v));

// Fokus saja hanya menggulir seperlunya; di ponsel isinya jadi mengintip di tepi bawah.
function tuju(id) {
  $(id).focus({ preventScroll: true });
  $(id).closest('section').scrollIntoView({ block: 'start' });
}

/* ---------- Pilih soal ---------- */
async function muatBank() {
  const soal = await api('GET', '/api/latihan/soal');
  $('daftarSoal').innerHTML = soal.map((s) => `<li>
    <button type="button" class="soal-item" data-soal="${esc(s.id)}">
      <span class="soal-item__judul"><span class="soal-item__id">${esc(s.id)}</span>${esc(s.judul)}</span>
      <span class="soal-item__meta">Pesanan ${s.pesanan.jumlah} ${esc(s.pesanan.satuan)}${s.adaAktual ? ' · ada pengambilan aktual' : ''}</span>
    </button></li>`).join('');
}

async function muatProduk() {
  const produk = await api('GET', '/api/produk');
  $('k-produkId').innerHTML = produk.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
}

async function mulai(masukan) {
  const l = await api('POST', '/api/latihan', masukan);
  history.replaceState(null, '', `?id=${l.id}`);
  tampilLatihan(l);
}

/* ---------- Soal ---------- */
function tampilLatihan(l) {
  st.latihan = l;
  st.rincian = [{ penanda: '', jumlah: null }];
  document.querySelectorAll('.soal-item').forEach((b) => b.setAttribute('aria-current', String(l.sumber === `bank:${b.dataset.soal}`)));

  $('judulSoal').textContent = l.judul;
  $('ceritaSoal').textContent = l.cerita;
  const s = label(l.pesanan.satuan);
  $('metaSoal').innerHTML = `
    <span class="badge badge--prioritas">Pesanan ${l.pesanan.jumlah} ${s}</span>
    <span class="badge">Tanggal simulasi ${esc(formatTanggal(l.tanggalSimulasi))}</span>
    <span class="badge">${esc(l.produk.nama)} · ${l.produk.stripPerKotak}×${l.produk.butirPerStrip}</span>
    <span class="badge">Percobaan ke-${l.percobaan.length + 1}</span>`;

  // Tanpa status/prioritas: peserta yang menentukan urutan FEFO.
  $('kondisiVisual').innerHTML = l.kondisiAwal.map((k) => htmlKotak(k, l.produk)).join('');
  $('kondisiAwal').innerHTML = l.kondisiAwal.map((k) => `<tr>
    <td data-label="Kotak"><span class="kotak-id">${esc(k.penanda)}</span>${k.terbuka ? ' <span class="muted">(terbuka)</span>' : ''}<span class="sub data nowrap">${esc(k.lot)} · ${esc(k.rak)}</span></td>
    <td class="data nowrap" data-label="Kedaluwarsa">${esc(formatTanggal(k.kedaluwarsa))}</td>
    <td class="num" data-label="Strip utuh">${k.stripUtuh}</td>
    <td data-label="Strip terbuka">${k.stripTerbuka.map((x) => `<span class="nowrap"><span class="data">${esc(x.penanda)}</span> <span class="muted">· ${x.sisaButir} butir</span></span>`).join('<br>') || '<span class="muted">—</span>'}</td>
    <td class="num" data-label="Total butir">${k.totalButir}</td></tr>`).join('');

  if (l.aktual) {
    tampilPesan($('infoAktual'), 'peringatan', `Pengambilan aktual petugas: ${teksRincian(l.aktual)}. Ini berbeda dari pertanyaan usulan FEFO.`);
  } else {
    tampilPesan($('infoAktual'), 'ok', '');
  }
  $('pertanyaan').textContent = l.pertanyaan;
  $('dasarSisa').textContent = l.aktual
    ? 'Hitung berdasarkan pengambilan aktual, bukan usulan FEFO.'
    : 'Jika pesanan tidak bisa dipenuhi, tidak ada yang disimpan: tulis saldo awal.';

  $('tidakBisa').checked = false;
  renderRincian();
  $('prediksiSisa').innerHTML = l.kondisiAwal.map((k) => `
    <div class="sisa-baris">
      <span class="kotak-id">${esc(k.penanda)}</span>
      <div class="field">
        <label class="field__label" for="s-${esc(k.penanda)}-u">Strip utuh</label>
        <input class="control data" id="s-${esc(k.penanda)}-u" data-kolom="sisa.${esc(k.penanda)}.stripUtuh" type="number" min="0" step="1" inputmode="numeric">
      </div>
      <div class="field">
        <label class="field__label" for="s-${esc(k.penanda)}-b">Total butir</label>
        <input class="control data" id="s-${esc(k.penanda)}-b" data-kolom="sisa.${esc(k.penanda)}.butir" type="number" min="0" step="1" inputmode="numeric">
      </div>
    </div>`).join('');

  tampilPesan($('galatPrediksi'), 'ok', '');
  $('kartuKosong').classList.add('tersembunyi');
  munculkan($('kartuSoal'));
  $('kartuHasil').classList.add('tersembunyi');
  tuju('judulSoal');
}

function renderRincian() {
  const s = label(st.latihan.pesanan.satuan);
  const nonaktif = $('tidakBisa').checked;
  $('prediksiRincian').innerHTML = st.rincian.map((r, i) => `
    <div class="rincian__baris rincian__baris--latihan" data-i="${i}">
      <div class="field">
        <label class="field__label" for="p-kotak-${i}">Kotak ${i + 1}</label>
        <select class="control data" id="p-kotak-${i}" data-kolom="rincian.${i}.penanda" data-ubah="penanda" ${nonaktif ? 'disabled' : ''}>
          <option value="">Pilih…</option>
          ${st.latihan.kondisiAwal.map((k) => `<option value="${esc(k.penanda)}" ${k.penanda === r.penanda ? 'selected' : ''}>${esc(k.penanda)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="p-jumlah-${i}">Jumlah (${s})</label>
        <input class="control data" id="p-jumlah-${i}" data-kolom="rincian.${i}.jumlah" data-ubah="jumlah" type="number" min="1" step="1" inputmode="numeric" value="${r.jumlah ?? ''}" ${nonaktif ? 'disabled' : ''}>
      </div>
      <button type="button" class="btn btn--ikon" data-hapus="${i}" aria-label="Hapus kotak ${i + 1}" ${st.rincian.length === 1 || nonaktif ? 'disabled' : ''}>${ikon('trash')}</button>
    </div>`).join('');
  $('tambahPrediksi').disabled = nonaktif;
}

function bacaPrediksi() {
  const sisa = {};
  for (const k of st.latihan.kondisiAwal) {
    sisa[k.penanda] = {
      stripUtuh: angka(document.querySelector(`[data-kolom="sisa.${CSS.escape(k.penanda)}.stripUtuh"]`).value),
      butir: angka(document.querySelector(`[data-kolom="sisa.${CSS.escape(k.penanda)}.butir"]`).value),
    };
  }
  return { tidakBisa: $('tidakBisa').checked, rincian: st.rincian, sisa };
}

function tandaiGalat(galat) {
  document.querySelectorAll('#formPrediksi [aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  let pertama = null;
  for (const g of galat) {
    const el = document.querySelector(`#formPrediksi [data-kolom="${CSS.escape(g.kolom ?? '')}"]`);
    if (el) {
      el.setAttribute('aria-invalid', 'true');
      pertama ??= el;
    }
  }
  if (galat.length) {
    const box = $('galatPrediksi');
    box.className = 'alert alert--galat';
    box.innerHTML = `${ikon('x')}<div><b>Prediksi belum lengkap</b><ul>${galat.map((g) => `<li>${esc(g.pesan)}</li>`).join('')}</ul></div>`;
  } else {
    tampilPesan($('galatPrediksi'), 'ok', '');
  }
  pertama?.focus();
}

async function periksa(ev) {
  ev.preventDefault();
  $('tombolPeriksa').disabled = true;
  try {
    const hasil = await api('POST', `/api/latihan/${st.latihan.id}/jawab`, { prediksi: bacaPrediksi() });
    tandaiGalat([]);
    tampilHasil(hasil);
  } catch (e) {
    tandaiGalat(e.rincian.length ? e.rincian : [{ pesan: e.message }]);
  } finally {
    $('tombolPeriksa').disabled = false;
  }
}

/* ---------- Hasil ---------- */
function htmlSaldo(saldo) {
  return `<div class="saldo-grid">${saldo.map((k) => htmlKotak(k, st.latihan.produk, { ringkas: true })).join('')}</div>`;
}

function tampilHasil(h) {
  const l = h.latihan;
  st.latihan = l;
  const k = h.kunci;
  const s = label(l.pesanan.satuan);
  const n = l.percobaan.length;

  const status = $('statusHasil');
  status.className = `alert hasil-utama alert--${h.benar ? 'ok' : 'galat'}`;
  status.innerHTML = h.benar
    ? `${ikon('check')}<div><b>Semua benar pada percobaan ke-${n}.</b>Asal, jumlah, dan sisa cocok dengan perhitungan kasir.</div>`
    : `${ikon('x')}<div><b>Perbedaan pertama</b>${esc(h.perbedaanPertama)}</div>`;

  $('daftarNilai').innerHTML = h.item.map((i) =>
    `<li class="${i.benar ? 'is-benar' : 'is-salah'}">${ikon(i.benar ? 'check' : 'x')}<span>${esc(i.teks)}</span></li>`).join('');

  const fefo = `<div class="jawaban__kartu">
      <span class="jawaban__judul">${k.aktual ? 'Jawaban 1 · ' : ''}Usulan FEFO</span>
      <span class="data"><b>${k.cukup ? esc(teksRincian(k.usulan)) : 'Tidak bisa dipenuhi'}</b></span>
      ${k.cukup ? '' : `<span class="muted">Kurang ${k.kurang} ${s}; pesanan tetap dalam peninjauan.</span>`}
      ${k.aktual ? '' : `<span class="jawaban__judul">Sisa sesudah ${k.cukup ? 'simpan' : '(tidak ada yang disimpan)'}</span>${htmlSaldo(k.saldoFefo)}`}
    </div>`;
  const aktual = k.aktual ? `<div class="jawaban__kartu">
      <span class="jawaban__judul">Jawaban 2 · Saldo menurut pengambilan aktual</span>
      <span class="data"><b>${esc(teksRincian(k.aktual))}</b></span>
      ${k.saldoAktual ? htmlSaldo(k.saldoAktual) : `<span class="muted">${esc((k.galatAktual ?? []).join('; '))}</span>`}
    </div>` : '';
  $('jawaban').innerHTML = fefo + aktual;

  $('pembahasan').innerHTML = k.pembahasan.map((p) => `<li class="${esc(p.jenis)}">${esc(p.teks)}</li>`).join('');

  munculkan($('kartuHasil'));
  tuju('judulHasil');
}

/* ---------- Pasang ---------- */
$('daftarSoal').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-soal]');
  if (!b) return;
  tampilPesan($('pesanSoal'), 'galat', '');
  mulai({ soalId: b.dataset.soal }).catch((e) => tampilPesan($('pesanSoal'), 'galat', e.message));
});

$('formDariKasir').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const jumlah = angka($('k-jumlah').value);
  const msg = $('k-jumlah-msg');
  if (!Number.isInteger(jumlah) || jumlah <= 0) {
    $('k-jumlah').setAttribute('aria-invalid', 'true');
    msg.innerHTML = `${ikon('x')}<span>Isi jumlah berupa bilangan bulat positif</span>`;
    $('k-jumlah').focus();
    return;
  }
  $('k-jumlah').removeAttribute('aria-invalid');
  msg.replaceChildren();
  try {
    await mulai({ dariKasir: {
      produkId: Number($('k-produkId').value), jumlah,
      satuan: document.querySelector('input[name="k-satuan"]:checked').value,
    } });
    tampilPesan($('pesanDariKasir'), 'ok', '');
  } catch (e) {
    tampilPesan($('pesanDariKasir'), 'galat', e.message);
  }
});

$('prediksiRincian').addEventListener('input', (ev) => {
  const baris = ev.target.closest('[data-i]');
  if (!baris || !ev.target.dataset.ubah) return;
  const r = st.rincian[Number(baris.dataset.i)];
  if (ev.target.dataset.ubah === 'penanda') r.penanda = ev.target.value;
  else r.jumlah = angka(ev.target.value);
  ev.target.removeAttribute('aria-invalid');
});
$('prediksiRincian').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-hapus]');
  if (!b) return;
  st.rincian.splice(Number(b.dataset.hapus), 1);
  renderRincian();
});
$('tambahPrediksi').onclick = () => {
  st.rincian.push({ penanda: '', jumlah: null });
  renderRincian();
  $(`p-kotak-${st.rincian.length - 1}`).focus();
};
$('tidakBisa').onchange = renderRincian;
$('prediksiSisa').addEventListener('input', (ev) => ev.target.removeAttribute('aria-invalid'));
$('formPrediksi').addEventListener('submit', periksa);
$('tombolUlangi').onclick = async () => {
  // Kondisi awal dibaca ulang dari salinan soal di server.
  try { tampilLatihan(await api('GET', `/api/latihan/${st.latihan.id}`)); } catch (e) { tampilPesan($('statusHasil'), 'galat', e.message); return; }
  $('kartuSoal').scrollIntoView({ block: 'start' });
};

(async () => {
  pasangIkon();
  await pasangAppbar({ aktif: 'latihan', saatBerubah: muatProduk });
  $('kartuKosong').innerHTML = `<div class="kosong-besar">${ilustrasi('rak')}<b>Pilih satu soal</b><p>Tebak kotak mana yang harus diambil dulu, lalu periksa jawabannya.</p></div>`;
  try { await Promise.all([muatBank(), muatProduk()]); } catch (e) { tampilPesan($('pesanSoal'), 'galat', e.message); return; }
  const id = new URLSearchParams(location.search).get('id');
  if (id) {
    try { tampilLatihan(await api('GET', `/api/latihan/${encodeURIComponent(id)}`)); } catch { history.replaceState(null, '', location.pathname); }
  }
})();
