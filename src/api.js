/* Unduh Massal Coretax — talking to Coretax: pacing, retries, and checking every reply.
   A reply that does not look the way the tools expect stops the run with a BreakError, which the
   panel shows with a "Laporkan masalah" button. It never turns into an empty file. */
(function (U) {
  'use strict';

  /** Coretax's API looks different from what this version expects. Reportable. */
  class BreakError extends Error {
    constructor(msg, info) { super(msg); this.name = 'BreakError'; this.info = info || {}; }
  }
  /** Login expired / not logged in. The user fixes it by logging in again. */
  class SessionError extends Error { constructor(msg) { super(msg); this.name = 'SessionError'; } }
  /** Coretax answered but refused (IsSuccessful = false). Reportable, with its own message. */
  class RefusedError extends Error {
    constructor(msg, info) { super(msg); this.name = 'RefusedError'; this.info = info || {}; }
  }
  U.BreakError = BreakError; U.SessionError = SessionError; U.RefusedError = RefusedError;

  const GAP_MS = 300;                 // pause between two requests
  const BUSY = [429, 502, 503, 504];  // "try again later" answers
  const BACKOFF_MS = [2000, 5000, 10000];
  let lastAt = 0;

  /** POST JSON to Coretax with the page's own headers. Returns the parsed reply. */
  U.post = (url, headers, body, step) => send('POST', url, headers, body, step);
  /** GET from Coretax with the page's own headers (minus the body's Content-Type). */
  U.get = (url, headers, step) => {
    const h = {};
    for (const k in headers) if (!/^content-type$/i.test(k)) h[k] = headers[k];
    return send('GET', url, h, undefined, step);
  };

  async function send(method, url, headers, body, step) {
    for (let attempt = 0; ; attempt++) {
      const wait = lastAt + GAP_MS - Date.now();
      if (wait > 0) await U.sleep(wait);
      lastAt = Date.now();
      const op = { method: method, headers: headers, credentials: 'include' };
      if (body !== undefined) op.body = JSON.stringify(body);
      const r = await U.origFetch(url, op);
      if (BUSY.includes(r.status)) {
        if (attempt < BACKOFF_MS.length) { U.status && U.status('Coretax sedang sibuk, menunggu ' + BACKOFF_MS[attempt] / 1000 + ' detik...'); await U.sleep(BACKOFF_MS[attempt]); continue; }
        throw new Error('Coretax masih sibuk (HTTP ' + r.status + ') setelah ' + (attempt + 1) + ' kali coba. Coba lagi beberapa menit lagi.');
      }
      return U.parseReply(r.status, await r.text(), step);
    }
  }

  /** HTTP status + body text → JSON, or the right error. Pure, for tests. */
  U.parseReply = function (status, text, step) {
    if (status === 401 || status === 403) throw new SessionError('Sesi Coretax habis atau tidak punya akses (HTTP ' + status + '). Login ulang, buka lagi halamannya, lalu coba lagi.');
    if (status < 200 || status >= 300) throw new BreakError('Coretax membalas HTTP ' + status + '.', { step: step });
    const t = String(text || '').trim();
    if (t.startsWith('<')) throw new SessionError('Coretax membalas halaman web, bukan data. Biasanya sesi sudah habis: login ulang lalu coba lagi.');
    try { return JSON.parse(t); } catch (e) { throw new BreakError('Balasan Coretax bukan JSON.', { step: step }); }
  };

  /**
   * Check a list reply. Returns {rows, total}. `required`: fields the tool reads from each row;
   * checked on the first row, so a renamed field stops the run instead of emptying a column.
   */
  U.listOf = function (j, step, required) {
    if (!j || typeof j !== 'object') throw new BreakError('Balasan Coretax kosong.', { step: step });
    if (j.IsSuccessful === false) throw new RefusedError('Coretax menolak: ' + (j.Message || '(tanpa pesan)'), { step: step });
    const p = j.Payload;
    if (!p || !Array.isArray(p.Data)) throw new BreakError('Bentuk balasan Coretax berubah: tidak ada daftar data.', { step: step, missing: ['Payload.Data'] });
    if (p.Data.length && required && required.length) {
      const missing = required.filter(k => !(k in p.Data[0]));
      if (missing.length) throw new BreakError('Kolom yang dibutuhkan hilang dari balasan Coretax: ' + missing.join(', ') + '.', { step: step, missing: missing });
    }
    return { rows: p.Data, total: typeof p.TotalRecords === 'number' ? p.TotalRecords : null };
  };

  /** Make sure we have the page's own request; if not, press Cari / refresh once for the user. */
  U.needTemplate = async function (key) {
    if (U.template(key)) return U.template(key);
    const cari = [...document.querySelectorAll('button')].find(b => /^\s*cari\s*$/i.test(b.textContent));
    const ic = document.querySelector('.pi-refresh'), ref = ic && (ic.closest('button') || ic);
    U.status('Meminta halaman memuat daftarnya sekali...');
    if (cari) cari.click(); else if (ref) ref.click();
    for (let i = 0; i < 50 && !U.template(key); i++) await U.sleep(200);
    if (!U.template(key)) throw new U.UserError('Halaman belum memuat daftarnya. Klik Cari (atau tombol refresh) di halaman sekali, lalu tekan tombol ini lagi.');
    return U.template(key);
  };
})(globalThis.__umc || (globalThis.__umc = {}));
