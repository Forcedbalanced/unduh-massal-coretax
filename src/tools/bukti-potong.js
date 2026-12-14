/* Unduh Massal Coretax — Bukti Potong Saya: every type × month, as Excel or as PDFs in one ZIP. */
(function (U) {
  'use strict';
  const p2 = U.p2, ROWS = 500, MAX_PAGES = 40;
  const TYPES = ['EBUPOTBPU', 'EBUPOTBPNR', 'EBUPOTBP21', 'EBUPOTBP26', 'EBUPOTBPA1', 'EBUPOTBPA2'];
  const REQUIRED = ['WithholdingSlipsNumber', 'RecordId'];
  U.bpLabel = c => { const x = String(c).replace(/^EBUPOT/, ''); return x === 'BPU' ? 'BPPU' : x; };

  /**
   * List every slip. Per type, the first month also finds which period filter Coretax accepts
   * (BPA1/BPA2 use other fields). A refused type or month is reported, never hidden.
   */
  async function listSlips(R) {
    const tpl = await U.needTemplate('bp'), base = JSON.parse(tpl.body), y = R.y, types = TYPES.slice();
    if (base.WithholdingType && !types.includes(base.WithholdingType)) types.unshift(base.WithholdingType);
    const slips = [], sum = {}, refused = [], total = types.length * (R.m2 - R.m1 + 1);
    let step = 0, dup = 0;
    for (const T of types) {
      const FN = /BPA1$/.test(T) ? ['IncomePeriodCodeEnd'] : /BPA2$/.test(T) ? ['IncomePeriodCodeEnd', 'TaxPeriodCode'] : ['TaxPeriodCode'];
      let ci = 0; const seen = new Set(); sum[T] = {};
      for (let m = R.m1; m <= R.m2; m++) {
        step++;
        const where = U.bpLabel(T) + ' ' + y + '-' + p2(m);
        U.status('Mendaftar ' + where + ' (' + step + '/' + total + ')');
        let first = 0, got = 0, done = false, refusedMsg = null;
        for (let n = 0; n < MAX_PAGES; n++) {
          const b = U.clone(base); b.WithholdingType = T; b.TaxYear = String(y);
          if (typeof b.TaxPeriod === 'string') b.TaxPeriod = b.TaxPeriod.slice(0, -2) + p2(m);
          b.First = first; b.Rows = ROWS;
          b.Filters = (b.Filters || []).filter(f => !/^(TaxPeriodCode|IncomePeriodCodeEnd)$/.test(f.PropertyName));
          b.Filters.push({ PropertyName: FN[ci], Value: p2(m) + p2(m) + y, MatchMode: 'equals', CaseSensitive: true, AsString: false });
          let L;
          try { L = U.listOf(await U.post(tpl.url, tpl.headers, b, 'Bukti Potong ' + where), 'Bukti Potong ' + where, REQUIRED); }
          catch (e) { if (e instanceof U.RefusedError) { refusedMsg = e.message; break; } throw e; }
          L.rows.forEach(o => { const k = o.RecordId; if (seen.has(k)) { dup++; return; } seen.add(k); slips.push({ T: T, m: m, o: o }); got++; });
          if (L.rows.length < ROWS) { done = true; break; }
          first += ROWS;
        }
        if (refusedMsg !== null) {
          if (m === R.m1 && ci < FN.length - 1) { ci++; m--; step--; continue; } // try the other period field
          refused.push({ T: T, m: m, msg: refusedMsg });
          continue;
        }
        if (!done) throw new U.BreakError('Bukti Potong ' + where + ': lebih dari ' + (MAX_PAGES * ROWS) + ' baris, batas alat ini.', { step: 'Bukti Potong ' + where });
        sum[T][m] = got;
      }
    }
    let msg = '';
    if (refused.length) {
      msg += 'PERHATIAN: Coretax menolak ' + refused.length + ' permintaan, jadi data di bawah ini TIDAK ikut diambil:\n';
      const byType = {};
      refused.forEach(x => { (byType[x.T] = byType[x.T] || []).push(x); });
      Object.keys(byType).forEach(T => {
        const xs = byType[T];
        msg += '- ' + U.bpLabel(T) + ' bulan ' + xs.map(x => p2(x.m)).join(', ') + ': ' + xs[0].msg.split('\n')[0].slice(0, 120) + '\n';
      });
      msg += '\n';
    }
    msg += 'Per jenis:';
    for (const T of types) {
      const c = sum[T], tot = Object.values(c).reduce((a, b) => a + b, 0), ms = Object.keys(c).filter(k => c[k] > 0).map(k => p2(k) + ':' + c[k]);
      msg += '\n' + U.bpLabel(T) + ': ' + tot + ' baris' + (ms.length ? '  (' + ms.join(', ') + ')' : '');
    }
    if (dup) msg += '\n(' + dup + ' baris ganda dibuang)';
    return { tpl: tpl, base: base, slips: slips, summary: msg };
  }

  U.toolBuktiPotongXlsx = async function () {
    const R = U.monthRange(U.ui.year.value, U.ui.months.value), L = await listSlips(R);
    const rows = L.slips.map(s => Object.assign({ Jenis: U.bpLabel(s.T), MasaPajak: p2(s.m), TahunPajak: R.y }, s.o));
    const who = U.identity(rows, 'TaxIdentificationNumber', 'Name');
    const name = U.fileName('BuktiPotongSaya', R.y, R.tag, 'xlsx', who);
    if (rows.length) U.download(U.xlsxBlob(U.tabulate(rows, 'buktiPotong', 'Bukti Potong')), name);
    return 'Selesai: ' + rows.length + ' bukti potong' + (rows.length ? ', disimpan sebagai ' + name : '') + (who.note ? '\n' + who.note : '') + '\n\n' + L.summary;
  };

  const COLS = ['Jenis', 'Masa Pajak', 'Nomor Bukti Potong', 'NPWP Pemotong', 'Nama Pemotong', 'Kode Objek Pajak', 'DPP', 'PPh', 'Nama File', 'Status', 'Keterangan'];
  const cells = (s, y) => { const o = s.o; return [U.bpLabel(s.T), p2(s.m) + '-' + y, o.WithholdingSlipsNumber, o.EmployerNik, o.EmployerName, o.TaxObjectCode, o.TaxBase, o.IncomeTax]; };

  U.toolBuktiPotongPdf = async function () {
    const R = U.monthRange(U.ui.year.value, U.ui.months.value), L = await listSlips(R), y = R.y, have = U.ui.have.bp;
    const isHave = s => have.has(String(s.o.WithholdingSlipsNumber || '').toUpperCase());
    const skipped = L.slips.filter(isHave), todo = L.slips.filter(s => !isHave(s));
    if (!todo.length) return 'Tidak ada yang baru: semua ' + L.slips.length + ' bukti potong di periode ini sudah ada di file yang Anda pilih.\n\n' + L.summary;
    U.checkPdfCount(todo.length);

    const jobs = todo.map(s => {
      const o = s.o;
      return {
        name: (o.WithholdingSlipsNumber || o.RecordId) + ' - ' + (o.Name || '') + ' - ' + p2(s.m) + '-' + y + ' - ' + (o.EmployerName || ''),
        why: o.DocumentFormAggregateIdentifier ? '' : 'Coretax tidak memberi id dokumen PDF',
        cells: cells(s, y),
        body: {
          WithholdingSlipsAggregateIdentifier: o.WithholdingslipsAggregateIdentifier || o.WithholdingSlipsAggregateIdentifier,
          WithholdingSlipsRecordIdentifier: o.RecordId, DocumentAggregateIdentifier: o.DocumentFormAggregateIdentifier,
          TaxpayerAggregateIdentifier: L.base.TaxpayerAggregateIdentifier, EbupotType: s.T,
          DocumentDate: String(o.LastUpdatedDate || o.CreationDate || '').slice(0, 19), TaxIdentificationNumber: o.TaxIdentificationNumber
        }
      };
    });
    const root = L.tpl.url.slice(0, L.tpl.url.indexOf(U.EP.bp));
    const D = await U.downloadPdfs(root + U.PDF_EP, L.tpl.headers, jobs, 'bukti potong');

    const log = skipped.map(s => cells(s, y).concat(['', 'SUDAH ADA', 'dilewati, PDF ini sudah Anda punya'])).concat(D.log);
    log.sort((a, b) => (a[1] + a[2]).localeCompare(b[1] + b[2]));
    const who = U.identity(L.slips.map(s => s.o), 'TaxIdentificationNumber', 'Name');
    const zn = U.fileName('BuktiPotongPDF', y, R.tag + (skipped.length ? '_baru' : ''), 'zip', who);
    await U.saveZipWithList(zn, D.files, 'BUKTI_POTONG', COLS, log);
    return (D.failed ? 'PERHATIAN: ' + D.failed + ' PDF gagal diunduh, lihat _DAFTAR_BUKTI_POTONG.xlsx di dalam ZIP. Jalankan lagi untuk bulan itu saja (pilih ZIP ini agar yang sudah ada dilewati).\n\n' : '') +
      'Selesai: ' + D.files.length + ' PDF disimpan di ' + zn + (skipped.length ? '\n(' + skipped.length + ' dilewati karena sudah Anda punya)' : '') + '\n\n' + L.summary;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
