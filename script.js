// ============================================================
// KONFIGURASI — GANTI DENGAN URL WEB APP APPS SCRIPT KAMU
// ============================================================
const API_URL =
  "https://script.google.com/macros/s/AKfycbwtNK2zAqpei61Cs_GV27TvsvWYYxzruqzGcHzNQSPKLv5EA26QfrAP6i0-W75a2QBS/exec";

const $ = (id) => document.getElementById(id);

const els = {
  reader: $("reader"),
  status: $("scanStatus"),
  scanState: $("scanState"),
  scanPulse: $("scanPulse"),
  btnShutter: $("btnShutter"),
  shutterIcon: $("shutterIcon"),
  btnFlash: $("btnFlash"),
  btnLens: $("btnLens"),
  lensLabel: $("lensLabel"),
  verifiedCard: $("verifiedCard"),
  vInitial: $("vInitial"),
  vNama: $("vNama"),
  vNim: $("vNim"),
  vId: $("vId"),
  vJam: $("vJam"),
  vLatency: $("vLatency"),
  statTotal: $("statTotal"),
  statHadir: $("statHadir"),
  statBelum: $("statBelum"),
  statPercent: $("statPercent"),
  manual: $("manualId"),
  btnManual: $("btnManual"),
  btnClearManual: $("btnClearManual"),
  recentScans: $("recentScans"),
  search: $("searchBox"),
  list: $("tabelPeserta"),
  pesertaCount: $("pesertaCount"),
  qrModal: $("qrModal"),
  qrNama: $("qrNama"),
  qrImg: $("qrImg"),
  btnTutupQR: $("btnTutupQR"),
  btnRefresh: $("btnRefresh"),
  btnRefreshSetting: $("btnRefreshSetting"),
  syncDot: $("syncDot"),
  syncText: $("syncText"),
  syncTextSetting: $("syncTextSetting"),
  clock: $("clockDisplay"),
  lastSync: $("lastSync"),
  settingTotal: $("settingTotal"),
  settingHadir: $("settingHadir"),
  apiUrl: $("apiUrl"),
};

const state = {
  peserta: [],
  filtered: [],
  scanning: false,
  cameraFacing: "environment",
  torch: false,
  lastSync: null,
  recentScans: new Map(),
};

const SCAN_DEDUP_MS = 3000;

let scanner = null;

// ============================================================
// UTIL
// ============================================================
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const initials = (nama) =>
  String(nama || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";

const vibrate = (pattern) => navigator.vibrate && navigator.vibrate(pattern);

const STATUS_CLASS = {
  "": "bg-surface-container-low text-on-surface-variant",
  info: "bg-primary-container text-on-primary-container",
  success: "bg-secondary text-on-secondary",
  error: "bg-error text-on-error",
};

function setStatus(msg, type = "") {
  els.status.textContent = msg;
  els.status.className =
    "text-center text-body-sm rounded-xl px-3 py-2.5 transition-colors " +
    STATUS_CLASS[type];
}

function setSync(online, text) {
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

// ============================================================
// DATA PESERTA
// ============================================================
async function muatPeserta() {
  try {
    const res = await fetch(API_URL + "?action=list", { cache: "no-store" });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    const incoming = data.peserta || [];
    const local = new Map(state.peserta.map((p) => [p.id, p]));

    // shortcut: jangan turunkan hadir true -> false karena propagasi Sheets bisa telat;
    // upgrade ke data server begitu server sudah mencatat hadir.
    state.peserta = incoming.map((p) => {
      const old = local.get(p.id);
      return old && old.hadir && !p.hadir
        ? { ...p, hadir: true, jam: old.jam }
        : p;
    });

    state.lastSync = new Date();
    setSync(true, "Online / Sync");
    applyFilter();
    return true;
  } catch (err) {
    console.error("Gagal memuat peserta:", err);
    setSync(false, "Offline");
    setStatus("Gagal memuat data. Periksa koneksi / URL API.", "error");
    if (!state.peserta.length) {
      els.list.innerHTML = `<div class="bg-surface-container-lowest rounded-xl p-space-md text-center text-error font-body-sm">Gagal memuat data</div>`;
    }
    return false;
  }
}

async function refreshData() {
  setStatus("Memuat ulang data...", "info");
  const ok = await muatPeserta();
  setStatus(
    ok ? "Data diperbarui." : "Gagal memperbarui data.",
    ok ? "info" : "error",
  );
}

// ============================================================
// RENDER
// ============================================================
function applyFilter() {
  const q = (els.search.value || "").toLowerCase().trim();
  state.filtered = !q
    ? state.peserta.slice()
    : state.peserta.filter((p) =>
        [p.nama, p.nim, p.id].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(q),
        ),
      );

  const total = state.peserta.length;
  const hadir = state.peserta.filter((p) => p.hadir).length;
  const percent = total ? Math.round((hadir / total) * 100) : 0;

  els.statTotal.textContent = total;
  els.statHadir.textContent = hadir;
  els.statBelum.textContent = total - hadir;
  els.statPercent.textContent = percent + "%";
  els.settingTotal.textContent = total;
  els.settingHadir.textContent = hadir;
  els.pesertaCount.textContent = `${state.filtered.length} peserta`;

  renderList();
  renderStream();
}

function renderList() {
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
  els.vInitial.textContent = initials(p.nama);
  els.vNama.textContent = p.nama;
  els.vNim.textContent = "NIM: " + (p.nim || "-");
  els.vId.textContent = p.id;
  els.vJam.textContent = jam + " WIB";
  els.vLatency.textContent = "Latensi " + (latency / 1000).toFixed(1) + "s";
  els.verifiedCard.hidden = false;
}

// ============================================================
// ABSEN (dipakai scan & input manual)
// ============================================================
async function catatAbsen(rawId) {
  const id = String(rawId || "").trim();
  if (!id) return;

  const p = state.peserta.find(
    (x) =>
      String(x.id).toUpperCase() === id.toUpperCase() ||
      String(x.nim).toUpperCase() === id.toUpperCase(),
  );

  if (!p) {
    setStatus(`❌ ID/NIM tidak dikenali: "${id}"`, "error");
    vibrate([100, 50, 100]);
    return;
  }

  if (p.hadir) {
    setStatus(`⚠️ ${p.nama} sudah absen pukul ${p.jam}`, "error");
    vibrate([100, 50, 100]);
    return;
  }

  setStatus("⏳ Mencatat kehadiran...", "info");
  const t0 = performance.now();

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "absen", id: p.id }),
    });
    const result = await res.json();
    const latency = Math.max(1, Math.round(performance.now() - t0));

    if (result.success) {
      p.hadir = true;
      p.jam = result.jam;
      applyFilter();
      showVerified(p, result.jam, latency);
      setStatus(`✅ ${result.nama} tercatat pukul ${result.jam}`, "success");
      vibrate(150);
    } else {
      // sinkronkan state lokal jika server bilang sudah absen
      if (result.error === "Sudah absen") {
        p.hadir = true;
        if (result.jam) p.jam = result.jam;
        applyFilter();
      }
      setStatus(
        `⚠️ ${result.error}${result.jam ? " pukul " + result.jam : ""}`,
        "error",
      );
      vibrate([100, 50, 100]);
    }
  } catch (err) {
    console.error(err);
    setStatus("❌ Gagal mencatat kehadiran. Periksa koneksi.", "error");
  }
}

// ============================================================
// SCANNER
// ============================================================
async function startScan() {
  if (state.scanning || scanner) return;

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
    els.shutterIcon.textContent = "stop";
    els.scanState.textContent = "Scan aktif";
    els.scanPulse.className = "w-2 h-2 rounded-full bg-secondary-fixed";
    setStatus("Arahkan kamera ke QR peserta...", "info");
  } catch (err) {
    try {
      if (scanner) scanner.clear();
    } catch (e) {
      /* abaikan */
    }
    scanner = null;
    els.reader.innerHTML = "";
    setStatus("Gagal membuka kamera: " + err, "error");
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
  els.btnFlash.classList.remove("torch-on");
  els.shutterIcon.textContent = "play_arrow";
  els.scanState.textContent = "Kamera nonaktif";
  els.scanPulse.className = "w-2 h-2 rounded-full bg-outline";
  if (!silent) setStatus("Scan dihentikan.", "");
}

async function onScanSuccess(decodedText) {
  const now = Date.now();
  const last = state.recentScans.get(decodedText);
  if (last && now - last < SCAN_DEDUP_MS) return;
  state.recentScans.set(decodedText, now);

  // bersihkan entri lama agar Map tidak tumbuh
  if (state.recentScans.size > 50) {
    for (const [k, v] of state.recentScans) {
      if (now - v > SCAN_DEDUP_MS * 4) state.recentScans.delete(k);
    }
  }

  await catatAbsen(decodedText);
}

async function switchLens() {
  state.cameraFacing =
    state.cameraFacing === "environment" ? "user" : "environment";
  els.lensLabel.textContent =
    state.cameraFacing === "environment" ? "Belakang" : "Depan";

  if (state.scanning) {
    await stopScan(true);
    await startScan();
  } else {
    setStatus(
      "Kamera: " +
        (state.cameraFacing === "environment" ? "belakang" : "depan"),
      "info",
    );
  }
}

async function toggleTorch() {
  if (!state.scanning || !scanner) {
    setStatus("Mulai scan dulu untuk menyalakan senter.", "info");
    return;
  }

  try {
    const caps = scanner.getRunningTrackCapabilities
      ? scanner.getRunningTrackCapabilities()
      : {};
    if (!caps || !caps.torch) throw new Error("torch tidak tersedia");

    state.torch = !state.torch;
    await scanner.applyVideoConstraints({ advanced: [{ torch: state.torch }] });
    els.btnFlash.classList.toggle("torch-on", state.torch);
    setStatus(state.torch ? "Senter aktif." : "Senter dimatikan.", "info");
  } catch (err) {
    setStatus("Senter tidak didukung di perangkat ini.", "error");
  }
}

// ============================================================
// MODAL QR
// ============================================================
function openQR(id) {
  const p = state.peserta.find((x) => String(x.id) === String(id));
  if (!p) return;

  els.qrNama.textContent = `${p.nama} (${p.id})`;
  els.qrImg.src =
    "https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=10&data=" +
    encodeURIComponent(p.id);
  els.qrModal.classList.add("active");
}

function closeQR() {
  els.qrModal.classList.remove("active");
}

// ============================================================
// EVENT
// ============================================================
els.btnShutter.addEventListener("click", () =>
  state.scanning ? stopScan() : startScan(),
);
els.btnFlash.addEventListener("click", toggleTorch);
els.btnLens.addEventListener("click", switchLens);

els.btnManual.addEventListener("click", () => {
  const value = els.manual.value;
  els.manual.value = "";
  catatAbsen(value);
});

els.manual.addEventListener("keydown", (e) => {
  if (e.key === "Enter") els.btnManual.click();
});

els.btnClearManual.addEventListener("click", () => {
  els.manual.value = "";
  els.manual.focus();
});

els.search.addEventListener("input", applyFilter);

els.list.addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-qr");
  if (btn) openQR(btn.dataset.id);
});

els.btnTutupQR.addEventListener("click", closeQR);
els.qrModal.addEventListener("click", (e) => {
  if (e.target === els.qrModal) closeQR();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeQR();
});

els.btnRefresh.addEventListener("click", refreshData);
els.btnRefreshSetting.addEventListener("click", refreshData);

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const view = btn.dataset.view;
    if (view !== "scan" && state.scanning) await stopScan(true);

    ["scan", "peserta", "pengaturan"].forEach((v) => {
      $("view-" + v).hidden = v !== view;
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

window.addEventListener("offline", () => setSync(false, "Offline"));
window.addEventListener("online", () => muatPeserta());

// ============================================================
// INIT
// ============================================================
els.apiUrl.textContent = API_URL;

function tickClock() {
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

muatPeserta();
setInterval(() => {
  if (!state.scanning) muatPeserta();
}, 30000);
