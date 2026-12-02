// Laporan: pemasukan & laba kotor, kedaluwarsa, persediaan & defekta, kartu stok. Semua bisa diunduh CSV.
import { $, esc, ikon, pasangIkon, api, pasangAppbar, formatWaktu, formatTanggal, rupiah, unduhCsv, tampilPesan } from './umum.js';

let sesi;
const data = {};
const TAB = [
  { id: 'penjualan', label: 'Pemasukan & laba', izin: 'laporan', muat: muatPenjualan },
  { id: 'kedaluwarsa', label: 'Kedaluwarsa', izin: 'laporan', muat: muatEd },
  { id: 'persediaan', label: 'Persediaan & defekta', izin: 'laporan', muat: muatPersediaan },
  { id: 'mutasi', label: 'Mutasi narkotika & psikotropika', izin: 'laporan', muat: muatMutasi },
  { id: 'kartu', label: 'Kartu stok', izin: 'lihat', muat: muatKartu },
];

const kpi = (label, nilai, nada = '') => `<div class="kpi__item ${nada}"><span>${esc(label)}</span><b>${nilai}</b></div>`;
const tabel = (kepala, isi, kosong) => `<thead><tr>${kepala.map(([j, num]) => `<th scope="col"${num ? ' class="num"' : ''}>${esc(j)}</th>`).join('')}</tr></thead>
  <tbody>${isi || `<tr><td colspan="${kepala.length}" class="empty">${esc(kosong)}</td></tr>`}</tbody>`;
const persen = (laba, pendapatan) => (pendapatan ? `${Math.round((laba / pendapatan) * 1000) / 10}%` : '—');

/* ---------- Pemasukan & laba ---------- */
async function muatPenjualan() {
  const q = new URLSearchParams({ dari: $('j-dari').value, sampai: $('j-sampai').value });
  const l = await api('GET', `/api/laporan/penjualan?${q}`);
  data.penjualan = l;
  $('j-dari').value = l.dari;
  $('j-sampai').value = l.sampai;
  const r = l.ringkasan;
  $('kpiPenjualan').innerHTML = [
    kpi('Pemasukan', rupiah(r.pendapatan), 'kpi__item--utama'),
    kpi('HPP (modal barang)', rupiah(r.hpp)),
    kpi('Laba kotor', `${rupiah(r.laba)} <small>${persen(r.laba, r.pendapatan)}</small>`, r.laba >= 0 ? 'kpi__item--ok' : 'kpi__item--galat'),
    kpi('Transaksi', `${r.transaksi} <small>rata-rata ${rupiah(r.rataRata)}</small>`),
    kpi('Retur', `${r.retur.jumlah} <small>${rupiah(r.retur.nilai)}</small>`, r.retur.jumlah ? 'kpi__item--amber' : ''),
  ].join('');
  const maks = Math.max(1, ...l.perHari.map((h) => h.pendapatan));
  $('tabelHari').innerHTML = tabel([['Tanggal'], ['Transaksi', 1], ['Pemasukan', 1], ['Laba kotor', 1]],
    l.perHari.map((h) => `<tr><td data-label="Tanggal" class="nowrap">${esc(formatTanggal(h.hari))}</td><td class="num" data-label="Transaksi">${h.transaksi}</td>
      <td class="num" data-label="Pemasukan"><span class="batang" style="--lebar:${(h.pendapatan / maks) * 100}%"></span>${rupiah(h.pendapatan)}</td>
      <td class="num" data-label="Laba kotor">${rupiah(h.laba)}</td></tr>`).join(''), 'Belum ada penjualan pada periode ini.');
  $('tabelProduk').innerHTML = tabel([['Produk'], ['Terjual', 1], ['Pemasukan', 1], ['Laba kotor', 1]],
    l.perProduk.map((p) => `<tr><td data-label="Produk">${esc(p.nama)}</td>
      <td class="num" data-label="Terjual">${[p.terjual.strip && `${p.terjual.strip} ${esc(p.terjual.labelStrip)}`, p.terjual.butir && `${p.terjual.butir} ${esc(p.terjual.labelButir)}`].filter(Boolean).join(' + ')}</td>
      <td class="num" data-label="Pemasukan">${rupiah(p.pendapatan)}</td><td class="num" data-label="Laba kotor">${rupiah(p.laba)} <span class="sub">${persen(p.laba, p.pendapatan)}</span></td></tr>`).join(''), '—');
  $('tabelPetugas').innerHTML = tabel([['Petugas'], ['Transaksi', 1], ['Pemasukan', 1]],
    l.perPetugas.map((p) => `<tr><td data-label="Petugas">${esc(p.nama)}</td><td class="num" data-label="Transaksi">${p.transaksi}</td><td class="num" data-label="Pemasukan">${rupiah(p.pendapatan)}</td></tr>`).join(''), '—');
  $('tabelMetode').innerHTML = tabel([['Metode'], ['Transaksi', 1], ['Pemasukan', 1]],
    l.perMetode.map((p) => `<tr><td data-label="Metode">${p.metode === 'tunai' ? 'Tunai' : 'Non-tunai'}</td><td class="num" data-label="Transaksi">${p.transaksi}</td><td class="num" data-label="Pemasukan">${rupiah(p.pendapatan)}</td></tr>`).join(''), '—');
}

/* ---------- Kedaluwarsa ---------- */
async function muatEd() {
  const l = await api('GET', `/api/laporan/kedaluwarsa?hari=${$('e-hari').value}`);
  data.ed = l;
  const lewat = l.baris.filter((b) => b.status === 'lewat');
  $('kpiEd').innerHTML = [
    kpi('Sudah lewat (tidak layak jual)', `${lewat.length} kotak <small>${rupiah(l.total.lewat)}</small>`, lewat.length ? 'kpi__item--galat' : ''),
    kpi(`Segera (≤ ${l.hari} hari)`, `${l.baris.length - lewat.length} kotak <small>${rupiah(l.total.segera)}</small>`, l.baris.length - lewat.length ? 'kpi__item--amber' : ''),
  ].join('');
  $('tabelEd').innerHTML = tabel([['Produk'], ['Kotak · lot · lokasi'], ['Kedaluwarsa'], ['Sisa', 1], ['Nilai (HPP)', 1], ['Status']],
    l.baris.map((b) => `<tr><td data-label="Produk">${esc(b.produk)}</td>
      <td data-label="Kotak"><span class="kotak-id">${esc(b.penanda)}</span><span class="sub data">${esc(b.lot)} · ${esc(b.rak)}</span></td>
      <td class="data nowrap" data-label="Kedaluwarsa">${esc(b.kedaluwarsa)}</td>
      <td class="num" data-label="Sisa">${b.sisaButir} ${esc(b.labelButir)}</td><td class="num" data-label="Nilai">${rupiah(b.nilai)}</td>
      <td data-label="Status">${b.status === 'lewat' ? `<span class="badge badge--tidak-layak">${ikon('calendarX')}Lewat ${-b.sisaHari} hari</span>` : `<span class="badge badge--disisihkan">${ikon('clock')}${b.sisaHari} hari lagi</span>`}</td></tr>`).join(''),
    'Tidak ada stok yang kedaluwarsa dalam rentang ini.');
}

/* ---------- Persediaan & defekta ---------- */
async function muatPersediaan() {
  const l = await api('GET', '/api/laporan/persediaan');
  data.persediaan = l;
  $('kpiPersediaan').innerHTML = [
    kpi('Nilai persediaan (HPP)', rupiah(l.total.nilaiHpp), 'kpi__item--utama'),
    kpi('Perkiraan nilai jual (layak)', rupiah(l.total.nilaiJual)),
    kpi('Produk di bawah minimum', String(l.defekta.length), l.defekta.length ? 'kpi__item--amber' : 'kpi__item--ok'),
  ].join('');
  const d = $('defekta');
  if (l.defekta.length) {
    d.className = 'alert alert--peringatan';
    d.innerHTML = `${ikon('alert')}<div><b>Defekta: perlu dipesan</b> · <a class="tautan" href="/penerimaan.html#sp">Buat surat pesanan</a><ul>${l.defekta.map((p) => `<li>${esc(p.nama)}: sisa ${p.stokTengah} ${esc(p.satuan.strip)}, minimum ${p.stokMinimum}. Saran pesan ${p.saranPesanKemasan} ${esc(p.satuan.kemasan)}.</li>`).join('')}</ul></div>`;
  } else tampilPesan(d, 'ok', '');
  $('tabelPersediaan').innerHTML = tabel([['Produk'], ['Stok layak', 1], ['Minimum', 1], ['Tidak layak', 1], ['Nilai HPP', 1], ['Nilai jual', 1]],
    l.produk.map((p) => `<tr class="${p.defekta ? 'is-disisihkan' : ''}"><td data-label="Produk">${esc(p.nama)}</td>
      <td class="num" data-label="Stok layak">${p.stokTengah} ${esc(p.satuan.strip)}<span class="sub">${p.butirLayak} ${esc(p.satuan.butir)}</span></td>
      <td class="num" data-label="Minimum">${p.stokMinimum}</td>
      <td class="num" data-label="Tidak layak">${p.butirTidakLayak ? `${p.butirTidakLayak} ${esc(p.satuan.butir)}` : '—'}</td>
      <td class="num" data-label="Nilai HPP">${rupiah(p.nilaiHpp)}</td><td class="num" data-label="Nilai jual">${rupiah(p.nilaiJual)}</td></tr>`).join(''), 'Belum ada produk.');
}

/* ---------- Mutasi narkotika & psikotropika ---------- */
async function muatMutasi() {
  const l = await api('GET', `/api/laporan/mutasi${$('m-bulan').value ? `?bulan=${$('m-bulan').value}` : ''}`);
  data.mutasi = l;
  $('m-bulan').value = l.bulan;
  const st = $('statusMutasi');
  if (!l.produk.length) tampilPesan(st, 'info', 'Belum ada produk golongan narkotika atau psikotropika.');
  else if (l.seimbang) tampilPesan(st, 'ok', `Semua produk seimbang: saldo awal + masuk − keluar = saldo akhir (${formatTanggal(l.dari)} – ${formatTanggal(l.sampai)}).`);
  else tampilPesan(st, 'galat', 'Ada produk yang tidak seimbang. Periksa kartu stoknya sebelum melapor.');
  $('tabelMutasi').innerHTML = tabel([['Produk'], ['Saldo awal', 1], ['Masuk', 1], ['Retur jual', 1], ['Keluar (resep)', 1], ['Retur ke PBF', 1], ['Dimusnahkan', 1], ['Penyesuaian', 1], ['Saldo akhir', 1], ['Status']],
    l.produk.map((p) => `<tr class="${p.seimbang ? '' : 'is-disisihkan'}"><td data-label="Produk">${esc(p.nama)}<span class="sub"><span class="badge badge--${esc(p.golongan)}">${esc(p.golongan)}</span> ${esc(p.satuan)}</span></td>
      <td class="num" data-label="Saldo awal">${p.saldoAwal}</td><td class="num" data-label="Masuk">${p.masuk}</td><td class="num" data-label="Retur jual">${p.returPenjualan}</td>
      <td class="num" data-label="Keluar">${p.keluarResep}</td><td class="num" data-label="Retur PBF">${p.returPemasok}</td><td class="num" data-label="Dimusnahkan">${p.pemusnahan}</td>
      <td class="num" data-label="Penyesuaian">${p.penyesuaianTambah - p.penyesuaianKurang}</td><td class="num" data-label="Saldo akhir"><b>${p.saldoAkhir}</b></td>
      <td data-label="Status">${p.seimbang ? `<span class="badge badge--bebas">${ikon('check')}Seimbang</span>` : `<span class="badge badge--tidak-layak">${ikon('x')}Tidak seimbang</span>`}</td></tr>`).join(''), 'Tidak ada data.');
  $('rincianMutasi').innerHTML = l.produk.filter((p) => p.pemasukan.length || p.pengeluaran.length || p.lain.length).map((p) => `
    <details class="alasan"><summary>Rincian ${esc(p.nama)}</summary>
      ${p.pemasukan.length ? `<h3 class="subjudul">Pemasukan</h3><ul class="daftar-kecil">${p.pemasukan.map((x) => `<li>${ikon('arrow')}<span>${esc(formatWaktu(x.waktu))} · ${esc(x.referensi)} · ${esc(x.penanda)} lot ${esc(x.lot)} · <b>${x.butir}</b></span></li>`).join('')}</ul>` : ''}
      ${p.pengeluaran.length ? `<h3 class="subjudul">Pengeluaran dengan resep</h3><div class="table-wrap"><table class="table">${tabel([['Struk'], ['Resep'], ['Dokter'], ['Pasien'], ['Jumlah', 1]],
    p.pengeluaran.map((x) => `<tr class="${x.status === 'diretur' ? 'is-redup' : ''}"><td data-label="Struk"><a class="tautan data" href="/riwayat.html?nomor=${encodeURIComponent(x.nomor)}">${esc(x.nomor)}</a><span class="sub">${esc(formatWaktu(x.waktu))}${x.status === 'diretur' ? ' · diretur' : ''}</span></td>
          <td data-label="Resep">${esc(x.resep?.nomor ?? '—')}</td><td data-label="Dokter">${esc(x.resep?.dokter ?? '—')}</td>
          <td data-label="Pasien">${esc(x.resep?.pasien ?? '—')}<span class="sub">${esc(x.resep?.alamat ?? '')}</span></td><td class="num" data-label="Jumlah">${x.butir}</td></tr>`).join(''), '')}</table></div>` : ''}
      ${p.lain.length ? `<h3 class="subjudul">Retur pemasok, pemusnahan, penyesuaian</h3><ul class="daftar-kecil">${p.lain.map((x) => `<li>${ikon('info')}<span>${esc(formatWaktu(x.waktu))} · ${esc(x.referensi)} · ${esc(x.penanda)} · ${x.masuk ? `+${x.masuk}` : `−${x.keluar}`}</span></li>`).join('')}</ul>` : ''}
    </details>`).join('');
}

/* ---------- Kartu stok ---------- */
const JENIS = { masuk: 'Masuk', jual: 'Jual', retur: 'Retur jual', penyesuaian: 'Penyesuaian', pindah: 'Pindah', retur_pemasok: 'Retur ke PBF', pemusnahan: 'Dimusnahkan' };
async function muatKartu() {
  if (!$('k-produk').options.length) {
    const produk = await api('GET', '/api/produk');
    $('k-produk').innerHTML = produk.map((p) => `<option value="${p.id}">${esc(p.nama)}</option>`).join('');
  }
  if (!$('k-produk').value) { $('tabelKartu').innerHTML = tabel([['Kartu stok']], '', 'Belum ada produk.'); return; }
  const q = new URLSearchParams({ produkId: $('k-produk').value, dari: $('k-dari').value, sampai: $('k-sampai').value });
  const k = await api('GET', `/api/kartu-stok?${q}`);
  data.kartu = k;
  const u = k.produk.satuan.butir;
  $('kpiKartu').innerHTML = [kpi('Saldo awal periode', `${k.saldoAwal} ${esc(u)}`), kpi('Saldo akhir (= isi rak)', `${k.saldoAkhir} ${esc(u)}`, 'kpi__item--utama')].join('');
  $('tabelKartu').innerHTML = tabel([['Waktu'], ['Jenis'], ['Referensi'], ['Kotak · lot'], ['Masuk', 1], ['Keluar', 1], ['Saldo', 1]],
    k.baris.map((b) => `<tr><td class="nowrap" data-label="Waktu">${esc(formatWaktu(b.waktu))}</td>
      <td data-label="Jenis"><span class="badge ${{ jual: '', retur: 'badge--disisihkan', masuk: 'badge--bebas', pindah: '' }[b.jenis] ?? 'badge--tidak-layak'}">${JENIS[b.jenis]}</span></td>
      <td data-label="Referensi">${['jual', 'retur'].includes(b.jenis) ? `<a class="tautan data" href="/riwayat.html?nomor=${encodeURIComponent(b.referensi)}">${esc(b.referensi)}</a>` : esc(b.referensi)}${b.oleh ? `<span class="sub">${esc(b.oleh)}</span>` : ''}</td>
      <td data-label="Kotak"><span class="data">${esc(b.penanda)}</span><span class="sub data">${esc(b.lot)}</span></td>
      <td class="num" data-label="Masuk">${b.masuk || ''}</td><td class="num" data-label="Keluar">${b.keluar || ''}</td><td class="num" data-label="Saldo"><b>${b.saldo}</b></td></tr>`).join(''),
    'Belum ada pergerakan pada periode ini.');
}

/* ---------- CSV ---------- */
function pasangCsv() {
  $('csvPenjualan').onclick = () => data.penjualan && unduhCsv(`penjualan-${data.penjualan.dari}_${data.penjualan.sampai}.csv`,
    [['Produk', (p) => p.nama], ['Terjual (tengah)', (p) => p.terjual.strip], ['Terjual (terkecil)', (p) => p.terjual.butir], ['Pemasukan', (p) => p.pendapatan], ['HPP', (p) => p.hpp], ['Laba kotor', (p) => p.laba]],
    data.penjualan.perProduk);
  $('csvEd').onclick = () => data.ed && unduhCsv(`kedaluwarsa-${data.ed.tanggal}.csv`,
    [['Produk', (b) => b.produk], ['Kotak', (b) => b.penanda], ['Lot', (b) => b.lot], ['Lokasi', (b) => b.rak], ['Kedaluwarsa', (b) => b.kedaluwarsa], ['Sisa', (b) => b.sisaButir], ['Satuan', (b) => b.labelButir], ['Nilai HPP', (b) => b.nilai], ['Status', (b) => b.status]],
    data.ed.baris);
  $('csvPersediaan').onclick = () => data.persediaan && unduhCsv(`persediaan-${data.persediaan.tanggal}.csv`,
    [['Produk', (p) => p.nama], ['Stok layak (tengah)', (p) => p.stokTengah], ['Stok layak (terkecil)', (p) => p.butirLayak], ['Minimum', (p) => p.stokMinimum], ['Tidak layak', (p) => p.butirTidakLayak], ['Nilai HPP', (p) => p.nilaiHpp], ['Nilai jual', (p) => p.nilaiJual], ['Defekta', (p) => (p.defekta ? 'ya' : '')]],
    data.persediaan.produk);
  $('csvMutasi').onclick = () => data.mutasi && unduhCsv(`mutasi-narkotika-psikotropika-${data.mutasi.bulan}.csv`,
    [['Produk', (p) => p.nama], ['Golongan', (p) => p.golongan], ['Satuan', (p) => p.satuan], ['Saldo awal', (p) => p.saldoAwal], ['Masuk', (p) => p.masuk],
      ['Retur penjualan', (p) => p.returPenjualan], ['Keluar resep', (p) => p.keluarResep], ['Retur ke PBF', (p) => p.returPemasok], ['Dimusnahkan', (p) => p.pemusnahan],
      ['Penyesuaian', (p) => p.penyesuaianTambah - p.penyesuaianKurang], ['Saldo akhir', (p) => p.saldoAkhir], ['Seimbang', (p) => (p.seimbang ? 'ya' : 'tidak')]],
    data.mutasi.produk);
  $('csvKartu').onclick = () => data.kartu && unduhCsv(`kartu-stok-${data.kartu.produk.nama}.csv`,
    [['Waktu', (b) => b.waktu], ['Jenis', (b) => JENIS[b.jenis]], ['Referensi', (b) => b.referensi], ['Kotak', (b) => b.penanda], ['Lot', (b) => b.lot], ['Masuk', (b) => b.masuk], ['Keluar', (b) => b.keluar], ['Saldo', (b) => b.saldo]],
    data.kartu.baris);
}

/* ---------- Tab ---------- */
function pilihTab(id) {
  const tampil = TAB.filter((t) => sesi.izin.includes(t.izin));
  const tab = tampil.find((t) => t.id === id) ?? tampil[0];
  document.querySelectorAll('#tab button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab.id)));
  TAB.forEach((t) => $(`panel-${t.id}`).classList.toggle('tersembunyi', t.id !== tab.id));
  history.replaceState(null, '', `#${tab.id}`);
  tab.muat();
}

(async () => {
  pasangIkon();
  sesi = await pasangAppbar({ aktif: 'laporan', saatBerubah: () => pilihTab(location.hash.slice(1)) });
  $('descLaporan').textContent = sesi.mode === 'sandbox' ? 'Data sandbox (bukan data asli).' : 'Data asli apotek. Pemasukan dan laba tidak menghitung struk yang diretur.';
  const tampil = TAB.filter((t) => sesi.izin.includes(t.izin));
  $('tab').innerHTML = tampil.map((t) => `<button type="button" role="tab" data-tab="${t.id}" aria-controls="panel-${t.id}">${t.label}</button>`).join('');
  $('tab').addEventListener('click', (ev) => { const b = ev.target.closest('[data-tab]'); if (b) pilihTab(b.dataset.tab); });
  $('filterPenjualan').addEventListener('submit', (ev) => { ev.preventDefault(); muatPenjualan(); });
  $('filterMutasi').addEventListener('submit', (ev) => { ev.preventDefault(); muatMutasi(); });
  $('filterKartu').addEventListener('submit', (ev) => { ev.preventDefault(); muatKartu(); });
  $('e-hari').addEventListener('change', muatEd);
  $('k-produk').addEventListener('change', muatKartu);
  pasangCsv();
  pilihTab(location.hash.slice(1));
})();
