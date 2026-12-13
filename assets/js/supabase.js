/**
 * supabase.js — koneksi & helper Supabase untuk form RSVP + guestbook
 * ------------------------------------------------------------------
 * Data disimpan pada tabel `public.kehadiran`:
 *
 *   id          bigint identity   (PK)
 *   created_at  timestamptz       default now()
 *   nama        varchar           nama tamu
 *   kehadiran   varchar           'Hadir' | 'Tidak Hadir'
 *   jumlah_tamu smallint          jumlah orang (0 bila tidak hadir)
 *   ucapan      text              doa/ucapan tamu
 *
 * Catatan keamanan:
 * - Yang ditanam di file ini HANYA publishable key (aman dipublikasikan).
 * - Secret key (`sb_secret_...`) TIDAK boleh dipakai di browser — hanya untuk
 *   server/admin tooling. Proteksi data bergantung pada RLS + policy
 *   (lihat supabase/schema.sql di root repo).
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

export const SUPABASE_URL = "https://dyvwdjhlbaqsjghktscm.supabase.co";
export const SUPABASE_KEY = "sb_publishable_VWxSTeLKNm87yfWFbzdQTQ_7WJiaJA6";

/** Nama tabel tujuan. */
export const TABLE = "kehadiran";

/** Batas jumlah ucapan yang diambil agar halaman tetap ringan. */
export const WISHES_LIMIT = 60;

/** Kolom yang dibutuhkan UI — jangan ambil kolom lain. */
const COLUMNS = "id,nama,kehadiran,jumlah_tamu,ucapan,created_at";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

/* ---------- Validasi (dipakai bersama form & policy SQL) ---------- */
export const LIMITS = Object.freeze({
  nameMin: 2,
  nameMax: 60,
  messageMax: 500,
  guestCountMax: 10,
});

/**
 * Bersihkan string: rapikan spasi, buang kontrol karakter.
 * @param {string} value
 * @returns {string}
 */
export function sanitizeText(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Validasi payload ucapan. Mengembalikan objek { ok, errors }.
 * @param {{name:string, attendance:string, guestCount:number, message:string}} data
 */
export function validateWish(data) {
  const errors = {};

  const name = sanitizeText(data.name);
  if (name.length < LIMITS.nameMin) {
    errors.name = "Nama minimal 2 karakter.";
  } else if (name.length > LIMITS.nameMax) {
    errors.name = `Nama maksimal ${LIMITS.nameMax} karakter.`;
  }

  if (data.attendance !== "Hadir" && data.attendance !== "Tidak Hadir") {
    errors.attendance = "Pilih status kehadiran.";
  }

  const guestCount = Number(data.guestCount);
  if (data.attendance === "Hadir") {
    if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > LIMITS.guestCountMax) {
      errors.guestCount = "Jumlah tamu tidak valid.";
    }
  }

  if (typeof data.message === "string" && data.message.length > LIMITS.messageMax) {
    errors.message = `Ucapan maksimal ${LIMITS.messageMax} karakter.`;
  }

  return { ok: Object.keys(errors).length === 0, errors };
}

/* ---------- State lokal (cache + listener) ---------- */
const listeners = new Set();
let cache = new Map();

/** Ubah baris tabel menjadi objek ucapan yang dipakai UI. */
function mapRow(row) {
  return {
    id: row.id,
    name: typeof row.nama === "string" && row.nama ? row.nama : "Tamu",
    attendance: row.kehadiran === "Hadir" ? "Hadir" : "Tidak Hadir",
    guestCount: Number(row.jumlah_tamu) || 0,
    message: typeof row.ucapan === "string" ? row.ucapan : "",
    timestamp: row.created_at ? Date.parse(row.created_at) || 0 : 0,
  };
}

/** Emit daftar terbaru ke semua subscriber UI. */
function emit() {
  const items = [...cache.values()]
    .sort((a, b) => b.timestamp - a.timestamp || Number(b.id) - Number(a.id))
    .slice(0, WISHES_LIMIT);
  listeners.forEach((fn) => fn(items));
}

/** Simpan/segarkan satu baris di cache lalu render ulang. */
function upsert(row) {
  if (!row) return;
  const item = mapRow(row);
  cache.set(item.id, item);
  emit();
}

/** Ambil ulang data terbaru dari tabel. */
async function fetchLatest() {
  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(WISHES_LIMIT);

  if (error) throw error;

  cache = new Map((data || []).map((row) => [row.id, mapRow(row)]));
  emit();
}

/**
 * Simpan ucapan baru ke tabel `kehadiran`.
 * @param {{name:string, attendance:string, guestCount:number, message:string}} data
 * @returns {Promise<number|string>} id baris baru
 */
export async function submitWish(data) {
  const { ok, errors } = validateWish(data);
  if (!ok) {
    const err = new Error("Data tidak valid.");
    err.code = "invalid-argument";
    err.fields = errors;
    throw err;
  }

  const attendance = data.attendance;
  const payload = {
    nama: sanitizeText(data.name).slice(0, LIMITS.nameMax),
    kehadiran: attendance,
    jumlah_tamu: attendance === "Hadir" ? Number(data.guestCount) || 1 : 0,
    ucapan: sanitizeText(data.message).slice(0, LIMITS.messageMax),
  };

  const { data: row, error } = await supabase
    .from(TABLE)
    .insert(payload)
    .select(COLUMNS)
    .single();

  if (error) {
    const err = new Error(error.message || "Gagal menyimpan ucapan.");
    const msg = error.message || "";
    // 42501 = permission denied (GRANT/RLS belum dijalankan)
    if (error.code === "42501" || /permission denied/i.test(msg)) {
      err.code = "PERMISSION_DENIED";
    } else if (/jumlah_tamu/.test(msg) || error.code === "PGRST204") {
      // Tabel belum dimigrasi → arahkan untuk menjalankan supabase/schema.sql
      err.code = "SCHEMA_MISSING";
    } else {
      err.code = error.code;
    }
    err.cause = error;
    throw err;
  }

  upsert(row);
  return row?.id;
}

/**
 * Dengarkan ucapan secara realtime (initial fetch + Supabase Realtime).
 * @param {(items: Array<object>)=>void} onData
 * @param {(error: Error)=>void} [onError]
 * @returns {() => void} unsubscribe
 */
export function subscribeWishes(onData, onError) {
  listeners.add(onData);

  let stopped = false;
  let channel = null;
  let retryTimer = null;

  const reportError = (err) => {
    if (!stopped && onError) onError(err);
  };

  const connect = async () => {
    if (stopped) return;

    try {
      await fetchLatest();
    } catch (err) {
      reportError(err);
    }
    if (stopped) return;

    if (channel) supabase.removeChannel(channel);
    channel = supabase
      .channel("kehadiran-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: TABLE },
        (payload) => upsert(payload.new)
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: TABLE },
        (payload) => {
          if (payload.old?.id != null) {
            cache.delete(payload.old.id);
            emit();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: TABLE },
        (payload) => upsert(payload.new)
      )
      .subscribe((status) => {
        // "SUBSCRIBED" pertama kali → fetch ulang untuk menutup celah event
        // yang terjadi sebelum channel siap; "CHANNEL_ERROR"/"TIMED_OUT" →
        // coba sambung kembali beberapa detik kemudian.
        if (status === "SUBSCRIBED") {
          fetchLatest().catch(reportError);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          if (retryTimer || stopped) return;
          retryTimer = setTimeout(() => {
            retryTimer = null;
            connect();
          }, 5000);
        }
      });
  };

  connect();

  return () => {
    stopped = true;
    listeners.delete(onData);
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (channel) supabase.removeChannel(channel);
    channel = null;
  };
}
