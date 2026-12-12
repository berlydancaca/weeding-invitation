/**
 * main.js — interaksi utama undangan
 * Cover, nama tamu dari URL, countdown, navigasi, copy rekening,
 * musik latar opsional, dan toast notification.
 */

import { initGuestbook } from "./guestbook.js";

/* ---------- 1. Konfigurasi acara ---------- */
// Acara utama undangan ini adalah resepsi; countdown diarahkan ke sana.
const MAIN_EVENT_DATE = new Date("2026-12-27T10:00:00+07:00");

/* ---------- 2. Util ---------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Ambil ?to= dari URL dengan aman. */
function getGuestFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("to") ?? params.get("kepada") ?? "";
    const name = raw.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
    return name;
  } catch {
    return "";
  }
}

/** Escape untuk dipakai pada atribut/data. */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- 3. Toast ---------- */
const TOAST_ICONS = {
  success: '<svg aria-hidden="true"><use href="#i-check"/></svg>',
  error: '<svg aria-hidden="true"><use href="#i-x"/></svg>',
  info: '<svg aria-hidden="true"><use href="#i-heart"/></svg>',
};

/**
 * Tampilkan notifikasi singkat.
 * @param {string} message
 * @param {"success"|"error"|"info"} [type]
 * @param {number} [duration]
 */
export function showToast(message, type = "success", duration = 2800) {
  const stack = $("#toastStack");
  if (!stack) return;

  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.innerHTML = `${TOAST_ICONS[type] || TOAST_ICONS.info}<span>${escapeHtml(message)}</span>`;
  stack.appendChild(el);

  const remove = () => {
    el.classList.add("is-leaving");
    el.addEventListener("animationend", () => el.remove(), { once: true });
  };
  const timer = setTimeout(remove, duration);
  el.addEventListener("click", () => {
    clearTimeout(timer);
    remove();
  });
}

/* ---------- 4. Layar pembuka ---------- */
const COVER_KEY = "cb_invitation_opened";

function setupCover() {
  const cover = $("#cover");
  const body = document.body;

  // Nama tamu dari URL (fallback: Tamu Undangan)
  const guestName = getGuestFromUrl() || "Tamu Undangan";
  const guestEl = $("#coverGuestName");
  if (guestEl) {
    guestEl.textContent = guestName;
    guestEl.classList.add("break");
  }

  // Nama tamu ikut terisi otomatis pada form RSVP
  const rsvpName = $("#guestName");
  if (rsvpName && getGuestFromUrl()) {
    rsvpName.value = getGuestFromUrl().slice(0, 60);
  }

  // Jika ?to= tidak ada, jangan buka otomatis — pengguna tetap klik tombol.
  const open = () => {
    cover.classList.add("is-open");
    cover.setAttribute("aria-hidden", "true");
    body.classList.remove("is-locked");
    try { sessionStorage.setItem(COVER_KEY, "1"); } catch { /* private mode */ }

    // Putar musik langsung di dalam handler klik — Safari & Chrome hanya
    // mengizinkan audio.play() bila masih dalam "user activation".
    startMusic();

    // Scroll ke bagian pembuka setelah animasi transisi selesai.
    window.setTimeout(() => {
      const target = $("#opening");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 620);

    // Fokuskan konten untuk pembaca layar
    const main = $("#main");
    if (main) {
      main.setAttribute("tabindex", "-1");
      window.setTimeout(() => main.focus({ preventScroll: true }), 900);
    }
  };

  const btn = $("#openInvitation");
  if (btn) btn.addEventListener("click", open);

  // Cover selalu tampil (agar nama tamu terbaca), tanpa lock ganda.
  // Sembunyikan cover dari tab order saat sudah terbuka
  cover.addEventListener("transitionend", (e) => {
    if (e.propertyName === "opacity" && cover.classList.contains("is-open")) {
      cover.style.display = "none";
    }
  });
}

/* ---------- 5. Countdown ---------- */
function pad(n) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function setupCountdown() {
  const fields = {
    days: $("#cd-days"),
    hours: $("#cd-hours"),
    minutes: $("#cd-minutes"),
    seconds: $("#cd-seconds"),
  };
  const note = $("#countdownNote");
  const wrap = $("#countdown");
  if (!fields.days || !wrap) return;

  let finished = false;
  let timer = null;

  const render = () => {
    const diff = MAIN_EVENT_DATE.getTime() - Date.now();

    if (diff <= 0) {
      fields.days.textContent = "00";
      fields.hours.textContent = "00";
      fields.minutes.textContent = "00";
      fields.seconds.textContent = "00";
      if (note) note.textContent = "Acara telah berlangsung — semoga menjadi keluarga sakinah, mawaddah, warahmah.";
      if (timer) clearInterval(timer);
      timer = null;
      finished = true;
      return;
    }

    const total = Math.floor(diff / 1000);
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    fields.days.textContent = String(days).padStart(2, "0");
    fields.hours.textContent = pad(hours);
    fields.minutes.textContent = pad(minutes);
    fields.seconds.textContent = pad(seconds);
  };

  render();
  if (!finished) timer = setInterval(render, 1000);

  // Hemat baterai: jeda saat tab tidak aktif
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (timer) { clearInterval(timer); timer = null; }
    } else if (!finished && !timer) {
      render();
      timer = setInterval(render, 1000);
    }
  });
}

/* ---------- 6. Reveal on scroll ---------- */
function setupReveal() {
  const items = $$(".reveal");
  if (!items.length) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );

  items.forEach((el, i) => {
    // stagger halus untuk elemen bersebelahan
    el.style.transitionDelay = `${Math.min(i % 4, 3) * 70}ms`;
    io.observe(el);
  });
}

/* ---------- 7. Navigasi bawah ---------- */
function setupNav() {
  const nav = $("#nav");
  if (!nav) return;

  const links = $$(".nav__link", nav);
  const sections = links
    .map((link) => document.getElementById(link.dataset.nav))
    .filter(Boolean);

  const setActive = (id) => {
    links.forEach((link) => {
      const active = link.dataset.nav === id;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  };

  // Tampilkan nav hanya setelah undangan dibuka
  const showNav = () => nav.classList.add("is-visible");
  const openBtn = $("#openInvitation");
  if (openBtn) openBtn.addEventListener("click", () => setTimeout(showNav, 700));

  if (!("IntersectionObserver" in window)) return;

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    },
    { rootMargin: "-45% 0px -45% 0px", threshold: 0 }
  );

  sections.forEach((sec) => io.observe(sec));
}

/* ---------- 8. Copy nomor rekening ---------- */
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fallthrough ke metode lama */ }

  // Fallback untuk browser/konteks non-secure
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

function setupCopyButtons() {
  $$("[data-copy-account]").forEach((btn) => {
    const original = btn.querySelector(".btn-label")?.textContent || "Copy";
    let resetTimer = null;

    btn.addEventListener("click", async () => {
      const account = (btn.dataset.copyAccount || "").trim();
      if (!account) return;

      const ok = await copyText(account);

      if (ok) {
        showToast("Nomor rekening berhasil disalin", "success");
        const label = btn.querySelector(".btn-label");
        if (label) {
          label.textContent = "Tersalin!";
          clearTimeout(resetTimer);
          resetTimer = setTimeout(() => { label.textContent = original; }, 1900);
        }
      } else {
        showToast("Gagal menyalin. Salin manual: " + account, "error", 4200);
      }
    });
  });
}

/* ---------- 9. Musik latar ---------- */
const MUSIC_SRC = "assets/lagu-westlife.m4a"; // file AAC/MP4 (.m4a)
// Musik otomatis diputar saat tombol "Buka Undangan" diklik.
// Set ke false jika ingin tamu menekan tombol musik sendiri.
const MUSIC_AUTOPLAY = true;

/** Fungsi untuk memulai musik dari luar setupMusic (dipanggil saat undangan dibuka). */
let playMusic = null;

function setupMusic() {
  const fab = $("#musicToggle");
  if (!fab || !MUSIC_SRC) {
    if (fab) fab.remove();
    return;
  }

  const audio = new Audio();
  audio.src = MUSIC_SRC;
  audio.loop = true;
  audio.preload = "metadata"; // jangan unduh 4 MB sebelum tamu membuka undangan
  audio.volume = 0.55;

  let wanted = false;

  const syncUI = () => {
    const playing = !audio.paused;
    fab.classList.toggle("is-playing", playing);
    fab.setAttribute("aria-pressed", String(playing));
    fab.setAttribute("aria-label", playing ? "Jeda musik latar" : "Putar musik latar");
    fab.setAttribute("title", playing ? "Jeda lagu" : "Putar lagu");
    // Ikon menunjukkan aksi berikutnya: sedang main → tombol pause, dan sebaliknya.
    const icon = $("#musicIcon use");
    if (icon) icon.setAttribute("href", playing ? "#i-pause" : "#i-play");
  };

  // Sembunyikan tombol selama sampul masih menutup layar, lalu tampilkan
  // setelah undangan dibuka supaya tidak bisa di-tab di belakang sampul.
  const cover = $("#cover");
  if (cover && !cover.classList.contains("is-open")) {
    const openBtn = $("#openInvitation");
    if (openBtn) {
      openBtn.addEventListener(
        "click",
        () => setTimeout(() => fab.classList.add("is-ready"), 700),
        { once: true }
      );
    }
  } else {
    fab.classList.add("is-ready");
  }

  // Dipakai oleh startMusic() saat tombol "Buka Undangan" diklik.
  playMusic = async () => {
    if (!audio.paused) return;
    try {
      await audio.play();
      wanted = true;
    } catch {
      /* autoplay diblokir atau audio tidak didukung — diamkan saja */
    }
    syncUI();
  };

  fab.addEventListener("click", async () => {
    if (audio.paused) {
      try {
        await audio.play();
        wanted = true;
      } catch {
        showToast("Musik tidak dapat diputar di perangkat ini.", "error");
      }
    } else {
      audio.pause();
      wanted = false;
    }
    syncUI();
  });

  audio.addEventListener("play", syncUI);
  audio.addEventListener("pause", syncUI);
  audio.addEventListener("error", () => {
    fab.classList.remove("is-ready");
    if (wanted) showToast("File musik tidak ditemukan.", "error");
  });
}

/**
 * Dipanggil setelah tombol Buka Undangan.
 * Klik pengguna ini memenuhi kebijakan autoplay browser, jadi musik bisa
 * langsung diputar (jika MUSIC_AUTOPLAY aktif).
 */
function startMusic() {
  if (MUSIC_AUTOPLAY && typeof playMusic === "function") playMusic();
}

/* ---------- 10. Simpan tanggal & bagikan ---------- */
const VENUE_RESEPSI = "Saung Engkong, Jl. A. Damyati No.11, Sukarasa, Tangerang";
const VENUE_AKAD = "Kediaman Mempelai Wanita, Tangerang";

/** Format tanggal ke UTC iCalendar (WIB = UTC+7) — tanpa perlu VTIMEZONE. */
function icsUtc(y, m, d, hh = 0, mm = 0) {
  const p = (n) => String(n).padStart(2, "0");
  const t = new Date(Date.UTC(y, m - 1, d, hh - 7, mm, 0)); // 08.00 WIB → 01.00Z
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}T${p(t.getUTCHours())}${p(t.getUTCMinutes())}00Z`;
}

/** Escape nilai teks sesuai RFC 5545 (koma, titik koma, baris baru). */
function icsText(str) {
  return String(str).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function buildIcs() {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const events = [
    {
      uid: "resepsi-khoirunnisa-berly@wedding",
      summary: "Resepsi — Khoirunnisa & Berly",
      start: icsUtc(2026, 12, 27, 10, 0),
      end: icsUtc(2026, 12, 27, 13, 0),
      desc: "Walimatul 'ursy Khoirunnisa & Berly Evansyah. Acara utama undangan ini.",
      location: VENUE_RESEPSI,
    },
    {
      uid: "akad-khoirunnisa-berly@wedding",
      summary: "Akad Nikah — Khoirunnisa & Berly",
      start: icsUtc(2026, 12, 25, 8, 0),
      end: icsUtc(2026, 12, 25, 10, 0),
      desc: "Ijab qabul pernikahan Khoirunnisa & Berly Evansyah, di kediaman mempelai wanita.",
      location: VENUE_AKAD,
    },
  ];

  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Khoirunnisa & Berly//Undangan//ID", "CALSCALE:GREGORIAN"];
  events.forEach((e) => {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${e.start}`,
      `DTEND:${e.end}`,
      `SUMMARY:${icsText(e.summary)}`,
      `DESCRIPTION:${icsText(e.desc)}`,
      `LOCATION:${icsText(e.location)}`,
      "END:VEVENT"
    );
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function setupEventActions() {
  const saveBtn = $("#saveDate");
  const shareBtn = $("#shareInvite");

  if (saveBtn) {
    saveBtn.addEventListener("click", () => {
      try {
        const blob = new Blob([buildIcs()], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "khoirunnisa-berly.ics";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast("Tanggal acara berhasil disimpan", "success");
      } catch {
        showToast("Perangkat tidak mendukung unduhan kalender.", "error");
      }
    });
  }

  if (shareBtn) {
    shareBtn.addEventListener("click", async () => {
      const data = {
        title: "Khoirunnisa & Berly — The Wedding",
        text: "Undangan resepsi pernikahan Khoirunnisa & Berly — Minggu, 27 Desember 2026 di Saung Engkong, Tangerang.",
        url: window.location.href,
      };

      if (navigator.share) {
        try {
          await navigator.share(data);
          return;
        } catch (err) {
          // Pengguna membatalkan → jangan tampilkan error apa pun.
          if (err && err.name === "AbortError") return;
        }
      }

      // Fallback: salin tautan
      const ok = await copyText(data.url);
      showToast(
        ok ? "Tautan undangan berhasil disalin" : "Salin manual: " + data.url,
        ok ? "success" : "error",
        ok ? 2800 : 4600
      );
    });
  }
}

/* ---------- 11. Progress baca ---------- */
function setupProgress() {
  const bar = $("#progressBar");
  if (!bar) return;

  let raf = 0;
  const update = () => {
    raf = 0;
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, doc.scrollTop / max)) : 0;
    bar.style.width = `${(ratio * 100).toFixed(2)}%`;
  };
  const schedule = () => {
    if (raf) return;
    raf = window.requestAnimationFrame(update);
  };

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  update();
}

/* ---------- 12. Init ---------- */
function init() {
  setupCover();
  setupCountdown();
  setupReveal();
  setupNav();
  setupCopyButtons();
  setupMusic();
  setupEventActions();
  setupProgress();

  // Firebase dimuat terpisah agar kegagalan jaringan tidak memblokir UI.
  initGuestbook({ showToast, escapeHtml });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init, { once: true });
} else {
  init();
}
