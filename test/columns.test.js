const test = require('node:test'), assert = require('node:assert');
const U = require('./load')();
const plain = x => JSON.parse(JSON.stringify(x));

test('tabulate: labels first, unknown fields keep their API name, nested objects dotted', () => {
  const [main] = U.tabulate([{ Zed: 1, TaxInvoiceNumber: '010', Seller: { Name: 'PT A' }, TaxInvoiceDate: '0001-01-01T00:00:00' }], 'faktur', 'Faktur Keluaran');
  assert.deepStrictEqual(plain(main.columns.map(c => c.header)), ['Nomor Faktur Pajak', 'Tanggal Faktur Pajak', 'Zed', 'Seller.Name']);
  assert.strictEqual(main.rows[0].TaxInvoiceDate, ''); // Coretax "no date"
});

test('tabulate: list fields are kept on their own sheet, linked by row', () => {
  const sheets = U.tabulate([
    { TaxInvoiceNumber: 'A', Lines: [{ Item: 'x', Qty: 2 }, { Item: 'y', Qty: 1, Tags: ['t1'] }] },
    { TaxInvoiceNumber: 'B', Lines: [], Codes: ['k'] }
  ], 'faktur', 'Faktur');
  assert.deepStrictEqual(plain(sheets.map(s => s.name)), ['Faktur', 'Lines', 'Lines.Tags', 'Codes']);
  const lines = sheets[1];
  assert.deepStrictEqual(plain(lines.columns.map(c => c.header)), ['Baris Induk', 'Ref', 'No', 'Item', 'Qty']);
  assert.deepStrictEqual(plain(lines.rows.map(r => [r.__baris, r.__no, r.Item])), [[2, 1, 'x'], [2, 2, 'y']]);
  assert.deepStrictEqual(plain(sheets[2].rows.map(r => [r.__baris, r.__ref, r.Nilai])), [[2, '1#2', 't1']]);
  assert.deepStrictEqual(plain(sheets[3].rows.map(r => [r.__baris, r.Nilai])), [[3, 'k']]);
});
