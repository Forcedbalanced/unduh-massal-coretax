/* Unduh Massal Coretax — Capture, for building a tool for a new Coretax page.
   Developer only: the button shows when localStorage.umcDev === '1'. The file it saves holds real
   Coretax replies (tax data), so it is never offered to ordinary users. */
(function (U) {
  'use strict';
  U.devMode = () => { try { return localStorage.getItem('umcDev') === '1'; } catch (e) { return false; } };

  U.toolCapture = function () {
    if (!U.capture.log) {
      U.capture.log = [];
      U.ui.capBtn.textContent = 'Stop capture & simpan file';
      return 'Merekam. Pakai halamannya (cari, buka, unduh...), lalu tekan "Stop capture & simpan file".';
    }
    const L = U.capture.log; U.capture.log = null;
    U.ui.capBtn.textContent = 'Capture (developer)';
    if (!L.length) return 'Tidak ada yang terekam.';
    const out = L.map((x, i) => '=== CALL ' + (i + 1) + ' ===\nURL: ' + x.u + '\nMETHOD: ' + x.m + '\n\nREQUEST BODY:\n' + (x.b || '(none)') +
      '\n\nRESPONSE (' + String(x.t).length + ' chars, first 400000):\n' + String(x.t).slice(0, 400000)).join('\n\n');
    const n = 'coretax_capture_' + Date.now() + '.txt';
    U.download(new Blob([out], { type: 'text/plain' }), n);
    return 'Tersimpan ' + L.length + ' panggilan di ' + n + '. Berisi data pajak asli: simpan baik-baik. (Token login tidak ikut.)';
  };
})(globalThis.__umc || (globalThis.__umc = {}));
