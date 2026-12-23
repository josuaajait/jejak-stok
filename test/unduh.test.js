import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { buatCsv, buatXlsx, namaUnduhan } from '../public/unduh.js';

const KOLOM = [['Produk', (b) => b.nama], ['Sisa', (b) => b.sisa]];
const BARIS = [{ nama: 'Salep <A> & "B"', sisa: 12 }, { nama: '=1+1', sisa: null }];

test('unduh: isi ZIP Excel utuh, angka tetap angka, dan teks aman', () => {
  const zip = Buffer.concat(buatXlsx(KOLOM, BARIS));
  const berkas = {};
  let i = 0;
  while (zip.readUInt32LE(i) === 0x04034b50) {
    const ukuran = zip.readUInt32LE(i + 18);
    const awal = i + 30 + zip.readUInt16LE(i + 26);
    const isi = zip.subarray(awal, awal + ukuran);
    assert.equal(zip.readUInt32LE(i + 14), crc32(isi));
    berkas[zip.toString('utf8', i + 30, awal)] = isi.toString('utf8');
    i = awal + ukuran;
  }
  assert.equal(zip.readUInt32LE(zip.length - 6), i, 'daftar isi menunjuk posisi yang benar');
  assert.equal(zip.readUInt16LE(zip.length - 12), Object.keys(berkas).length);
  const lembar = berkas['xl/worksheets/sheet1.xml'];
  assert.match(lembar, /<c r="B2"><v>12<\/v><\/c>/);
  assert.match(lembar, /Salep &lt;A&gt; &amp; "B"/);
  assert.match(lembar, /<c r="A3" t="inlineStr"><is><t xml:space="preserve">=1\+1</);
  assert.doesNotMatch(lembar, /r="B3"/);
});

test('unduh: CSV tetap memakai titik koma dan nama berkas sandbox dibedakan', () => {
  assert.equal(buatCsv(KOLOM, BARIS), '\ufeff"Produk";"Sisa"\r\n"Salep <A> & ""B""";"12"\r\n"=1+1";""');
  assert.equal(namaUnduhan('penjualan-x', 'xlsx', 'sandbox'), 'SANDBOX-penjualan-x.xlsx');
  assert.equal(namaUnduhan('penjualan-x', 'csv', 'utama'), 'penjualan-x.csv');
});
