// Penyiapan uji: folder data sementara, server, admin pertama, dan (opsional) masuk ke sandbox.
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buatApp } from '../src/server.js';

export const SANDI_ADMIN = 'rahasia-admin-1';

export async function siapkanUji({ sandbox = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'jejakstok-uji-'));
  const app = buatApp({ dataDir: dir });
  const server = createServer(app);
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;

  // Klien dengan cookie sesinya sendiri (agar bisa menguji beberapa pengguna).
  function klien() {
    let cookie = '';
    return async function api(metode, path, data, { header = {} } = {}) {
      const res = await fetch(base + path, {
        method: metode,
        headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...header },
        body: data === undefined ? undefined : JSON.stringify(data),
      });
      const setCookie = res.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const teks = await res.text();
      let isi;
      try { isi = JSON.parse(teks); } catch { isi = teks; }
      return { status: res.status, isi, header: res.headers };
    };
  }

  const api = klien();
  await api('POST', '/api/setup', { username: 'admin', nama: 'Admin Uji', sandi: SANDI_ADMIN });
  if (sandbox) await api('PUT', '/api/mode', { mode: 'sandbox' });

  return {
    api,
    klien,
    base,
    app,
    db: () => app.gudang.db('sandbox'),
    utama: app.gudang.utama,
    async masukSebagai(username, sandi) {
      const k = klien();
      const r = await k('POST', '/api/masuk', { username, sandi });
      if (r.status !== 200) throw new Error(`Gagal masuk sebagai ${username}: ${r.status}`);
      return k;
    },
    tutup() {
      server.close();
      app.gudang.tutup();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
