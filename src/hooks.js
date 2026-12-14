/* Unduh Massal Coretax — watch the page's own list requests.
   The tools repeat the request the Coretax page itself sent (same URL, headers, filters), with
   other months/years and bigger pages. The saved requests stay inside this closure. */
(function (U) {
  'use strict';
  if (U.hooked) return;
  U.hooked = true;

  U.EP = {
    pk: '/api/outputinvoice/list',
    pm: '/api/inputinvoice/list',
    gl: '/api/taxpayeraccounting/list',
    bp: '/api/GetMyWithholdingSlip'
  };
  U.PDF_EP = '/api/DownloadWithholdingSlips/download-pdf-document';

  const TPL = {};                       // last request the page sent, per list
  U.capture = { log: null };            // dev capture: an array while recording
  U.onTemplate = null;                  // set by the panel to refresh itself
  U.template = key => TPL[key] || null;
  U.templateKeys = () => Object.keys(TPL);

  function remember(url, headers, body) {
    for (const k in U.EP) {
      if (url.includes(U.EP[k]) && typeof body === 'string') {
        const h = {};
        for (const n in headers) if (!/^content-length$/i.test(n)) h[n] = headers[n];
        if (!Object.keys(h).some(n => /content-type/i.test(n))) h['Content-Type'] = 'application/json';
        TPL[k] = { url: new URL(url, location.href).href, headers: h, body: body, at: Date.now() };
        if (U.onTemplate) U.onTemplate();
      }
    }
  }

  U.origFetch = window.fetch.bind(window);

  const XO = XMLHttpRequest.prototype.open, XH = XMLHttpRequest.prototype.setRequestHeader, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__umcU = String(u); this.__umcM = m; this.__umcH = {}; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) { if (this.__umcH) this.__umcH[k] = v; return XH.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) {
    const u = this.__umcU || '';
    try { remember(u, this.__umcH || {}, b); } catch (e) { console.warn('[Unduh Massal Coretax] could not read a request', e); }
    if (U.capture.log && u.includes('/api/')) {
      const body = typeof b === 'string' ? b : '', m = this.__umcM;
      this.addEventListener('load', () => {
        let t;
        try { t = (this.responseType === '' || this.responseType === 'text') ? this.responseText : this.responseType === 'json' ? JSON.stringify(this.response) : '[file/binary response]'; } catch (e) { t = '[unreadable: ' + e + ']'; }
        if (U.capture.log) U.capture.log.push({ m: m, u: u, b: body, t: t });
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
      try { remember(url, h, body); } catch (e) { console.warn('[Unduh Massal Coretax] could not read a request', e); }
    }
    const res = await U.origFetch.apply(this, arguments);
    if (U.capture.log && url.includes('/api/')) {
      res.clone().text()
        .then(t => { if (U.capture.log) U.capture.log.push({ m: (op && op.method) || 'GET', u: url, b: body, t: t }); })
        .catch(e => { if (U.capture.log) U.capture.log.push({ m: (op && op.method) || 'GET', u: url, b: body, t: '[unreadable: ' + e + ']' }); });
    }
    return res;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
