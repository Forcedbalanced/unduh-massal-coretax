/* Coretax Tools v1.0 - runs inside coretaxdjp.pajak.go.id pages.
   It remembers the page's own list requests (so it can repeat them with other
   months/years) and adds a small "Coretax Tools" panel. Everything stays in
   this browser: files are built locally and downloaded, nothing is sent
   anywhere except to Coretax itself. */
(function () {
  'use strict';
  if (window.__ctTools) return;
  window.__ctTools = true;

  const VERSION = '1.0';
  const ORIG_FETCH = window.fetch.bind(window);
  const EP = {
    pk: '/api/outputinvoice/list',
    pm: '/api/inputinvoice/list',
    gl: '/api/taxpayeraccounting/list',
    bp: '/api/GetMyWithholdingSlip'
  };
  const PDF_EP = '/api/DownloadWithholdingSlips/download-pdf-document';
  const TPL = {};       // last request the page itself sent, per list
  let CAP = null;       // capture log while recording

  /* ---------- 1. Watch the page's own requests ---------- */
  function remember(url, headers, body) {
    for (const k in EP) {
      if (url.includes(EP[k]) && typeof body === 'string') {
        const h = {};
        for (const n in headers) if (!/^content-length$/i.test(n)) h[n] = headers[n];
        if (!Object.keys(h).some(n => /content-type/i.test(n))) h['Content-Type'] = 'application/json';
        TPL[k] = { url: new URL(url, location.href).href, headers: h, body: body, at: Date.now() };
        if (UI.ready) UI.refresh();
      }
    }
  }
  const XO = XMLHttpRequest.prototype.open, XH = XMLHttpRequest.prototype.setRequestHeader, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__ctU = String(u); this.__ctM = m; this.__ctH = {}; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) { if (this.__ctH) this.__ctH[k] = v; return XH.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) {
    const u = this.__ctU || '';
    try { remember(u, this.__ctH || {}, b); } catch (e) { }
    if (CAP && u.includes('/api/')) {
      const body = typeof b === 'string' ? b : '', m = this.__ctM;
      this.addEventListener('load', () => {
        let t; try { t = (this.responseType === '' || this.responseType === 'text') ? this.responseText : this.responseType === 'json' ? JSON.stringify(this.response) : '[file/binary response]'; } catch (e) { t = '?'; }
        if (CAP) CAP.push({ m: m, u: u, b: body, t: t });
      });
    }
    return XS.apply(this, arguments);
  };
  window.fetch = async function (u, op) {
    const url = typeof u === 'string' ? u : (u && u.url) || String(u);
    const body = op && typeof op.body === 'string' ? op.body : '';
    if (url.includes('/api/') && body) {
      const h = {}, hh = (op && op.headers) || {};
      if (typeof Headers !== 'undefined' && hh instanceof Headers) hh.forEach((v, k) => h[k] = v); else Object.assign(h, hh);
      try { remember(url, h, body); } catch (e) { }
    }
    const res = await ORIG_FETCH.apply(this, arguments);
    if (CAP && url.includes('/api/')) res.clone().text().then(t => { if (CAP) CAP.push({ m: (op && op.method) || 'GET', u: url, b: body, t: t }); }).catch(() => { });
    return res;
  };

  /* ---------- 2. Helpers ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const sleep = t => new Promise(r => setTimeout(r, t));
  const DT = /^\d{4}[\/-]\d{2}[\/-]\d{2}/;
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  function cell(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return String(v).replace('.', ',');
    let s = String(v); if (/^0001-01-01/.test(s)) return '';
    const m = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/);
    if (m) return m[2] === '00:00:00' ? m[1] : m[1] + ' ' + m[2];
    if (/^\d+$/.test(s)) return '="' + s + '"';
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function flat(o, p, out) { for (const k in o) { const v = o[k], n = p ? p + '.' + k : k; if (Array.isArray(v)) continue; if (v && typeof v === 'object') flat(v, n, out); else out[n] = v; } return out; }
  function toCsv(rows) { const k = []; rows.forEach(o => Object.keys(o).forEach(x => { if (!k.includes(x)) k.push(x); })); return '﻿' + [k.join(';')].concat(rows.map(o => k.map(x => cell(o[x])).join(';'))).join('\r\n'); }
  function saveCsv(rows, name) { download(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }), name); }
  async function post(url, headers, body) { const r = await ORIG_FETCH(url, { method: 'POST', headers: headers, body: JSON.stringify(body), credentials: 'include' }); return r.json(); }
  const clone = o => JSON.parse(JSON.stringify(o));
  const dataOf = j => (j && j.Payload && Array.isArray(j.Payload.Data)) ? j.Payload.Data : [];
  const totalOf = j => (j && j.Payload && typeof j.Payload.TotalRecords === 'number') ? j.Payload.TotalRecords : null;

  // ZIP (stored, no compression - PDFs are already compressed)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function makeZip(files) {
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    for (const f of files) {
      const nm = enc.encode(f.name), d = f.data, c = crc32(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(h.buffer), nm, d);
      const e = new DataView(new ArrayBuffer(46));
      e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint16(14, 0x21, true);
      e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, nm.length, true); e.setUint32(42, off, true);
      cd.push(new Uint8Array(e.buffer), nm); off += 30 + nm.length + d.length;
    }
    const size = cd.reduce((a, b) => a + b.length, 0), z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, size, true); z.setUint32(16, off, true);
    return new Blob(parts.concat(cd, [new Uint8Array(z.buffer)]), { type: 'application/zip' });
  }
  async function zipNames(file) {
    const buf = new Uint8Array(await file.arrayBuffer()), v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = []; let e = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) return out;
    let n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); const dec = new TextDecoder();
    for (let k = 0; k < n && p + 46 <= buf.length; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
      out.push(dec.decode(buf.subarray(p + 46, p + 46 + ln))); p += 46 + ln + lx + lc;
    }
    return out;
  }
  function b64bytes(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  const cleanName = s => String(s || '').replace(/[\\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  function slipNoFromName(n) { n = String(n).split(/[\\\/]/).pop(); const a = n.split(' - ')[0].trim(); if (/^[0-9A-Z]{8,12}$/i.test(a)) return a.toUpperCase(); const m = n.match(/\b26[0-9A-Z]{7}\b/i); return m ? m[0].toUpperCase() : null; }

  // Make sure we have the page's request; if not, press Cari / refresh for the user.
  async function needTemplate(key) {
    if (TPL[key]) return TPL[key];
    const cari = [...document.querySelectorAll('button')].find(b => /^\s*cari\s*$/i.test(b.textContent));
    const ic = document.querySelector('.pi-refresh'), ref = ic && (ic.closest('button') || ic);
    UI.status('Asking the page to load its list once...');
    if (cari) cari.click(); else if (ref) ref.click();
    for (let i = 0; i < 50 && !TPL[key]; i++) await sleep(200);
    if (!TPL[key]) throw new Error('The page has not loaded its list yet. Click Cari (or the refresh button) on the page once, then press this button again.');
    return TPL[key];
  }
  function monthRange() {
    const y = parseInt(UI.year.value, 10), now = new Date();
    if (!(y > 2000 && y < 2100)) throw new Error('Please type a year like 2026.');
    let m1 = 1, m2 = y === now.getFullYear() ? now.getMonth() + 1 : 12; const s = UI.months.value.trim();
    if (s) {
      const mm = s.match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?$/);
      if (!mm) throw new Error('Months: leave empty for all, or type e.g. 3 or 1-3.');
      m1 = +mm[1]; m2 = +(mm[2] || mm[1]);
      if (m1 < 1 || m2 > 12 || m1 > m2) throw new Error('Months must be between 1 and 12.');
    }
    return { y: y, m1: m1, m2: m2, tag: s ? '_bulan_' + p2(m1) + (m2 !== m1 ? '-' + p2(m2) : '') : '' };
  }

  /* ---------- 3. Tools ---------- */
  // 3a. Faktur Keluaran / Masukan, one month at a time (oldest first), with paging.
  async function toolInvoices(key) {
    const R = monthRange(), tpl = await needTemplate(key), ROWS = 5000, y = R.y;
    const PER = m => 'TD.007' + p2(m);
    const monthOf = o => { const p = String(o.TaxInvoicePeriod || ''); if (/^TD\.007\d\d$/.test(p)) return +p.slice(-2); const d = String(o.TaxInvoiceDate || ''); return DT.test(d) ? +d.slice(5, 7) : null; };
    const base = JSON.parse(tpl.body);
    base.Filters = (base.Filters || []).filter(f => { const P = String(f.PropertyName || '').toLowerCase(), v = f.Value; if (/period|month|masa/.test(P)) return false; if (Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'string' && DT.test(x))) return false; if (typeof v === 'string' && DT.test(v)) return false; return true; });
    for (const k of Object.keys(base)) { if (k !== 'Filters' && /(period|month|masa)/i.test(k) && base[k] != null && typeof base[k] !== 'object') delete base[k]; }
    const yf = base.Filters.find(f => /year|tahun/i.test(String(f.PropertyName || '')));
    if (yf) yf.Value = typeof yf.Value === 'number' ? y : String(y); else base.Filters.push({ PropertyName: 'TaxInvoiceYear', Value: String(y), MatchMode: 'equals', CaseSensitive: true, AsString: false });
    async function pages(b, label) {
      let out = [], first = 0, tot = null;
      for (let n = 0; n < 60; n++) { b.First = first; b.Rows = ROWS; UI.status(label + (out.length ? ' (' + out.length + ' rows so far)' : '')); const j = await post(tpl.url, tpl.headers, b); if (j && j.IsSuccessful === false) throw new Error(j.Message || 'server error'); const d = dataOf(j); if (tot === null) tot = totalOf(j); out = out.concat(d); if (d.length < ROWS) break; first += ROWS; }
      return { rows: out, tot: tot };
    }
    let seen = new Set(), all = [], per = {}, tots = {}, mode = 'month', note = '';
    for (let m = R.m1; m <= R.m2; m++) {
      const b = clone(base); b.Filters.push({ PropertyName: 'TaxInvoicePeriod', Value: PER(m), MatchMode: 'equals', CaseSensitive: true, AsString: false });
      let r; try { r = await pages(b, 'Pulling ' + y + '-' + p2(m) + ' (month ' + (m - R.m1 + 1) + ' of ' + (R.m2 - R.m1 + 1) + ')'); } catch (e) { mode = 'year'; note = 'the month filter was refused (' + e.message + ')'; break; }
      if (r.rows.length && r.rows.filter(o => monthOf(o) !== m).length > r.rows.length / 2) { mode = 'year'; note = 'the server ignored the month filter'; break; }
      per[m] = 0; tots[m] = r.tot;
      r.rows.forEach(o => { const k = o.RecordId || o.TaxInvoiceNumber || JSON.stringify(o); if (seen.has(k) || monthOf(o) !== m) return; seen.add(k); all.push(o); per[m]++; });
    }
    if (mode === 'month' && !all.length) { mode = 'year'; note = 'the month filter returned nothing'; }
    if (mode === 'year') {
      seen = new Set(); all = []; per = {}; tots = {};
      const b = clone(base); if (!b.SortField) { b.SortField = 'TaxInvoiceDate'; b.SortOrder = 1; }
      const r = await pages(b, 'Pulling all of ' + y + ' page by page');
      r.rows.forEach(o => { const k = o.RecordId || o.TaxInvoiceNumber || JSON.stringify(o), m = monthOf(o); if (seen.has(k) || m === null || m < R.m1 || m > R.m2) return; seen.add(k); all.push(o); per[m] = (per[m] || 0) + 1; });
    }
    all.sort((a, b) => String(a.TaxInvoiceDate || '').localeCompare(String(b.TaxInvoiceDate || '')) || String(a.TaxInvoiceNumber || '').localeCompare(String(b.TaxInvoiceNumber || '')));
    const name = (key === 'pk' ? 'PK_outputinvoice_' : 'PM_inputinvoice_') + y + R.tag + '_pulled_' + today() + '.csv';
    if (all.length) saveCsv(all.map(o => flat(o, '', {})), name);
    let msg = 'Done: ' + all.length + ' faktur' + (all.length ? ' saved as ' + name : '') + '\n\nRows per Masa Pajak:', short = [];
    for (let m = R.m1; m <= R.m2; m++) { const g = per[m] || 0, t = tots[m]; msg += '\n' + y + '-' + p2(m) + ': ' + g + (t != null && t > g ? '   <-- server says ' + t : ''); if (t != null && t > g) short.push(p2(m)); }
    if (mode === 'year') msg += '\n\n(Pulled page by page because ' + note + '.)';
    if (short.length) msg += '\n\nWARNING: months ' + short.join(', ') + ' may be incomplete. Run again for just those months.';
    return msg;
  }

  // 3b. Buku Besar (taxpayer accounting), one month at a time by posting date.
  async function toolLedger() {
    const R = monthRange(), tpl = await needTemplate('gl'), ROWS = 5000, y = R.y, base = JSON.parse(tpl.body);
    const run = async field => {
      const seen = new Set(), all = [], per = {};
      for (let m = R.m1; m <= R.m2; m++) {
        const last = new Date(y, m, 0).getDate(); let first = 0; per[m] = 0;
        for (let n = 0; n < 60; n++) {
          UI.status('Pulling ' + y + '-' + p2(m) + ' by ' + field + ' (month ' + (m - R.m1 + 1) + ' of ' + (R.m2 - R.m1 + 1) + ')');
          const b = clone(base); b.First = first; b.Rows = ROWS;
          b.Filters = (b.Filters || []).filter(f => f.PropertyName !== 'PostingDate' && f.PropertyName !== 'TransactionDate');
          b.Filters.push({ PropertyName: field, Value: [y + '/' + p2(m) + '/01', y + '/' + p2(m) + '/' + p2(last)], MatchMode: 'between', CaseSensitive: true, AsString: false });
          const j = await post(tpl.url, tpl.headers, b); if (j && j.IsSuccessful === false) throw new Error(j.Message || 'server error');
          const d = dataOf(j);
          d.forEach(o => { const k = o.RecordId || JSON.stringify(o); if (seen.has(k)) return; seen.add(k); all.push(Object.assign({ BulanPosting: y + '-' + p2(m) }, o)); per[m]++; });
          if (d.length < ROWS) break; first += ROWS;
        }
      }
      return { all: all, per: per };
    };
    let field = 'PostingDate', r = await run(field);
    if (!r.all.length) { field = 'TransactionDate'; r = await run(field); }
    const name = 'BukuBesar_taxpayeraccounting_' + y + R.tag + '_pulled_' + today() + '.csv';
    if (r.all.length) saveCsv(r.all.map(o => flat(o, '', {})), name);
    let msg = 'Done: ' + r.all.length + ' rows' + (r.all.length ? ' saved as ' + name : '') + '\nGrouped by ' + field + ':';
    for (let m = R.m1; m <= R.m2; m++) msg += '\n' + y + '-' + p2(m) + ': ' + (r.per[m] || 0);
    if (!r.all.length) msg += '\n\nNothing came back. Use "Capture" on this page and send the file to Claude.';
    return msg;
  }

  // 3c. Bukti Potong Saya: list every type x month.
  const BP_TYPES = ['EBUPOTBPU', 'EBUPOTBPNR', 'EBUPOTBP21', 'EBUPOTBP26', 'EBUPOTBPA1', 'EBUPOTBPA2'];
  const bpLabel = c => { const x = c.replace(/^EBUPOT/, ''); return x === 'BPU' ? 'BPPU' : x; };
  async function listSlips(R) {
    const tpl = await needTemplate('bp'), base = JSON.parse(tpl.body), ROWS = 500, y = R.y, types = BP_TYPES.slice();
    if (base.WithholdingType && !types.includes(base.WithholdingType)) types.unshift(base.WithholdingType);
    const slips = [], sum = {}, err = {}, total = types.length * (R.m2 - R.m1 + 1); let step = 0, dup = 0;
    for (const T of types) {
      const FN = /BPA1$/.test(T) ? ['IncomePeriodCodeEnd'] : /BPA2$/.test(T) ? ['IncomePeriodCodeEnd', 'TaxPeriodCode'] : ['TaxPeriodCode'];
      let ci = 0, dead = false; const seen = new Set(); sum[T] = {};
      for (let m = R.m1; m <= R.m2 && !dead; m++) {
        step++; UI.status('Listing ' + bpLabel(T) + ' ' + y + '-' + p2(m) + ' (' + step + '/' + total + ')');
        let first = 0, got = 0, retry = false;
        for (let n = 0; n < 40; n++) {
          const b = clone(base); b.WithholdingType = T; b.TaxYear = String(y); if (typeof b.TaxPeriod === 'string') b.TaxPeriod = b.TaxPeriod.slice(0, -2) + p2(m); b.First = first; b.Rows = ROWS;
          b.Filters = (b.Filters || []).filter(f => !/^(TaxPeriodCode|IncomePeriodCodeEnd)$/.test(f.PropertyName));
          b.Filters.push({ PropertyName: FN[ci], Value: p2(m) + p2(m) + y, MatchMode: 'equals', CaseSensitive: true, AsString: false });
          let j; try { j = await post(tpl.url, tpl.headers, b); } catch (e) { j = { IsSuccessful: false, Message: String(e) }; }
          if (!j || !j.IsSuccessful) { if (m === R.m1 && ci < FN.length - 1) { ci++; retry = true; } else { err[T] = String((j && j.Message) || 'error').split('\n')[0].slice(0, 70); if (m === R.m1) dead = true; } break; }
          const d = dataOf(j);
          d.forEach(o => { const k = o.RecordId || JSON.stringify(o); if (seen.has(k)) { dup++; return; } seen.add(k); slips.push({ T: T, m: m, o: o }); got++; });
          if (d.length < ROWS) break; first += ROWS;
        }
        if (retry) { m--; step--; continue; }
        if (!dead) sum[T][m] = got;
      }
    }
    let msg = '';
    for (const T of types) { const c = sum[T], tot = Object.values(c).reduce((a, b) => a + b, 0), ms = Object.keys(c).filter(k => c[k] > 0).map(k => p2(k) + ':' + c[k]); msg += '\n' + bpLabel(T) + ': ' + (err[T] && !Object.keys(c).length ? 'not available for this account (skipped)' : err[T] ? 'ERROR - ' + err[T] : tot + ' rows' + (ms.length ? '  (' + ms.join(', ') + ')' : '')); }
    if (dup) msg += '\n(' + dup + ' duplicate rows removed)';
    return { tpl: tpl, base: base, slips: slips, summary: msg };
  }
  async function toolSlipsCsv() {
    const R = monthRange(), L = await listSlips(R);
    const rows = L.slips.map(s => Object.assign({ Jenis: bpLabel(s.T), MasaPajak: p2(s.m), TahunPajak: R.y }, flat(s.o, '', {})));
    const name = 'BuktiPotongSaya_' + R.y + R.tag + '_pulled_' + today() + '.csv';
    if (rows.length) saveCsv(rows, name);
    return 'Done: ' + rows.length + ' bukti potong' + (rows.length ? ' saved as ' + name : '') + '\n' + L.summary;
  }
  async function toolSlipsPdf() {
    const R = monthRange(), L = await listSlips(R), y = R.y, have = UI.have, root = L.tpl.url.slice(0, L.tpl.url.indexOf(EP.bp));
    let todo = L.slips.filter(s => !have.has(String(s.o.WithholdingSlipsNumber || '').toUpperCase())), skipped = L.slips.length - todo.length;
    const log = [], files = [], used = {}; let done = 0, idx = 0;
    L.slips.filter(s => have.has(String(s.o.WithholdingSlipsNumber || '').toUpperCase())).forEach(s => { const o = s.o; log.push([bpLabel(s.T), p2(s.m) + '-' + y, o.WithholdingSlipsNumber, o.EmployerNik, o.EmployerName, o.TaxObjectCode, o.TaxBase, o.IncomeTax, '', 'SUDAH ADA', 'skipped, you already have this PDF']); });
    if (!todo.length) return 'Nothing new: all ' + L.slips.length + ' bukti potong in this period are already in the files you chose.';
    async function one(s) {
      const o = s.o, no = o.WithholdingSlipsNumber || o.RecordId, masa = p2(s.m) + '-' + y;
      let name = cleanName(no + ' - ' + (o.Name || '') + ' - ' + masa + ' - ' + (o.EmployerName || '')).slice(0, 180);
      if (used[name]) name += ' (' + (++used[name]) + ')'; else used[name] = 1; name += '.pdf';
      const body = { WithholdingSlipsAggregateIdentifier: o.WithholdingslipsAggregateIdentifier || o.WithholdingSlipsAggregateIdentifier, WithholdingSlipsRecordIdentifier: o.RecordId, DocumentAggregateIdentifier: o.DocumentFormAggregateIdentifier, TaxpayerAggregateIdentifier: L.base.TaxpayerAggregateIdentifier, EbupotType: s.T, DocumentDate: String(o.LastUpdatedDate || o.CreationDate || '').slice(0, 19), TaxIdentificationNumber: o.TaxIdentificationNumber };
      let st = 'FAILED', why = '';
      if (!body.DocumentAggregateIdentifier) why = 'no PDF document id on Coretax';
      else for (let a = 0; a < 4; a++) {
        try { const j = await post(root + PDF_EP, L.tpl.headers, body), M = j && j.Payload && j.Payload.Message; if (M && M.Data) { files.push({ name: name, data: b64bytes(M.Data) }); st = 'OK'; why = ''; break; } why = (M && (M.ErrorMessage || (M.FileIsReady === false ? 'file not ready' : ''))) || (j && j.Message) || 'no PDF in reply'; } catch (e) { why = String(e); }
        await sleep(1500 * (a + 1));
      }
      log.push([bpLabel(s.T), masa, no, o.EmployerNik, o.EmployerName, o.TaxObjectCode, o.TaxBase, o.IncomeTax, st === 'OK' ? name : '', st, why]);
      done++; UI.status('PDF ' + done + '/' + todo.length + (skipped ? ' new' : '') + (log.filter(r => r[9] === 'FAILED').length ? '  (' + log.filter(r => r[9] === 'FAILED').length + ' failed)' : ''));
    }
    const worker = async () => { while (idx < todo.length) await one(todo[idx++]); };
    await Promise.all([worker(), worker(), worker()]);
    log.sort((a, b) => (a[1] + a[2]).localeCompare(b[1] + b[2]));
    const q = (v, i) => i === 3 && v ? '="' + v + '"' : typeof v === 'number' ? String(v).replace('.', ',') : (v == null ? '' : /[;"\n\r]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
    const list = '﻿' + [['Jenis', 'Masa Pajak', 'Nomor Bukti Potong', 'NPWP Pemotong', 'Nama Pemotong', 'Kode Objek Pajak', 'DPP', 'PPh', 'Nama File', 'Status', 'Keterangan'].join(';')].concat(log.map(r => r.map(q).join(';'))).join('\r\n');
    const ok = files.length; files.push({ name: '_DAFTAR_BUKTI_POTONG.csv', data: new TextEncoder().encode(list) });
    UI.status('Building ZIP...'); await sleep(30);
    const zn = 'BuktiPotong_' + y + R.tag + (skipped ? '_baru' : '') + '.zip';
    download(makeZip(files), zn);
    const fail = log.filter(r => r[9] === 'FAILED').length;
    return 'Done: ' + ok + ' PDFs saved in ' + zn + (skipped ? '\n(' + skipped + ' skipped because you already have them)' : '') + (fail ? '\n\n' + fail + ' failed - see _DAFTAR_BUKTI_POTONG.csv inside the ZIP. Run again for just that month to retry.' : '') + '\n' + L.summary;
  }

  // 3d. Capture, for adding new pages later.
  function toolCapture() {
    if (!CAP) { CAP = []; UI.capBtn.textContent = 'Stop capture & save file'; return 'Recording. Now use the page (search, open, download...), then press "Stop capture & save file".'; }
    const L = CAP; CAP = null; UI.capBtn.textContent = 'Capture (for new pages)';
    if (!L.length) return 'Nothing was recorded.';
    const out = L.map((x, i) => '=== CALL ' + (i + 1) + ' ===\nURL: ' + x.u + '\nMETHOD: ' + x.m + '\n\nREQUEST BODY:\n' + (x.b || '(none)') + '\n\nRESPONSE (first 4000 chars):\n' + String(x.t).slice(0, 4000)).join('\n\n');
    const n = 'coretax_capture_' + Date.now() + '.txt'; download(new Blob([out], { type: 'text/plain' }), n);
    return 'Saved ' + L.length + ' calls in ' + n + '. Send that file to Claude. (Your login token is not in it.)';
  }

  /* ---------- 4. Panel ---------- */
  const PAGES = {
    pk: { title: 'Faktur Keluaran (PK)', test: p => /output-?tax|outputinvoice|pajak-?keluaran/.test(p) },
    pm: { title: 'Faktur Masukan (PM)', test: p => /input-?tax|inputinvoice|pajak-?masukan/.test(p) },
    gl: { title: 'Buku Besar / Neraca', test: p => /balancesheet|accounting-portal/.test(p) },
    bp: { title: 'Bukti Potong Saya', test: p => /withholding-slips|my-withholding/.test(p) }
  };
  const UI = { ready: false, busy: false, have: new Set() };
  function el(tag, css, text) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
  const BTN = 'display:block;width:100%;margin:6px 0 0;padding:8px 10px;border:0;border-radius:6px;cursor:pointer;font:600 13px Arial,sans-serif;text-align:left;';
  function build() {
    const fab = el('button', 'position:fixed;right:16px;bottom:16px;z-index:2147483646;width:46px;height:46px;border-radius:50%;border:0;background:#1e2a5a;color:#f5c542;font:700 15px Arial,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);cursor:pointer', 'CT');
    fab.title = 'Coretax Tools';
    const panel = el('div', 'position:fixed;right:16px;bottom:72px;z-index:2147483646;width:320px;max-height:78vh;overflow:auto;background:#fff;color:#1e2a5a;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.3);font:13px Arial,sans-serif;display:none');
    const head = el('div', 'background:#1e2a5a;color:#fff;padding:10px 12px;border-radius:10px 10px 0 0;font-weight:700', 'Coretax Tools v' + VERSION);
    const body = el('div', 'padding:10px 12px');
    const pageLine = el('div', 'font-weight:700;margin-bottom:8px');
    const row = el('div', 'display:flex;gap:8px;margin-bottom:4px');
    const yl = el('label', 'flex:1'); yl.append(el('div', 'font-size:11px;color:#555', 'Year')); UI.year = el('input', 'width:100%;box-sizing:border-box;padding:5px;border:1px solid #bbb;border-radius:5px'); UI.year.value = String(new Date().getFullYear()); yl.append(UI.year);
    const ml = el('label', 'flex:1.4'); ml.append(el('div', 'font-size:11px;color:#555', 'Months (empty = all)')); UI.months = el('input', 'width:100%;box-sizing:border-box;padding:5px;border:1px solid #bbb;border-radius:5px'); UI.months.placeholder = 'e.g. 1-3 or 11'; ml.append(UI.months);
    row.append(yl, ml);
    UI.tools = el('div');
    UI.statusEl = el('div', 'margin-top:10px;font-size:12px;color:#1e2a5a;min-height:16px');
    UI.result = el('pre', 'margin:8px 0 0;padding:8px;background:#f4f5f9;border-radius:6px;font:12px Consolas,monospace;white-space:pre-wrap;display:none;max-height:260px;overflow:auto');
    const other = el('div', 'margin-top:10px;border-top:1px solid #ddd;padding-top:6px');
    UI.capBtn = el('button', BTN + 'background:#eceef5;color:#1e2a5a;font-weight:400', 'Capture (for new pages)');
    UI.capBtn.onclick = () => run(async () => toolCapture(), true);
    other.append(UI.capBtn);
    body.append(pageLine, row, UI.tools, UI.statusEl, UI.result, other);
    panel.append(head, body);
    fab.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; UI.refresh(); };
    document.body.append(panel, fab);
    UI.pageLine = pageLine; UI.ready = true; UI.refresh();
    let last = location.pathname; setInterval(() => { if (location.pathname !== last) { last = location.pathname; UI.refresh(); } }, 1000);
  }
  UI.status = t => { if (UI.statusEl) UI.statusEl.textContent = t; };
  UI.show = t => { UI.result.textContent = t; UI.result.style.display = t ? 'block' : 'none'; };
  function toolButton(label, fn, color) { const b = el('button', BTN + 'background:' + (color || '#1e2a5a') + ';color:' + (color ? '#000' : '#fff'), label); b.onclick = () => run(fn); return b; }
  async function run(fn, allowWhileBusy) {
    if (UI.busy && !allowWhileBusy) { UI.status('Please wait, a tool is still running.'); return; }
    UI.busy = !allowWhileBusy || UI.busy; if (!allowWhileBusy) UI.show('');
    try { const msg = await fn(); UI.show(msg || ''); UI.status(allowWhileBusy ? '' : 'Finished.'); }
    catch (e) { UI.show('Stopped: ' + (e && e.message || e)); UI.status(''); }
    finally { if (!allowWhileBusy) UI.busy = false; }
  }
  UI.refresh = function () {
    if (!UI.ready) return;
    const p = location.pathname.toLowerCase();
    const keys = Object.keys(PAGES).filter(k => PAGES[k].test(p));
    Object.keys(TPL).forEach(k => { if (!keys.includes(k)) keys.push(k); });
    UI.pageLine.textContent = keys.length ? keys.map(k => PAGES[k].title).join(' + ') : 'No tools for this page yet';
    UI.tools.textContent = '';
    if (keys.includes('pk')) UI.tools.append(toolButton('Faktur Keluaran -> CSV (per month)', () => toolInvoices('pk')));
    if (keys.includes('pm')) UI.tools.append(toolButton('Faktur Masukan -> CSV (per month)', () => toolInvoices('pm')));
    if (keys.includes('gl')) UI.tools.append(toolButton('Buku Besar -> CSV (per month)', toolLedger));
    if (keys.includes('bp')) {
      UI.tools.append(toolButton('Bukti Potong (all types) -> CSV', toolSlipsCsv));
      const box = el('div', 'margin-top:8px;padding:8px;background:#fff8e1;border-radius:6px;font-size:12px');
      const lab = el('div', '', 'Skip PDFs I already have (optional):');
      const inp = el('input', 'margin-top:4px;font-size:11px;width:100%'); inp.type = 'file'; inp.multiple = true; inp.accept = '.pdf,.zip';
      const info = el('div', 'margin-top:4px;color:#555', UI.have.size ? UI.have.size + ' bukti potong will be skipped.' : 'Select your PDFs (Ctrl+A in the folder) or an old ZIP. Only file names are read.');
      inp.onchange = async () => { const S = new Set(); info.textContent = 'Reading file names...'; for (const f of Array.from(inp.files || [])) { const ns = /\.zip$/i.test(f.name) ? await zipNames(f) : [f.name]; ns.forEach(n => { const x = slipNoFromName(n); if (x) S.add(x); }); } UI.have = S; info.textContent = S.size + ' bukti potong will be skipped.'; };
      UI.clearHave = () => { UI.have = new Set(); inp.value = ''; info.textContent = 'Select your PDFs (Ctrl+A in the folder) or an old ZIP. Only file names are read.'; };
      box.append(lab, inp, info);
      UI.tools.append(box, toolButton('Bukti Potong PDFs -> ZIP', toolSlipsPdf, '#f5c542'));
    }
    if (!keys.length) UI.tools.append(el('div', 'font-size:12px;color:#555', 'Open Faktur Keluaran/Masukan, Buku Besar or Bukti Potong Saya. For any other page, use Capture and send the file to Claude.'));
  };
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
  window.__ctTPL = TPL; // for troubleshooting in the console
})();
