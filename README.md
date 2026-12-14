# Unduh Massal Coretax: Faktur Pajak & Bukti Potong ke Excel

Ekstensi Chrome/Brave gratis untuk mengunduh data Coretax sekaligus, tanpa klik satu per satu:

- **Faktur Keluaran / Faktur Masukan** → Excel, per Masa Pajak, tanpa batas 10.000 baris, dan
  **PDF faktur** dalam satu ZIP.
- **Buku Besar** → Excel, per bulan posting.
- **Bukti Potong Saya** (semua jenis) → Excel, dan **PDF bukti potong** dalam satu ZIP.

Dibuat oleh [AutoBuku](https://autobuku.com). **Bukan aplikasi resmi DJP** dan tidak berafiliasi dengan DJP.

## Privasi

Semua berjalan di browser Anda sendiri, dengan login Coretax Anda. Ekstensi ini hanya berbicara
dengan `coretaxdjp.pajak.go.id` dan menyimpan file ke folder Downloads. Tidak ada data yang
dikirim ke AutoBuku atau ke pihak lain. Kodenya terbuka di repositori ini.

## Pasang (sementara, sebelum tersedia di Chrome Web Store)

1. Unduh repositori ini (Code → Download ZIP), ekstrak ke folder yang tidak akan dipindah.
2. Buka `chrome://extensions` (Brave: `brave://extensions`).
3. Nyalakan **Developer mode** (kanan atas).
4. Klik **Load unpacked**, pilih folder yang berisi `manifest.json`.
5. Buka atau muat ulang halaman Coretax. Tombol bulat biru dengan panah kuning muncul di pojok kanan bawah.

Mengklik ikon ekstensi di toolbar hanya menampilkan petunjuk; alatnya ada di halaman Coretax.

## Cara pakai

- **Tahun**: otomatis tahun ini. **Bulan**: kosongkan untuk semua bulan, atau isi `3` atau `1-3`.
  Tekan **Enter** di kolom Tahun atau Bulan untuk langsung mengunduh Excel halaman itu (bukan PDF).
- Di setiap halaman ada tombol **Unduh Excel** (rekap) dan, untuk faktur dan bukti potong,
  **Unduh PDF (ZIP)**:
  - Faktur Keluaran / Masukan: rekap per masa pajak, dan PDF semua faktur. Centang **Sertakan rincian
    barang/jasa** untuk sheet tambahan berisi setiap baris barang/jasa (lebih lama: sekitar 6 menit per
    1.000 faktur). Rincian dicek terhadap total fakturnya; selisih Rp 1 atau lebih ada di sheet Selisih,
    dan faktur yang rinciannya gagal dibaca ada di sheet Gagal.
  - Buku Besar / Neraca: rekap per bulan posting.
  - Bukti Potong Saya: rekap semua jenis, dan PDF semua bukti potong.
- Untuk PDF (faktur maupun bukti potong): pilih dulu PDF yang sudah Anda punya (atau ZIP lama) agar
  hanya yang belum ada yang diunduh. Yang dikenali: file yang dulu disimpan alat ini (namanya
  diawali nomor dokumen) dan PDF faktur yang diunduh langsung dari Coretax.
- Unduhan besar dibagi otomatis menjadi beberapa ZIP berisi maks. 500 PDF (sekitar 100 MB), masing-masing
  disimpan begitu selesai. Bila browser bertanya izin "mengunduh beberapa file", pilih Izinkan. Bila sesi
  Coretax habis di tengah jalan, ZIP yang sudah tersimpan tetap ada: login ulang, pilih ZIP itu di
  "Lewati PDF", lalu jalankan lagi.
- Bila alat bilang halaman belum memuat daftarnya: klik **Cari** atau tombol refresh di halaman
  sekali, lalu tekan tombol alatnya lagi.

Isi file Excel: kolom yang sudah dikenali memakai nama Indonesia; kolom lain memakai nama asli
dari Coretax. Data berbentuk daftar (misalnya rincian barang) ada di sheet terpisah, ditautkan ke
baris induknya lewat kolom **Baris Induk**. NPWP dan nomor dokumen disimpan sebagai teks.

## Kalau alatnya rusak

Coretax bisa berubah sewaktu-waktu. Bila balasan Coretax tidak seperti yang diharapkan, alat
berhenti (tidak menyimpan file setengah jadi) dan menampilkan tombol **Laporkan masalah**. Tombol
itu membuka email ke support@autobuku.com berisi versi, langkah yang gagal, dan pesan
kesalahan. Tidak ada data pajak di dalamnya, dan Anda bisa membacanya sebelum mengirim.

## Perbarui

Ganti isi folder dengan versi baru, klik ikon reload pada kartu ekstensi di `chrome://extensions`,
lalu muat ulang tab Coretax.

---

## Developer notes (English)

- **How it works.** Content scripts run in the page's `MAIN` world at `document_start`. `src/hooks.js`
  wraps `fetch`/`XMLHttpRequest` to remember the page's own list request per endpoint; the tools
  replay it with other months/years and larger pages. Every file attaches to one namespace object,
  and `src/panel.js` (loaded last) deletes the global name so nothing stays visible to the page.
- **Files.** `util` (helpers), `zip` (stored ZIP), `xlsx` (writer, no library), `columns` (API record
  → sheets, `U.LABELS`), `api` (pacing, 429/503 back-off, reply checks), `report` (masked mailto),
  `dev-capture`, `tools/*`, `panel`. Keep each file under ~300 lines.
- **Fail closed.** A reply that does not match what a tool reads throws `BreakError`, and nothing
  is downloaded. Add a field a tool depends on to its `REQUIRED` list.
- **Adding column labels / a new page.** Set `localStorage.umcDev = '1'` on the Coretax tab and
  reload: a **Capture** button appears. The capture file holds real tax data; extract only key
  names from it, never commit it (`.gitignore` blocks `coretax_capture_*.txt`).
- **Tests.** `npm test` (plain `node --test`, no dependencies) covers the pure modules and runs the
  three tools end to end against a fake Coretax.
- **License: GNU AGPL-3.0 (only).** Copyright (C) 2026 AutoBuku. Anyone may use, change and share
  this code, but whoever distributes a changed version, or runs one for users over a network (for
  example inside a web service), must publish its full source under the same license. Versions
  before commit `0e22591` were published as MIT. Outside contributions are accepted only with a
  contributor agreement that lets AutoBuku keep relicensing the code.
