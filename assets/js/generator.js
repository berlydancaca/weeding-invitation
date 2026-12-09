/**
 * generator.js — pembuat link undangan personal
 * Tidak memakai backend, tidak menulis data RSVP.
 */

const HISTORY_KEY = "cb_generated_guests";
const HISTORY_MAX = 12;

const $ = (sel, root = document) => root.querySelector(sel);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- Toast ---------- */
function showToast(message, type = "success", duration = 2600) {
  const stack = $("#toastStack");
  if (!stack) return;

  const icons = {
    success: '<svg aria-hidden="true"><use href="#i-check"/></svg>',
    error: '<svg aria-hidden="true"><use href="#i-x"/></svg>',
    info: '<svg aria-hidden="true"><use href="#i-heart"/></svg>',
  };

  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.innerHTML = `${icons[type] || icons.info}<span>${escapeHtml(message)}</span>`;
  stack.appendChild(el);

  const remove = () => {
    el.classList.add("is-leaving");
    el.addEventListener("animationend", () => el.remove(), { once: true });
  };
  setTimeout(remove, duration);
  el.addEventListener("click", remove);
}

/* ---------- Util ---------- */
function cleanName(value) {
  return String(value || "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function normalizeBase(raw) {
  let base = String(raw || "").trim();
  if (!base) return defaultBase();

  // Jika pengguna menempel URL lengkap, ambil folder-nya saja.
  try {
    if (!/^https?:\/\//i.test(base)) base = "https://" + base;
    const url = new URL(base);
    let path = url.pathname;
    path = path.replace(/[^/]*\.html?$/i, "");          // buang index.html
    if (!path.endsWith("/")) path += "/";
    return `${url.origin}${path}`;
  } catch {
    return defaultBase();
  }
}

function defaultBase() {
  // Mendukung GitHub Pages sub-folder maupun domain sendiri.
  const { origin, pathname } = window.location;
  let dir = pathname.replace(/[^/]*\.html?$/i, "");
  if (!dir.endsWith("/")) dir += "/";
  return `${origin}${dir}`;
}

/**
 * Bangun link undangan personal.
 * URLSearchParams menerapkan encoding yang benar (spasi → +, karakter khusus → %xx).
 */
function buildInviteUrl(base, name) {
  const url = new URL(base);
  url.search = "";                 // buang ?to= lama bila ada
  url.hash = "";
  url.searchParams.set("to", name);
  return url.toString();
}

function buildWaMessage(name, link) {
  return [
    "Assalamu'alaikum Warahmatullahi Wabarakatuh.",
    "",
    `Yth. Bapak/Ibu ${name},`,
    "",
    "Dengan penuh rasa syukur, kami mengundang Bapak/Ibu untuk hadir dalam acara pernikahan kami.",
    "",
    "Untuk informasi lengkap mengenai undangan, waktu, dan lokasi acara, silakan buka undangan berikut:",
    "",
    link,
    "",
    "Merupakan suatu kehormatan bagi kami apabila Bapak/Ibu berkenan hadir dan memberikan doa restu.",
    "",
    "Wassalamu'alaikum Warahmatullahi Wabarakatuh.",
    "",
    "Salam hangat,",
    "",
    "Caca & Berly",
  ].join("\n");
}

function buildWaLink(name, link) {
  // wa.me/?text= — encodeURIComponent menangani spasi, newline (&), dan unicode.
  return `https://wa.me/?text=${encodeURIComponent(buildWaMessage(name, link))}`;
}

/* ---------- Clipboard ---------- */
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallback */ }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/* ---------- Riwayat ---------- */
function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveHistory(items) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, HISTORY_MAX)));
  } catch { /* storage penuh / private mode */ }
}

/* ---------- State ---------- */
let current = { name: "", url: "", wa: "" };

/* ---------- Render ---------- */
function renderResult() {
  const result = $("#genResult");
  const preview = $("#linkPreview");
  const copyBtn = $("#copyLink");
  const waLink = $("#shareWa");
  const openLink = $("#openLink");
  const waPreview = $("#waPreview");

  if (!result) return;

  result.hidden = false;
  if (preview) preview.textContent = current.url;
  if (copyBtn) copyBtn.dataset.link = current.url;
  if (waLink) waLink.href = current.wa;
  if (openLink) openLink.href = current.url;
  if (waPreview) waPreview.textContent = buildWaMessage(current.name, current.url);

  result.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderHistory() {
  const wrap = $("#genHistory");
  const list = $("#historyList");
  if (!wrap || !list) return;

  const items = loadHistory();
  wrap.hidden = items.length === 0;
  list.innerHTML = "";

  items.forEach((item) => {
    const li = document.createElement("li");
    li.className = "gen__item";
    li.innerHTML = `
      <div class="gen__item-main">
        <strong>${escapeHtml(item.name)}</strong>
        <span>${escapeHtml(item.url)}</span>
      </div>
      <div class="gen__item-actions">
        <button type="button" class="btn btn--ghost btn--sm" data-copy="${escapeHtml(item.url)}">Copy</button>
        <a class="btn btn--ghost btn--sm" href="${escapeHtml(buildWaLink(item.name, item.url))}"
           target="_blank" rel="noopener noreferrer" aria-label="Share WhatsApp ${escapeHtml(item.name)}">WA</a>
      </div>`;
    list.appendChild(li);
  });

  list.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await copyText(btn.dataset.copy);
      showToast(ok ? "Link disalin" : "Gagal menyalin link", ok ? "success" : "error");
    });
  });
}

function pushHistory(name, url) {
  const items = loadHistory().filter((i) => i.name.toLowerCase() !== name.toLowerCase());
  items.unshift({ name, url, at: Date.now() });
  saveHistory(items);
  renderHistory();
}

/* ---------- Init ---------- */
function init() {
  const form = $("#genForm");
  const nameInput = $("#genName");
  const baseInput = $("#genBase");
  const baseField = $("#field-base");

  // Prefill base URL dengan lokasi website saat ini (bisa diganti manual)
  if (baseInput) {
    baseInput.placeholder = defaultBase();
    baseInput.dataset.auto = defaultBase();
  }

  form?.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = cleanName(nameInput?.value);
    const nameField = $("#field-guest");
    nameField?.classList.remove("has-error");

    if (!name) {
      nameField?.classList.add("has-error");
      nameInput?.focus();
      showToast("Nama tamu wajib diisi.", "error");
      return;
    }

    let base;
    const rawBase = (baseInput?.value || "").trim();
    if (rawBase) {
      if (!/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}/i.test(rawBase)) {
        baseField?.classList.add("has-error");
        baseInput?.focus();
        showToast("Format base URL tidak valid.", "error");
        return;
      }
      baseField?.classList.remove("has-error");
      base = normalizeBase(rawBase);
    } else {
      base = normalizeBase("");
    }

    const url = buildInviteUrl(base, name);
    current = { name, url, wa: buildWaLink(name, url) };

    renderResult();
    pushHistory(name, url);
    showToast("Link undangan berhasil dibuat.", "success");
  });

  // Copy link utama
  $("#copyLink")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const link = btn.dataset.link || current.url;
    if (!link) return;

    const ok = await copyText(link);
    const label = btn.querySelector(".btn-label");
    if (ok) {
      showToast("Link undangan disalin", "success");
      if (label) {
        const original = label.textContent;
        label.textContent = "Tersalin!";
        setTimeout(() => { label.textContent = original; }, 1800);
      }
    } else {
      showToast("Gagal menyalin. Salin manual dari preview.", "error");
    }
  });

  // Bersihkan pesan error saat mengetik
  nameInput?.addEventListener("input", () => $("#field-guest")?.classList.remove("has-error"));
  baseInput?.addEventListener("input", () => baseField?.classList.remove("has-error"));

  // Reset
  $("#genReset")?.addEventListener("click", () => {
    const result = $("#genResult");
    if (result) result.hidden = true;
    current = { name: "", url: "", wa: "" };
    $("#field-guest")?.classList.remove("has-error");
    baseField?.classList.remove("has-error");
  });

  // Hapus riwayat
  $("#clearHistory")?.addEventListener("click", () => {
    saveHistory([]);
    renderHistory();
    showToast("Riwayat dihapus.", "info");
  });

  renderHistory();

  // Kalau halaman dibuka dengan ?to= langsung isi form
  try {
    const preset = new URLSearchParams(window.location.search).get("to");
    if (preset && nameInput) {
      nameInput.value = cleanName(preset);
      nameInput.focus();
    }
  } catch { /* ignore */ }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
