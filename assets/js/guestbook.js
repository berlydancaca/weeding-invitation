/**
 * guestbook.js — form RSVP & daftar ucapan realtime
 */

const RSVP_KEY = "cb_rsvp_sent_at";
const RSVP_COOLDOWN_MS = 60 * 1000; // cegah spam berulang

let started = false;

/**
 * @param {{ showToast: (msg:string, type?:string, dur?:number)=>void,
 *           escapeHtml: (s:string)=>string }} deps
 */
export function initGuestbook({ showToast, escapeHtml }) {
  if (started) return;
  started = true;

  const form = document.getElementById("rsvpForm");
  const wishesEl = document.getElementById("wishes");
  if (!form || !wishesEl) return;

  /* ---------- Elemen form ---------- */
  const nameInput = form.querySelector("#guestName");
  const attendanceInputs = [...form.querySelectorAll('input[name="attendance"]')];
  const guestsField = form.querySelector("#field-guests");
  const guestCount = form.querySelector("#guestCount");
  const messageInput = form.querySelector("#message");
  const submitBtn = form.querySelector("#rsvpSubmit");
  const btnLabel = submitBtn?.querySelector(".btn-label");

  let submitting = false;

  /* ---------- Helper UI ---------- */
  const setFieldError = (fieldId, hasError, text) => {
    const field = document.getElementById(fieldId);
    if (!field) return;
    field.classList.toggle("has-error", hasError);
    if (text) {
      const p = field.querySelector(".field-error");
      if (p) p.textContent = text;
    }
  };

  const toggleGuestsField = () => {
    const val = form.querySelector('input[name="attendance"]:checked')?.value;
    const show = val === "Hadir";
    if (guestsField) guestsField.classList.toggle("field--hidden", !show);
    if (!show && guestCount) guestCount.value = "1";
    if (show) setFieldError("field-attendance", false);
  };

  const setLoading = (loading) => {
    if (!submitBtn) return;
    submitting = loading;
    submitBtn.disabled = loading;
    submitBtn.classList.toggle("is-loading", loading);
    if (btnLabel) btnLabel.textContent = loading ? "Mengirim..." : "Kirim Konfirmasi";
    submitBtn.querySelector(".btn-icon")?.classList.toggle("hidden", loading);
    submitBtn.setAttribute("aria-busy", String(loading));
  };

  /* ---------- Cooldown ---------- */
  const getLastSent = () => {
    try {
      return Number(sessionStorage.getItem(RSVP_KEY)) || 0;
    } catch {
      return 0;
    }
  };
  const setLastSent = () => {
    try {
      sessionStorage.setItem(RSVP_KEY, String(Date.now()));
    } catch { /* ignore */ }
  };

  /* ---------- Validasi ---------- */
  const validate = () => {
    const errors = [];

    const name = (nameInput?.value || "").replace(/\s+/g, " ").trim();
    if (name.length < 2) {
      setFieldError("field-name", true, "Mohon isi nama Anda (min. 2 karakter).");
      errors.push("name");
    } else if (name.length > 60) {
      setFieldError("field-name", true, "Nama maksimal 60 karakter.");
      errors.push("name");
    } else {
      setFieldError("field-name", false);
    }

    const attendance = form.querySelector('input[name="attendance"]:checked')?.value;
    if (attendance !== "Hadir" && attendance !== "Tidak Hadir") {
      setFieldError("field-attendance", true, "Mohon pilih kehadiran Anda.");
      errors.push("attendance");
    } else {
      setFieldError("field-attendance", false);
    }

    if (messageInput && messageInput.value.length > 500) {
      setFieldError("field-message", true, "Ucapan maksimal 500 karakter.");
      errors.push("message");
    } else {
      setFieldError("field-message", false);
    }

    return { valid: errors.length === 0, name, attendance };
  };

  /* ---------- Render ucapan ---------- */
  const AVATAR_COLORS = [
    ["#DCE3D6", "#52604B"],
    ["#EDE3D2", "#7A6A4E"],
    ["#E4E9DC", "#4C5A44"],
    ["#F0E6D8", "#8A7355"],
  ];

  const initials = (name) => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  const colorFor = (name) => {
    let h = 0;
    for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
  };

  const formatTime = (ts) => {
    if (!ts) return "Baru saja";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
        hour12: false,
      }).format(d);
    } catch {
      return d.toLocaleString("id-ID");
    }
  };

  const emptyState = () => {
    wishesEl.innerHTML = `
      <div class="wishes__empty">
        <svg aria-hidden="true"><use href="#i-chat"/></svg>
        <p>Belum ada ucapan.<br />Jadilah yang pertama mengirimkan doa untuk kedua mempelai.</p>
      </div>`;
  };

  const loadingState = (text = "Memuat ucapan…") => {
    wishesEl.innerHTML = `<div class="wishes__loading">${escapeHtml(text)}</div>`;
  };

  const renderWish = (item) => {
    const [bg, fg] = colorFor(item.name);
    const isAttend = item.attendance === "Hadir";

    const el = document.createElement("article");
    el.className = "wish";
    el.innerHTML = `
      <div class="wish__head">
        <span class="wish__avatar" aria-hidden="true"
              style="background:${bg};color:${fg}">${escapeHtml(initials(item.name))}</span>
        <div class="wish__meta">
          <p class="wish__name">${escapeHtml(item.name)}</p>
          <p class="wish__time">${escapeHtml(formatTime(item.timestamp))}</p>
        </div>
        <span class="wish__badge ${isAttend ? "wish__badge--yes" : "wish__badge--no"}">
          ${isAttend ? "Hadir" : "Tidak Hadir"}
        </span>
      </div>
      ${item.message ? `<p class="wish__msg">${escapeHtml(item.message)}</p>` : ""}
      ${
        isAttend && item.guestCount > 0
          ? `<p class="wish__count">${escapeHtml(String(item.guestCount))} orang</p>`
          : ""
      }
    `;
    return el;
  };

  const renderAll = (items) => {
    if (!items.length) {
      emptyState();
      const summary = document.getElementById("wishesSummary");
      if (summary) summary.hidden = true;
      return;
    }

    wishesEl.innerHTML = "";
    const frag = document.createDocumentFragment();
    items.forEach((item) => frag.appendChild(renderWish(item)));
    wishesEl.appendChild(frag);

    // Ringkasan statistik
    const total = items.length;
    const attend = items.filter((i) => i.attendance === "Hadir");
    const guests = attend.reduce((sum, i) => sum + (Number(i.guestCount) || 0), 0);

    const summary = document.getElementById("wishesSummary");
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    setText("statTotal", total);
    setText("statAttend", attend.length);
    setText("statGuests", guests);
    if (summary) summary.hidden = false;
  };

  /* ---------- Event form ---------- */
  attendanceInputs.forEach((input) =>
    input.addEventListener("change", toggleGuestsField)
  );

  [nameInput, messageInput].forEach((input) => {
    input?.addEventListener("input", () => {
      const field = input.closest(".field");
      if (field?.classList.contains("has-error")) field.classList.remove("has-error");
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitting) return; // cegah double submission

    const { valid, name, attendance } = validate();
    if (!valid) {
      showToast("Mohon lengkapi data yang wajib diisi.", "error");
      const firstError = form.querySelector(".field.has-error .input, .field.has-error .choice input");
      firstError?.focus({ preventScroll: false });
      return;
    }

    // Cooldown anti-spam (per sesi browser)
    const elapsed = Date.now() - getLastSent();
    if (elapsed < RSVP_COOLDOWN_MS) {
      const secs = Math.ceil((RSVP_COOLDOWN_MS - elapsed) / 1000);
      showToast(`Tunggu ${secs} detik sebelum mengirim lagi.`, "info");
      return;
    }

    setLoading(true);

    try {
      const { submitWish } = await import("./supabase.js");
      await submitWish({
        name,
        attendance,
        guestCount: attendance === "Hadir" ? Number(guestCount?.value || 1) : 0,
        message: messageInput?.value || "",
      });

      setLastSent();
      form.reset();
      toggleGuestsField();
      setFieldError("field-attendance", false);
      showToast("Terima kasih! Ucapan Anda telah terkirim.", "success", 3400);
    } catch (err) {
      console.error("[RSVP] gagal menyimpan:", err);
      const msg =
        err?.code === "PERMISSION_DENIED" || err?.code === "42501"
          ? "Ucapan gagal dikirim. Silakan coba lagi nanti."
          : err?.code === "SCHEMA_MISSING"
          ? "Database belum disiapkan. Jalankan supabase/schema.sql di Supabase."
          : "Koneksi bermasalah. Periksa internet Anda lalu coba lagi.";
      showToast(msg, "error", 4200);
    } finally {
      setLoading(false);
    }
  });

  /* ---------- Realtime listener ---------- */
  loadingState();

  import("./supabase.js")
    .then(({ subscribeWishes }) => {
      const unsubscribe = subscribeWishes(
        (items) => renderAll(items),
        (error) => {
          console.error("[Guestbook] gagal memuat:", error);
          wishesEl.innerHTML = `
            <div class="wishes__empty">
              <p>Ucapan belum dapat dimuat.<br />
              Periksa koneksi internet Anda atau coba muat ulang halaman.</p>
            </div>`;
        }
      );
      window.addEventListener("pagehide", () => unsubscribe?.(), { once: true });
    })
    .catch((err) => {
      console.error("[Guestbook] modul Supabase gagal dimuat:", err);
      wishesEl.innerHTML = `
        <div class="wishes__empty">
          <p>Layanan ucapan sedang tidak tersedia.<br />
          Silakan coba lagi beberapa saat lagi.</p>
        </div>`;
    });
}
