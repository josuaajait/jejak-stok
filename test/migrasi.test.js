import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { bukaDb } from '../src/db.js';

test('retur_penjualan yang merujuk penjualan_v1 (hasil migrasi lama) diperbaiki saat dibuka', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jejakstok-migrasi-'));
  const jalur = join(dir, 'lama.db');
  try {
    bukaDb(jalur).close();
    // Tiru kerusakan: referensi ke tabel yang sudah tidak ada.
    const mentah = new DatabaseSync(jalur);
    mentah.exec(`PRAGMA foreign_keys = OFF; DROP TABLE retur_penjualan;
      CREATE TABLE retur_penjualan (id INTEGER PRIMARY KEY AUTOINCREMENT,
        penjualan_id INTEGER NOT NULL UNIQUE REFERENCES "penjualan_v1"(id),
        alasan TEXT NOT NULL, waktu TEXT NOT NULL, oleh_id INTEGER, oleh_nama TEXT);`);
    mentah.close();

    const db = bukaDb(jalur);
    const sql = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'retur_penjualan'").get().sql;
    assert.ok(!sql.includes('penjualan_v1'));
    db.exec('DELETE FROM retur_penjualan; DELETE FROM penjualan;'); // dulu: "no such table: main.penjualan_v1"
    db.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
