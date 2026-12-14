CORETAX TOOLS v1.0 - Chrome extension
=====================================

INSTALL (one time)
1. Unzip this file. Keep the "coretax-tools" folder somewhere permanent,
   e.g. Documents\coretax-tools (Chrome loads it from there every time).
2. In Chrome, open:  chrome://extensions
3. Turn ON "Developer mode" (top right).
4. Click "Load unpacked" and choose the "coretax-tools" folder
   (the one that contains manifest.json).
5. Open or refresh any Coretax page. A round "CT" button appears at the
   bottom right. Click it to open the panel.

USE
- Year: defaults to this year.  Months: leave empty for all, or type 3 or 1-3.
- Faktur Keluaran / Faktur Masukan page -> "Faktur ... -> CSV (per month)"
  Pulls one month at a time (January first), no 10,000 limit.
- Buku Besar / Neraca page -> "Buku Besar -> CSV (per month)"
- Bukti Potong Saya page -> "Bukti Potong (all types) -> CSV"
                         -> "Bukti Potong PDFs -> ZIP"
  Optional: pick the PDFs you already have (Ctrl+A in the folder) or an old
  ZIP first, and only the missing PDFs are downloaded.
- If a tool says the page has not loaded its list yet: click Cari or the
  refresh button on the page once, then press the tool again.
- Capture: for a new Coretax page you want a tool for. Press Capture, use
  the page, press Stop, and send the file to Claude.

UPDATE TO A NEW VERSION
Replace the files in your coretax-tools folder with the new ones, then
click the reload arrow on the Coretax Tools card in chrome://extensions
and refresh the Coretax tab.

PRIVACY
Everything runs inside your own browser. The extension only talks to
coretaxdjp.pajak.go.id (with your normal login) and saves files to your
Downloads folder. It does not send data anywhere else.
