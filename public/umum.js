// Bagian bersama semua layar: API, ikon, pesan, app bar, dan tampilan transaksi.
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ikon SVG (Lucide, ISC). Dekoratif: selalu didampingi teks.
const PATH = {
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  calendarX: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/>',
  minus: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  x: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  layers: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  shelf: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  cap: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
};
export const ikon = (nama) => `<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATH[nama]}</svg>`;
export const pasangIkon = (root = document) => root.querySelectorAll('[data-ikon]').forEach((el) => {
  el.outerHTML = ikon(el.dataset.ikon);
});

export async function api(metode, path, data) {
  const res = await fetch(path, {
    method: metode,
    headers: { 'content-type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const isi = await res.json();
  if (res.status === 401 && !location.pathname.startsWith('/masuk')) {
    location.href = `/masuk.html?kembali=${encodeURIComponent(location.pathname + location.search)}`;
    return new Promise(() => {}); // berhenti di sini sampai halaman berpindah
  }
  if (!res.ok) throw Object.assign(new Error(isi.galat), { status: res.status, rincian: isi.rincian ?? [] });
  return isi;
}

export function tampilPesan(el, jenis, teks) {
  const ik = { ok: 'check', galat: 'x', peringatan: 'alert', info: 'info' }[jenis];
  el.className = `alert alert--${jenis}`;
  el.innerHTML = teks ? `${ikon(ik)}<span>${esc(teks)}</span>` : '';
}

export function formatWaktu(iso) {
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' });
}

export const rupiah = (n) => `${Number(n ?? 0) < 0 ? '−' : ''}Rp${Math.abs(Number(n ?? 0)).toLocaleString('id-ID')}`;

// Unduh tabel sebagai CSV (dibuka di Excel/Sheets). baris: array objek; kolom: [[judul, fn(baris)]].
export function unduhCsv(namaBerkas, kolom, baris) {
  const sel = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const isi = [kolom.map(([j]) => sel(j)).join(';'), ...baris.map((b) => kolom.map(([, f]) => sel(f(b))).join(';'))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + isi], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: namaBerkas });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatTanggal(ymd) {
  return new Date(`${ymd}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

const HALAMAN = [
  { id: 'rak', href: '/', label: 'Rak', ikon: 'shelf', izin: ['lihat'] },
  { id: 'kasir', href: '/kasir.html', label: 'Kasir', ikon: 'cart', izin: ['penjualan'] },
  { id: 'penerimaan', href: '/penerimaan.html', label: 'Penerimaan', ikon: 'archive', izin: ['penerimaan'] },
  { id: 'stok', href: '/stok.html', label: 'Stok', ikon: 'shelf', izin: ['opname', 'penerimaan'] },
  { id: 'riwayat', href: '/riwayat.html', label: 'Riwayat', ikon: 'history', izin: ['lihat'] },
  { id: 'laporan', href: '/laporan.html', label: 'Laporan', ikon: 'layers', izin: ['lihat'] },
  { id: 'latihan', href: '/latihan.html', label: 'Latihan', ikon: 'cap', izin: ['latihan'] },
  { id: 'master', href: '/master.html', label: 'Master data', ikon: 'package', izin: ['master', 'pengguna', 'cadangan', 'audit'] },
];

// App bar bersama: navigasi, pengguna, mode data asli/sandbox, dan (hanya di sandbox) tanggal & skenario.
// Mengembalikan sesi agar halaman bisa menyesuaikan diri dengan peran.
export async function pasangAppbar({ aktif, saatBerubah }) {
  const sesi = await api('GET', '/api/sesi');
  if (!sesi.masuk) {
    location.href = `/masuk.html?kembali=${encodeURIComponent(location.pathname + location.search)}`;
    return new Promise(() => {});
  }
  // Sandi sementara dari reset admin harus diganti dulu.
  if (sesi.pengguna.wajibGantiSandi && aktif !== 'akun') {
    location.href = '/akun.html';
    return new Promise(() => {});
  }
  const sandbox = sesi.mode === 'sandbox';
  document.documentElement.dataset.mode = sesi.mode;
  const el = $('appbar');
  el.innerHTML = `
  ${sandbox ? `<div class="pita-sandbox" role="note">${ikon('alert')}<b>SANDBOX</b><span>Semua perubahan di sini tidak memengaruhi stok asli.</span></div>` : ''}
  <div class="appbar__inner">
    <a class="brand" href="/">
      <span class="brand__logo">${ikon('package')}</span>
      <span><span class="brand__nama">JejakStok</span><span class="brand__sub">Inventori apotek · FEFO</span></span>
    </a>
    <nav class="nav" aria-label="Halaman">
      ${HALAMAN.filter((h) => h.izin.some((i) => sesi.izin.includes(i)))
    .map((h) => `<a href="${h.href}" ${h.id === aktif ? 'aria-current="page"' : ''}>${ikon(h.ikon)}${h.label}</a>`).join('')}
    </nav>
    <div class="pengguna">
      <a class="pengguna__nama" href="/akun.html" title="Akun saya">${esc(sesi.pengguna.nama)}<span class="pengguna__peran">${esc(sesi.peranLabel)}</span></a>
      <button type="button" class="btn btn--outline btn--kecil" id="tombolKeluar">Keluar</button>
    </div>
  </div>
  <div class="appbar__inner appbar__bawah">
    <div class="segmen__pilihan segmen--mode" role="radiogroup" aria-label="Mode data">
      <label><input type="radio" name="mode" value="utama" ${sandbox ? '' : 'checked'}>${ikon('check')}Data asli</label>
      <label><input type="radio" name="mode" value="sandbox" ${sandbox ? 'checked' : ''}>${ikon('copy')}Sandbox</label>
    </div>
    <div class="toolbar">
      ${sandbox ? `
      <div class="field">
        <label class="field__label" for="tanggal">Tanggal simulasi</label>
        <input class="control data" type="date" id="tanggal" aria-describedby="tanggal-desc">
        <span class="sr-only" id="tanggal-desc">Hanya stok yang kedaluwarsa setelah tanggal ini yang layak jual.</span>
      </div>
      <div class="field">
        <label class="field__label" for="skenario">Skenario</label>
        <select class="control" id="skenario"></select>
      </div>
      <button type="button" class="btn btn--outline" id="muatSkenario">${ikon('rotate')}Muat skenario</button>
      <button type="button" class="btn btn--outline" id="resetSandbox">${ikon('copy')}Salin ulang data asli</button>`
    : '<p class="tanggal-hari-ini" id="tanggalHariIni"></p>'}
    </div>
  </div>
  <div class="alert" id="pesanGlobal" role="status" aria-live="polite"></div>`;

  $('tombolKeluar').onclick = async () => {
    await api('POST', '/api/keluar', {});
    location.href = '/masuk.html';
  };
  el.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', async () => {
    await api('PUT', '/api/mode', { mode: r.value });
    location.reload();
  }));

  const pengaturan = await api('GET', '/api/pengaturan');
  if (!sandbox) {
    $('tanggalHariIni').innerHTML = `${ikon('clock')}<span>Kelayakan stok dihitung per hari ini, <b>${esc(formatTanggal(pengaturan.tanggalSimulasi))}</b></span>`;
    return sesi;
  }

  const skenario = await api('GET', '/api/skenario');
  $('skenario').innerHTML = skenario
    .map((s) => `<option value="${s.nama}">${s.nama} · ${esc(s.judul)}</option>`).join('');
  $('skenario').value = sessionStorageGet('skenario') ?? 'U1';
  $('tanggal').value = pengaturan.tanggalSimulasi;

  $('tanggal').onchange = async () => {
    try {
      await api('PUT', '/api/pengaturan', { tanggalSimulasi: $('tanggal').value });
      tampilPesan($('pesanGlobal'), 'ok', '');
    } catch (e) {
      tampilPesan($('pesanGlobal'), 'galat', e.message);
    }
    await saatBerubah?.();
  };
  $('muatSkenario').onclick = async () => {
    const nama = $('skenario').value;
    if (!confirm(`Muat skenario ${nama} di sandbox? Isi sandbox diganti kondisi awal skenario. Data asli tidak tersentuh.`)) return;
    const hasil = await api('POST', `/api/skenario/${nama}`, {});
    sessionStorageSet('skenario', nama);
    $('tanggal').value = (await api('GET', '/api/pengaturan')).tanggalSimulasi;
    tampilPesan($('pesanGlobal'), 'ok', `Skenario ${nama} dimuat: ${hasil.judul}`);
    await saatBerubah?.();
  };
  $('resetSandbox').onclick = async () => {
    if (!confirm('Salin ulang data asli ke sandbox? Semua percobaan di sandbox diganti salinan data asli saat ini.')) return;
    await api('POST', '/api/sandbox/reset', {});
    $('tanggal').value = (await api('GET', '/api/pengaturan')).tanggalSimulasi;
    tampilPesan($('pesanGlobal'), 'ok', 'Sandbox berisi salinan data asli terbaru.');
    await saatBerubah?.();
  };
  return sesi;
}

function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch { /* abaikan */ } }

// Struk (harga, total, pembayaran, resep, retur) + rincian pengeluaran per kotak (kasir dan riwayat).
export function htmlTransaksi(t) {
  const metode = { tunai: 'Tunai', nontunai: 'Non-tunai' }[t.metodeBayar] ?? t.metodeBayar;
  const resep = t.resep ? `<p class="struk__resep">Resep ${esc(t.resep.nomor)} · ${esc(t.resep.dokter)} · ${esc(formatTanggal(t.resep.tanggal))}${t.resep.pasien ? ` · Pasien ${esc(t.resep.pasien)}, ${esc(t.resep.alamat)}` : ''}</p>` : '';
  const koreksi = t.baris.filter((b) => b.dikoreksi);
  return `
    ${t.status === 'diretur' ? `<div class="alert alert--peringatan">${ikon('rotate')}<span><b>Diretur</b> ${esc(formatWaktu(t.retur.waktu))} oleh ${esc(t.retur.oleh ?? '—')}: ${esc(t.retur.alasan)}. Isi sudah kembali ke kotak asal.</span></div>` : ''}
    <div class="struk${t.status === 'diretur' ? ' is-diretur' : ''}">
      <div class="struk__kepala">
        <span class="data struk__nomor">${esc(t.nomor)}</span>
        <span class="muted">${esc(formatWaktu(t.disimpanPada))}${t.dicatatOleh ? ` · ${esc(t.dicatatOleh)}` : ''}</span>
      </div>
      <table class="struk__baris">
        <thead><tr><th scope="col">Produk</th><th scope="col" class="num">Jumlah</th><th scope="col" class="num">Harga</th><th scope="col" class="num">Subtotal</th></tr></thead>
        <tbody>${t.struk.map((b) => `<tr><td>${esc(b.produk)}</td><td class="num">${b.jumlah} ${esc(b.satuanLabel ?? b.satuan)}</td>
          <td class="num">${rupiah(b.hargaSatuan)}</td><td class="num">${rupiah(b.subtotal)}</td></tr>`).join('')}</tbody>
        <tfoot>
          <tr class="struk__total"><td colspan="3">Total</td><td class="num">${rupiah(t.total)}</td></tr>
          <tr><td colspan="3">${esc(metode)}${t.metodeBayar === 'tunai' ? ' · dibayar' : ''}</td><td class="num">${rupiah(t.dibayar)}</td></tr>
          ${t.kembalian ? `<tr><td colspan="3">Kembalian</td><td class="num">${rupiah(t.kembalian)}</td></tr>` : ''}
        </tfoot>
      </table>
      ${resep}
    </div>
    <h3 class="subjudul">Rincian pengeluaran per kotak</h3>
    <div class="table-wrap">
      <table class="table">
        <thead><tr>
          <th scope="col">Produk</th><th scope="col">Kotak · lot · rak</th><th scope="col">Kedaluwarsa</th>
          <th scope="col" class="num">Keluar</th><th scope="col">Perubahan kemasan</th>
        </tr></thead>
        <tbody>${t.baris.flatMap((b) => b.rincian.map((r) => `<tr>
          <td data-label="Produk">${esc(b.produk)}</td>
          <td data-label="Kotak"><span class="kotak-id">${esc(r.penanda)}</span><span class="sub data nowrap">${esc(r.lot)} · ${esc(r.rak)}</span></td>
          <td class="data nowrap" data-label="Kedaluwarsa">${esc(r.kedaluwarsa)}</td>
          <td class="num" data-label="Keluar">${r.jumlah} ${esc(r.satuanLabel ?? r.satuan)}</td>
          <td data-label="Kemasan">${esc(r.keterangan)}</td>
        </tr>`)).join('')}</tbody>
      </table>
    </div>
    <p class="catatan">${koreksi.length
      ? `${ikon('alert')}<span><b>Dikoreksi dari usulan FEFO</b> sesuai pengambilan aktual: ${koreksi.map((b) => `${esc(b.produk)} (usulan ${esc(b.usulanFefo.map((r) => `${r.penanda} ${r.jumlah}`).join(', ') || '—')})`).join('; ')}.</span>`
      : `${ikon('check')}<span>Semua baris sesuai usulan FEFO.</span>`}</p>`;
}

/* ---------- Gambar kemasan ---------- */
const STATUS_KOTAK = {
  prioritas: { label: 'Prioritas ambil', ikon: 'target' },
  disisihkan: { label: 'Terbuka · disisihkan', ikon: 'archive' },
  antre: { label: 'Antre', ikon: 'clock' },
  'tidak layak': { label: 'Tidak layak', ikon: 'calendarX' },
  habis: { label: 'Habis', ikon: 'minus' },
  gudang: { label: 'Di gudang', ikon: 'archive' },
  opname: { label: 'Sedang opname', ikon: 'clock' },
};
export const kelasStatus = (status) => status.replace(' ', '-');
export function badgeStatus(status) {
  const s = STATUS_KOTAK[status];
  return `<span class="badge badge--${kelasStatus(status)}">${ikon(s.ikon)}${s.label}</span>`;
}

// Satu kotak digambar seperti kartu fisiknya: slot strip (utuh, terbuka, kosong) dan butir di strip terbuka.
// opsi.keluarStrip / opsi.keluarButir menandai isi yang keluar pada transaksi (dipakai pratinjau kasir).
export function htmlKotak(k, produk, opsi = {}) {
  const { status = null, pita = null, ringkas = false, keluarStrip = 0, keluarButir = {}, catatan = '' } = opsi;
  const n = produk.stripPerKotak;
  const per = produk.butirPerStrip;
  const terbuka = k.stripTerbuka ?? [];
  const totalButir = k.stripUtuh * per + terbuka.reduce((a, s) => a + s.sisaButir, 0);
  const kosong = Math.max(0, n - k.stripUtuh - terbuka.length - keluarStrip);

  const slot = [
    ...Array.from({ length: k.stripUtuh }, () => '<span class="slot"></span>'),
    ...Array.from({ length: keluarStrip }, () => '<span class="slot slot--keluar"></span>'),
    ...terbuka.map((s) => `<span class="slot slot--terbuka" style="--isi:${s.sisaButir / per}"></span>`),
    ...Array.from({ length: kosong }, () => '<span class="slot slot--kosong"></span>'),
  ].join('');

  const baris = [
    ...terbuka.map((s) => ({ penanda: s.penanda, sisa: s.sisaButir })),
    ...Object.keys(keluarButir).filter((p) => !terbuka.some((s) => s.penanda === p)).map((p) => ({ penanda: p, sisa: 0 })),
  ];
  const butir = baris.map((b) => {
    const kel = keluarButir[b.penanda] ?? 0;
    const habis = Math.max(0, per - b.sisa - kel);
    return `<div class="butir-baris">
      <span class="data butir-baris__id">${esc(b.penanda)}</span>
      <span class="butir-titik" aria-hidden="true">${'<i class="butir"></i>'.repeat(b.sisa)}${'<i class="butir butir--keluar"></i>'.repeat(kel)}${'<i class="butir butir--habis"></i>'.repeat(habis)}</span>
      <span class="data butir-baris__n">${b.sisa}</span>
    </div>`;
  }).join('');

  const aria = `Kotak ${k.penanda}: ${k.stripUtuh} strip utuh, ${terbuka.length} strip terbuka, total ${totalButir} butir`
    + (keluarStrip ? `, ${keluarStrip} strip keluar` : '');
  const sig = `${k.stripUtuh}|${terbuka.map((s) => `${s.penanda}:${s.sisaButir}`).join(',')}|${status ?? ''}`;

  return `<article class="kotak${ringkas ? ' kotak--ringkas' : ''}${status ? ` is-${kelasStatus(status)}` : ''}" data-penanda="${esc(k.penanda)}" data-sig="${esc(sig)}">
    ${pita ? `<span class="kotak__pita">${ikon('target')}${esc(pita)}</span>` : ''}
    <div class="kotak__kepala">
      <div class="kotak__identitas">
        <span class="kotak__id">${esc(k.penanda)}</span>
        ${k.lot && !ringkas ? `<span class="kotak__lot data">${esc(k.lot)} · ${esc(k.rak)}<br>exp ${esc(k.kedaluwarsa)}</span>` : ''}
      </div>
      ${status && !ringkas ? badgeStatus(status) : ''}
    </div>
    <div class="slot-strip" style="--kolom:${Math.min(n, 10)}" role="img" aria-label="${esc(aria)}">${slot}</div>
    ${butir ? `<div class="butir-daftar">${butir}</div>` : ''}
    <div class="kotak__angka">
      <span><b class="data">${k.stripUtuh}</b> ${esc(produk.satuan?.strip ?? 'strip')} utuh</span>
      <span><b class="data">${totalButir}</b> ${esc(produk.satuan?.butir ?? 'butir')}</span>
    </div>
    ${catatan ? `<p class="kotak__catatan">${catatan}</p>` : ''}
  </article>`;
}

// Tandai kotak baru dan kotak yang isinya berubah sejak tampilan sebelumnya (animasi singkat).
export function tandaiPerubahan(wadah, sebelum) {
  const sesudah = new Map();
  wadah.querySelectorAll('.kotak[data-penanda]').forEach((el) => {
    const { penanda, sig } = el.dataset;
    sesudah.set(penanda, sig);
    if (!sebelum?.size) return;
    if (!sebelum.has(penanda)) el.classList.add('is-baru');
    else if (sebelum.get(penanda) !== sig) el.classList.add('is-berubah');
  });
  return sesudah;
}

// Tampilkan elemen dengan animasi masuk (diputar ulang tiap kali dipanggil).
export function munculkan(el) {
  el.classList.remove('tersembunyi', 'animasi-muncul');
  void el.offsetWidth;
  el.classList.add('animasi-muncul');
}
