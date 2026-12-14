const test = require('node:test'), assert = require('node:assert');
const U = require('./load')();

test('monthRange: empty months = up to now this year, all twelve for a past year', () => {
  const now = new Date(2026, 4, 10);
  assert.deepStrictEqual({ ...U.monthRange('2026', '', now) }, { y: 2026, m1: 1, m2: 5, tag: '' });
  assert.deepStrictEqual({ ...U.monthRange('2025', '', now) }, { y: 2025, m1: 1, m2: 12, tag: '' });
  assert.deepStrictEqual({ ...U.monthRange('2026', '3', now) }, { y: 2026, m1: 3, m2: 3, tag: '_bulan_03' });
  assert.deepStrictEqual({ ...U.monthRange('2026', ' 1 - 3 ', now) }, { y: 2026, m1: 1, m2: 3, tag: '_bulan_01-03' });
});

test('monthRange: bad input is refused, not guessed', () => {
  for (const [y, m] of [['26', ''], ['2026x', ''], ['2026', '0'], ['2026', '13'], ['2026', '5-2'], ['2026', 'maret']])
    assert.throws(() => U.monthRange(y, m), U.UserError, y + ' / ' + m);
});

test('slipNoFromName: our own names, other years, and junk', () => {
  assert.strictEqual(U.slipNoFromName('2600ABC12 - PT X - 03-2026 - PT Y.pdf'), '2600ABC12');
  assert.strictEqual(U.slipNoFromName('folder/bukti 2512345AB final.pdf'), '2512345AB');
  assert.strictEqual(U.slipNoFromName('BP 2701234ZZ.pdf'), '2701234ZZ');
  assert.strictEqual(U.slipNoFromName('scan 123456789.pdf'), null);
  assert.strictEqual(U.slipNoFromName('notes.pdf'), null);
});

test('identity: the NPWP shared by every row; disagreement is said, not guessed', () => {
  const plain = x => JSON.parse(JSON.stringify(x));
  assert.deepStrictEqual(plain(U.identity([{ T: '0123456789012345', N: 'PT A' }, { T: '0123456789012345', N: 'PT A' }], 'T', 'N')), { npwp: '0123456789012345', name: 'PT A', note: '' });
  assert.deepStrictEqual(plain(U.identity([{ T: '0123456789012345', N: 'PT A' }, { T: '0123456789012345', N: 'PT A Tbk' }], 'T', 'N')), { npwp: '0123456789012345', name: null, note: '' });
  const two = U.identity([{ T: '1' }, { T: '2' }], 'T', 'N');
  assert.strictEqual(two.npwp, null); assert.match(two.note, /2 NPWP berbeda/);
  assert.strictEqual(U.identity([], 'T', 'N').note, '');
  assert.match(U.fileName('FakturKeluaran', 2026, '_bulan_03', 'xlsx', { npwp: '0123456789012345', name: 'PT A/B' }), /^FakturKeluaran_0123456789012345_PT-A-B_2026_bulan_03_diunduh_\d{4}-\d{2}-\d{2}\.xlsx$/);
});

test('fakturNoFromName: only names this tool saved', () => {
  assert.strictEqual(U.fakturNoFromName('x/04002500000000001 - PT A - 01-2025.pdf'), '04002500000000001');
  assert.strictEqual(U.fakturNoFromName('a_99-abc123-x-sss_aaaaaaa.pdf'), null);
  // Coretax's own download names (synthetic numbers, same shape as the real ones)
  assert.strictEqual(U.fakturNoFromName('OutputTaxInvoice-0a1b2c3d-1111-2222-3333-444455556666-0123456789012000-04002500000000001-0999999999999000.pdf'), '04002500000000001');
  assert.strictEqual(U.fakturNoFromName('InputTaxInvoice-0a1b2c3d-1111-2222-3333-444455556666-0999999999999000-04002500000000002-0123456789012000 (1).pdf'), '04002500000000002');
  assert.strictEqual(U.fakturNoFromName('OutputTaxInvoice-0a1b2c3d-1111-2222-3333-444455556666-0123456789012000.pdf'), null);
});
