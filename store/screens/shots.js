/* Store screenshots: the extension's real panel next to mockups filled with made-up data.
   Every company, NPWP, number and amount here is invented. Screen picked by ?s=N. */
(function () {
  const s = +(new URLSearchParams(location.search).get('s') || 1);
  const CO = ['PT CONTOH MAJU BERSAMA', 'CV SINAR ILUSTRASI', 'PT DEMO NIAGA UTAMA', 'UD SUMBER CONTOH', 'PT ILUSTRASI JAYA ABADI', 'CV MITRA PERAGA', 'PT SAMPEL KARYA MANDIRI', 'PT TELADAN SENTOSA'];
  const NPWP = i => '00' + String(i + 1).repeat(4).slice(0, 4) + String(i + 2).repeat(4).slice(0, 4) + String(i + 3).repeat(3).slice(0, 3) + '000';
  const DPP = [12500000, 4750000, 38200000, 2150000, 9900000, 15600000, 6300000, 27450000, 1880000, 11200000, 5400000, 19750000];
  const no = i => '040026000000' + String(1201 + i * 7).padStart(5, '0');
  const date = i => '2026-' + String(1 + Math.floor(i / 2)).padStart(2, '0') + '-' + String(i % 2 ? 17 : 4).padStart(2, '0');
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function sheet(file, cols, rows, tabs, widths, active) {
    const L = 'ABCDEFGHIJ';
    let h = '<div class="win"><div class="bar"><i></i><i></i><i></i><span>' + esc(file) + '</span></div><table><colgroup><col style="width:34px">' +
      widths.map(w => '<col style="width:' + w + 'px">').join('') + '</colgroup><tr><th class="rn"></th>' + cols.map((c, i) => '<th>' + L[i] + '</th>').join('') + '</tr>';
    h += '<tr class="h"><td class="rn">1</td>' + cols.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>';
    rows.forEach((r, i) => { h += '<tr><td class="rn">' + (i + 2) + '</td>' + r.map(v => '<td' + (typeof v === 'number' ? ' class="n"' : '') + '>' + esc(v) + '</td>').join('') + '</tr>'; });
    return h + '</table><div class="tabs">' + tabs.map((t, i) => i === (active || 0) ? '<b>' + t + '</b>' : '<span>' + t + '</span>').join('') + '</div></div>';
  }
  const fileFK = 'FakturKeluaran_0011112222333000_PT-CONTOH-MAJU-BERSAMA_2026_diunduh_2026-12-14.xlsx';
  const S = {
    1: {
      by: 'Gratis · oleh AutoBuku', h1: 'Rekap Faktur Pajak dari Coretax<br>ke Excel, satu klik',
      sub: 'Satu tahun penuh atau bulan tertentu, Faktur Keluaran dan Masukan. Tidak perlu lagi membuka dan mengunduh satu per satu.',
      body: () => sheet(fileFK, ['Nomor Faktur Pajak', 'Tanggal Faktur Pajak', 'NPWP Pembeli', 'Nama Pembeli', 'Harga Jual/Penggantian/DPP', 'PPN'],
        DPP.slice(0, 11).map((d, i) => [no(i), date(i), NPWP(i % 7 + 1), CO[i % 7 + 1], d, Math.round(d * 0.11)]), ['Faktur Keluaran'], [136, 132, 132, 178, 92, 86]),
      result: 'Selesai: 1.248 faktur, disimpan sebagai\n' + fileFK + '\n2026-01: 97\n2026-02: 104\n2026-03: 112\n…',
      callout: 'Tombol ini muncul di halaman Coretax'
    },
    2: {
      by: 'Rincian barang/jasa', h1: 'Setiap baris barang dan jasa,<br>dicek terhadap totalnya',
      sub: 'Centang “Sertakan rincian barang/jasa”. Rinciannya masuk sheet sendiri dan otomatis dicocokkan dengan total setiap faktur.',
      body: () => {
        const items = [['Kertas HVS A4 80 gr', 40, 'Rim', 52000], ['Tinta printer hitam', 12, 'Piece', 185000], ['Jasa servis printer', 1, 'Unit', 750000], ['Map plastik', 200, 'Piece', 3500], ['Kabel LAN 10 m', 15, 'Piece', 68000], ['Jasa instalasi jaringan', 1, 'Unit', 2400000], ['Stapler besar', 6, 'Piece', 95000], ['Kertas label', 25, 'Pak', 42000], ['Jasa konsultasi', 3, 'Jam', 650000], ['Rak arsip besi', 2, 'Unit', 1350000], ['Lakban bening', 48, 'Piece', 9500]];
        const nos = [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3];
        return sheet(fileFK.replace('_2026_', '_2026_rincian_'), ['Nomor Faktur Pajak', 'No', 'Barang/Jasa', 'Nama Barang/Jasa', 'Kuantitas', 'Satuan', 'Harga Satuan', 'DPP', 'PPN'],
          items.map((it, i) => [no(nos[i]), nos.slice(0, i).filter(x => x === nos[i]).length + 1, /^Jasa/.test(it[0]) ? 'Jasa' : 'Barang', it[0], it[1], it[2], it[3], it[1] * it[3], Math.round(it[1] * it[3] * 0.11)]),
          ['Faktur Keluaran', 'Rincian Barang Jasa'], [136, 30, 88, 150, 68, 56, 92, 74, 62], 1);
      },
      tick: true
    },
    3: {
      by: 'PDF faktur dan bukti potong', h1: 'Ribuan PDF, rapi dalam ZIP',
      sub: 'Semua PDF dalam beberapa klik, dipecah otomatis per 500 file. PDF yang sudah Anda punya dilewati, termasuk yang diunduh langsung dari Coretax.',
      body: () => {
        let h = '<div class="files"><div class="t">FakturKeluaranPDF_0011112222333000_PT-CONTOH-MAJU-BERSAMA_2026_bagian-01-dari-03_diunduh_2026-12-14.zip</div>';
        h += '<div class="r"><span class="ic xls">XLS</span>_DAFTAR_FAKTUR_KELUARAN.xlsx<em>daftar isi ZIP ini</em></div>';
        for (let i = 0; i < 9; i++) h += '<div class="r"><span class="ic pdf">PDF</span>' + no(i) + ' - ' + CO[i % 7 + 1] + ' - ' + date(i).slice(5, 7) + '-2026.pdf<em>' + (180 + i * 13) + ' KB</em></div>';
        return h + '<div class="r" style="color:#888">… 491 PDF lagi</div></div>';
      },
      result: 'Selesai: 1.248 PDF faktur disimpan di 3 ZIP (maks. 500 PDF per ZIP):\n- …_bagian-01-dari-03.zip\n- …_bagian-02-dari-03.zip\n- …_bagian-03-dari-03.zip'
    },
    4: {
      by: 'Bukti Potong dan Buku Besar', h1: 'Bukti Potong dan Buku Besar<br>juga jadi Excel',
      sub: 'Bukti potong yang Anda terima, semua jenis dan masa pajak dalam setahun, plus PDF-nya. Buku Besar (Taxpayer Account) dalam satu file.',
      body: () => sheet('BuktiPotongSaya_0011112222333000_PT-CONTOH-MAJU-BERSAMA_2026_diunduh_2026-12-14.xlsx',
        ['Jenis', 'Masa Pajak', 'Nomor Bukti Potong', 'Tanggal Bukti Potong', 'Nama Pemotong', 'Kode Objek Pajak', 'DPP', 'PPh'],
        DPP.slice(0, 11).map((d, i) => ['BPPU', String(1 + Math.floor(i / 2)).padStart(2, '0') + '-2026', '2601' + String(300 + i * 11).padStart(5, '0'), date(i), CO[(i + 3) % 8], ['24-104-01', '24-100-01', '22-100-09'][i % 3], d, Math.round(d * [0.02, 0.02, 0.015][i % 3])]),
        ['Bukti Potong'], [50, 72, 100, 132, 150, 96, 82, 70])
    },
    5: {
      by: 'Privasi', h1: 'Data Anda tetap di komputer Anda',
      sub: 'Ekstensi bekerja di browser Anda dengan sesi login Coretax Anda sendiri.',
      body: () => '<div class="cards">' + [
        ['Hanya ke Coretax', 'Data hanya dikirim ke Coretax, tidak ke server kami atau pihak lain.'],
        ['Tanpa iklan, tanpa pelacak', 'Tidak ada analitik dan tidak ada kode yang dimuat dari luar.'],
        ['Kode sumber terbuka', 'Bisa diperiksa siapa saja di GitHub (lisensi AGPL-3.0).'],
        ['Ada masalah? Ada ide?', 'Laporkan masalah atau minta fitur langsung dari panel, lewat email.']
      ].map(c => '<div class="card"><b>' + c[0] + '</b><p>' + c[1] + '</p></div>').join('') +
      '<div class="card wide"><b>Gratis, dari AutoBuku</b><p>Pembukuan, laporan keuangan, dan pajak (PPN, PPh) dalam satu aplikasi, untuk UMKM dan kantor akuntan. autobuku.com</p></div></div>'
    }
  }[s];
  document.body.insertAdjacentHTML('afterbegin', '<div class="left"><div class="by">' + S.by + '</div><h1>' + S.h1 + '</h1><p class="sub">' + S.sub + '</p>' + S.body() + '</div>' +
    (S.callout ? '<div class="callout">' + S.callout + '</div>' : '') + '<div class="note">Contoh tampilan dengan data rekaan. Bukan aplikasi resmi DJP.</div>');
  addEventListener('load', () => setTimeout(() => {
    document.querySelector('button[title="Unduh Massal Coretax"]').click();
    const panel = [...document.querySelectorAll('div')].find(d => d.style.width === '330px' && d.style.position === 'fixed');
    panel.style.maxHeight = 'none';
    if (S.tick) panel.querySelector('input[type=checkbox]').click();
    if (S.result) { const r = [...panel.querySelectorAll('pre')].find(p => p.style.background.includes('244, 245, 249') || p.style.background === '#f4f5f9'); r.textContent = S.result; r.style.display = 'block'; }
    document.body.dataset.ready = '1';
  }, 300));
})();
