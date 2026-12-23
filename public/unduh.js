// Unduh tabel sebagai CSV atau Excel. kolom: [[judul, fn(baris)]]; baris: array objek.
const teksXml = (v) => String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function buatCsv(kolom, baris) {
  const sel = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  return '\ufeff' + [kolom.map(([j]) => sel(j)).join(';'), ...baris.map((b) => kolom.map(([, f]) => sel(f(b))).join(';'))].join('\r\n');
}

function crc32(byte) {
  let c = -1;
  for (const b of byte) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ -1) >>> 0;
}

// Berkas .xlsx adalah ZIP berisi XML. Isinya disimpan tanpa kompresi agar tidak perlu pustaka.
function buatZip(berkas) {
  const enc = new TextEncoder();
  const angka = (...pasangan) => pasangan.flatMap(([n, lebar]) => Array.from({ length: lebar }, (_, i) => (n >>> (8 * i)) & 255));
  const bagian = [];
  const daftar = [];
  let posisi = 0;
  for (const [nama, isi] of Object.entries(berkas)) {
    const n = enc.encode(nama);
    const d = enc.encode(isi);
    // versi, tanda, metode 0, jam, tanggal 1 Jan 1980, crc, ukuran, ukuran, panjang nama, tambahan
    const info = angka([20, 2], [0, 2], [0, 2], [0, 2], [0x21, 2], [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]);
    bagian.push(Uint8Array.from([...angka([0x04034b50, 4]), ...info]), n, d);
    daftar.push(Uint8Array.from([...angka([0x02014b50, 4], [20, 2]), ...info, ...angka([0, 2], [0, 2], [0, 2], [0, 4], [posisi, 4])]), n);
    posisi += 30 + n.length + d.length;
  }
  const jumlah = daftar.length / 2;
  const ukuran = daftar.reduce((a, x) => a + x.length, 0);
  return [...bagian, ...daftar, Uint8Array.from(angka([0x06054b50, 4], [0, 2], [0, 2], [jumlah, 2], [jumlah, 2], [ukuran, 4], [posisi, 4], [0, 2]))];
}

// shortcut: paling banyak 26 kolom (A–Z), tambah huruf ganda bila ada laporan yang lebih lebar.
export function buatXlsx(kolom, baris) {
  const isi = [kolom.map(([j]) => j), ...baris.map((b) => kolom.map(([, f]) => f(b)))];
  const sel = (v, k, r) => {
    const alamat = `${String.fromCharCode(65 + k)}${r + 1}`;
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return `<c r="${alamat}"><v>${v}</v></c>`;
    return `<c r="${alamat}" t="inlineStr"${r ? '' : ' s="1"'}><is><t xml:space="preserve">${teksXml(v)}</t></is></c>`;
  };
  const lebar = kolom.map((_, k) => Math.min(50, Math.max(...isi.map((b) => String(b[k] ?? '').length)) + 2));
  const kepala = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const ns = 'http://schemas.openxmlformats.org';
  const jenis = `application/vnd.openxmlformats-officedocument.spreadsheetml`;
  return buatZip({
    '[Content_Types].xml': `${kepala}<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${jenis}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${jenis}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${jenis}.styles+xml"/></Types>`,
    '_rels/.rels': `${kepala}<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${kepala}<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${ns}/officeDocument/2006/relationships"><sheets><sheet name="Laporan" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${kepala}<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${ns}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${kepala}<styleSheet xmlns="${ns}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${kepala}<worksheet xmlns="${ns}/spreadsheetml/2006/main"><cols>${lebar.map((l, k) => `<col min="${k + 1}" max="${k + 1}" width="${l}" customWidth="1"/>`).join('')}</cols><sheetData>${isi.map((b, r) => `<row r="${r + 1}">${b.map((v, k) => sel(v, k, r)).join('')}</row>`).join('')}</sheetData></worksheet>`,
  });
}

const TIPE = {
  csv: { mime: 'text/csv;charset=utf-8', buat: (kolom, baris) => [buatCsv(kolom, baris)] },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buat: buatXlsx },
};

// Berkas dari sandbox diberi awalan supaya tidak tertukar dengan laporan asli.
export const namaUnduhan = (nama, tipe, mode) => `${mode === 'sandbox' ? 'SANDBOX-' : ''}${nama}.${tipe}`;

export function unduhTabel(tipe, { nama, kolom, baris }) {
  const url = URL.createObjectURL(new Blob(TIPE[tipe].buat(kolom, baris), { type: TIPE[tipe].mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: namaUnduhan(nama, tipe, document.documentElement.dataset.mode) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
