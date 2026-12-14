// End-to-end runs of the three tools against a fake Coretax (no browser, no network).
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILES = ['util.js', 'zip.js', 'xlsx.js', 'columns.js', 'hooks.js', 'api.js', 'report.js', 'pdf-zip.js', 'tools/faktur.js', 'tools/faktur-pdf.js', 'tools/buku-besar.js', 'tools/bukti-potong.js'];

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
  U.ui = { year: { value: '2025' }, months: { value: '1-2' }, have: { bp: new Set(), pk: new Set(), pm: new Set() } };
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

const PDF = Buffer.from('%PDF-1.4 fake').toString('base64');
const zipNames = async (U, blob) => [...U.zipNamesFromBytes(new Uint8Array(await blob.arrayBuffer()))];
const fk = (n, m, extra) => Object.assign({ RecordId: 'r' + n, AggregateIdentifier: 'a' + n, DocumentFormAggregateIdentifier: 'd' + n, TaxInvoiceNumber: '0400250000000000' + n,
  TaxInvoiceDate: '2025-0' + m + '-05T00:00:00+07:00', TaxInvoicePeriod: 'TD.0070' + m, LastUpdatedDate: '2025-0' + m + '-06T10:11:12+07:00', TaxInvoiceStatus: 'APPROVED',
  SellerTaxpayerAggregateIdentifier: 'seller', BuyerTaxpayerAggregateIdentifier: 'buyer', SellerTIN: '0123456789012345', SellerTaxpayerName: 'PT KITA', BuyerTIN: '0999999999999999', BuyerTaxpayerName: 'PT P****** ' + n, BuyerTaxpayerNameClear: 'PT PEMBELI ' + n }, extra);

test('faktur PDF: request rebuilt from the row, one ZIP with PDFs and the list; skips what you have', async () => {
  const sent = [];
  const rows = { 'TD.00701': [fk(1, 1), fk(2, 1, { DocumentFormAggregateIdentifier: null })], 'TD.00702': [fk(3, 2), fk(4, 2)] };
  const { U, ctx, downloads } = setup((url, b) => {
    if (url.includes('download-invoice-document')) { sent.push({ url, b }); return b.LetterNumber.endsWith('4') ? { Payload: { Message: { FileIsReady: false } } } : { Payload: { Message: { Data: PDF } } }; }
    const d = rows[period(b)] || []; return { Payload: { Data: d, TotalRecords: d.length } };
  });
  await prime(ctx, U.EP.pk, { Filters: [] });
  U.ui.have.pk = new Set(['04002500000000003']);
  const msg = await U.toolFakturPdf('pk');
  assert.strictEqual(sent.length, 5, 'faktur 1 once, 4 four times (never ready), 2 never (no document id), 3 skipped');
  assert.match(sent[0].url, /^https:\/\/coretaxdjp\.pajak\.go\.id\/api\/DownloadInvoice\/download-invoice-document$/);
  assert.deepStrictEqual(sent[0].b, { EInvoiceRecordIdentifier: 'r1', EInvoiceAggregateIdentifier: 'a1', DocumentAggregateIdentifier: 'd1', TaxpayerAggregateIdentifier: 'seller',
    LetterNumber: '04002500000000001', DocumentDate: '2025-01-06T10:11:12', EInvoiceMenuType: 'Outgoing', TaxInvoiceStatus: 'APPROVED' });
  assert.match(msg, /PERHATIAN: 2 PDF gagal/);
  assert.match(msg, /Selesai: 1 PDF faktur/);
  assert.match(msg, /1 dilewati/);
  assert.strictEqual(downloads.length, 1);
  assert.match(downloads[0].name, /^FakturKeluaranPDF_0123456789012345_PT-KITA_2025_bulan_01-02_baru_diunduh_.*\.zip$/);
  assert.deepStrictEqual(await zipNames(U, downloads[0]), ['04002500000000001 - PT PEMBELI 1 - 01-2025.pdf', '_DAFTAR_FAKTUR_KELUARAN.xlsx', '_DAFTAR_FAKTUR_KELUARAN_SEMUA.xlsx']);
});

test('faktur PDF: a missing id field stops before any download', async () => {
  const { U, ctx, downloads } = setup((url, b) => { const r = fk(1, 1); delete r.AggregateIdentifier; return { Payload: { Data: period(b) === 'TD.00701' ? [r] : [] } }; });
  await prime(ctx, U.EP.pk, { Filters: [] });
  await assert.rejects(U.toolFakturPdf('pk'), e => e.name === 'BreakError' && e.info.missing.join() === 'AggregateIdentifier');
  assert.strictEqual(downloads.length, 0);
});

test('faktur PDF: a big run is split into several ZIPs, each saved when complete', async () => {
  let n = 0;
  const { U, ctx, downloads } = setup((url, b) => url.includes('download-invoice-document')
    ? { Payload: { Message: { Data: PDF } } }
    : { Payload: { Data: period(b) === 'TD.00701' ? Array.from({ length: 5 }, () => fk(++n, 1)) : [] } });
  U.PDF_PART_SIZE = 2;
  await prime(ctx, U.EP.pm, { Filters: [] });
  const msg = await U.toolFakturPdf('pm');
  assert.strictEqual(downloads.length, 3);
  assert.deepStrictEqual(downloads.map(d => d.name.replace(/_diunduh_.*/, '')), ['FakturMasukanPDF_0999999999999999_2025_bulan_01-02_bagian-01-dari-03',
    'FakturMasukanPDF_0999999999999999_2025_bulan_01-02_bagian-02-dari-03', 'FakturMasukanPDF_0999999999999999_2025_bulan_01-02_bagian-03-dari-03']);
  assert.deepStrictEqual((await zipNames(U, downloads[0])).length, 3);           // 2 PDFs + its list
  assert.ok((await zipNames(U, downloads[2])).includes('_DAFTAR_FAKTUR_MASUKAN_SEMUA.xlsx'));
  assert.match(msg, /Selesai: 5 PDF faktur disimpan di 3 ZIP/);
  assert.match(msg, /Pastikan ke-3 ZIP ada/);
});

test('faktur PDF: a session that ends mid-run keeps the saved parts and says which', async () => {
  let n = 0, calls = 0;
  const { U, ctx, downloads } = setup((url, b) => url.includes('download-invoice-document')
    ? (++calls > 2 ? { status: 401 } : { Payload: { Message: { Data: PDF } } })
    : { Payload: { Data: period(b) === 'TD.00701' ? Array.from({ length: 5 }, () => fk(++n, 1)) : [] } });
  U.PDF_PART_SIZE = 2;
  await prime(ctx, U.EP.pk, { Filters: [] });
  await assert.rejects(U.toolFakturPdf('pk'), e => e.name === 'SessionError' && /1 dari 3 bagian sudah tersimpan: FakturKeluaranPDF_.*bagian-01-dari-03/.test(e.message));
  assert.strictEqual(downloads.length, 1);
});

test('bukti potong PDF: still works on the shared PDF code', async () => {
  const sent = [];
  const { U, ctx, downloads } = setup((url, b) => {
    if (url.includes('download-pdf-document')) { sent.push(b); return { Payload: { Message: { Data: PDF } } }; }
    return { IsSuccessful: true, Payload: { Data: b.WithholdingType === 'EBUPOTBPU' && (b.Filters.at(-1) || {}).Value === '01012025' ? [{ RecordId: 'r1', WithholdingSlipsNumber: '2500AAA11', DocumentFormAggregateIdentifier: 'd1', Name: 'PT KITA', TaxIdentificationNumber: '0123456789012345', EmployerName: 'PT POTONG' }] : [] } };
  });
  await prime(ctx, U.EP.bp, { Filters: [], WithholdingType: 'EBUPOTBPU', TaxpayerAggregateIdentifier: 'tp' });
  const msg = await U.toolBuktiPotongPdf();
  assert.match(msg, /Selesai: 1 PDF/);
  assert.strictEqual(sent[0].EbupotType, 'EBUPOTBPU');
  assert.deepStrictEqual(await zipNames(U, downloads[0]), ['2500AAA11 - PT KITA - 01-2025 - PT POTONG.pdf', '_DAFTAR_BUKTI_POTONG.xlsx', '_DAFTAR_BUKTI_POTONG_SEMUA.xlsx']);
});

test('faktur: buyer names come from the unmasked field, in the sheet, the PDF names and the file name', async () => {
  const { U, ctx, downloads } = setup((url, b) => url.includes('download-invoice-document')
    ? { Payload: { Message: { Data: PDF } } }
    : { Payload: { Data: period(b) === 'TD.00701' ? [fk(1, 1)] : [] } });
  await prime(ctx, U.EP.pm, { Filters: [] });
  await U.toolFaktur('pm');
  assert.match(downloads[0].name, /^FakturMasukan_0999999999999999_PT-PEMBELI-1_2025/);
  const [main] = U.tabulate([fk(1, 1)], 'faktur', 'x');
  const h = main.columns.map(c => c.header);
  assert.ok(h.indexOf('Nama Pembeli') >= 0 && main.columns[h.indexOf('Nama Pembeli')].key === 'BuyerTaxpayerNameClear');
  await prime(ctx, U.EP.pk, { Filters: [] });
  await U.toolFakturPdf('pk');
  assert.ok((await zipNames(U, downloads[1])).includes('04002500000000001 - PT PEMBELI 1 - 01-2025.pdf'));
});
