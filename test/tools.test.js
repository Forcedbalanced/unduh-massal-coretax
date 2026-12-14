// End-to-end runs of the three tools against a fake Coretax (no browser, no network).
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILES = ['util.js', 'zip.js', 'xlsx.js', 'columns.js', 'hooks.js', 'api.js', 'report.js', 'tools/faktur.js', 'tools/buku-besar.js', 'tools/bukti-potong.js'];

function setup(server) {
  const downloads = [];
  class XHR { open() { } setRequestHeader() { } send() { } addEventListener() { } }
  const ctx = {
    TextEncoder, TextDecoder, Blob, atob, console, Date, URL: Object.assign(function (u, b) { return new URL(u, b); }, { createObjectURL: b => { downloads.push(b); return 'blob:x'; }, revokeObjectURL() { } }),
    setTimeout: (f) => setImmediate(f), XMLHttpRequest: XHR, location: { href: 'https://coretaxdjp.pajak.go.id/x', pathname: '/x' },
    fetch: async (url, op) => { const r = server(url, JSON.parse(op.body)); return { status: r.status || 200, text: async () => typeof r === 'string' ? r : JSON.stringify(r.json || r) }; },
    document: { querySelectorAll: () => [], querySelector: () => null, createElement: () => { const a = { click() { downloads[downloads.length - 1].name = a.download; }, remove() { } }; return a; }, body: { appendChild() { } } }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx, { filename: f });
  const U = ctx.__umc;
  U.status = () => { };
  U.sleep = async () => { };
  U.ui = { year: { value: '2025' }, months: { value: '1-2' }, have: new Set() };
  return { U, ctx, downloads };
}
// The page sends its own list request once; the hook remembers it.
const prime = async (ctx, ep, body) => { await ctx.window.fetch('https://coretaxdjp.pajak.go.id' + ep, { method: 'POST', headers: { Authorization: 'x' }, body: JSON.stringify(body) }); };
const period = b => (b.Filters.find(f => f.PropertyName === 'TaxInvoicePeriod') || {}).Value;

test('faktur: per month, sorted, duplicates removed, one xlsx', async () => {
  const data = { 'TD.00701': [{ RecordId: 1, TaxInvoiceNumber: 'B', TaxInvoiceDate: '2025-01-09', TaxInvoicePeriod: 'TD.00701' }, { RecordId: 1, TaxInvoiceNumber: 'B', TaxInvoiceDate: '2025-01-09', TaxInvoicePeriod: 'TD.00701' }],
    'TD.00702': [{ RecordId: 2, TaxInvoiceNumber: 'A', TaxInvoiceDate: '2025-02-01', TaxInvoicePeriod: 'TD.00702' }] };
  const { U, ctx, downloads } = setup((url, b) => ({ IsSuccessful: true, Payload: { Data: data[period(b)] || [], TotalRecords: (data[period(b)] || []).length } }));
  await prime(ctx, U.EP.pk, { Filters: [] });
  const msg = await U.toolFaktur('pk');
  assert.match(msg, /Selesai: 2 faktur/);
  assert.match(msg, /1 baris ganda/);
  assert.strictEqual(downloads.length, 1);
  assert.match(downloads[0].name, /^FakturKeluaran_2025_bulan_01-02_diunduh_.*\.xlsx$/);
});

test('faktur: a renamed field stops the run and saves nothing', async () => {
  const { U, ctx, downloads } = setup(() => ({ Payload: { Data: [{ RecordId: 1, InvoiceNo: 'x', TaxInvoiceDate: '2025-01-01' }] } }));
  await prime(ctx, U.EP.pk, { Filters: [] });
  await assert.rejects(U.toolFaktur('pk'), e => e.name === 'BreakError' && e.info.missing.join() === 'TaxInvoiceNumber');
  assert.strictEqual(downloads.length, 0);
});

test('faktur: rows with no masa and no date are refused, not dropped', async () => {
  const { U, ctx, downloads } = setup(() => ({ Payload: { Data: [{ RecordId: 1, TaxInvoiceNumber: 'N1', TaxInvoiceDate: null }] } }));
  await prime(ctx, U.EP.pk, { Filters: [] });
  await assert.rejects(U.toolFaktur('pk'), /N1/);
  assert.strictEqual(downloads.length, 0);
});

test('faktur: logged out (HTML reply) is a session error', async () => {
  const { U, ctx } = setup(() => '<html>login</html>');
  await prime(ctx, U.EP.pk, { Filters: [] });
  await assert.rejects(U.toolFaktur('pk'), e => e.name === 'SessionError');
});

test('buku besar: falls back to TransactionDate and says so', async () => {
  const { U, ctx, downloads } = setup((url, b) => ({ Payload: { Data: b.Filters.some(f => f.PropertyName === 'TransactionDate') ? [{ RecordId: Math.random() }] : [] } }));
  await prime(ctx, U.EP.gl, { Filters: [] });
  const msg = await U.toolBukuBesar();
  assert.match(msg, /TransactionDate \(berdasarkan PostingDate tidak ada data/);
  assert.strictEqual(downloads.length, 1);
});

test('buku besar: more than the page cap is an error, not a silent cut', async () => {
  const full = Array.from({ length: 5000 }, () => ({}));
  let n = 0;
  const { U, ctx } = setup(() => ({ Payload: { Data: full.map(() => ({ RecordId: n++ })) } }));
  await prime(ctx, U.EP.gl, { Filters: [] });
  await assert.rejects(U.toolBukuBesar(), /lebih dari 300000 baris/);
});

test('bukti potong: a refused type is listed at the top, the rest is saved', async () => {
  const { U, ctx, downloads } = setup((url, b) => b.WithholdingType === 'EBUPOTBP26'
    ? { IsSuccessful: false, Message: 'Tidak terdaftar' }
    : { IsSuccessful: true, Payload: { Data: b.WithholdingType === 'EBUPOTBPU' ? [{ RecordId: (b.Filters.at(-1) || {}).Value, WithholdingSlipsNumber: '2500AAA11' }] : [] } });
  await prime(ctx, U.EP.bp, { Filters: [], WithholdingType: 'EBUPOTBPU' });
  const msg = await U.toolBuktiPotongXlsx();
  assert.match(msg, /^Selesai: 2 bukti potong/);
  assert.match(msg, /PERHATIAN: Coretax menolak 2 permintaan[\s\S]*- BP26 bulan 01, 02: Coretax menolak: Tidak terdaftar/);
  assert.strictEqual(downloads.length, 1);
});
