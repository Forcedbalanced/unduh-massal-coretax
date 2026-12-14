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
