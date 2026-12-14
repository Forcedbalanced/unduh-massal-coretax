/* Unduh Massal Coretax — faktur item lines (rincian barang/jasa).
   One "view" request per faktur, the one Coretax makes when a faktur is opened (request mapping
   confirmed against a capture; lines and totals checked against two faktur PDFs, 14 Dec 2026). */
(function (U) {
  'use strict';
  const p2 = U.p2, WORKERS = 2, TRIES = 3;
  const VIEW = { pk: '/api/outputinvoice/view', pm: '/api/inputinvoice/view' };
  const UNITS = '/referencedata/api/currentreferencedata/id-ID/EINVOICE_UNIT_MEASUREMENT';
  // Coretax sends this for every faktur it opens; where the page takes it from is unknown. A faktur
  // that needs another value comes back refused and is listed under Gagal, never skipped silently.
  const VAT_STATUS = 'VAT_VAT';
  const TYPE = { GOODS: 'Barang', SERVICES: 'Jasa', SERVICE: 'Jasa' };
  // line field, Coretax total field: the lines must add up to the totals within Rp 1 (Coretax keeps
  // decimals per line and rounds the totals, so sub-rupiah gaps are normal).
  const SUMS = [['TotalPrice', 'TotalPrice', 'Harga Total'], ['Discount', 'TotalDiscount', 'Diskon'], ['TaxBase', 'TaxBaseTotal', 'DPP'],
    ['OtherTaxBase', 'OtherTaxBaseTotal', 'DPP Nilai Lain'], ['VAT', 'VATTotal', 'PPN'], ['STLG', 'STLGTotal', 'PPnBM']];

  U.LABELS.rincian = {
    NomorFaktur: 'Nomor Faktur Pajak', TanggalFaktur: 'Tanggal Faktur Pajak', MasaPajak: 'Masa Pajak',
    NpwpLawan: 'NPWP Lawan Transaksi', NamaLawan: 'Nama Lawan Transaksi', Baris: 'No',
    Jenis: 'Barang/Jasa', Code: 'Kode Barang/Jasa', Name: 'Nama Barang/Jasa', Quantity: 'Kuantitas',
    Unit: 'Kode Satuan', NamaSatuan: 'Satuan', UnitPrice: 'Harga Satuan', TotalPrice: 'Harga Total', Discount: 'Diskon',
    TaxBase: 'DPP', OtherTaxBase: 'DPP Nilai Lain', VATRate: 'Tarif PPN', VAT: 'PPN', STLGRate: 'Tarif PPnBM', STLG: 'PPnBM'
  };

  /** Unit code → name, from Coretax's own reference list. Returns {names, note}. */
  async function unitNames(origin, headers) {
    try {
      const j = await U.get(origin + UNITS, headers, 'daftar satuan');
      const d = j && Array.isArray(j.Payload) && j.Payload[0] && j.Payload[0].Details;
      if (!Array.isArray(d)) return { names: {}, note: 'Nama satuan tidak bisa dimuat (bentuk balasan berbeda); kolom Kode Satuan tetap lengkap.' };
      return { names: Object.fromEntries(d.map(x => [x.Code, x.CodeName])), note: '' };
    } catch (e) {
      if (e instanceof U.SessionError) throw e;
      return { names: {}, note: 'Nama satuan tidak bisa dimuat (' + e.message + '); kolom Kode Satuan tetap lengkap.' };
    }
  }

  /** The lines and totals of one view reply. A reply without them means Coretax changed: stop. */
  U.viewDetails = function (j, step) {
    if (j && j.IsSuccessful === false) throw new U.RefusedError('Coretax menolak: ' + (j.Message || '(tanpa pesan)'), { step: step });
    const D = j && j.Payload && j.Payload.FormDataObj && j.Payload.FormDataObj.TransactionDetailsData;
    if (!D || !Array.isArray(D.Rows) || !D.FooterRow || typeof D.FooterRow !== 'object') {
      throw new U.BreakError('Bentuk balasan rincian faktur berubah: tidak ada daftar barang/jasa.', { step: step, missing: ['Payload.FormDataObj.TransactionDetailsData.Rows'] });
    }
    return { rows: D.Rows, footer: D.FooterRow };
  };

  /** Differences of Rp 1 or more between the lines and Coretax's totals, and the list header. */
  U.itemGaps = function (rows, footer, header) {
    const out = [];
    for (const [line, total, label] of SUMS) {
      if (typeof footer[total] !== 'number') continue;
      const sum = rows.reduce((a, r) => a + (typeof r[line] === 'number' ? r[line] : 0), 0);
      if (Math.abs(sum - footer[total]) >= 1) out.push({ what: label + ': jumlah baris vs total faktur', a: Math.round(sum * 100) / 100, b: footer[total] });
    }
    for (const [h, total, label] of [['OtherTaxBase', 'OtherTaxBaseTotal', 'DPP Nilai Lain'], ['VAT', 'VATTotal', 'PPN']]) {
      if (typeof header[h] === 'number' && typeof footer[total] === 'number' && Math.abs(header[h] - footer[total]) >= 1) {
        out.push({ what: label + ': daftar faktur vs rincian', a: header[h], b: footer[total] });
      }
    }
    return out;
  };

  /**
   * Item lines of every faktur in L (from U.listFaktur). Returns {sheets, head, body}: the Rincian
   * sheet, plus Selisih (totals that do not add up) and Gagal (faktur whose lines could not be read).
   */
  U.fakturItems = async function (key, L, y) {
    const pk = key === 'pk', root = L.tpl.url.slice(0, L.tpl.url.indexOf(U.EP[key])), origin = new URL(L.tpl.url).origin;
    const lawanTin = pk ? 'BuyerTIN' : 'SellerTIN', lawanName = pk ? 'BuyerTaxpayerNameClear' : 'SellerTaxpayerName';
    const units = await unitNames(origin, L.tpl.headers);
    const items = [], gaps = [], failed = [];
    let idx = 0, done = 0;
    async function one(o) {
      const step = 'Rincian ' + o.TaxInvoiceNumber;
      const body = { RecordIdentifier: o.RecordId, EinvoiceVATStatus: VAT_STATUS, TaxpayerAggregateIdentifier: pk ? o.SellerTaxpayerAggregateIdentifier : o.BuyerTaxpayerAggregateIdentifier };
      let det = null, why = '';
      for (let a = 0; a < TRIES && !det; a++) {
        try { det = U.viewDetails(await U.post(root + VIEW[key], L.tpl.headers, body, step), step); }
        catch (e) {
          if (e instanceof U.SessionError || (e instanceof U.BreakError && e.info.missing)) throw e;
          why = e.message || String(e);
          if (e instanceof U.RefusedError) break; // a refusal does not change on retry
          await U.sleep(1500 * (a + 1));
        }
      }
      const head = { NomorFaktur: o.TaxInvoiceNumber, TanggalFaktur: o.TaxInvoiceDate, MasaPajak: p2(U.fakturMonth(o)) + '-' + y, NpwpLawan: o[lawanTin], NamaLawan: o[lawanName] };
      if (!det) failed.push(Object.assign({}, head, { Alasan: why }));
      else {
        det.rows.forEach((r, i) => items.push(Object.assign({}, head, { Baris: i + 1, Jenis: TYPE[r.Type] || r.Type, NamaSatuan: units.names[r.Unit] || '' }, r)));
        U.itemGaps(det.rows, det.footer, o).forEach(g => gaps.push(Object.assign({}, head, { Selisih: g.what, Nilai1: g.a, Nilai2: g.b })));
      }
      done++;
      U.status('Rincian barang/jasa ' + done + '/' + L.all.length + (failed.length ? '  (' + failed.length + ' gagal)' : ''));
    }
    const worker = async () => { while (idx < L.all.length) await one(L.all[idx++]); };
    await Promise.all(Array.from({ length: WORKERS }, worker));

    const byNo = (a, b) => String(a.NomorFaktur).localeCompare(String(b.NomorFaktur)) || (a.Baris || 0) - (b.Baris || 0);
    items.sort(byNo); gaps.sort(byNo); failed.sort(byNo);
    const sheets = U.tabulate(items, 'rincian', 'Rincian Barang Jasa');
    const fixed = (rows, cols) => ({ columns: cols.map(([k, h]) => ({ key: k, header: h })), rows: rows });
    const headCols = [['NomorFaktur', 'Nomor Faktur Pajak'], ['TanggalFaktur', 'Tanggal Faktur Pajak'], ['MasaPajak', 'Masa Pajak'], ['NpwpLawan', 'NPWP Lawan Transaksi'], ['NamaLawan', 'Nama Lawan Transaksi']];
    if (gaps.length) sheets.push(Object.assign({ name: 'Selisih' }, fixed(gaps, headCols.concat([['Selisih', 'Yang dibandingkan'], ['Nilai1', 'Nilai 1'], ['Nilai2', 'Nilai 2']]))));
    if (failed.length) sheets.push(Object.assign({ name: 'Gagal' }, fixed(failed, headCols.concat([['Alasan', 'Alasan']]))));

    let head = '';
    if (failed.length) head += 'PERHATIAN: rincian ' + failed.length + ' faktur gagal dibaca, lihat sheet Gagal. Barisnya tidak ada di sheet Rincian.\n';
    const gapFaktur = new Set(gaps.map(g => g.NomorFaktur)).size;
    if (gapFaktur) head += 'PERHATIAN: ' + gapFaktur + ' faktur rinciannya tidak cocok dengan totalnya (selisih Rp 1 atau lebih), lihat sheet Selisih.\n';
    let body = '\nRincian: ' + items.length + ' baris barang/jasa dari ' + (L.all.length - failed.length) + ' faktur.';
    if (units.note) body += '\n' + units.note;
    return { sheets: sheets, head: head ? head + '\n' : '', body: body };
  };
})(globalThis.__umc || (globalThis.__umc = {}));
