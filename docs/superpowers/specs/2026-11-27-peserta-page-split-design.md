# Design — Pisah Halaman Peserta (peserta.html)

**Tanggal:** 2026-11-27
**Status:** draft (menunggu approval)

## Intent & Why
Halaman peserta saat ini digabung di `index.html` sebagai view `#view-peserta` yang diswitch lewat bottom nav. Ingin dipisah menjadi file `peserta.html` sendiri, terhubung lewat link, dengan desain dari `desain.html` (kartu peserta touch-optimized, metrik bento, filter chip, ekspor CSV). Tujuan: navigasi antar halaman jelas, kode peserta tidak bercampur dengan scanner, dan tampilan mengikuti desain baru.

## Goals
- Buat `peserta.html` mandiri yang memuat data peserta dari API dan mendukung pencarian, filter chip, metrik, absen manual, modal QR, ekspor CSV.
- `index.html` tinggal Scanner + Pengaturan, dengan link ke `peserta.html` (bottom nav).
- Reuse logika data via shared `app.js` (API_URL, muatPeserta, catatAbsen, openQR, esc, dll.).
- Desain peserta mengikuti `desain.html` (head, tailwind config, komponen).

## Non-Goals
- Tidak memindahkan Pengaturan ke file terpisah (tetap di index.html).
- Tidak menambah backend/API baru.
- Tidak mengubah skema data Google Sheets.
- Tidak menambah test otomatis (di luar scope ini).

## Constraints
- Static site tanpa build step; browser modern (ES modules/global script).
- Tetap satu `API_URL` konfigurasi.
- Desain `desain.html` dipakai sebagai sumber tampilan (tailwind config, komponen, bottom nav).
- Konsistensi aksesibilitas (target sentuh ≥44px) dan XSS-safe (esc).

## Approaches
1. **Shared `app.js` (dipilih):** Logika data dipindah ke `app.js` dimuat kedua halaman. `index.html` tambah `scanner.js` untuk kamera; `peserta.html` tambah `peserta.js` untuk render kartu desain baru.
   - Pro: tidak duplikasi, halaman peserta tidak memuat kode kamera.
   - Kontra: refactor script.js menjadi 3 file.
2. Satu `script.js` dengan guard: perubahan kecil tapi memuat kode scanner di halaman peserta.
3. Duplikasi per halaman: tidak disarankan.

Dipilih #1 demi pemisahan bersih dan beban yang lebih kecil di peserta.html.

## Design (how it gets made)
- File baru: `peserta.html` (berdasarkan `desain.html`: head/tailwind config, header sync bar, bento metrics, search, filter chips, quick utilities, attendee cards, pagination footer, bottom nav dengan Peserta aktif).
- File baru: `app.js` — berisi konstanta API_URL, util (esc, initials, vibrate, setStatus, setSync), data (muatPeserta, refreshData, catatAbsen, openQR/closeQR), dan init bersama (clock, apiUrl display). Diekspor sebagai global untuk dipakai page script.
- File baru: `scanner.js` — logika kamera/scanner yang dipindah dari script.js (startScan, stopScan, onScanSuccess, switchLens, toggleTorch, manual input event, nav switching, verified card, recent stream). Dimuat hanya di index.html.
- File baru: `peserta.js` — render kartu sesuai desain, filter chip interaksi, search, metrics bento, ekspor CSV, pagination, QR modal. Dimuat hanya di peserta.html.
- Modifikasi `index.html`: hapus `#view-peserta` section; bottom nav "Peserta" menjadi `<a href="peserta.html">`; load `app.js` + `scanner.js`.
- Modifikasi `script.js`: dihapus/diganti (atau dijadikan shim yang memuat app.js+scanner.js untuk kompatibilitas). Keputusan: hapus script.js, ganti referensi di index.html ke app.js+scanner.js; peserta.html ke app.js+peserta.js.
- Link balik: bottom nav peserta.html "Scanner" → `index.html`, "Pengaturan" → `index.html?view=pengaturan` (index.html baca query param saat load).

## Calls made (builder's judgement)
- Pagination: client-side paging 6 per halaman (sesuai desain "1 - 6 dari 120").
- Ekspor CSV: generate dari state.peserta (id,nama,nim,level,hadir,jam) dan download.
- Filter chip "Level: Pemula/Lanjutan" dari desain: toggle antara semua/pemula/lanjutan.
- Metrik bento menggunakan data dinamis (total, hadir, belum, target 65%).
- QR modal: reuse pola modal index (img qrserver), tapi sesuai desain drawer? Desain tidak menyertakan drawer markup lengkap; pakai modal existing.

## Resolved decisions
- Pengaturan link: `index.html?view=pengaturan`.
- `script.js` lama: hapus, ganti referensi.
- Pagination 6 per halaman (sesuai desain).

## Acceptance
- Buka peserta.html → daftar peserta tampil dengan desain kartu, metrik benar.
- Pencarian & filter chip bekerja.
- Absen manual dari peserta.html mencatat ke Sheets dan update status.
- QR modal tampil.
- index.html bottom nav "Peserta" membuka peserta.html; peserta.html bottom nav "Scanner"/"Pengaturan" kembali ke index.html.
- Tidak ada teks asing / XSS.