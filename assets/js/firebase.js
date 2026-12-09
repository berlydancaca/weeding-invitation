/**
 * firebase.js — konfigurasi & helper Firebase Realtime Database
 * -------------------------------------------------------------
 * Firebase Web API Key BUKAN password. Ia hanya pengenal project dan
 * aman dipublikasikan. Proteksi data sepenuhnya bergantung pada
 * Realtime Database Security Rules (lihat README.md).
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  set,
  onValue,
  query,
  orderByChild,
  limitToLast,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-database.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCS-r802MRse5FMYsrY7iyYQRXkKZOQAbE",
  authDomain: "weeding-invitation-7abc6.firebaseapp.com",
  databaseURL: "https://weeding-invitation-7abc6-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "weeding-invitation-7abc6",
  storageBucket: "weeding-invitation-7abc6.firebasestorage.app",
  messagingSenderId: "439622611523",
  appId: "1:439622611523:web:885ed41948471d1a57daf6",
  measurementId: "G-BH3KPZWGGJ",
};

/** Path database: wedding/wishes/{uid} */
export const WISHES_PATH = "wedding/wishes";

/** Batas jumlah ucapan yang diambil agar halaman tetap ringan. */
export const WISHES_LIMIT = 60;

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);

/* ---------- Validasi (dipakai bersama form & rules) ---------- */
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

/**
 * Simpan ucapan baru ke Firebase dengan push() + serverTimestamp().
 * @param {{name:string, attendance:string, guestCount:number, message:string}} data
 * @returns {Promise<string>} key data baru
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
    name: sanitizeText(data.name).slice(0, LIMITS.nameMax),
    attendance,
    guestCount: attendance === "Hadir" ? Number(data.guestCount) || 1 : 0,
    message: sanitizeText(data.message).slice(0, LIMITS.messageMax),
    timestamp: serverTimestamp(),
  };

  const newRef = push(ref(db, WISHES_PATH));
  await set(newRef, payload);
  return newRef.key;
}

/** Ubah snapshot Firebase menjadi array objek ucapan. */
function mapWishes(snapshot) {
  const items = [];
  snapshot.forEach((child) => {
    const val = child.val() || {};
    items.push({
      id: child.key,
      name: typeof val.name === "string" ? val.name : "Tamu",
      attendance: val.attendance === "Hadir" ? "Hadir" : "Tidak Hadir",
      guestCount: Number(val.guestCount) || 0,
      message: typeof val.message === "string" ? val.message : "",
      timestamp: Number(val.timestamp) || 0,
    });
  });
  // terbaru selalu di atas
  items.sort((a, b) => b.timestamp - a.timestamp);
  return items;
}

/**
 * Dengarkan ucapan secara realtime, terbaru lebih dulu.
 *
 * Strategi: pakai query orderByChild("timestamp") + limitToLast agar
 * ringan. Bila rules belum memiliki ".indexOn": ["timestamp"], Firebase
 * menolak query tersebut — pada kasus itu kita jatuh ke listener biasa
 * lalu memotong jumlahnya di sisi klien supaya undangan tetap berjalan.
 *
 * @param {(items: Array<object>)=>void} onData
 * @param {(error: Error)=>void} [onError]
 * @returns {() => void} unsubscribe
 */
export function subscribeWishes(onData, onError) {
  let innerUnsub = () => {};
  let usingFallback = false;

  const listenPlain = () => {
    usingFallback = true;
    innerUnsub = onValue(
      ref(db, WISHES_PATH),
      (snapshot) => onData(mapWishes(snapshot).slice(0, WISHES_LIMIT)),
      (error) => { if (onError) onError(error); }
    );
  };

  const orderedQuery = query(
    ref(db, WISHES_PATH),
    orderByChild("timestamp"),
    limitToLast(WISHES_LIMIT)
  );

  innerUnsub = onValue(
    orderedQuery,
    (snapshot) => onData(mapWishes(snapshot)),
    (error) => {
      // "Index not defined" → fallback. Error lain (permission/network) diteruskan.
      if (!usingFallback && /index/i.test(String(error?.message || ""))) {
        innerUnsub();
        listenPlain();
        return;
      }
      if (onError) onError(error);
    }
  );

  return () => innerUnsub();
}
