// Dimuat di <head> sebelum halaman digambar: tema, mode, dan lebar sidebar terakhir dipasang di sini
// supaya halaman tidak berkedip. Mode yang benar tetap dari server; pasangAppbar (umum.js) memperbaikinya bila berbeda.
(() => {
  const akar = document.documentElement;
  const baca = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const sistemGelap = matchMedia('(prefers-color-scheme: dark)');
  let pilihan = baca('tema'); // terang | gelap | null = ikut sistem
  const pasang = () => { akar.dataset.tema = pilihan ?? (sistemGelap.matches ? 'gelap' : 'terang'); };

  window.temaPilihan = () => pilihan ?? 'sistem';
  window.pilihTema = (tema) => {
    pilihan = tema === 'sistem' ? null : tema;
    try { if (pilihan) localStorage.setItem('tema', pilihan); else localStorage.removeItem('tema'); } catch { /* berlaku sampai halaman ditutup */ }
    pasang();
  };
  sistemGelap.addEventListener('change', pasang);
  pasang();
  // Huruf Google dimuat sebagai media="print" agar tidak menahan halaman, lalu dinyalakan setelah siap.
  const huruf = document.querySelector('link[rel="stylesheet"][media="print"]');
  if (huruf) {
    const nyalakan = () => { huruf.media = 'all'; };
    if (huruf.sheet) nyalakan(); else huruf.addEventListener('load', nyalakan);
  }

  if (baca('mode') === 'sandbox' && !location.pathname.startsWith('/masuk')) akar.dataset.mode = 'sandbox';
  if (baca('sisi') === 'ciut') akar.dataset.sisi = 'ciut';
})();
