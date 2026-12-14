# Chrome Web Store listing (copy into the developer dashboard)

**Name** (from manifest): Unduh Massal Coretax: Faktur Pajak & Bukti Potong ke Excel
**Category:** Productivity → Tools (Alat)  ·  **Language:** Indonesian

## Summary (manifest description, max 132)
Taken from `manifest.json` → `description`.

## Description
Unduh rekap Faktur Pajak, Buku Besar, dan Bukti Potong dari Coretax dalam satu klik, langsung jadi
Excel. Tidak perlu lagi membuka dan mengunduh satu per satu.

Yang bisa dilakukan:
• Faktur Keluaran dan Faktur Masukan: rekap Excel per masa pajak, satu tahun penuh atau bulan tertentu.
• Rincian barang/jasa setiap faktur (opsional), dicek terhadap total fakturnya.
• PDF semua faktur dan bukti potong dalam ZIP, dengan daftar isinya. Ribuan PDF dipecah otomatis per 500.
• Lewati PDF yang sudah Anda punya, termasuk yang diunduh langsung dari Coretax.
• Buku Besar (Taxpayer Account) ke Excel.
• Bukti Potong yang Anda terima ke Excel.

Cara pakai:
1. Login ke Coretax dan buka halaman Faktur Keluaran, Faktur Masukan, Buku Besar, atau Bukti Potong.
2. Klik tombol bulat di pojok kanan bawah.
3. Isi tahun (dan bulan bila perlu), lalu klik Unduh Excel atau Unduh PDF.

Privasi: semua berjalan di browser Anda. Data hanya dikirim ke Coretax, tidak ke server kami atau pihak
lain. Tanpa iklan dan tanpa analitik. Kode sumber terbuka:
https://github.com/Forcedbalanced/unduh-massal-coretax

Gratis, dari AutoBuku (https://autobuku.com), aplikasi pembukuan dan pajak untuk UMKM dan kantor
akuntan. Ada masalah atau ingin fitur baru? Gunakan tombol di panel ekstensi, atau email
support@autobuku.com.

Bukan aplikasi resmi Direktorat Jenderal Pajak.

## Privacy tab
- **Single purpose:** Mengunduh data dan dokumen pajak milik pengguna dari Coretax DJP ke file Excel dan
  ZIP di komputer pengguna.
- **Permission justification — host access to coretaxdjp.pajak.go.id (content script):** The extension
  adds its panel to Coretax pages and repeats the page's own list and download requests, with the
  user's session, to fetch every month and page at once. It runs on no other site.
- **Remote code:** No.
- **Data usage:** the extension handles "Financial and payment information" and "Personally
  identifiable information" (tax invoices, tax IDs) only locally, to build the user's own files. It is
  not collected or transmitted to the developer. Tick the three certifications (not sold, not used for
  unrelated purposes, not used for creditworthiness).
- **Privacy policy URL:** https://github.com/Forcedbalanced/unduh-massal-coretax/blob/main/PRIVACY.md

## Images
- Icon 128×128: `icons/icon128.png`.
- Screenshots 1280×800 (1–5): only synthetic data — never a real client's faktur list.
- Small promo tile 440×280.
