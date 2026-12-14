/* Unduh Massal Coretax — minimal ZIP writer/reader (stored, no compression).
   Used for the bukti potong PDF bundle and as the container of the .xlsx files. */
(function (U) {
  'use strict';
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  U.crc32 = function (u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  const MAX = 0xFFFFFFFF;

  /** files: [{name, data: Uint8Array}] → array of Uint8Array parts forming one ZIP. */
  U.zipParts = function (files) {
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    if (files.length > 0xFFFF) throw new Error('Terlalu banyak file untuk satu ZIP (' + files.length + ').');
    for (const f of files) {
      const nm = enc.encode(f.name), d = f.data, c = U.crc32(d), h = new DataView(new ArrayBuffer(30));
      if (d.length >= MAX || off + 30 + nm.length + d.length >= MAX) throw new Error('ZIP lebih dari 4 GB. Pecah per bulan.');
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
    return parts.concat(cd, [new Uint8Array(z.buffer)]);
  };

  U.makeZip = (files, type) => new Blob(U.zipParts(files), { type: type || 'application/zip' });

  /** Entry names in a ZIP's central directory. Throws if the bytes are not a readable ZIP. */
  U.zipNamesFromBytes = function (buf) {
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = []; let e = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new U.UserError('Bukan file ZIP yang bisa dibaca.');
    const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (p + 46 > buf.length || v.getUint32(p, true) !== 0x02014b50) throw new U.UserError('Isi ZIP rusak atau terpotong (' + k + ' dari ' + n + ' nama terbaca).');
      const ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
      out.push(dec.decode(buf.subarray(p + 46, p + 46 + ln))); p += 46 + ln + lx + lc;
    }
    return out;
  };
  U.zipNames = async file => U.zipNamesFromBytes(new Uint8Array(await file.arrayBuffer()));
})(globalThis.__umc || (globalThis.__umc = {}));
