import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { siapkanUji } from './bantu.js';

let uji;
before(async () => { uji = await siapkanUji(); });
after(() => uji.tutup());

test('halaman, berkas, API, dan galat semuanya membawa header keamanan', async () => {
  for (const [jalur, status] of [['/', 200], ['/ui.css', 200], ['/umum.js', 200], ['/api/sesi', 200], ['/api/produk', 401], ['/tidak-ada', 404]]) {
    const r = await fetch(uji.base + jalur);
    await r.arrayBuffer();
    assert.equal(r.status, status, jalur);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff', jalur);
    const csp = r.headers.get('content-security-policy');
    assert.match(csp, /default-src 'self'/, jalur);
    assert.doesNotMatch(csp, /script-src|unsafe-eval/, 'skrip mengikuti default-src: hanya berkas sendiri');
  }
});

// Peramban menolak kode inline diam-diam, jadi tombolnya mati tanpa pesan. Tangkap di sini.
test('tidak ada skrip atau penangan kejadian inline di public/', () => {
  const folder = new URL('../public/', import.meta.url);
  for (const nama of readdirSync(folder).filter((n) => /\.(html|js)$/.test(n))) {
    const isi = readFileSync(new URL(nama, folder), 'utf8');
    assert.doesNotMatch(isi, /<[a-z][^>]*\son[a-z]+\s*=\s*["']/i, `${nama}: penangan inline`);
    if (nama.endsWith('.html')) assert.doesNotMatch(isi, /<script(?![^>]*\ssrc=)/i, `${nama}: skrip inline`);
  }
});
