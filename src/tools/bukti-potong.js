/* Unduh Massal Coretax — Bukti Potong Saya: every type × month, as Excel or as PDFs in one ZIP. */
(function (U) {
  'use strict';
  const p2 = U.p2, ROWS = 500, MAX_PAGES = 40, PDF_WORKERS = 2;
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

  const LOG_COLS = ['Jenis', 'Masa Pajak', 'Nomor Bukti Potong', 'NPWP Pemotong', 'Nama Pemotong', 'Kode Objek Pajak', 'DPP', 'PPh', 'Nama File', 'Status', 'Keterangan'];
  const logRow = (s, y, file, st, why) => {
    const o = s.o;
    return [U.bpLabel(s.T), p2(s.m) + '-' + y, o.WithholdingSlipsNumber, o.EmployerNik, o.EmployerName, o.TaxObjectCode, o.TaxBase, o.IncomeTax, file, st, why];
  };

  U.toolBuktiPotongPdf = async function () {
    const R = U.monthRange(U.ui.year.value, U.ui.months.value), L = await listSlips(R), y = R.y, have = U.ui.have;
    const root = L.tpl.url.slice(0, L.tpl.url.indexOf(U.EP.bp));
    const isHave = s => have.has(String(s.o.WithholdingSlipsNumber || '').toUpperCase());
    const todo = L.slips.filter(s => !isHave(s)), skipped = L.slips.length - todo.length;
    const log = L.slips.filter(isHave).map(s => logRow(s, y, '', 'SUDAH ADA', 'dilewati, PDF ini sudah Anda punya'));
    if (!todo.length) return 'Tidak ada yang baru: semua ' + L.slips.length + ' bukti potong di periode ini sudah ada di file yang Anda pilih.\n\n' + L.summary;
    const files = [], used = {}; let done = 0, idx = 0, failed = 0;

    async function one(s) {
      const o = s.o, no = o.WithholdingSlipsNumber || o.RecordId, masa = p2(s.m) + '-' + y;
      let name = U.cleanName(no + ' - ' + (o.Name || '') + ' - ' + masa + ' - ' + (o.EmployerName || '')).slice(0, 180);
      if (used[name]) name += ' (' + (++used[name]) + ')'; else used[name] = 1;
      name += '.pdf';
      const body = {
        WithholdingSlipsAggregateIdentifier: o.WithholdingslipsAggregateIdentifier || o.WithholdingSlipsAggregateIdentifier,
        WithholdingSlipsRecordIdentifier: o.RecordId, DocumentAggregateIdentifier: o.DocumentFormAggregateIdentifier,
        TaxpayerAggregateIdentifier: L.base.TaxpayerAggregateIdentifier, EbupotType: s.T,
        DocumentDate: String(o.LastUpdatedDate || o.CreationDate || '').slice(0, 19), TaxIdentificationNumber: o.TaxIdentificationNumber
      };
      let st = 'GAGAL', why = '';
      if (!body.DocumentAggregateIdentifier) why = 'Coretax tidak memberi id dokumen PDF';
      else for (let a = 0; a < 4; a++) {
        try {
          const j = await U.post(root + U.PDF_EP, L.tpl.headers, body, 'PDF bukti potong'), M = j && j.Payload && j.Payload.Message;
          if (M && M.Data) { files.push({ name: name, data: U.b64bytes(M.Data) }); st = 'OK'; why = ''; break; }
          why = (M && (M.ErrorMessage || (M.FileIsReady === false ? 'file belum siap' : ''))) || (j && j.Message) || 'balasan tanpa PDF';
        } catch (e) {
          if (e instanceof U.SessionError) throw e;
          why = e.message || String(e);
        }
        await U.sleep(1500 * (a + 1));
      }
      if (st !== 'OK') failed++;
      log.push(logRow(s, y, st === 'OK' ? name : '', st, why));
      done++;
      U.status('PDF ' + done + '/' + todo.length + (skipped ? ' baru' : '') + (failed ? '  (' + failed + ' gagal)' : ''));
    }
    const worker = async () => { while (idx < todo.length) await one(todo[idx++]); };
    await Promise.all(Array.from({ length: PDF_WORKERS }, worker));

    log.sort((a, b) => (a[1] + a[2]).localeCompare(b[1] + b[2]));
    const listRows = log.map(r => Object.fromEntries(LOG_COLS.map((c, i) => [c, r[i]])));
    const listBytes = new Uint8Array(await U.xlsxBlob([{ name: 'Daftar', columns: LOG_COLS.map(c => ({ key: c, header: c })), rows: listRows }]).arrayBuffer());
    const ok = files.length;
    files.push({ name: '_DAFTAR_BUKTI_POTONG.xlsx', data: listBytes });
    U.status('Menyusun ZIP...'); await U.sleep(30);
    const who = U.identity(L.slips.map(s => s.o), 'TaxIdentificationNumber', 'Name');
    const zn = U.fileName('BuktiPotongPDF', y, R.tag + (skipped ? '_baru' : ''), 'zip', who);
    U.download(U.makeZip(files), zn);
    return (failed ? 'PERHATIAN: ' + failed + ' PDF gagal diunduh, lihat _DAFTAR_BUKTI_POTONG.xlsx di dalam ZIP. Jalankan lagi untuk bulan itu saja (pilih ZIP ini agar yang sudah ada dilewati).\n\n' : '') +
      'Selesai: ' + ok + ' PDF disimpan di ' + zn + (skipped ? '\n(' + skipped + ' dilewati karena sudah Anda punya)' : '') + '\n\n' + L.summary;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
