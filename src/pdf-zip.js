/* Unduh Massal Coretax — download many PDFs from Coretax into one ZIP, with a list of what
   happened to each one. Shared by the bukti potong and faktur PDF tools. */
(function (U) {
  'use strict';
  const WORKERS = 2, TRIES = 4;
  // One ZIP is built in memory; a Coretax PDF is about 0.2 MB, so 1,000 PDFs is about 200 MB.
  U.MAX_PDFS = 1000;

  /** The faktur number at the start of a PDF name this tool saved ("<17 digits> - ..."). */
  U.fakturNoFromName = function (n) {
    const a = String(n).split(/[\\\/]/).pop().split(' - ')[0].trim();
    return /^\d{17}$/.test(a) ? a : null;
  };

  /**
   * Download each job's PDF. jobs: [{name, body, why, cells}] where `why` (optional) says the job
   * cannot be requested, and `cells` are the job's columns in the list. Returns {files, log, failed};
   * every log row is cells + [file name, status, reason]. A session error stops the whole run.
   */
  U.downloadPdfs = async function (url, headers, jobs, label) {
    const files = [], log = [], used = {};
    let idx = 0, done = 0, failed = 0;
    async function one(job) {
      let name = U.cleanName(job.name).slice(0, 180);
      if (used[name]) name += ' (' + (++used[name]) + ')'; else used[name] = 1;
      name += '.pdf';
      let ok = false, why = job.why || '';
      if (!job.why) for (let a = 0; a < TRIES; a++) {
        try {
          const j = await U.post(url, headers, job.body, 'PDF ' + label), M = j && j.Payload && j.Payload.Message;
          if (M && M.Data) { files.push({ name: name, data: U.b64bytes(M.Data) }); ok = true; why = ''; break; }
          why = (M && (M.ErrorMessage || (M.FileIsReady === false ? 'file belum siap' : ''))) || (j && j.Message) || 'balasan tanpa PDF';
        } catch (e) {
          if (e instanceof U.SessionError) throw e;
          why = e.message || String(e);
        }
        await U.sleep(1500 * (a + 1));
      }
      if (!ok) failed++;
      log.push(job.cells.concat([ok ? name : '', ok ? 'OK' : 'GAGAL', why]));
      done++;
      U.status('PDF ' + done + '/' + jobs.length + (failed ? '  (' + failed + ' gagal)' : ''));
    }
    const worker = async () => { while (idx < jobs.length) await one(jobs[idx++]); };
    await Promise.all(Array.from({ length: WORKERS }, worker));
    return { files: files, log: log, failed: failed };
  };

  /** Refuse a run that would build an oversized ZIP in memory, before anything is downloaded. */
  U.checkPdfCount = function (n) {
    if (n > U.MAX_PDFS) throw new U.UserError(n + ' PDF baru dalam satu kali unduh terlalu banyak (batas ' + U.MAX_PDFS +
      ', sekitar 200 MB). Pilih lebih sedikit bulan, lalu ulangi untuk bulan berikutnya; pilih ZIP sebelumnya agar yang sudah ada dilewati.');
  };

  /** files + the list (as _DAFTAR_<listName>.xlsx inside) → one ZIP download. */
  U.saveZipWithList = async function (zipName, files, listName, cols, rows) {
    const listRows = rows.map(r => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
    const blob = U.xlsxBlob([{ name: 'Daftar', columns: cols.map(c => ({ key: c, header: c })), rows: listRows }]);
    const all = files.concat([{ name: '_DAFTAR_' + listName + '.xlsx', data: new Uint8Array(await blob.arrayBuffer()) }]);
    U.status('Menyusun ZIP...'); await U.sleep(30);
    U.download(U.makeZip(all), zipName);
  };
})(globalThis.__umc || (globalThis.__umc = {}));
