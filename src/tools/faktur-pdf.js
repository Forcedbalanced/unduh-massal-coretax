/* Unduh Massal Coretax — Faktur Keluaran / Masukan PDFs into one ZIP.
   The request is the one Coretax's own "unduh" button sends, rebuilt from each list row
   (field mapping confirmed against captures of the real page, 14 Dec 2026). */
(function (U) {
  'use strict';
  const p2 = U.p2;
  const PDF_EP = '/api/DownloadInvoice/download-invoice-document';
  // Fields the PDF request is built from; checked before any download starts.
  const NEEDED = ['RecordId', 'AggregateIdentifier', 'DocumentFormAggregateIdentifier', 'TaxInvoiceNumber', 'LastUpdatedDate', 'TaxInvoiceStatus'];
  const COLS = ['Masa Pajak', 'Nomor Faktur Pajak', 'Tanggal Faktur Pajak', 'NPWP Lawan Transaksi', 'Nama Lawan Transaksi', 'DPP', 'PPN', 'Status Faktur', 'Nama File', 'Status', 'Keterangan'];

  U.toolFakturPdf = async function (key) {
    const pk = key === 'pk', R = U.monthRange(U.ui.year.value, U.ui.months.value), y = R.y;
    const L = await U.listFaktur(key, R), have = U.ui.have[key];
    if (!L.all.length) return 'Tidak ada faktur di periode ini.' + L.body;
    const missing = NEEDED.concat([pk ? 'SellerTaxpayerAggregateIdentifier' : 'BuyerTaxpayerAggregateIdentifier']).filter(k => !(k in L.all[0]));
    if (missing.length) throw new U.BreakError('Kolom untuk mengunduh PDF hilang dari balasan Coretax: ' + missing.join(', ') + '.', { step: L.jenis + ' PDF', missing: missing });

    const lawanTin = pk ? 'BuyerTIN' : 'SellerTIN', lawanName = pk ? 'BuyerTaxpayerName' : 'SellerTaxpayerName';
    const cells = o => [p2(U.fakturMonth(o)) + '-' + y, o.TaxInvoiceNumber, String(o.TaxInvoiceDate || '').slice(0, 10), o[lawanTin], o[lawanName], o.OtherTaxBase, o.VAT, o.TaxInvoiceStatus];
    const isHave = o => have.has(String(o.TaxInvoiceNumber));
    const skipped = L.all.filter(isHave), todo = L.all.filter(o => !isHave(o));
    if (!todo.length) return 'Tidak ada yang baru: semua ' + L.all.length + ' faktur di periode ini sudah ada di file yang Anda pilih.' + L.body;
    U.checkPdfCount(todo.length);

    const jobs = todo.map(o => ({
      name: o.TaxInvoiceNumber + ' - ' + (o[lawanName] || '') + ' - ' + p2(U.fakturMonth(o)) + '-' + y,
      why: o.DocumentFormAggregateIdentifier ? '' : 'Coretax tidak memberi id dokumen PDF',
      cells: cells(o),
      body: {
        EInvoiceRecordIdentifier: o.RecordId,
        EInvoiceAggregateIdentifier: o.AggregateIdentifier,
        DocumentAggregateIdentifier: o.DocumentFormAggregateIdentifier,
        TaxpayerAggregateIdentifier: pk ? o.SellerTaxpayerAggregateIdentifier : o.BuyerTaxpayerAggregateIdentifier,
        LetterNumber: o.TaxInvoiceNumber,
        DocumentDate: String(o.LastUpdatedDate || '').slice(0, 19),
        EInvoiceMenuType: pk ? 'Outgoing' : 'Input',
        TaxInvoiceStatus: o.TaxInvoiceStatus
      }
    }));
    const root = L.tpl.url.slice(0, L.tpl.url.indexOf(U.EP[key]));
    const D = await U.downloadPdfs(root + PDF_EP, L.tpl.headers, jobs, L.jenis);

    const log = skipped.map(o => cells(o).concat(['', 'SUDAH ADA', 'dilewati, PDF ini sudah Anda punya'])).concat(D.log);
    log.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
    const zn = U.fileName(pk ? 'FakturKeluaranPDF' : 'FakturMasukanPDF', y, R.tag + (skipped.length ? '_baru' : ''), 'zip', L.who);
    await U.saveZipWithList(zn, D.files, pk ? 'FAKTUR_KELUARAN' : 'FAKTUR_MASUKAN', COLS, log);
    return L.head + (D.failed ? 'PERHATIAN: ' + D.failed + ' PDF gagal diunduh, lihat daftar di dalam ZIP. Jalankan lagi untuk bulan itu saja (pilih ZIP ini agar yang sudah ada dilewati).\n\n' : '') +
      'Selesai: ' + D.files.length + ' PDF faktur disimpan di ' + zn + (skipped.length ? '\n(' + skipped.length + ' dilewati karena sudah Anda punya)' : '') + L.body;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
