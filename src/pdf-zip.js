/* Unduh Massal Coretax — download many PDFs from Coretax into ZIPs, with a list of what happened
   to each one. Shared by the bukti potong and faktur PDF tools.
   A ZIP is built in memory, so a big run is split into parts of PDF_PART_SIZE PDFs: each part is
   saved as soon as it is complete and its memory let go before the next starts. */
(function (U) {
  'use strict';
  const WORKERS = 2, TRIES = 4;
  U.PDF_PART_SIZE = 500; // a Coretax PDF is about 0.2 MB, so one part is about 100 MB

  /**
   * The faktur number in a PDF name: this tool's own ("<17 digits> - ...") or one Coretax's download
   * button saved ("OutputTaxInvoice-<id>-<NPWP>-<17 digits>-<NPWP>.pdf", also InputTaxInvoice-,
   * possibly with a browser " (1)" suffix). Anything else: null.
   */
  U.fakturNoFromName = function (n) {
    const base = String(n).split(/[\\\/]/).pop();
    const a = base.split(' - ')[0].trim();
    if (/^\d{17}$/.test(a)) return a;
    const m = base.match(/^(?:Output|Input)TaxInvoice-.*?-(\d{17})-\d{15,16}(?: \(\d+\))?\.pdf$/i);
    return m ? m[1] : null;
  };

  /**
   * Download each job's PDF. jobs: [{name, body, why, cells}] where `why` (optional) says the job
   * cannot be requested, and `cells` are the job's columns in the list. Returns {files, log, failed};
   * every log row is cells + [file name, status, reason]. A session error stops the whole run.
   * progress: {done, total} shared across parts, for the status line.
   */
  async function downloadPdfs(url, headers, jobs, label, used, progress) {
    const files = [], log = [];
    let idx = 0, failed = 0;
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
      if (!ok) { failed++; progress.failed++; }
      log.push(job.cells.concat([ok ? name : '', ok ? 'OK' : 'GAGAL', why]));
      progress.done++;
      U.status('PDF ' + progress.done + '/' + progress.total + (progress.parts > 1 ? ' (bagian ' + progress.part + ' dari ' + progress.parts + ')' : '') +
        (progress.failed ? '  (' + progress.failed + ' gagal)' : ''));
    }
    const worker = async () => { while (idx < jobs.length) await one(jobs[idx++]); };
    await Promise.all(Array.from({ length: WORKERS }, worker));
    return { files: files, log: log, failed: failed };
  }

  function listFile(fileName, cols, rows) {
    const listRows = rows.map(r => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
    return U.xlsxBlob([{ name: 'Daftar', columns: cols.map(c => ({ key: c, header: c })), rows: listRows }])
      .arrayBuffer().then(b => ({ name: fileName, data: new Uint8Array(b) }));
  }

  /**
   * Download every job into one or more ZIPs.
   * o: {url, headers, jobs, label, cols, listName, skippedRows, sort, zipName(suffix)}.
   * Each ZIP holds its PDFs and _DAFTAR_<listName>.xlsx for them; the last one also holds
   * _DAFTAR_<listName>_SEMUA.xlsx (every part, plus the PDFs skipped as already there).
   * Returns {saved: [zip names], ok, failed}. If the session ends mid-run, the parts already
   * saved stay saved and the error says which, so a rerun can skip them.
   */
  U.downloadPdfsToZips = async function (o) {
    const parts = Math.max(1, Math.ceil(o.jobs.length / U.PDF_PART_SIZE)), saved = [], all = [], used = {};
    const progress = { done: 0, total: o.jobs.length, failed: 0, part: 1, parts: parts };
    let ok = 0;
    for (let p = 0; p < parts; p++) {
      progress.part = p + 1;
      const jobs = o.jobs.slice(p * U.PDF_PART_SIZE, (p + 1) * U.PDF_PART_SIZE);
      let D;
      try { D = await downloadPdfs(o.url, o.headers, jobs, o.label, used, progress); }
      catch (e) {
        if (e instanceof U.SessionError && saved.length) {
          throw new U.SessionError(e.message + '\n\n' + saved.length + ' dari ' + parts + ' bagian sudah tersimpan: ' + saved.join(', ') +
            '. Setelah login ulang, pilih ZIP itu di "Lewati PDF yang sudah saya punya" lalu jalankan lagi; yang sudah ada tidak diunduh ulang.');
        }
        throw e;
      }
      D.log.sort(o.sort); all.push(...D.log); ok += D.files.length;
      const name = o.zipName(parts > 1 ? '_bagian-' + U.p2(p + 1) + '-dari-' + U.p2(parts) : '');
      const files = D.files.concat([await listFile('_DAFTAR_' + o.listName + '.xlsx', o.cols, D.log)]);
      if (p === parts - 1) files.push(await listFile('_DAFTAR_' + o.listName + '_SEMUA.xlsx', o.cols, o.skippedRows.concat(all).sort(o.sort)));
      U.status('Menyimpan ZIP' + (parts > 1 ? ' bagian ' + (p + 1) + ' dari ' + parts : '') + '...'); await U.sleep(30);
      U.download(U.makeZip(files), name);
      saved.push(name);
    }
    return { saved: saved, ok: ok, failed: progress.failed };
  };

  /** The result text shared by the PDF tools. */
  U.pdfResult = function (R, what, skipped) {
    let msg = R.failed ? 'PERHATIAN: ' + R.failed + ' PDF gagal diunduh, lihat _DAFTAR_..._SEMUA.xlsx di ZIP terakhir. Jalankan lagi untuk bulan itu saja (pilih ZIP-ZIP ini agar yang sudah ada dilewati).\n\n' : '';
    msg += 'Selesai: ' + R.ok + ' PDF ' + what + ' disimpan di ' + (R.saved.length > 1 ? R.saved.length + ' ZIP (maks. ' + U.PDF_PART_SIZE + ' PDF per ZIP):\n- ' + R.saved.join('\n- ') : R.saved[0]);
    if (R.saved.length > 1) msg += '\n\nPastikan ke-' + R.saved.length + ' ZIP ada di folder Downloads. Bila browser bertanya atau memblokir "mengunduh beberapa file", izinkan untuk situs ini, lalu jalankan lagi dengan memilih ZIP yang sudah ada di "Lewati PDF": hanya yang belum ada yang diunduh.';
    if (skipped) msg += '\n(' + skipped + ' dilewati karena sudah Anda punya)';
    return msg;
  };
})(globalThis.__umc || (globalThis.__umc = {}));
