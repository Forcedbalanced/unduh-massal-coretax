/* Unduh Massal Coretax — Coretax API records → Excel sheets.
   Labelled fields come first, in the order below; every other field keeps its API name and
   follows. Nothing is dropped: list fields (e.g. faktur lines) go to their own sheet, linked to
   the main sheet by its Excel row number. */
(function (U) {
  'use strict';

  // API field → Excel header, in the order the columns appear. Taken from captures of the real
  // replies (14 Dec 2026). Faktur amount/number headers use Coretax's Excel-export wording as
  // AutoBuku's PPN parser already reads it; the rest are plain Indonesian labels.
  // Fields not listed keep their API name and follow these.
  U.LABELS = {
    faktur: {
      TaxInvoiceNumber: 'Nomor Faktur Pajak',
      TaxInvoiceDate: 'Tanggal Faktur Pajak',
      TaxInvoicePeriod: 'Kode Masa Pajak',      // TD.007MM
      TaxInvoiceYear: 'Tahun Pajak',
      TaxInvoiceCode: 'Kode Transaksi',          // TD.003xx = kode transaksi xx
      TaxInvoiceStatus: 'Status Faktur',
      SellerTIN: 'NPWP Penjual',
      SellerTaxpayerName: 'Nama Penjual',
      BuyerTIN: 'NPWP Pembeli',
      // Coretax masks BuyerTaxpayerName with '*' (seen in captures, 14 Dec 2026); ...Clear is the real
      // name, the one printed on the faktur PDF.
      BuyerTaxpayerNameClear: 'Nama Pembeli',
      BuyerTaxpayerName: 'Nama Pembeli (disamarkan Coretax)',
      SellingPrice: 'Harga Jual/Penggantian/DPP',
      OtherTaxBase: 'DPP Nilai Lain/DPP',
      VAT: 'PPN',
      STLG: 'PPnBM',
      Reference: 'Referensi',
      PeriodCredit: 'Masa Pengkreditan',
      YearCredit: 'Tahun Pengkreditan',
      InputInvoiceStatus: 'Status Faktur Masukan',
      ESignStatus: 'Status Tanda Tangan',
      Signer: 'Penandatangan'
    },
    bukuBesar: {
      BulanPosting: 'Bulan Posting',
      PostingDate: 'Tanggal Posting',
      TransactionDate: 'Tanggal Transaksi',
      TransactionNumber: 'Nomor Transaksi',
      TransactionType: 'Debit/Kredit',
      AccountingTypeCode: 'Jenis Transaksi',
      AccountingTypeDetailCode: 'Rincian Jenis Transaksi',
      RevenueCode: 'Kode Akun Pajak (KAP)',
      PaymentCode: 'Kode Jenis Setoran (KJS)',
      PeriodCode: 'Kode Masa Pajak',             // MMMMYYYY
      Amount: 'Jumlah',
      AmountLeft: 'Sisa',
      CurrencyCode: 'Mata Uang',
      PaymentDueDate: 'Jatuh Tempo',
      ReferenceType: 'Jenis Referensi',
      ReferenceNumber: 'Nomor Referensi',
      Reference: 'Referensi',
      IsCancelled: 'Dibatalkan',
      TaxpayerTIN: 'NPWP',
      TaxpayerName: 'Nama Wajib Pajak'
    },
    buktiPotong: {
      Jenis: 'Jenis',
      MasaPajak: 'Masa Pajak',
      TahunPajak: 'Tahun Pajak',
      WithholdingSlipsNumber: 'Nomor Bukti Potong',
      WithholdingSlipsDate: 'Tanggal Bukti Potong',
      WithholdingSlipsStatus: 'Status',
      EmployerNik: 'NPWP Pemotong',
      EmployerName: 'Nama Pemotong',
      TaxIdentificationNumber: 'NPWP Penerima',
      Name: 'Nama Penerima',
      TaxArticle: 'Pasal',
      TaxObjectCode: 'Kode Objek Pajak',
      TaxBase: 'DPP',
      TaxRate: 'Tarif',                          // unit unconfirmed: every captured slip had 0
      IncomeTax: 'PPh',
      IncomeTaxStatus: 'Status PPh',
      DocumentType: 'Jenis Dokumen Dasar',
      DocumentNumber: 'Nomor Dokumen Dasar',
      DocumentDate: 'Tanggal Dokumen Dasar',
      IsReportedToTaxReturn: 'Sudah Dilaporkan di SPT'
    }
  };

  // Coretax writes "no date" as 0001-01-01. Shown as an empty cell (as v1.0 did).
  const NO_DATE = /^0001-01-01/;
  const norm = v => (typeof v === 'string' && NO_DATE.test(v)) ? '' : v;

  /** Split one record into flat fields and list fields. */
  function flatten(o, prefix, flat, lists) {
    for (const k of Object.keys(o)) {
      const v = o[k], path = prefix ? prefix + '.' + k : k;
      if (Array.isArray(v)) { if (v.length) lists.push({ path: path, items: v }); }
      else if (v && typeof v === 'object') flatten(v, path, flat, lists);
      else flat[path] = norm(v);
    }
    return { flat: flat, lists: lists };
  }
  U.flatten = o => flatten(o, '', {}, []);

  function columnsFor(rows, labels, lead) {
    const seen = new Set(), order = [];
    lead.forEach(k => { seen.add(k); order.push(k); });
    Object.keys(labels).forEach(k => { if (!seen.has(k) && rows.some(r => k in r)) { seen.add(k); order.push(k); } });
    rows.forEach(r => Object.keys(r).forEach(k => { if (!seen.has(k)) { seen.add(k); order.push(k); } }));
    const used = new Set();
    return order.map(k => {
      let h = labels[k] || k, n = 2;
      while (used.has(h)) h = (labels[k] || k) + ' (' + n++ + ')';
      used.add(h);
      return { key: k, header: h };
    });
  }

  /**
   * records → [main sheet, ...one sheet per list field].
   * kind: a key of U.LABELS. mainName: the main sheet's name.
   */
  U.tabulate = function (records, kind, mainName) {
    const labels = U.LABELS[kind] || {};
    const main = [], detail = {};
    records.forEach((rec, i) => {
      const f = U.flatten(rec);
      main.push(f.flat);
      const parentRow = i + 2; // Excel row of this record in the main sheet
      const walk = (lists, ref) => lists.forEach(L => {
        const bucket = detail[L.path] || (detail[L.path] = []);
        L.items.forEach((it, j) => {
          const row = { __baris: parentRow, __ref: ref, __no: j + 1 };
          if (it && typeof it === 'object' && !Array.isArray(it)) {
            const g = U.flatten(it);
            Object.assign(row, g.flat);
            walk(g.lists.map(x => ({ path: L.path + '.' + x.path, items: x.items })), ref + '#' + (j + 1));
          } else if (Array.isArray(it)) {
            walk([{ path: L.path + '[]', items: it }], ref + '#' + (j + 1));
          } else row.Nilai = norm(it);
          bucket.push(row);
        });
      });
      walk(f.lists, String(i + 1));
    });
    const sheets = [{ name: mainName, columns: columnsFor(main, labels, []), rows: main }];
    Object.keys(detail).forEach(path => {
      const rows = detail[path];
      const cols = columnsFor(rows, { __baris: 'Baris Induk', __ref: 'Ref', __no: 'No' }, ['__baris', '__ref', '__no']);
      sheets.push({ name: path, columns: cols, rows: rows });
    });
    return sheets;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
