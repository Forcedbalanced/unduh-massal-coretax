/* Unduh Massal Coretax — "Laporkan masalah": a short email to the developer.
   It carries what broke, never tax data: numbers that could be an NPWP, NIK, amount or document
   number are masked, and the user sees the full text before their mail app sends anything. */
(function (U) {
  'use strict';
  U.REPORT_TO = 'support@autobuku.com';

  /** Mask anything that could identify a taxpayer or a document. */
  U.mask = s => String(s == null ? '' : s)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<id>')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>')
    .replace(/\d[\d.,\-\/]{4,}\d/g, '<angka>')
    .replace(/\b(?=[0-9A-Z]*\d)(?=[0-9A-Z]*[A-Z])[0-9A-Z]{8,}\b/g, '<nomor>');

  /** failure: {tool, error, info: {step, missing}} → the email body. */
  U.reportText = function (failure, path, ua) {
    const e = failure.error || {}, info = e.info || {};
    return [
      'Laporan masalah Unduh Massal Coretax',
      '',
      'Versi ekstensi: ' + U.VERSION,
      'Alat: ' + (failure.tool || '-'),
      'Langkah: ' + U.mask(info.step || '-'),
      'Jenis masalah: ' + (e.name || 'Error'),
      'Pesan: ' + U.mask(e.message || String(e)).slice(0, 400),
      'Kolom yang hilang: ' + ((info.missing && info.missing.length) ? info.missing.join(', ') : '-'),
      'Halaman: ' + U.mask(path || '-'),
      'Browser: ' + String(ua || '-').slice(0, 160),
      'Waktu: ' + new Date().toISOString(),
      '',
      '(Tidak ada data pajak di laporan ini. Tambahkan cerita singkat di bawah bila perlu.)',
      ''
    ].join('\n');
  };

  function mail(subject, text) {
    const a = document.createElement('a');
    a.href = 'mailto:' + U.REPORT_TO + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);
    document.body.appendChild(a); a.click(); a.remove();
  }
  U.openReport = text => mail('Laporan masalah Unduh Massal Coretax v' + U.VERSION, text);

  /** "Minta fitur": a short template; only the version and the (masked) page path are filled in. */
  U.requestText = (path) => [
    'Permintaan fitur Unduh Massal Coretax',
    '',
    'Halaman Coretax yang ingin diunduh (mis. Daftar SPT, Pembayaran/Kode Billing, Bukti Potong yang saya buat):',
    '',
    'Yang ingin didapat (Excel rekap, PDF, kolom tertentu, ...):',
    '',
    'Untuk apa / seberapa sering dipakai:',
    '',
    '(Mohon jangan lampirkan data pajak, NPWP, atau tangkapan layar berisi data klien.)',
    'Versi: ' + U.VERSION + ' | Halaman saat ini: ' + U.mask(path || '-'),
    ''
  ].join('\n');
  U.openRequest = path => mail('Permintaan fitur Unduh Massal Coretax', U.requestText(path));
})(globalThis.__umc || (globalThis.__umc = {}));
