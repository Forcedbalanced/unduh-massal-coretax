const test = require('node:test'), assert = require('node:assert');
const U = require('./load')();
const bytes = parts => { const n = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

// Read one stored entry back out of our own ZIP.
function entry(buf, name) {
  const v = new DataView(buf.buffer), dec = new TextDecoder();
  for (let p = 0; p + 30 < buf.length;) {
    if (v.getUint32(p, true) !== 0x04034b50) break;
    const size = v.getUint32(p + 18, true), ln = v.getUint16(p + 26, true), nm = dec.decode(buf.subarray(p + 30, p + 30 + ln));
    if (nm === name) return dec.decode(buf.subarray(p + 30 + ln, p + 30 + ln + size));
    p += 30 + ln + size;
  }
  return null;
}

test('xlsx: parts list, cell types, escaping', () => {
  const buf = bytes(U.xlsxParts([{ name: 'Faktur', columns: [{ key: 'a', header: 'NPWP' }, { key: 'b', header: 'DPP' }, { key: 'c', header: 'Tgl' }, { key: 'd', header: 'Teks' }],
    rows: [{ a: '0123456789012345', b: 1500000.5, c: '2026-03-05T00:00:00', d: 'A & <B> "c"\u0001' }] }]));
  const names = U.zipNamesFromBytes(buf);
  assert.deepStrictEqual([...names], ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']);
  const s = entry(buf, 'xl/worksheets/sheet1.xml');
  assert.match(s, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">0123456789012345<\/t>/); // NPWP stays text
  assert.match(s, /<c r="B2"><v>1500000.5<\/v><\/c>/);                                        // amount is a number
  assert.match(s, /<c r="C2" s="2"><v>46086<\/v><\/c>/);                                        // 2026-03-05 as a date
  assert.match(s, /A &amp; &lt;B&gt; &quot;c&quot;_x0001_/);
});

test('excelDate: only real, zone-less ISO dates', () => {
  assert.strictEqual(U.excelDate('2026-03-05').serial, 46086);
  assert.strictEqual(U.excelDate('2026-03-05T12:00:00').serial, 46086.5);
  assert.strictEqual(U.excelDate('2026-02-30'), null);
  assert.strictEqual(U.excelDate('2026-03-05T13:30:00+07:00').serial, 46086 + 13.5 / 24); // WIB kept as shown
  assert.strictEqual(U.excelDate('2026-03-05T00:00:00Z'), null);       // other zones stay text
  assert.strictEqual(U.excelDate('2026-03-05T00:00:00+08:00'), null);
  assert.strictEqual(U.excelDate('05/03/2026'), null);
});

test('xlsx: limits are errors, not silent cuts', () => {
  assert.throws(() => U.xlsxParts([{ name: 'x', columns: [{ key: 'a', header: 'a' }], rows: [{ a: 'x'.repeat(32768) }] }]), /32.767/);
  assert.throws(() => U.xlsxParts([{ name: 'x', columns: [{ key: 'a', header: 'a' }], rows: [{ a: NaN }] }]), /Angka tidak valid/);
});

test('sheetNames: Excel rules', () => {
  assert.deepStrictEqual([...U.sheetNames(['a/b', 'A/B', 'x'.repeat(40)])], ['a b', 'A B (2)', 'x'.repeat(31)]);
});

test('colName', () => { assert.deepStrictEqual([0, 25, 26, 701, 702].map(U.colName), ['A', 'Z', 'AA', 'ZZ', 'AAA']); });

test('zipNamesFromBytes: unreadable input is an error', () => {
  assert.throws(() => U.zipNamesFromBytes(new Uint8Array(100)), U.UserError);
});
