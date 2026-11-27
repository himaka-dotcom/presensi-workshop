// === State tambahan ===
state.filterStatus = "all"; 
state.filterLevel = "all"; 
state.currentPage = 1;
state.pageSize = 6;

const els = {
  liveClock: $("live-clock"),
  btnSync: $("btn-sync"),
  syncIcon: $("sync-icon"),
  searchInput: $("search-input"),
  searchClear: $("search-clear"),
  attendeeList: $("attendee-list"),
  btnPrev: $("btn-prev"),
  btnNext: $("btn-next"),
  paginationInfo: $("pagination-info"),
  metricTotal: $("metric-total"),
  metricTotal2: $("metric-total2"),
  metricHadir: $("metric-hadir"),
  metricBelum: $("metric-belum"),
  metricHadirPct: $("metric-hadir-pct"),
  metricBelumPct: $("metric-belum-pct"),
  metricPercent: $("metric-percent"),
  metricProgress: $("metric-progress"),
  metricStatus: $("metric-status"),
  qrModal: $("qrModal"),
  qrNama: $("qrNama"),
  qrImg: $("qrImg"),
  btnTutupQR: $("btnTutupQR"),
  apiUrl: $("apiUrl"),
};

// === Sync hooks dari app.js ===
window.onDataLoaded = function (incoming, err) {
  if (err) {
    if (els.attendeeList)
      els.attendeeList.innerHTML = `<div class="bg-surface-container-lowest rounded-xl p-space-md text-center text-error font-body-sm">Gagal memuat data</div>`;
    return;
  }
  applyFilter();
};

window.onAbsenSuccess = function (p, jam, latency) {
  applyFilter();
  // toast sederhana via sync bar? cukup status di console; tidak ada status el di desain
  // (desain tidak punya scanStatus). Biarkan.
};

window.onAbsenFail = function (result, p) {
  // tidak ada status element; gunakan alert ringan
  if (result && result.error) {
    // eslint-disable-next-line no-alert
    alert(`⚠️ ${result.error}${result.jam ? " pukul " + result.jam : ""}`);
  }
};

window.onAbsenError = function (err) {
  // eslint-disable-next-line no-alert
  alert("❌ Gagal mencatat kehadiran. Periksa koneksi.");
};

window.onAbsenLoading = function (p) {
  // no-op (desain tidak punya status bar)
};

// === Clock ===
function tickClock() {
  if (!els.liveClock) return;
  const jam = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());
  els.liveClock.textContent = jam + " WIB";
}
tickClock();
setInterval(tickClock, 1000);

// === Sync button animation ===
if (els.btnSync && els.syncIcon) {
  els.btnSync.addEventListener("click", () => {
    els.syncIcon.classList.add("animate-spin");
    setTimeout(() => els.syncIcon.classList.remove("animate-spin"), 900);
    muatPeserta();
  });
}

// === Helpers ===
function levelCategory(level) {
  const l = String(level || "").toLowerCase();
  if (l.includes("lanjut")) return "lanjutan";
  if (l.includes("pemula")) return "pemula";
  return "lain";
}

function levelPercent(level) {
  // level string seperti "Lanjutan (85%)" -> 85
  const m = String(level || "").match(/(\d+)\s*%/);
  return m ? parseInt(m[1], 10) : 0;
}

function initialsFor(p) {
  return initials(p.nama);
}

// === Filter ===
function applyFilter() {
  const q = (
    els.searchInput && els.searchInput.value ? els.searchInput.value : ""
  )
    .toLowerCase()
    .trim();
  state.filtered = state.peserta.filter((p) => {
    const matchQ =
      !q ||
      [p.nama, p.nim, p.id].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      );
    const matchStatus =
      state.filterStatus === "all" ||
      (state.filterStatus === "hadir" && p.hadir) ||
      (state.filterStatus === "belum" && !p.hadir);
    const cat = levelCategory(p.level);
    const matchLevel =
      state.filterLevel === "all" ||
      (state.filterLevel === "pemula" && cat === "pemula") ||
      (state.filterLevel === "lanjutan" && cat === "lanjutan");
    return matchQ && matchStatus && matchLevel;
  });

  state.currentPage = 1;
  renderMetrics();
  renderList();
  renderPagination();
  updateChipCounts();
}

// === Metrics bento ===
function renderMetrics() {
  const total = state.peserta.length;
  const hadir = state.peserta.filter((p) => p.hadir).length;
  const belum = total - hadir;
  const percent = total ? Math.round((hadir / total) * 100) : 0;

  if (els.metricTotal) els.metricTotal.textContent = total;
  if (els.metricTotal2) els.metricTotal2.textContent = total;
  if (els.metricHadir) els.metricHadir.textContent = hadir;
  if (els.metricBelum) els.metricBelum.textContent = belum;
  const belumPercent = total ? Math.round((belum / total) * 100) : 0;
  if (els.metricHadirPct) els.metricHadirPct.textContent = percent + "%";
  if (els.metricBelumPct) els.metricBelumPct.textContent = belumPercent + "%";
  if (els.metricPercent) els.metricPercent.textContent = `Capai: ${percent}%`;
  if (els.metricProgress) els.metricProgress.style.width = percent + "%";
  if (els.metricStatus)
    els.metricStatus.textContent =
      percent >= 65 ? "Melampaui target" : "Di bawah target";
}

// === Render list (cards) ===
function renderList() {
  if (!els.attendeeList) return;
  const start = (state.currentPage - 1) * state.pageSize;
  const page = state.filtered.slice(start, start + state.pageSize);

  if (!state.filtered.length) {
    els.attendeeList.innerHTML = `<div class="bg-surface-container-lowest rounded-xl p-space-md text-center text-on-surface-variant font-body-sm">Tidak ada peserta</div>`;
    return;
  }

  els.attendeeList.innerHTML = page
    .map((p) => {
      const hadir = p.hadir;
      const border = hadir
        ? "border-l-secondary-fixed"
        : "border-l-tertiary-fixed";
      const avatarBg = hadir
        ? "bg-secondary-fixed text-on-secondary-fixed"
        : "bg-surface-container-high text-on-surface-variant";
      const statusBadge = hadir
        ? `<span class="px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label-sm text-label-sm font-semibold flex items-center gap-1 whitespace-nowrap shadow-sm"><span class="w-1.5 h-1.5 rounded-full bg-secondary"></span> Hadir ${esc(p.jam || "")}</span>`
        : `<span class="px-2.5 py-1 rounded-full bg-tertiary-fixed text-on-tertiary-fixed-variant font-label-sm text-label-sm font-semibold flex items-center gap-1 whitespace-nowrap shadow-sm"><span class="w-1.5 h-1.5 rounded-full bg-tertiary"></span> Belum Hadir</span>`;
      const idColor = hadir ? "text-primary" : "text-on-surface-variant";
      const pct = levelPercent(p.level);
      const levelColor = hadir ? "text-primary" : "text-on-surface-variant";
      const barColor = hadir ? "bg-primary-container" : "bg-outline";
      const manualBtn = hadir
        ? ""
        : `<button class="btn-absen min-h-[44px] px-3 py-1.5 bg-primary text-on-primary hover:bg-primary-container font-label-md text-label-md rounded-lg flex items-center gap-1.5 transition-all shadow-sm active:scale-95" data-id="${esc(p.id)}" type="button"><span class="material-symbols-outlined text-[18px]">how_to_reg</span><span>Absen Manual</span></button>`;

      return `
    <article class="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-space-sm transition-transform active:scale-[0.99] border-l-4 ${border}">
      <div class="flex items-start justify-between gap-space-sm">
        <div class="flex items-center gap-space-sm min-w-0">
          <div class="w-11 h-11 rounded-full ${avatarBg} flex items-center justify-center font-headline-sm text-headline-sm font-bold flex-shrink-0">
            ${esc(initialsFor(p))}
          </div>
          <div class="flex flex-col min-w-0">
            <h3 class="font-headline-sm text-headline-sm text-on-surface truncate">${esc(p.nama)}</h3>
            <span class="font-body-sm text-body-sm text-on-surface-variant truncate">NIM: ${esc(p.nim)} • <strong class="${idColor} font-semibold">${esc(p.id)}</strong></span>
          </div>
        </div>
        ${statusBadge}
      </div>
      <div class="flex items-center justify-between pt-2 border-t border-surface-container-low flex-wrap gap-2">
        <div class="flex items-center gap-2">
          <span class="font-label-sm text-label-sm text-on-surface-variant">Level:</span>
          <span class="font-label-sm text-label-sm font-semibold ${levelColor}">${esc(p.level)}</span>
          <div class="w-12 bg-surface-container h-1.5 rounded-full overflow-hidden">
            <div class="${barColor} h-full rounded-full" style="width: ${pct}%"></div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button class="btn-qr min-h-[44px] px-2.5 py-1.5 bg-surface-container-low hover:bg-surface-container text-on-surface font-label-md text-label-md rounded-lg flex items-center gap-1 transition-all active:scale-95" data-id="${esc(p.id)}" type="button">
            <span class="material-symbols-outlined text-[18px]">qr_code</span>
            <span>QR</span>
          </button>
          ${manualBtn}
        </div>
      </div>
    </article>`;
    })
    .join("");

  // event delegation handled once globally
}

// === Pagination ===
function renderPagination() {
  const total = state.filtered.length;
  const start = (state.currentPage - 1) * state.pageSize;
  const end = Math.min(start + state.pageSize, total);
  if (els.paginationInfo) {
    els.paginationInfo.innerHTML = `${total ? start + 1 : 0} - ${end} dari <strong class="text-on-surface font-semibold">${total} Peserta</strong>`;
  }
  if (els.btnPrev) {
    const disabled = state.currentPage <= 1;
    els.btnPrev.disabled = disabled;
    els.btnPrev.classList.toggle("opacity-60", disabled);
    els.btnPrev.classList.toggle("cursor-not-allowed", disabled);
  }
  if (els.btnNext) {
    const disabled = end >= total;
    els.btnNext.disabled = disabled;
    els.btnNext.classList.toggle("opacity-60", disabled);
    els.btnNext.classList.toggle("cursor-not-allowed", disabled);
  }
}

// === Chip counts ===
function updateChipCounts() {
  const total = state.peserta.length;
  const hadir = state.peserta.filter((p) => p.hadir).length;
  const belum = total - hadir;
  const allChip = document.querySelector('.filter-chip[data-filter="all"]');
  const hadirChip = document.querySelector('.filter-chip[data-filter="hadir"]');
  const belumChip = document.querySelector('.filter-chip[data-filter="belum"]');
  if (allChip) {
    const s = allChip.querySelector(
      "span.bg-on-primary\\/20, span.bg-surface-container",
    );
    if (s) s.textContent = total;
  }
  if (hadirChip) {
    const s = hadirChip.querySelector("span.bg-surface-container");
    if (s) s.textContent = hadir;
  }
  if (belumChip) {
    const s = belumChip.querySelector("span.bg-surface-container");
    if (s) s.textContent = belum;
  }
}

// === Event delegation for QR + Absen Manual ===
if (els.attendeeList) {
  els.attendeeList.addEventListener("click", (e) => {
    const qrBtn = e.target.closest(".btn-qr");
    if (qrBtn) {
      openQR(qrBtn.dataset.id);
      return;
    }
    const absenBtn = e.target.closest(".btn-absen");
    if (absenBtn) {
      catatAbsen(absenBtn.dataset.id);
    }
  });
}

// === Search ===
if (els.searchInput) {
  els.searchInput.addEventListener("input", applyFilter);
}
if (els.searchClear) {
  els.searchClear.addEventListener("click", () => {
    if (els.searchInput) {
      els.searchInput.value = "";
      els.searchInput.focus();
    }
    applyFilter();
  });
}

// === Pagination buttons ===
if (els.btnPrev) {
  els.btnPrev.addEventListener("click", () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      renderList();
      renderPagination();
    }
  });
}
if (els.btnNext) {
  els.btnNext.addEventListener("click", () => {
    const totalPages = Math.ceil(state.filtered.length / state.pageSize);
    if (state.currentPage < totalPages) {
      state.currentPage++;
      renderList();
      renderPagination();
    }
  });
}

// === Filter chips ===
const filterChips = document.querySelectorAll(".filter-chip");
filterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const filter = chip.getAttribute("data-filter");
    if (filter === "all" || filter === "hadir" || filter === "belum") {
      state.filterStatus = filter;
      // reset level? keep
      filterChips.forEach((c) => {
        c.classList.remove("bg-primary", "text-on-primary");
        c.classList.add(
          "bg-surface-container-lowest",
          "text-on-surface-variant",
        );
      });
      chip.classList.add("bg-primary", "text-on-primary");
      chip.classList.remove(
        "bg-surface-container-lowest",
        "text-on-surface-variant",
      );
    } else if (filter === "skill") {
      // cycle level filter
      if (state.filterLevel === "all") state.filterLevel = "pemula";
      else if (state.filterLevel === "pemula") state.filterLevel = "lanjutan";
      else state.filterLevel = "all";
      const label = chip.querySelector("span:nth-child(2)");
      if (label) {
        label.textContent =
          state.filterLevel === "all"
            ? "Level: Pemula / Lanjutan"
            : `Level: ${state.filterLevel.charAt(0).toUpperCase() + state.filterLevel.slice(1)}`;
      }
    }
    applyFilter();
  });
});

// === QR modal ===
if (els.btnTutupQR) {
  els.btnTutupQR.addEventListener("click", closeQR);
}
if (els.qrModal) {
  els.qrModal.addEventListener("click", (e) => {
    if (e.target === els.qrModal) closeQR();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && els.qrModal) closeQR();
});

// === Ekspor CSV ===
// tambahkan tombol handler: cari tombol "Ekspor CSV"
const exportBtn = Array.from(document.querySelectorAll("button")).find((b) =>
  /ekspor csv/i.test(b.textContent || ""),
);
if (exportBtn) {
  exportBtn.addEventListener("click", () => {
    const safe = (v) => {
      const s = String(v ?? "");
      return /^[=+\-@]/.test(s) ? "'" + s : s;
    };
    const rows = [["ID", "Nama", "NIM", "Level", "Hadir", "Jam"]];
    state.peserta.forEach((p) => {
      rows.push([
        safe(p.id),
        safe(p.nama),
        safe(p.nim),
        safe(p.level),
        p.hadir ? "Hadir" : "Belum",
        safe(p.jam || ""),
      ]);
    });
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "peserta.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

// === Init ===
if (els.apiUrl) els.apiUrl.textContent = API_URL;

muatPeserta();
setInterval(() => muatPeserta(), 30000);
