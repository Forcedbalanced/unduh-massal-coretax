/* Unduh Massal Coretax — Faktur Keluaran / Masukan, one Masa Pajak at a time (oldest first). */
(function (U) {
  'use strict';
  const p2 = U.p2, ROWS = 5000, MAX_PAGES = 60;
  const REQUIRED = ['TaxInvoiceNumber', 'TaxInvoiceDate'];

  /** Masa (1..12) of a faktur: its period code TD.007MM, else the month of its date, else null. */
  U.fakturMonth = function (o) {
    const p = String(o.TaxInvoicePeriod || '');
    if (/^TD\.007\d\d$/.test(p)) return +p.slice(-2);
    const d = String(o.TaxInvoiceDate || '');
    return U.DT.test(d) ? +d.slice(5, 7) : null;
  };

  /** Drop the page's own period/date filters, set the year. */
  function baseRequest(body, y) {
    const base = JSON.parse(body);
    base.Filters = (base.Filters || []).filter(f => {
      const P = String(f.PropertyName || '').toLowerCase(), v = f.Value;
      if (/period|month|masa/.test(P)) return false;
      if (Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'string' && U.DT.test(x))) return false;
      if (typeof v === 'string' && U.DT.test(v)) return false;
      return true;
    });
    for (const k of Object.keys(base)) { if (k !== 'Filters' && /(period|month|masa)/i.test(k) && base[k] != null && typeof base[k] !== 'object') delete base[k]; }
    const yf = base.Filters.find(f => /year|tahun/i.test(String(f.PropertyName || '')));
    if (yf) yf.Value = typeof yf.Value === 'number' ? y : String(y);
    else base.Filters.push({ PropertyName: 'TaxInvoiceYear', Value: String(y), MatchMode: 'equals', CaseSensitive: true, AsString: false });
    return base;
  }

  async function allPages(tpl, b, label, step) {
    let out = [], first = 0, tot = null;
    for (let n = 0; n < MAX_PAGES; n++) {
      b.First = first; b.Rows = ROWS;
      U.status(label + (out.length ? ' (' + out.length + ' baris)' : ''));
      const L = U.listOf(await U.post(tpl.url, tpl.headers, b, step), step, REQUIRED);
      if (tot === null) tot = L.total;
      out = out.concat(L.rows);
      if (L.rows.length < ROWS) return { rows: out, tot: tot };
      first += ROWS;
    }
    throw new U.BreakError(label + ': lebih dari ' + (MAX_PAGES * ROWS) + ' baris, batas alat ini. Ambil per bulan yang lebih kecil.', { step: step });
  }

  /**
   * Every faktur of the chosen months, deduplicated and sorted. Shared by the Excel and PDF tools.
   * Returns {tpl, jenis, all, who, head, body}: head is a warning to put first, body the counts.
   */
  U.listFaktur = async function (key, R) {
    const tpl = await U.needTemplate(key), y = R.y;
    const jenis = key === 'pk' ? 'Faktur Keluaran' : 'Faktur Masukan';
    const base = baseRequest(tpl.body, y);
    const keyOf = o => o.RecordId || o.TaxInvoiceNumber || JSON.stringify(o);
    let seen = new Set(), all = [], per = {}, tots = {}, mode = 'month', note = '', dup = 0, otherMonth = 0, noMonth = [];

    for (let m = R.m1; m <= R.m2; m++) {
      const b = U.clone(base);
      b.Filters.push({ PropertyName: 'TaxInvoicePeriod', Value: 'TD.007' + p2(m), MatchMode: 'equals', CaseSensitive: true, AsString: false });
      let r;
      try { r = await allPages(tpl, b, 'Mengambil ' + y + '-' + p2(m) + ' (bulan ' + (m - R.m1 + 1) + ' dari ' + (R.m2 - R.m1 + 1) + ')', jenis + ' ' + y + '-' + p2(m)); }
      catch (e) { if (e instanceof U.RefusedError) { mode = 'year'; note = 'filter bulan ditolak Coretax (' + e.message + ')'; break; } throw e; }
      if (r.rows.length && r.rows.filter(o => U.fakturMonth(o) !== m).length > r.rows.length / 2) { mode = 'year'; note = 'Coretax mengabaikan filter bulan'; break; }
      per[m] = 0; tots[m] = r.tot;
      r.rows.forEach(o => {
        const mo = U.fakturMonth(o);
        if (mo === null) { noMonth.push(o.TaxInvoiceNumber || o.RecordId || '?'); return; }
        if (mo !== m) { otherMonth++; return; }
        const k = keyOf(o); if (seen.has(k)) { dup++; return; }
        seen.add(k); all.push(o); per[m]++;
      });
    }
    if (mode === 'month' && !all.length && !noMonth.length) { mode = 'year'; note = 'filter bulan tidak menghasilkan apa pun'; }
    if (mode === 'year') {
      seen = new Set(); all = []; per = {}; tots = {}; dup = 0; otherMonth = 0; noMonth = [];
      const b = U.clone(base); if (!b.SortField) { b.SortField = 'TaxInvoiceDate'; b.SortOrder = 1; }
      const r = await allPages(tpl, b, 'Mengambil seluruh ' + y + ' halaman demi halaman', jenis + ' ' + y);
      r.rows.forEach(o => {
        const m = U.fakturMonth(o);
        if (m === null) { noMonth.push(o.TaxInvoiceNumber || o.RecordId || '?'); return; }
        if (m < R.m1 || m > R.m2) { otherMonth++; return; }
        const k = keyOf(o); if (seen.has(k)) { dup++; return; }
        seen.add(k); all.push(o); per[m] = (per[m] || 0) + 1;
      });
    }
    if (noMonth.length) {
      throw new U.BreakError(noMonth.length + ' faktur tidak punya masa pajak maupun tanggal, jadi tidak bisa ditempatkan ke bulan mana pun: ' +
        noMonth.slice(0, 10).join(', ') + (noMonth.length > 10 ? ', ...' : '') + '. Tidak ada file yang disimpan.', { step: jenis + ' ' + y, missing: ['TaxInvoicePeriod', 'TaxInvoiceDate'] });
    }

    all.sort((a, b) => String(a.TaxInvoiceDate || '').localeCompare(String(b.TaxInvoiceDate || '')) || String(a.TaxInvoiceNumber || '').localeCompare(String(b.TaxInvoiceNumber || '')));
    const who = key === 'pk' ? U.identity(all, 'SellerTIN', 'SellerTaxpayerName') : U.identity(all, 'BuyerTIN', 'BuyerTaxpayerNameClear'); // not BuyerTaxpayerName: masked
    let head = '', body = '\n\nJumlah per Masa Pajak:';
    const short = [];
    for (let m = R.m1; m <= R.m2; m++) { const t = tots[m], g = per[m] || 0; if (t != null && t > g) short.push(p2(m)); }
    if (short.length) head = 'PERHATIAN: bulan ' + short.join(', ') + ' mungkin belum lengkap (lihat angka Coretax di bawah). Jalankan lagi untuk bulan itu saja.\n\n';
    for (let m = R.m1; m <= R.m2; m++) { const g = per[m] || 0, t = tots[m]; body += '\n' + y + '-' + p2(m) + ': ' + g + (t != null && t > g ? '   <-- menurut Coretax ' + t : ''); }
    if (mode === 'year') body += '\n\n(Diambil halaman demi halaman karena ' + note + '.)';
    if (otherMonth) body += '\n' + otherMonth + (mode === 'year'
      ? ' faktur di luar bulan pilihan Anda tidak dimasukkan.'
      : ' baris yang Coretax kirim untuk bulan yang bukan masanya dilewati di bulan itu (faktur di bulan pilihan Anda tetap diambil di masanya sendiri).');
    if (dup) body += '\n' + dup + ' baris ganda (faktur yang sama terbaca dua kali) dibuang.';
    if (who.note) body += '\n' + who.note;
    return { tpl: tpl, jenis: jenis, all: all, who: who, head: head, body: body };
  };

  U.toolFaktur = async function (key) {
    const R = U.monthRange(U.ui.year.value, U.ui.months.value), L = await U.listFaktur(key, R);
    const withItems = !!(U.ui.items && U.ui.items[key]) && L.all.length > 0;
    const I = withItems ? await U.fakturItems(key, L, R.y) : { sheets: [], head: '', body: '' };
    const name = U.fileName(key === 'pk' ? 'FakturKeluaran' : 'FakturMasukan', R.y, R.tag + (withItems ? '_rincian' : ''), 'xlsx', L.who);
    if (L.all.length) U.download(U.xlsxBlob(U.tabulate(L.all, 'faktur', L.jenis).concat(I.sheets)), name);
    return L.head + I.head + 'Selesai: ' + L.all.length + ' faktur' + (L.all.length ? ', disimpan sebagai ' + name : '') + I.body + L.body;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
