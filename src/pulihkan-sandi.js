// Pemulihan darurat bila admin lupa kata sandi. Jalankan di komputer server:
//   npm run pulihkan-sandi -- <username>            (folder data bawaan: data)
//   npm run pulihkan-sandi -- <username> --data <folder>
// Mencetak sandi sementara yang wajib diganti saat masuk. Tercatat di jejak audit.
import { bukaDb } from './db.js';
import { pulihkanLewatKonsol } from './akun.js';
import { join } from 'node:path';

const argumen = process.argv.slice(2);
const iData = argumen.indexOf('--data');
const folder = iData >= 0 ? argumen[iData + 1] : 'data';
const username = argumen.find((a, i) => !a.startsWith('--') && i !== iData + 1);

if (!username) {
  console.error('Pemakaian: npm run pulihkan-sandi -- <username> [--data <folder>]');
  process.exit(1);
}
const db = bukaDb(join(folder, 'utama.db'));
db.mode = 'utama';
try {
  const sementara = pulihkanLewatKonsol(db, username);
  console.log(`Sandi sementara untuk ${username}: ${sementara}`);
  console.log('Masuk dengan sandi ini; aplikasi akan meminta sandi baru.');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  db.close();
}
