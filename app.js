// API Configuration
const API_URL =
  "https://script.google.com/macros/s/AKfycbyezGhuRiMKNLJHaI1NgMLmofcid0u8RDWlBGMTiB2BR_QCJz4YI9_bK_kmMD-4DWuZ/exec";

// Selector helper
const $ = (id) => document.getElementById(id);

// State management
const state = {
  peserta: [],
  filtered: [],
  scanning: false,
  cameraFacing: "environment",
  torch: false,
  lastSync: null,
  recentScans: new Map(),
};

// HTML escaping
const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

// Compute initials from name
const initials = (nama) => {
  const parts = String(nama || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();
  return parts || "?";
};

// Vibration API
const vibrate = (pattern) => navigator.vibrate && navigator.vibrate(pattern);

// ============================================================
// DATA: muatPeserta - muat daftar peserta dari API
// ============================================================
async function muatPeserta() {
  try {
    const res = await fetch(API_URL + "?action=list", { cache: "no-store" });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    const incoming = (data.peserta || []).map((x) => ({
      ...x,
      // Normalisasi nama field agar frontend tidak bergantung pada kapitalisasi backend/sheet.
      hadir:
        x.hadir === true ||
        x.Kehadiran === true ||
        x.Kehadairan === true ||
        String(x.hadir ?? x.Kehadiran ?? x.Kehadairan ?? "").toUpperCase() ===
          "TRUE",
      jam: x.jam || x.Jam || (x.jam === "" ? null : x.jam) || null,
      level: x.level || x.Level || x["Pengalaman HTML/CSS"] || "-",
    }));
    // Server adalah sumber kebenaran; jangan pertahankan status lokal yang belum tercatat server.
    state.peserta = incoming;

    state.lastSync = new Date();

    // Fire optional hook
    if (window.onDataLoaded) {
      window.onDataLoaded(incoming, null);
    }

    return true;
  } catch (err) {
    console.error("Gagal memuat peserta:", err);
    if (window.onDataLoaded) {
      window.onDataLoaded([], err);
    }
    return false;
  }
}

// ============================================================
// ABSEN: catatAbsen - catat kehadiran peserta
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
    vibrate([100, 50, 100]);
    if (window.onAbsenFail) window.onAbsenFail({ error: "ID/NIM tidak dikenali" }, id);
    return;
  }

  if (p.hadir) {
    vibrate([100, 50, 100]);
    if (window.onAbsenFail) window.onAbsenFail({ error: "Sudah absen" }, p.id);
    return;
  }

  // Fire loading hook
  if (window.onAbsenLoading) window.onAbsenLoading(p, p.id);

  const t0 = performance.now();

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "absen", id: p.id }),
    });
    const result = await res.json();
    const latency = Math.max(1, Math.round(performance.now() - t0));
    const jam = result.jam || result.Jam || null;

    if (result.success) {
      p.hadir = true;
      p.jam = jam;
      if (window.onAbsenSuccess) window.onAbsenSuccess(p, jam, latency);
    } else {
      // Server says already checked in
      if (result.error && /sudah absen/i.test(result.error)) {
        p.hadir = true;
        if (jam) p.jam = jam;
      }
      if (window.onAbsenFail) window.onAbsenFail({ error: result.error, jam }, p.id);
    }
  } catch (err) {
    console.error(err);
    if (window.onAbsenError) window.onAbsenError(err);
  }
}

// ============================================================
// QR MODAL: openQR - tampilkan QR code untuk peserta
// ============================================================
function openQR(id) {
  const p = state.peserta.find((x) => String(x.id) === String(id));
  if (!p) return;

  const qrNama = $("qrNama");
  const qrImg = $("qrImg");
  const qrModal = $("qrModal");

  if (!qrNama || !qrImg || !qrModal) return;

  qrNama.textContent = `${p.nama} (${p.id})`;
  qrImg.src =
    "https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=10&data=" +
    encodeURIComponent(p.id);
  qrModal.classList.add("active");
}

// ============================================================
// QR MODAL: closeQR - tutup QR modal
// ============================================================
function closeQR() {
  const qrModal = $("qrModal");
  if (qrModal) qrModal.classList.remove("active");
}

// ============================================================
// SELF-VALIDATING CONSOLE.assert
// ============================================================
console.assert(
  typeof API_URL === "string" && API_URL.length > 0,
  "app.js: API_URL should be a non-empty string",
);
console.assert(
  typeof $ === "function",
  "app.js: $ should be a function",
);
console.assert(
  typeof esc === "function",
  "app.js: esc should be a function",
);
console.assert(
  typeof initials === "function",
  "app.js: initials should be a function",
);
console.assert(
  typeof vibrate === "function",
  "app.js: vibrate should be a function",
);
console.assert(
  typeof muatPeserta === "function",
  "app.js: muatPeserta should be a function",
);
console.assert(
  typeof catatAbsen === "function",
  "app.js: catatAbsen should be a function",
);
console.assert(
  typeof openQR === "function",
  "app.js: openQR should be a function",
);
console.assert(
  typeof closeQR === "function",
  "app.js: closeQR should be a function",
);