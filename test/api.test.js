const test = require('node:test'), assert = require('node:assert');
const U = require('./load')();

test('parseReply: session, HTTP and non-JSON answers', () => {
  assert.throws(() => U.parseReply(401, '', 's'), U.SessionError);
  assert.throws(() => U.parseReply(200, '<!DOCTYPE html><html>', 's'), U.SessionError);
  assert.throws(() => U.parseReply(500, '{}', 's'), U.BreakError);
  assert.throws(() => U.parseReply(200, 'nope', 's'), U.BreakError);
  assert.strictEqual(U.parseReply(200, '{"a":1}', 's').a, 1);
});

test('listOf: a changed reply stops the run instead of giving an empty file', () => {
  assert.throws(() => U.listOf({ Payload: {} }, 's', []), e => e instanceof U.BreakError && e.info.missing[0] === 'Payload.Data');
  assert.throws(() => U.listOf({ IsSuccessful: false, Message: 'x' }, 's', []), U.RefusedError);
  assert.throws(() => U.listOf({ Payload: { Data: [{ A: 1 }] } }, 's', ['A', 'B']), e => e instanceof U.BreakError && e.info.missing.join() === 'B');
  const L = U.listOf({ Payload: { Data: [], TotalRecords: 0 } }, 's', ['A']);
  assert.strictEqual(L.rows.length, 0); assert.strictEqual(L.total, 0);
});

test('report: no taxpayer data survives the mask', () => {
  const m = U.mask('NPWP 0123456789012345 faktur 04002600012345678 slip 2600ABC12 Rp 1.500.000 id 3f2b1c4d-1111-2222-3333-444455556666 a@b.co /e-faktur/output-tax');
  assert.doesNotMatch(m, /\d{5,}|2600ABC12|3f2b|a@b/);
  assert.match(m, /\/e-faktur\/output-tax/);
  const t = U.reportText({ tool: 'Faktur Keluaran', error: new U.BreakError('Kolom hilang 0123456789012345', { step: 'Faktur 2026-03', missing: ['TaxInvoiceDate'] }) }, '/x', 'UA');
  assert.match(t, /Kolom yang hilang: TaxInvoiceDate/);
  assert.doesNotMatch(t, /0123456789012345/);
});

test('feature request: a template with no taxpayer data', () => {
  const t = U.requestText('/e-faktur/output-tax/3f2b1c4d-1111-2222-3333-444455556666');
  assert.match(t, /Halaman Coretax yang ingin diunduh/);
  assert.match(t, /Versi: /);
  assert.doesNotMatch(t, /3f2b1c4d/);
});
