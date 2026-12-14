/* Unduh Massal Coretax — Buku Besar (taxpayer accounting), one month at a time by posting date. */
(function (U) {
  'use strict';
  const p2 = U.p2, ROWS = 5000, MAX_PAGES = 60;

  U.toolBukuBesar = async function () {
    const R = U.monthRange(U.ui.year.value, U.ui.months.value), tpl = await U.needTemplate('gl'), y = R.y, base = JSON.parse(tpl.body);
    const run = async field => {
      const seen = new Set(), all = [], per = {}; let dup = 0;
      for (let m = R.m1; m <= R.m2; m++) {
        const last = new Date(y, m, 0).getDate(), step = 'Buku Besar ' + y + '-' + p2(m) + ' (' + field + ')';
        let first = 0, done = false; per[m] = 0;
        for (let n = 0; n < MAX_PAGES; n++) {
          U.status('Mengambil ' + y + '-' + p2(m) + ' berdasarkan ' + field + ' (bulan ' + (m - R.m1 + 1) + ' dari ' + (R.m2 - R.m1 + 1) + ')');
          const b = U.clone(base); b.First = first; b.Rows = ROWS;
          b.Filters = (b.Filters || []).filter(f => f.PropertyName !== 'PostingDate' && f.PropertyName !== 'TransactionDate');
          b.Filters.push({ PropertyName: field, Value: [y + '/' + p2(m) + '/01', y + '/' + p2(m) + '/' + p2(last)], MatchMode: 'between', CaseSensitive: true, AsString: false });
          const d = U.listOf(await U.post(tpl.url, tpl.headers, b, step), step, []).rows;
          d.forEach(o => {
            const k = o.RecordId || JSON.stringify(o);
            if (seen.has(k)) { dup++; return; }
            seen.add(k); all.push(Object.assign({ BulanPosting: y + '-' + p2(m) }, o)); per[m]++;
          });
          if (d.length < ROWS) { done = true; break; }
          first += ROWS;
        }
        if (!done) throw new U.BreakError(step + ': lebih dari ' + (MAX_PAGES * ROWS) + ' baris dalam satu bulan, batas alat ini.', { step: step });
      }
      return { all: all, per: per, dup: dup };
    };
    let field = 'PostingDate', r = await run(field);
    if (!r.all.length) { field = 'TransactionDate'; r = await run(field); }
    const who = U.identity(r.all, 'TaxpayerTIN', 'TaxpayerName');
    const name = U.fileName('BukuBesar', y, R.tag, 'xlsx', who);
    if (r.all.length) U.download(U.xlsxBlob(U.tabulate(r.all, 'bukuBesar', 'Buku Besar')), name);
    let msg = 'Selesai: ' + r.all.length + ' baris' + (r.all.length ? ', disimpan sebagai ' + name : '') + '\nDikelompokkan berdasarkan ' + field +
      (field === 'TransactionDate' ? ' (berdasarkan PostingDate tidak ada data, jadi dicoba TransactionDate)' : '') + ':';
    for (let m = R.m1; m <= R.m2; m++) msg += '\n' + y + '-' + p2(m) + ': ' + (r.per[m] || 0);
    if (r.dup) msg += '\n' + r.dup + ' baris ganda dibuang.';
    if (who.note) msg += '\n' + who.note;
    if (!r.all.length) msg += '\n\nTidak ada data untuk periode ini.';
    return msg;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
