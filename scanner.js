// scanner.js — Scanner & kamera untuk halaman index presensi Absensi Workshop
// Dependencies dari app.js: API_URL, state, esc, initials, vibrate, muatPeserta, catatAbsen
// Hooks yang didefinisikan: window.onDataLoaded, window.onAbsenSuccess,
// window.onAbsenFail, window.onAbsenError, window.onAbsenLoading

// === Pastikan hooks ada agar app.js tidak melempar error saat memfire ===
window.onDataLoaded = window.onDataLoaded ||
  function(incoming, error) {
    if (error) {
      if (els.status) setSync(false, "Offline");
      if (els.status) setStatus("Gagal memuat data.", "error");
    } else {
      // Update ringkasan peserta dari data yang baru dimuat
      if (els.statTotal) els.statTotal.textContent = incoming.length || 0;
      if (els.settingTotal) els.settingTotal.textContent = incoming.length || 0;
      if (els.pesertaCount) els.pesertaCount.textContent = "0 peserta";
      if (typeof applyFilter === "function") applyFilter();
    }
  };

window.onAbsenSuccess = window.onAbsenSuccess ||
  function(p, jam, latency) {
    // Tampilkan verified card
    if (els.verifiedCard) els.verifiedCard.hidden = false;
    if (els.vInitial) els.vInitial.textContent = initials(p.nama);
    if (els.vNama) els.vNama.textContent = p.nama;
    if (els.vNim) els.vNim.textContent = "NIM: " + (p.nim || "-");
    if (els.vId) els.vId.textContent = p.id;
    if (els.vJam) els.vJam.textContent = jam + " WIB";
    if (els.vLatency) els.vLatency.textContent =
      "Latensi " + (latency / 1000).toFixed(1) + "s";
    // Perbarui stats & daftar
    if (typeof applyFilter === "function") applyFilter();
  };

window.onAbsenFail = window.onAbsenFail ||
  function(error, id) {
    if (els.status) setStatus("❌ " + error, "error");
    vibrate([100, 50, 100]);
  };

window.onAbsenError = window.onAbsenError ||
  function(err) {
    if (els.status) setStatus("❌ Gagal mencatat. Periksa koneksi.", "error");
    vibrate([100, 50, 100]);
  };

window.onAbsenLoading = window.onAbsenLoading ||
  function(p, id) {
    if (els.status) setStatus("⏳ Mencatat kehadiran...", "info");
  };

// === Helper dari app.js (tidak diredefine) ===
// const $ = (id) => document.getElementById(id);
// const API_URL = ...; // dari app.js
// const state = { peserta, filtered, scanning, cameraFacing, torch, lastSync, recentScans }; // dari app.js
// const esc = ...; // dari app.js
// const initials = ...; // dari app.js
// const vibrate = ...; // dari app.js
// async function muatPeserta() /* dari app.js */;
// async function catatAbsen(rawId) /* dari app.js */;

// === Elemen DOM - guarded null (els.* bisa null jika Task3 menghapus view-peserta) ===
const els = {
  // Camera viewfinder
  reader: $("reader"),
  status: $("scanStatus"),
  scanState: $("scanState"),
  scanPulse: $("scanPulse"),
  shutterIcon: $("shutterIcon"),
  btnFlash: $("btnFlash"),
  btnLens: $("btnLens"),
  lensLabel: $("lensLabel"),

  // Verified card (terselengkap setelah absen)
  verifiedCard: $("verifiedCard"),
  vInitial: $("vInitial"),
  vNama: $("vNama"),
  vNim: $("vNim"),
  vId: $("vId"),
  vJam: $("vJam"),
  vLatency: $("vLatency"),

  // Stats
  statTotal: $("statTotal"),
  statHadir: $("statHadir"),
  statBelum: $("statBelum"),
  statPercent: $("statPercent"),
  settingTotal: $("settingTotal"),
  settingHadir: $("settingHadir"),

  // Manual input
  manual: $("manualId"),
  btnManual: $("btnManual"),
  btnClearManual: $("btnClearManual"),

  // Recent scans / live stream
  recentScans: $("recentScans"),
  search: $("searchBox"),
  list: $("tabelPeserta"),
  pesertaCount: $("pesertaCount"),

  // QR Modal
  qrModal: $("qrModal"),
  qrNama: $("qrNama"),
  qrImg: $("qrImg"),
  btnTutupQR: $("btnTutupQR"),

  // Refresh & sync
  btnRefresh: $("btnRefresh"),
  btnRefreshSetting: $("btnRefreshSetting"),
  syncDot: $("syncDot"),
  syncText: $("syncText"),
  syncTextSetting: $("syncTextSetting"),

  // Clock
  clock: $("clockDisplay"),
  lastSync: $("lastSync"),

  // API URL
  apiUrl: $("apiUrl"),
};

// === STATUS CLASS ===
const STATUS_CLASS = {
  "": "bg-surface-container-low text-on-surface-variant",
  info: "bg-primary-container text-on-primary-container",
  success: "bg-secondary text-on-secondary",
  error: "bg-error text-on-error",
};

// === UTIL FUNCTIONS ===

function setStatus(msg, type = "") {
  if (!els.status) return;
  els.status.textContent = msg;
  els.status.className =
    "text-center text-body-sm rounded-xl px-3 py-2.5 transition-colors " +
    STATUS_CLASS[type];
}

function setSync(online, text) {
  // Guard els.* yang bisa null
  if (!els.syncText || !els.syncTextSetting || !els.syncDot || !els.lastSync) return;

  const color = online ? "text-secondary" : "text-error";
  els.syncText.textContent = text;
  els.syncText.className = `font-label-md text-label-md font-semibold ${color}`;
  els.syncTextSetting.textContent = text;
  els.syncTextSetting.className = `font-label-md text-label-md font-semibold ${color}`;
  els.syncDot.className =
    "w-2 h-2 rounded-full inline-block " +
    (online ? "bg-secondary-fixed-dim" : "bg-error");
  if (online) {
    els.lastSync.textContent = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
  }
}

// === ABSEN ===
// catatAbsen sudah dari app.js, hooks di atas akan memicu update UI

// === SCANNER LOGIC ===

const SCAN_DEDUP_MS = 3000;
let scanner = null; // Html5Qrcode instance

// === CAMERA ===

async function startScan() {
  if (state.scanning || !els.reader) return;

  if (typeof Html5Qrcode === "undefined") {
    if (els.status) setStatus("Html5Qrcode library not loaded", "error");
    return;
  }

  try {
    scanner = new Html5Qrcode("reader");
    await scanner.start(
      { facingMode: state.cameraFacing },
      {
        fps: 15,
        qrbox: function (w, h) {
          const sisi = Math.floor(Math.min(w, h) * 0.7);
          const ukuran = Math.min(sisi, 320);
          return { width: ukuran, height: ukuran };
        },
        disableFlip: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
        ],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      },
      onScanSuccess,
    );

    state.scanning = true;
    if (els.shutterIcon) els.shutterIcon.textContent = "stop";
    if (els.scanState) els.scanState.textContent = "Scan aktif";
    if (els.scanPulse) els.scanPulse.className = "w-2 h-2 rounded-full bg-secondary-fixed";
    if (els.status) setStatus("Arahkan kamera ke QR peserta...", "info");
  } catch (err) {
    try { if (scanner) scanner.clear(); } catch (e) {}
    scanner = null;
    if (els.reader) els.reader.innerHTML = "";
    if (els.status) setStatus("Gagal membuka kamera: " + err, "error");
  }
}

async function stopScan(silent = false) {
  if (!state.scanning) return;
  state.scanning = false;

  try {
    if (scanner) {
      await scanner.stop();
      scanner.clear();
    }
  } catch (err) {
    /* kamera sudah berhenti */
  }

  scanner = null;
  state.torch = false;
  if (els.btnFlash) els.btnFlash.classList.remove("torch-on");
  if (els.shutterIcon) els.shutterIcon.textContent = "play_arrow";
  if (els.scanState) els.scanState.textContent = "Kamera nonaktif";
  if (els.scanPulse) els.scanPulse.className = "w-2 h-2 rounded-full bg-outline";
  if (!silent && els.status) setStatus("Scan dihentikan.", "");
}

async function onScanSuccess(decodedText) {
  const now = Date.now();
  const last = state.recentScans.get(decodedText);
  if (last && now - last < SCAN_DEDUP_MS) return;
  state.recentScans.set(decodedText, now);

  if (state.recentScans.size > 50) {
    const now2 = Date.now();
    for (const [k, v] of state.recentScans) {
      if (now2 - v > SCAN_DEDUP_MS * 4) state.recentScans.delete(k);
    }
  }

  await catatAbsen(decodedText);
}

async function switchLens() {
  state.cameraFacing =
    state.cameraFacing === "environment" ? "user" : "environment";
  if (els.lensLabel) els.lensLabel.textContent =
    state.cameraFacing === "environment" ? "Belakang" : "Depan";

  if (state.scanning && els.reader) {
    await stopScan(true);
    await startScan();
  } else {
    if (els.status) setStatus(
      "Kamera: " + (state.cameraFacing === "environment" ? "belakang" : "depan"),
      "info",
    );
  }
}

async function toggleTorch() {
  if (!state.scanning || !scanner) {
    if (els.status) setStatus("Mulai scan dulu untuk menyalakan senter.", "info");
    return;
  }

  try {
    const caps = scanner.getRunningTrackCapabilities
      ? scanner.getRunningTrackCapabilities()
      : {};
    if (!caps || !caps.torch) throw new Error("torch tidak tersedia");

    state.torch = !state.torch;
    await scanner.applyVideoConstraints({ advanced: [{ torch: state.torch }] });
    if (els.btnFlash) els.btnFlash.classList.toggle("torch-on", state.torch);
    if (els.status) setStatus(state.torch ? "Senter aktif." : "Senter dimatikan.", "info");
  } catch (err) {
    if (els.status) setStatus("Senter tidak didukung di perangkat ini.", "error");
  }
}

// === MODAL QR ===

function openQR(id) {
  const p = state.peserta.find((x) => String(x.id) === String(id));
  if (!p) return;
  if (!els.qrNama || !els.qrImg || !els.qrModal) return;

  els.qrNama.textContent = `${p.nama} (${p.id})`;
  els.qrImg.src =
    "https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=10&data=" +
    encodeURIComponent(p.id);
  els.qrModal.classList.add("active");
}

function closeQR() {
  if (els.qrModal) els.qrModal.classList.remove("active");
}

// === RENDER & FILTER (migrated from script.js) ===

function applyFilter() {
  const q = (els.search && els.search.value ? els.search.value : "").toLowerCase().trim();
  state.filtered = !q
    ? state.peserta.slice()
    : state.peserta.filter((p) =>
        [p.nama, p.nim, p.id].some((v) =>
          String(v || "").toLowerCase().includes(q),
        ),
      );

  const total = state.peserta.length;
  const hadir = state.peserta.filter((p) => p.hadir).length;
  const percent = total ? Math.round((hadir / total) * 100) : 0;

  if (els.statTotal) els.statTotal.textContent = total;
  if (els.statHadir) els.statHadir.textContent = hadir;
  if (els.statBelum) els.statBelum.textContent = total - hadir;
  if (els.statPercent) els.statPercent.textContent = percent + "%";
  if (els.settingTotal) els.settingTotal.textContent = total;
  if (els.settingHadir) els.settingHadir.textContent = hadir;
  if (els.pesertaCount) els.pesertaCount.textContent = `${state.filtered.length} peserta`;

  renderList();
  renderStream();
}

function renderList() {
  if (!els.list) return;
  if (!state.filtered.length) {
    els.list.innerHTML = `<div class="bg-surface-container-lowest rounded-xl p-space-md text-center text-on-surface-variant font-body-sm">Tidak ada peserta</div>`;
    return;
  }

  els.list.innerHTML = state.filtered
    .map(
      (p) => `
      <div class="bg-surface-container-lowest rounded-xl p-space-sm shadow-sm flex items-center justify-between gap-space-sm">
        <div class="flex items-center gap-space-sm min-w-0 flex-1">
          <div class="w-10 h-10 rounded-full ${p.hadir ? "bg-secondary-fixed text-on-secondary-fixed" : "bg-primary-fixed text-on-primary-fixed"} flex items-center justify-center font-headline-sm text-headline-sm shrink-0">
            ${esc(initials(p.nama))}
          </div>
          <div class="flex flex-col min-w-0">
            <span class="font-headline-sm text-headline-sm text-on-surface truncate">${esc(p.nama)}</span>
            <span class="font-code-scanner text-code-scanner text-on-surface-variant truncate">
              NIM: ${esc(p.nim)} • ${esc(p.level)}
            </span>
          </div>
        </div>
        <div class="flex items-center gap-space-xs shrink-0">
          <div class="flex flex-col items-end">
            <span class="px-2 py-0.5 rounded-full font-label-sm text-label-sm font-semibold ${
              p.hadir
                ? "bg-secondary-fixed text-on-secondary-fixed"
                : "bg-surface-container-high text-on-surface-variant"
            }">${p.hadir ? "Hadir" : "Belum"}</span>
            <span class="font-label-sm text-label-sm text-on-surface-variant mt-0.5">${esc(p.jam || "-")}</span>
          </div>
          <button type="button" class="btn-qr w-9 h-9 rounded-lg bg-surface-container-low text-on-surface-variant flex items-center justify-center active:scale-95 transition-transform" data-id="${esc(p.id)}" aria-label="Tampilkan QR ${esc(p.nama)}">
            <span class="material-symbols-outlined text-[18px]">qr_code_2</span>
          </button>
        </div>
      </div>`,
    )
    .join("");
}

function renderStream() {
  if (!els.recentScans) return;
  const recent = state.peserta
    .filter((p) => p.hadir)
    .sort((a, b) => String(b.jam || "").localeCompare(String(a.jam || "")))
    .slice(0, 5);

  if (!recent.length) {
    els.recentScans.innerHTML = `<div class="bg-surface-container-lowest rounded-xl p-space-md text-center text-on-surface-variant font-body-sm">Belum ada absensi</div>`;
    return;
  }

  els.recentScans.innerHTML = recent
    .map(
      (p, i) => `
      <div class="bg-surface-container-lowest rounded-xl p-space-sm shadow-sm flex items-center justify-between gap-space-sm">
        <div class="flex items-center gap-space-sm min-w-0">
          <div class="w-10 h-10 rounded-full ${i % 2 ? "bg-secondary-fixed text-on-secondary-fixed" : "bg-primary-fixed text-on-primary-fixed"} flex items-center justify-center font-headline-sm text-headline-sm shrink-0">
            ${esc(initials(p.nama))}
          </div>
          <div class="flex flex-col min-w-0">
            <span class="font-headline-sm text-headline-sm text-on-surface truncate">${esc(p.nama)}</span>
            <span class="font-code-scanner text-code-scanner text-on-surface-variant truncate">
              NIM: ${esc(p.nim)} • ${esc(p.level)}
            </span>
          </div>
        </div>
        <div class="flex flex-col items-end shrink-0">
          <span class="px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-sm text-label-sm font-semibold">${esc(p.jam || "-")}</span>
          <span class="font-label-sm text-label-sm text-secondary mt-0.5">Hadir</span>
        </div>
      </div>`,
    )
    .join("");
}

function showVerified(p, jam, latency) {
  if (els.vInitial) els.vInitial.textContent = initials(p.nama);
  if (els.vNama) els.vNama.textContent = p.nama;
  if (els.vNim) els.vNim.textContent = "NIM: " + (p.nim || "-");
  if (els.vId) els.vId.textContent = p.id;
  if (els.vJam) els.vJam.textContent = jam + " WIB";
  if (els.vLatency) els.vLatency.textContent = "Latensi " + (latency / 1000).toFixed(1) + "s";
  if (els.verifiedCard) els.verifiedCard.hidden = false;
}

async function refreshData() {
  if (els.status) setStatus("Memuat ulang data...", "info");
  const ok = await muatPeserta();
  if (els.status) setStatus(ok ? "Data diperbarui." : "Gagal memperbarui data.", ok ? "info" : "error");
}

// === EVENT LISTENERS ===

// Tombol shutter (start/stop scan)
if (els.btnShutter) {
  els.btnShutter.addEventListener("click", () =>
    state.scanning ? stopScan() : startScan(),
  );
}

// Tombol flash (torch)
if (els.btnFlash) {
  els.btnFlash.addEventListener("click", toggleTorch);
}

// Tombol lens (switch camera)
if (els.btnLens) {
  els.btnLens.addEventListener("click", switchLens);
}

// Input manual
if (els.btnManual) {
  els.btnManual.addEventListener("click", () => {
    if (!els.manual) return;
    const value = els.manual.value;
    els.manual.value = "";
    catatAbsen(value);
  });
}

if (els.manual) {
  els.manual.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && els.btnManual) els.btnManual.click();
  });
}

if (els.btnClearManual) {
  els.btnClearManual.addEventListener("click", () => {
    if (els.manual) els.manual.value = "";
    if (els.manual) els.manual.focus();
  });
}

// Search / filter
if (els.search) {
  els.search.addEventListener("input", applyFilter);
}

// List click - tombol QR per peserta
if (els.list) {
  els.list.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-qr");
    if (btn) openQR(btn.dataset.id);
  });
}

if (els.btnTutupQR) {
  els.btnTutupQR.addEventListener("click", closeQR);
}

if (els.qrModal) {
  els.qrModal.addEventListener("click", (e) => {
    if (e.target === els.qrModal) closeQR();
  });
}

// Escape tutup modal
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && els.qrModal) closeQR();
});

// Refresh data
if (els.btnRefresh) {
  els.btnRefresh.addEventListener("click", refreshData);
}
if (els.btnRefreshSetting) {
  els.btnRefreshSetting.addEventListener("click", refreshData);
}

// Nav switching dengan query param ?view=pengaturan
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const view = btn.dataset.view;
    if (view !== "scan" && state.scanning) await stopScan(true);

    ["scan", "peserta", "pengaturan"].forEach((v) => {
      const el = $("view-" + v);
      if (el) el.hidden = v !== view;
    });

    document.querySelectorAll(".nav-btn").forEach((b) => {
      const active = b === btn;
      b.classList.toggle("active", active);
      if (active) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });

    window.scrollTo(0, 0);
  });
});

// === INIT ===

// Handle ?view=pengaturan query param di awal load
(function() {
  const urlParams = new URLSearchParams(window.location.search);
  const initialView = urlParams.get("view");
  if (initialView && $("view-" + initialView)) {
    ["scan", "peserta", "pengaturan"].forEach((v) => {
      const el = $("view-" + v);
      if (el) el.hidden = v !== initialView;
    });
    document.querySelectorAll(".nav-btn").forEach((b) => {
      const active = b.dataset.view === initialView;
      b.classList.toggle("active", active);
      if (active) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
  }
})();

// API URL display
if (els.apiUrl) {
  els.apiUrl.textContent = API_URL;
}

// Clock tick
function tickClock() {
  if (!els.clock) return;
  const jam = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());
  els.clock.textContent = jam + " WIB";
}

tickClock();
setInterval(tickClock, 1000);

// === Panggil muatPeserta dari app.js untuk memuat data awal ===
muatPeserta();

// Re-check scanning state setiap 30 detik — hanya jika bukan sedang scan
setInterval(() => {
  if (!state.scanning) muatPeserta();
}, 30000);