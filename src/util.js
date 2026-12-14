/* Unduh Massal Coretax — shared helpers.
   Every file attaches to one namespace object. panel.js removes the global name at the end of
   loading, so nothing stays visible to the Coretax page (each file keeps its own reference). */
(function (U) {
  'use strict';
  U.VERSION = '1.2.0';

  const p2 = n => String(n).padStart(2, '0');
  U.p2 = p2;
  U.sleep = t => new Promise(r => setTimeout(r, t));
  U.clone = o => JSON.parse(JSON.stringify(o));
  U.DT = /^\d{4}[\/-]\d{2}[\/-]\d{2}/;
  U.today = (d = new Date()) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  U.cleanName = s => String(s || '').replace(/[\\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();

  /** A problem the user can fix (bad input, page not loaded). Shown as-is, no report button. */
  class UserError extends Error { constructor(msg) { super(msg); this.name = 'UserError'; } }
  U.UserError = UserError;

  /**
   * Parse the Tahun / Bulan inputs. `monthsText` empty means every month up to now (this year)
   * or all twelve (a past year). Throws UserError on anything else.
   */
  U.monthRange = function (yearText, monthsText, now = new Date()) {
    const y = parseInt(String(yearText).trim(), 10);
    if (!(y > 2000 && y < 2100) || !/^\d{4}$/.test(String(yearText).trim())) throw new UserError('Isi tahun seperti 2026.');
    let m1 = 1, m2 = y === now.getFullYear() ? now.getMonth() + 1 : 12;
    const s = String(monthsText || '').trim();
    if (s) {
      const mm = s.match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?$/);
      if (!mm) throw new UserError('Bulan: kosongkan untuk semua bulan, atau isi misalnya 3 atau 1-3.');
      m1 = +mm[1]; m2 = +(mm[2] || mm[1]);
      if (m1 < 1 || m2 > 12 || m1 > m2) throw new UserError('Bulan harus antara 1 dan 12, dari kecil ke besar.');
    }
    return { y: y, m1: m1, m2: m2, tag: s ? '_bulan_' + p2(m1) + (m2 !== m1 ? '-' + p2(m2) : '') : '' };
  };

  /**
   * The bukti potong number in a PDF/ZIP entry name. Our own files start with "<number> - ".
   * Otherwise look for a 9-character slip number starting with its two-digit year (24..39: Coretax
   * went live in 2025; the old code accepted only "26", i.e. 2026 slips).
   */
  U.slipNoFromName = function (n) {
    n = String(n).split(/[\\\/]/).pop();
    const a = n.split(' - ')[0].trim();
    if (/^[0-9A-Z]{8,12}$/i.test(a)) return a.toUpperCase();
    const m = n.match(/\b(?:2[4-9]|3\d)[0-9A-Z]{7}\b/i);
    return m ? m[0].toUpperCase() : null;
  };

  /**
   * The taxpayer a download belongs to, read from its rows: the NPWP field that is the same on every
   * row (SellerTIN for Faktur Keluaran, BuyerTIN for Masukan, ...). Returns {npwp, name, note}.
   * npwp is null when there are no rows or the rows disagree; note then says why, for the result.
   */
  U.identity = function (rows, tinKey, nameKey) {
    const tins = new Set(rows.map(r => r[tinKey]).filter(v => v != null && v !== ''));
    if (!rows.length) return { npwp: null, name: null, note: '' };
    if (tins.size !== 1) return { npwp: null, name: null, note: 'Nama file tanpa NPWP: ' + (tins.size ? tins.size + ' NPWP berbeda' : 'tidak ada NPWP') + ' di kolom ' + tinKey + '.' };
    const names = new Set(rows.map(r => r[nameKey]).filter(v => v != null && v !== ''));
    return { npwp: String([...tins][0]), name: names.size === 1 ? String([...names][0]) : null, note: '' };
  };

  /** <jenis>[_<NPWP>[_<nama>]]_<tahun>[_bulan_..]_diunduh_<tanggal>.<ext>. The name is left out when the rows spell it more than one way. */
  U.fileName = function (kind, y, tag, ext, who) {
    const w = who && who.npwp ? '_' + U.cleanName(who.npwp + (who.name ? '_' + who.name : '')).replace(/ /g, '-').slice(0, 70) : '';
    return kind + w + '_' + y + tag + '_diunduh_' + U.today() + '.' + (ext || 'xlsx');
  };

  U.b64bytes = function (s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

  U.download = function (blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
})(globalThis.__umc || (globalThis.__umc = {}));
