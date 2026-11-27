# PRD — Absensi Workshop (Scan Barcode/QR)

Status: draft · Versi: 1.0 · Terakhir diperbarui: 27 Nov 2026
Sumber: audit kode `Code.gs`, `index.html`, `script.js`, `style.css`

---

## 1. Ringkasan

Aplikasi absensi peserta workshop berbasis **Google Apps Script + Google Sheets** sebagai backend, dan **halaman web statis** (HTML/CSS/JS) sebagai frontend. Panitia memindai QR Code peserta dengan kamera HP; kehadiran langsung tercatat di spreadsheet.

Repo ini adalah versi **yang sudah berjalan (as-is)**. PRD ini mendokumentasikan perilaku saat ini, batasannya, dan rencana perbaikan.

---

## 2. Latar Belakang & Masalah

Pendaftaran peserta lewat Google Form. Absensi manual (tulis nama / centang) lambat, rawan salah, dan sulit direkap saat acara. Dibutuhkan cara absen cepat, satu tangan, dari HP panitia, dengan rekap otomatis.

**Tujuan**
- Absen peserta < 3 detik per orang.
- Rekap kehadiran otomatis tanpa input ulang.
- Cegah absen ganda.

**Non-tujuan (v1)**
- Bukan sistem multi-event / multi-panitia dengan hak akses.
- Bukan aplikasi mobile native.
- Bukan pengganti Google Form pendaftaran.

---

## 3. Pengguna

| Peran | Kebutuhan |
|---|---|
| Panitia (operator scan) | Buka halaman, scan QR, lihat status sukses/gagal, lihat rekap |
| Peserta | Menerima QR/barcode unik, tidak perlu install apa pun |
| Admin data | Menjalankan generator ID, memantau sheet, ekspor rekap |

---

## 4. Alur Utama

1. Peserta mengisi Google Form → baris baru masuk sheet `Form Responses 1`.
2. Trigger `onFormSubmit` menjalankan `generateIdDanBarcode()` → kolom **ID Unik** (F) dan **Barcode URL** (G) terisi.
3. Panitia membuka `index.html`, data peserta dimuat dari Web App (`doGet`).
4. Panitia klik **Mulai Scan**, arahkan kamera ke QR peserta.
5. QR terbaca → `POST` `{action:"absen", id}` → server cek ID, cek status, tulis `Hadir=TRUE` + `Jam Absen` (WIB).
6. UI menampilkan nama + jam, tabel & statistik ikut diperbarui.
7. Data di-refresh otomatis tiap 30 detik.

---

## 5. Kebutuhan Fungsional (as-is)

| ID | Kebutuhan | Status | Bukti di kode |
|---|---|---|---|
| FR-01 | Ambil daftar peserta via HTTP GET (JSON) | ✅ | `Code.gs:15` `doGet` |
| FR-02 | Catat kehadiran via HTTP POST berdasarkan ID | ✅ | `Code.gs:52` `doPost` |
| FR-03 | Tolak ID kosong / tidak dikenal / sudah absen | ✅ | `Code.gs:62,79,84` |
| FR-04 | Simpan jam absen format `HH:mm:ss` zona Asia/Jakarta | ✅ | `Code.gs:93-96` |
| FR-05 | Generate ID unik + URL barcode saat form submit | ✅ (rapuh) | `Code.gs:116-154` |
| FR-06 | Scan QR lewat kamera belakang (html5-qrcode) | ✅ | `script.js:131-162` |
| FR-07 | Cooldown 2 detik antar scan | ✅ | `script.js:185-187` |
| FR-08 | Feedback sukses/gagal + getar (vibrate) | ✅ | `script.js:214-229` |
| FR-09 | Tabel peserta + pencarian nama/NIM | ✅ | `script.js:54-111` |
| FR-10 | Statistik total / hadir / belum hadir | ✅ | `script.js:106-110` |
| FR-11 | Tampilkan QR peserta di modal | ✅ | `script.js:116-122` |
| FR-12 | Auto-refresh data 30 detik + tombol refresh | ✅ | `script.js:238-247` |
| FR-13 | Layout responsif (tabel → kartu di mobile) | ✅ | `style.css:391-528` |

---

## 6. Model Data

Sheet `Form Responses 1`:

| Kol | Isi | Sumber |
|---|---|---|
| A | Timestamp | Form |
| B | Email | Form |
| C | NIM | Form |
| D | Nama | Form |
| E | Level/Pengalaman HTML-CSS | Form |
| F | ID Unik (`WKS-<NIM>-<4digit><index>`) | Script |
| G | Barcode URL (tec-it, Code128) | Script |
| H | Hadir (boolean) | Scan |
| I | Jam Absen | Scan |

API `GET /exec` →
```json
{ "peserta": [{ "id": "...", "nama": "...", "nim": "...", "email": "...", "level": "...", "hadir": false, "jam": null }] }
```
API `POST /exec` → `{ "action": "absen", "id": "..." }`
Respons: `{ success, nama?, jam?, error? }`

---

## 7. Temuan Audit (harus diperbaiki)

### P0 — merusak / berisiko data
1. **Race condition absen ganda.** `doPost` baca-cek-tulis tanpa `LockService`. Dua perangkat scan bersamaan bisa lolos cek `Hadir` dan saling menimpa. → Bungkus dengan `LockService.getScriptLock()`.
2. **ID berpotensi duplikat.** `Date.now().slice(-4) + i` hanya 4 digit waktu + indeks; submit bersamaan / >10.000 baris bisa bentrok, dan ID duplikat membuat absen salah orang. → Pakai UUID/`Utilities.getUuid()`.
3. **XSS di tabel.** `innerHTML` menyisipkan `p.nama`, `p.id`, `p.level` mentah. Data berasal dari Google Form (input publik). → `textContent` atau escape.
4. **Web App tanpa autentikasi.** URL `/exec` tertanam di JS publik; siapa pun yang tahu ID bisa mencatat kehadiran. → Minimal shared secret header, atau deploy "Anyone with Google account" + validasi.

### P1 — salah perilaku
5. **Format tidak konsisten.** Backend membuat **Code128** (`barcode.tec-it.com`), frontend menampilkan **QR Code** (`api.qrserver.com`), scanner hanya mengaktifkan `QR_CODE`. Kolom G tidak pernah dipakai. → Pilih satu: QR saja, hapus kolom barcode/Code128.
6. **Teks liar `lightblue`** tampil di halaman (`index.html:15`, setelah komentar `<!-- STATISTIK -->`).
7. **`index1.html` kosong** (0 byte) — file sampah, hapus.
8. **`?action=list` diabaikan** `doGet`; parameter tidak dipakai, membingungkan.
9. **`generateIdDanBarcode` O(n²)** — `getValue`/`setValue` per sel dalam loop. Ratusan peserta = lambat dan mudah timeout.
10. **`Utilities.sleep(1000)`** di trigger rapuh; baris baru bisa belum selesai ditulis.
11. **Refresh 30 detik menimpa state lokal** — jika ada scan tepat saat refresh, status bisa berkedip/balik ke "Belum" sesaat.
12. **Error tidak terlihat.** `catch` hanya `console.error`; tidak ada retry/offline queue saat sinyal buruk di lokasi acara.

### P2 — kualitas
13. `API_URL` hardcoded di `script.js` — tidak ada file konfigurasi/env.
14. Tidak ada README cara deploy (nama sheet, trigger, izin Web App).
15. Tidak ada test/self-check sama sekali.
16. Tidak ada indikator "data terakhir diperbarui" atau status koneksi.
17. `parseInt(level)` untuk progress bar mengasumsikan skala 1–10; tidak divalidasi.
18. Rekap/ekspor (CSV) belum ada — masih manual dari Sheets.

---

## 8. Kebutuhan Non-Fungsional

- **Performa:** muat < 2 dtk untuk 300 peserta; scan → tersimpan < 1,5 dtk pada 4G.
- **Keandalan:** absen tidak boleh hilang saat koneksi putus; antrekan lalu kirim ulang.
- **Keamanan:** tidak ada data pribadi (email) yang perlu ditampilkan ke operator; endpoint tidak bisa disalahgunakan tanpa kredensial.
- **Aksesibilitas:** target sentuh ≥ 44px (sudah), kontras badge memadai, `prefers-reduced-motion` dihormati (sudah).
- **Kompatibilitas:** Chrome/Safari Android & iOS; kamera butuh HTTPS (GitHub Pages/Netlify).

---

## 9. Roadmap

**Fase 1 — Stabilkan (P0)**
LockService, UUID, escape output, keputusan QR-only, hapus `lightblue` & `index1.html`.

**Fase 2 — Rapikan (P1)**
Batch read/write generator ID, hapus parameter mati, indikator koneksi, retry + antrean lokal (localStorage), hapus kolom barcode.

**Fase 3 — Operasional (P2)**
Config terpisah, README deploy, ekspor CSV, halaman rekap per hari, test `doPost` (mock sheet).

---

## 10. Kriteria Penerimaan

- [ ] Dua scan bersamaan untuk ID sama → tepat satu `success:true`, lainnya "Sudah absen".
- [ ] 500 baris form → ID unik 100%, generator selesai < 30 dtk.
- [ ] Nama berisi `<script>alert(1)</script>` tampil sebagai teks, tidak dieksekusi.
- [ ] Scan QR yang dicetak dari modal berhasil; tidak ada referensi Code128.
- [ ] Halaman tidak menampilkan teks asing (`lightblue`).
- [ ] Matikan jaringan → scan masuk antrean, terkirim otomatis saat online.
- [ ] `README.md` cukup untuk deploy dari nol oleh orang lain.

---

## 11. Pertanyaan Terbuka

1. Satu event atau multi-event? (mempengaruhi skema sheet)
2. Apakah peserta perlu melihat status kehadirannya sendiri?
3. Batas waktu absen (mis. hanya 08.00–09.00) diperlukan?
4. Siapa yang boleh mengakses rekap lengkap?
