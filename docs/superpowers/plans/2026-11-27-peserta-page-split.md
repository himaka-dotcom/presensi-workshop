# Peserta Page Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pisahkan halaman peserta dari `index.html` menjadi `peserta.html` mandiri dengan desain `desain.html`, terhubung lewat link, membagi logika data via `app.js`.

**Architecture:** Ekstrak logika data bersama ke `app.js` (API_URL, state, util, muatPeserta, catatAbsen, openQR). Kode kamera/scanner dipindah ke `scanner.js` (hanya index). Halaman peserta mendapat `peserta.js` untuk render kartu desain baru, filter, pagination, ekspor CSV. `script.js` lama dihapus.

**Tech Stack:** HTML statis, Tailwind (CDN), vanilla JS, Google Apps Script API (existing).

**Spec:** `docs/superpowers/specs/2026-11-27-peserta-page-split-design.md`

## Global Constraints
- Tanpa build step; browser modern.
- Satu `API_URL` di `app.js`.
- Target sentuh ≥44px; XSS-safe via `esc()`.
- Pagination 6 per halaman.
- Pengaturan link dari peserta: `index.html?view=pengaturan`.

## Review Focus
- Sinkronisasi state `hadir` saat refresh tidak menurunkan true→false (propagasi Sheets telat).
- XSS pada nama/NIM/ID dari Google Form.
- Absen ganda (client check + server response).
- Query param `view` pada index.html tidak crash bila elemen tidak ada.
- Render peserta.html saat data kosong / gagal muat.

---

### Task 1: Buat `app.js` (shared data logic)

**Files:**
- Create: `app.js`

**Interfaces:**
- Produces: `API_URL`, `$`, `state`, `esc`, `initials`, `vibrate`, `muatPeserta()`, `catatAbsen(rawId)`, `openQR(id)`, `closeQR()`.
- Hooks (optional, didefinisikan page script): `window.onDataLoaded(ok, err?)`, `window.onAbsenSuccess(p, jam, latency)`, `window.onAbsenFail(result, p)`, `window.onAbsenError(kind, payload)`, `window.onAbsenLoading(p)`.

- [ ] **Step 1: Tulis `app.js`** dengan konstanta, util, state, muatPeserta (dengan upgrade hadir lokal), catatAbsen (memanggil hooks), openQR/closeQR (elemen standar `#qrModal/#qrNama/#qrImg`). Tambah `console.assert` self-check untuk `esc` dan `initials`.
- [ ] **Step 2: Verifikasi sintaks** Run: `node --check app.js` Expected: exit 0.
- [ ] **Step 3: Commit** `git add app.js && git commit -m "feat: add shared app.js data layer"`

---

### Task 2: Buat `scanner.js` (logika kamera untuk index)

**Files:**
- Create: `scanner.js`
- Consumes: `app.js` globals (API_URL, state, esc, initials, vibrate, muatPeserta).

**Interfaces:**
- Produces: `applyFilter()` (stats + recent stream), `showVerified(p, jam, latency)`, `startScan()`, `stopScan()`, `onScanSuccess()`, `switchLens()`, `toggleTorch()`, `openQR` (reuse), init wiring.
- Hooks yang didefinisikan: `window.onDataLoaded`, `window.onAbsenSuccess`, `window.onAbsenFail`, `window.onAbsenError`, `window.onAbsenLoading`.

- [ ] **Step 1: Pindahkan dari `script.js`** bagian scanner: kamera (startScan/stopScan/onScanSuccess/switchLens/toggleTorch), manual input, verified card, stats (`els.stat*`), recentScans render, nav switching, clock, refresh, apiUrl display, event listeners. Guard semua `els.*` dengan `if`. Implement query param `?view=pengaturan`.
- [ ] **Step 2: Definisikan hooks** agar catatAbsen dari app.js memicu update UI (stats/stream/verified/status).
- [ ] **Step 3: Hapus referensi view-peserta** (tidak ada `#view-peserta` / `#searchBox` / `#tabelPeserta` di index baru; jangan error jika null).
- [ ] **Step 4: Verifikasi sintaks** Run: `node --check scanner.js` Expected: exit 0.
- [ ] **Step 5: Commit** `git add scanner.js && git commit -m "feat: add scanner.js for index page"`

---

### Task 3: Modifikasi `index.html`

**Files:**
- Modify: `index.html`

- [ ] **Step 1: Hapus section `#view-peserta`.**
- [ ] **Step 2: Bottom nav "Peserta"** ubah dari `<button data-view="peserta">` menjadi `<a href="peserta.html">` (pertahankan styling aktif? active hanya di peserta.html; di index biarkan non-active).
- [ ] **Step 3: Script tags:** ganti `<script src="script.js">` dengan `<script src="app.js"></script>` lalu `<script src="scanner.js"></script>`.
- [ ] **Step 4: Verifikasi** buka index.html di browser, console tanpa error, scanner view tampil, nav Peserta link ke peserta.html.
- [ ] **Step 5: Commit** `git add index.html && git commit -m "refactor: remove peserta view from index, link to peserta.html"`

---

### Task 4: Buat `peserta.html` (berdasarkan desain.html)

**Files:**
- Create: `peserta.html`

- [ ] **Step 1: Salin `desain.html`** sebagai basis; ubah `<title>` menjadi "Peserta — Absensi Workshop".
- [ ] **Step 2: Tambahkan id pada metrik bento** (`metric-total`, `metric-hadir`, `metric-belum`, `metric-percent`, `metric-progress`) agar bisa diupdate.
- [ ] **Step 3: Tambahkan modal QR** (reuse markup `#qrModal/#qrNama/#qrImg/#btnTutupQR` dari index) sebelum `</body>`.
- [ ] **Step 4: Bottom nav:** Scanner → `href="index.html"`, Peserta → `href="peserta.html"` dengan active styling, Pengaturan → `href="index.html?view=pengaturan"`.
- [ ] **Step 5: Script tags:** `app.js` lalu `peserta.js`. Hapus inline script dari desain (clock/sync/previewQR/filter) — dipindah ke peserta.js.
- [ ] **Step 6: Verifikasi** file valid HTML (buka di browser, tidak ada error parse).
- [ ] **Step 7: Commit** `git add peserta.html && git commit -m "feat: add peserta.html based on desain.html"`

---

### Task 5: Buat `peserta.js`

**Files:**
- Create: `peserta.js`
- Consumes: `app.js` globals.

**Interfaces:**
- Defines page hooks: `window.onDataLoaded`, `window.onAbsenSuccess`, `window.onAbsenFail`, `window.onAbsenError`, `window.onAbsenLoading`.
- State tambahan: `state.filterStatus`, `state.filterLevel`, `state.currentPage`, `state.pageSize=6`.

- [ ] **Step 1: Clock + sync button** (update `#live-clock`, animasi sync icon) — port dari desain inline.
- [ ] **Step 2: `applyFilter()`** filter by search (`#search-input`) + status chip + level chip; update `state.filtered`; reset `currentPage=1`; render metrics + list + pagination.
- [ ] **Step 3: `renderMetrics()`** update bento (total, hadir, belum, percent, progress bar width).
- [ ] **Step 4: `renderList()`** kartu sesuai desain (avatar initials, nama, NIM, ID, status badge, level+progress, QR button, Absen Manual button). XSS-safe via esc. Event delegation untuk QR & Absen Manual.
- [ ] **Step 5: Pagination** 6 per halaman, tombol prev/next, teks "X - Y dari N".
- [ ] **Step 6: Filter chip interactions** (port dari desain) + level cycle untuk chip `skill`.
- [ ] **Step 7: Clear search button** port.
- [ ] **Step 8: Ekspor CSV** generate & download dari state.peserta.
- [ ] **Step 9: QR modal** wire `#btnTutupQR` dan backdrop click + Escape.
- [ ] **Step 10: Hooks** onDataLoaded/absen → applyFilter + status toast (gunakan sync bar atau alert sederhana).
- [ ] **Step 11: Init** apiUrl display, muatPeserta, interval 30s (jika tidak scanning—selalu muat di peserta page), event listeners.
- [ ] **Step 12: Verifikasi sintaks** Run: `node --check peserta.js` Expected: exit 0.
- [ ] **Step 13: Commit** `git add peserta.js && git commit -m "feat: add peserta.js page logic"`

---

### Task 6: Hapus `script.js`

**Files:**
- Delete: `script.js`

- [ ] **Step 1: Hapus file** `rm script.js`.
- [ ] **Step 2: Grep referensi** Run: `grep -R "script.js" .` Expected: no matches.
- [ ] **Step 3: Commit** `git add -A && git commit -m "chore: remove legacy script.js"`

---

### Task 7: Verifikasi end-to-end

- [ ] **Step 1: Buka `peserta.html`** di browser (file:// atau local server). Cek console: no errors. Daftar peserta tampil (jika API reachable) atau error state.
- [ ] **Step 2: Pencarian & filter chip** bekerja.
- [ ] **Step 3: Absen manual** dari kartu mengupdate status & metrik.
- [ ] **Step 4: QR modal** tampil.
- [ ] **Step 5: Ekspor CSV** mengunduh file.
- [ ] **Step 6: Bottom nav** Scanner/Pengaturan kembali ke index; Peserta aktif.
- [ ] **Step 7: Buka `index.html?view=pengaturan`** → view pengaturan tampil.
- [ ] **Step 8: Commit final** (jika ada perbaikan) `git commit -m "fix: polish peserta page integration"`