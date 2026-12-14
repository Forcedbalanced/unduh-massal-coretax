/* Unduh Massal Coretax — minimal .xlsx writer (no library, no remote code).
   Cell types follow the JSON value: numbers stay numbers, ISO dates without a time zone become
   Excel dates, everything else is text — so NPWP, NIK and long numbers never turn into 2.16E+14. */
(function (U) {
  'use strict';
  const MAX_ROWS = 1048576, MAX_TEXT = 32767;
  // Zone-less, or WIB (+07:00) as every Coretax timestamp seen so far is: the WIB wall-clock time is
  // what Coretax shows, so it is kept as-is. Any other offset stays text rather than being shifted.
  const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:\+07:00)?)?$/;
  const EPOCH = Date.UTC(1899, 11, 30);

  /** XML text escape. Characters XML 1.0 cannot hold are written the way Excel does: _xHHHH_. */
  function esc(s) {
    return s.replace(/_x[0-9A-Fa-f]{4}_/g, m => '_x005F' + m.slice(1))
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, c => '_x' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '_')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  U.xmlEsc = esc;

  function colName(i) { let s = ''; i++; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
  U.colName = colName;

  /** Excel serial for "YYYY-MM-DD[THH:MM:SS]", or null when the text is not such a date. */
  U.excelDate = function (s) {
    const m = ISO.exec(s); if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return { serial: (t - EPOCH) / 86400000, hasTime: !!m[4] && (m[4] + m[5] + m[6]) !== '000000' };
  };

  // Style ids in styles.xml below: 0 default (numbers stay General: exact, no forced decimals),
  // 1 header, 2 date, 3 date+time.
  function cell(ref, v, where) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') {
      if (!isFinite(v)) throw new Error('Angka tidak valid di ' + where + ': ' + v);
      return '<c r="' + ref + '"><v>' + v + '</v></c>';
    }
    if (typeof v === 'boolean') return '<c r="' + ref + '" t="b"><v>' + (v ? 1 : 0) + '</v></c>';
    const s = String(v);
    const d = U.excelDate(s);
    if (d && d.serial >= 1) return '<c r="' + ref + '" s="' + (d.hasTime ? 3 : 2) + '"><v>' + d.serial + '</v></c>';
    if (s.length > MAX_TEXT) throw new Error('Teks di ' + where + ' lebih dari 32.767 karakter, batas Excel.');
    return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + esc(s) + '</t></is></c>';
  }

  function sheetXml(sh) {
    const cols = sh.columns, n = cols.length;
    if (sh.rows.length + 1 > MAX_ROWS) throw new Error('Sheet "' + sh.name + '" punya ' + sh.rows.length + ' baris, lebih dari batas Excel. Ambil per bulan.');
    const out = [];
    out.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">');
    out.push('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>');
    if (n) out.push('<cols>' + cols.map((c, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.min(50, Math.max(10, String(c.header).length + 2)) + '" customWidth="1"/>').join('') + '</cols>');
    out.push('<sheetData>');
    out.push('<row r="1">' + cols.map((c, i) => '<c r="' + colName(i) + '1" s="1" t="inlineStr"><is><t xml:space="preserve">' + esc(String(c.header)) + '</t></is></c>').join('') + '</row>');
    sh.rows.forEach((row, ri) => {
      const r = ri + 2;
      let x = '<row r="' + r + '">';
      for (let i = 0; i < n; i++) x += cell(colName(i) + r, row[cols[i].key], 'sheet "' + sh.name + '" baris ' + r + ' kolom ' + cols[i].header);
      out.push(x + '</row>');
    });
    out.push('</sheetData>');
    if (n && sh.rows.length) out.push('<autoFilter ref="A1:' + colName(n - 1) + (sh.rows.length + 1) + '"/>');
    out.push('</worksheet>');
    return out.join('');
  }

  /** Sheet names: max 31 chars, none of []:*?/\ , unique (case-insensitive). */
  U.sheetNames = function (names) {
    const used = new Set();
    return names.map(raw => {
      const base = String(raw).replace(/[\[\]:*?\/\\]/g, ' ').trim().slice(0, 31) || 'Sheet';
      let nm = base, k = 2;
      while (used.has(nm.toLowerCase())) { const suf = ' (' + k++ + ')'; nm = base.slice(0, 31 - suf.length) + suf; }
      used.add(nm.toLowerCase());
      return nm;
    });
  };

  const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts>' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  /** sheets: [{name, columns: [{key, header}], rows: [object]}] → Uint8Array parts of the .xlsx. */
  U.xlsxParts = function (sheets) {
    if (!sheets.length) throw new Error('Tidak ada sheet untuk ditulis.');
    const enc = new TextEncoder(), names = U.sheetNames(sheets.map(s => s.name));
    const files = [];
    const add = (name, text) => files.push({ name: name, data: enc.encode(text) });
    add('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      names.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>');
    add('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    add('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      names.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>');
    add('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      names.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
      '<Relationship Id="rId' + (names.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    add('xl/styles.xml', STYLES);
    sheets.forEach((s, i) => add('xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(Object.assign({}, s, { name: names[i] }))));
    return U.zipParts(files);
  };

  U.xlsxBlob = sheets => new Blob(U.xlsxParts(sheets), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
})(globalThis.__umc || (globalThis.__umc = {}));
