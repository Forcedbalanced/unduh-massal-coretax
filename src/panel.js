/* Unduh Massal Coretax — the round button and panel on Coretax pages. Loaded last. */
(function (U) {
  'use strict';
  const NAVY = '#1e2a5a', GOLD = '#f5c542';
  const PAGES = {
    pk: { title: 'Faktur Keluaran (PK)', test: p => /output-?tax|outputinvoice|pajak-?keluaran/.test(p) },
    pm: { title: 'Faktur Masukan (PM)', test: p => /input-?tax|inputinvoice|pajak-?masukan/.test(p) },
    gl: { title: 'Buku Besar / Neraca', test: p => /balancesheet|accounting-portal/.test(p) },
    bp: { title: 'Bukti Potong Saya', test: p => /withholding-slips|my-withholding/.test(p) }
  };
  const ui = U.ui = { ready: false, busy: false, have: { bp: new Set(), pk: new Set(), pm: new Set() }, items: { pk: false, pm: false } };
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
  const BTN = 'display:block;width:100%;margin:6px 0 0;padding:8px 10px;border:0;border-radius:6px;cursor:pointer;font:600 13px Arial,sans-serif;text-align:left;';
  const field = (label, css) => { const l = el('label', css); l.append(el('div', 'font-size:11px;color:#555', label)); const i = el('input', 'width:100%;box-sizing:border-box;padding:5px;border:1px solid #bbb;border-radius:5px'); l.append(i); return [l, i]; };

  // The same gold download arrow as the toolbar icon (icons/*.png), drawn on a 16-unit grid.
  // Built with createElementNS: no innerHTML, so the page's Trusted Types policy cannot block it.
  function arrowIcon(px, color) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', px); svg.setAttribute('height', px); svg.setAttribute('viewBox', '0 0 16 16');
    [['rect', { x: 7.05, y: 3, width: 1.9, height: 5.6 }], ['polygon', { points: '4.4,7.4 11.6,7.4 8,11.2' }], ['rect', { x: 3.4, y: 12.2, width: 9.2, height: 1.9 }]]
      .forEach(([tag, at]) => { const e = document.createElementNS(NS, tag); e.setAttribute('fill', color || GOLD); for (const k in at) e.setAttribute(k, at[k]); svg.append(e); });
    return svg;
  }

  U.status = t => { if (ui.statusEl) ui.statusEl.textContent = t; };
  function show(t) { ui.result.textContent = t; ui.result.style.display = t ? 'block' : 'none'; }
  function showReport(failure) {
    ui.report.textContent = '';
    const text = U.reportText(failure, location.pathname, navigator.userAgent);
    const pre = el('pre', 'margin:6px 0;padding:6px;background:#fff;border:1px solid #ddd;border-radius:5px;font:11px Consolas,monospace;white-space:pre-wrap;max-height:160px;overflow:auto', text);
    const send = el('button', BTN + 'background:' + GOLD + ';color:#000', 'Laporkan masalah (kirim email)');
    send.onclick = () => U.openReport(text);
    ui.report.append(el('div', 'font-weight:700', 'Bantu kami memperbaikinya'),
      el('div', 'font-size:12px;color:#555', 'Isi email di bawah ini yang akan terkirim ke ' + U.REPORT_TO + '. Tidak ada data pajak di dalamnya.'), pre, send);
    ui.report.style.display = 'block';
  }

  async function run(tool, fn, allowWhileBusy) {
    if (ui.busy && !allowWhileBusy) { U.status('Tunggu sebentar, alat lain masih berjalan.'); return; }
    if (!allowWhileBusy) { ui.busy = true; show(''); ui.report.style.display = 'none'; }
    try { const msg = await fn(); show(msg || ''); U.status(allowWhileBusy ? '' : 'Selesai.'); }
    catch (e) {
      U.status('');
      if (e instanceof U.UserError || e instanceof U.SessionError) show(e.message);
      else {
        show('Berhenti: ' + (e && e.message || e) + '\n\nAlat ini sepertinya rusak, kemungkinan karena Coretax berubah. Tidak ada file yang disimpan dari langkah yang gagal.');
        showReport({ tool: tool, error: e });
        console.error('[Unduh Massal Coretax]', e);
      }
    }
    finally { if (!allowWhileBusy) ui.busy = false; }
  }
  // The first button of a page is its Excel tool; Enter in Tahun/Bulan runs it (never a PDF download).
  // A download button: arrow icon, a bold action ("Unduh Excel") and one line on what is inside.
  const toolButton = (label, sub, fn, color) => {
    const gold = color === GOLD;
    const b = el('button', BTN + 'display:flex;align-items:center;gap:10px;padding:9px 12px;background:' + (gold ? GOLD : NAVY) + ';color:' + (gold ? '#000' : '#fff'));
    const text = el('span', 'display:flex;flex-direction:column;gap:1px');
    text.append(el('span', 'font-size:14px;font-weight:700', label), el('span', 'font-size:11px;font-weight:400;opacity:.85', sub));
    b.append(arrowIcon(20, gold ? NAVY : GOLD), text);
    b.onclick = () => run(label + ' (' + sub + ')', fn);
    if (!ui.primary) { ui.primary = b; b.title = 'Atau tekan Enter di kolom Tahun / Bulan'; }
    return b;
  };
  function enterRunsPrimary(input) {
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault(); e.stopPropagation(); // keep Coretax's own form from reacting to it
      if (ui.primary) ui.primary.click();
    });
  }

  // Per PDF tool: how to read a document number back out of a PDF name this tool saved.
  const NUMBER_OF = { bp: n => U.slipNoFromName(n), pk: n => U.fakturNoFromName(n), pm: n => U.fakturNoFromName(n) };
  const WHAT = { bp: 'bukti potong', pk: 'faktur', pm: 'faktur' };

  function pdfSkipBox(kind) {
    const box = el('div', 'margin-top:8px;padding:8px;background:#fff8e1;border-radius:6px;font-size:12px');
    const inp = el('input', 'margin-top:4px;font-size:11px;width:100%'); inp.type = 'file'; inp.multiple = true; inp.accept = '.pdf,.zip';
    const hint = 'Pilih PDF yang sudah ada (Cmd/Ctrl+A di foldernya) atau ZIP lama. Hanya nama file yang dibaca.';
    const info = el('div', 'margin-top:4px;color:#555', ui.have[kind].size ? ui.have[kind].size + ' ' + WHAT[kind] + ' akan dilewati.' : hint);
    inp.onchange = async () => {
      const S = new Set(); let unknown = 0; info.textContent = 'Membaca nama file...';
      try {
        for (const f of Array.from(inp.files || [])) {
          const ns = /\.zip$/i.test(f.name) ? await U.zipNames(f) : [f.name];
          ns.forEach(n => { if (!/\.pdf$/i.test(n)) return; const x = NUMBER_OF[kind](n); if (x) S.add(x); else unknown++; });
        }
      } catch (e) { ui.have[kind] = new Set(); inp.value = ''; info.textContent = 'Gagal membaca: ' + e.message; return; }
      ui.have[kind] = S;
      info.textContent = S.size + ' ' + WHAT[kind] + ' akan dilewati.' + (unknown ? ' ' + unknown + ' PDF tidak dikenali nomornya (nama file tidak berisi nomornya), jadi tetap akan diunduh.' : '');
    };
    box.append(el('div', '', 'Opsional: lewati PDF yang sudah Anda punya'), inp, info);
    return box;
  }
  // "Include item lines" for a faktur Excel: one extra Coretax request per faktur, so off by default.
  function itemsBox(kind) {
    const l = el('label', 'display:flex;gap:6px;align-items:flex-start;margin-top:6px;font-size:12px;cursor:pointer');
    const c = el('input', 'margin:2px 0 0'); c.type = 'checkbox'; c.checked = ui.items[kind];
    c.onchange = () => { ui.items[kind] = c.checked; };
    const t = el('span'); t.append(el('b', '', 'Sertakan rincian barang/jasa'), el('span', 'color:#555', ' (lebih lama: sekitar 6 menit per 1.000 faktur)'));
    l.append(c, t);
    return l;
  }
  const section = (title) => el('div', 'margin-top:14px;padding-top:8px;border-top:1px solid #e3e5ee;font-size:11px;font-weight:700;letter-spacing:.04em;color:#667', title);

  function refresh() {
    if (!ui.ready) return;
    const p = location.pathname.toLowerCase();
    const keys = Object.keys(PAGES).filter(k => PAGES[k].test(p));
    U.templateKeys().forEach(k => { if (!keys.includes(k)) keys.push(k); });
    ui.pageLine.textContent = keys.length ? keys.map(k => PAGES[k].title).join(' + ') : 'Belum ada alat untuk halaman ini';
    ui.tools.textContent = ''; ui.primary = null;
    if (keys.includes('pk')) ui.tools.append(toolButton('Unduh Excel', 'Rekap Faktur Keluaran, per masa pajak', () => U.toolFaktur('pk')), itemsBox('pk'),
      section('PDF FAKTUR KELUARAN'), pdfSkipBox('pk'), toolButton('Unduh PDF (ZIP)', 'Semua PDF Faktur Keluaran', () => U.toolFakturPdf('pk'), GOLD));
    if (keys.includes('pm')) ui.tools.append(toolButton('Unduh Excel', 'Rekap Faktur Masukan, per masa pajak', () => U.toolFaktur('pm')), itemsBox('pm'),
      section('PDF FAKTUR MASUKAN'), pdfSkipBox('pm'), toolButton('Unduh PDF (ZIP)', 'Semua PDF Faktur Masukan', () => U.toolFakturPdf('pm'), GOLD));
    if (keys.includes('gl')) ui.tools.append(toolButton('Unduh Excel', 'Buku Besar, per bulan posting', U.toolBukuBesar));
    if (keys.includes('bp')) ui.tools.append(toolButton('Unduh Excel', 'Rekap Bukti Potong, semua jenis', U.toolBuktiPotongXlsx),
      section('PDF BUKTI POTONG'), pdfSkipBox('bp'), toolButton('Unduh PDF (ZIP)', 'Semua PDF Bukti Potong', U.toolBuktiPotongPdf, GOLD));
    if (!keys.length) ui.tools.append(el('div', 'font-size:12px;color:#555', 'Buka halaman Faktur Keluaran/Masukan, Buku Besar, atau Bukti Potong Saya.'));
  }

  function build() {
    if (ui.ready || !document.body) return;
    const fab = el('button', 'position:fixed;right:16px;bottom:16px;z-index:2147483646;width:46px;height:46px;padding:0;border-radius:50%;border:0;background:' + NAVY + ';box-shadow:0 2px 8px rgba(0,0,0,.35);cursor:pointer;display:flex;align-items:center;justify-content:center');
    fab.append(arrowIcon(24));
    fab.title = 'Unduh Massal Coretax';
    const panel = el('div', 'position:fixed;right:16px;bottom:72px;z-index:2147483646;width:330px;max-height:78vh;overflow:auto;background:#fff;color:' + NAVY + ';border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.3);font:13px Arial,sans-serif;display:none');
    const head = el('div', 'background:' + NAVY + ';color:#fff;padding:10px 12px;border-radius:10px 10px 0 0');
    head.append(el('div', 'font-weight:700', 'Unduh Massal Coretax v' + U.VERSION));
    const by = el('a', 'color:' + GOLD + ';font-size:11px;text-decoration:none', 'oleh AutoBuku'); by.href = 'https://autobuku.com'; by.target = '_blank'; by.rel = 'noopener';
    head.append(by);
    const body = el('div', 'padding:10px 12px');
    ui.pageLine = el('div', 'font-weight:700;margin-bottom:8px');
    const row = el('div', 'display:flex;gap:8px;margin-bottom:4px');
    const [yl, yi] = field('Tahun', 'flex:1'), [ml, mi] = field('Bulan (kosong = semua)', 'flex:1.4');
    ui.year = yi; yi.value = String(new Date().getFullYear()); ui.months = mi; mi.placeholder = 'mis. 1-3, lalu Enter';
    enterRunsPrimary(yi); enterRunsPrimary(mi);
    row.append(yl, ml);
    ui.tools = el('div');
    ui.statusEl = el('div', 'margin-top:10px;font-size:12px;min-height:16px');
    ui.result = el('pre', 'margin:8px 0 0;padding:8px;background:#f4f5f9;border-radius:6px;font:12px Consolas,monospace;white-space:pre-wrap;display:none;max-height:260px;overflow:auto');
    ui.report = el('div', 'margin-top:8px;padding:8px;background:#fdecea;border-radius:6px;font-size:12px;display:none');
    const foot = el('div', 'margin-top:10px;border-top:1px solid #ddd;padding-top:6px;font-size:11px;color:#777',
      'Bukan aplikasi resmi DJP. Semua berjalan di browser Anda; data hanya dikirim ke Coretax.');
    body.append(ui.pageLine, row, ui.tools, ui.statusEl, ui.result, ui.report);
    if (U.devMode()) {
      ui.capBtn = el('button', BTN + 'background:#eceef5;color:' + NAVY + ';font-weight:400', 'Capture (developer)');
      ui.capBtn.onclick = () => run('Capture', async () => U.toolCapture(), true);
      body.append(ui.capBtn);
    }
    const ask = el('button', BTN + 'margin-top:10px;background:#fff;color:' + NAVY + ';border:1px solid ' + NAVY + ';font-weight:600;text-align:center',
      'Minta fitur atau halaman baru');
    ask.title = 'Kirim email ke ' + U.REPORT_TO + '. Tidak ada data pajak yang ikut terkirim.';
    ask.onclick = () => U.openRequest(location.pathname);
    body.append(ask, foot);
    panel.append(head, body);
    fab.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; refresh(); };
    document.body.append(panel, fab);
    ui.ready = true; U.onTemplate = refresh; refresh();
    let last = location.pathname;
    setInterval(() => { if (location.pathname !== last) { last = location.pathname; refresh(); } }, 1000);
  }

  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
  delete globalThis.__umc; // every file already holds its own reference; leave nothing for the page
})(globalThis.__umc || (globalThis.__umc = {}));
