# Undangan Pernikahan — Khoirunnisa &amp; Berly

Website undangan pernikahan digital (statis) untuk **Khoirunnisa "Caca"** dan
**Berly Evansyah**. Dibuat tanpa backend dan tanpa framework. Ornamen dan ikon
memakai SVG/CSS inline; satu-satunya file gambar adalah dua foto mempelai di
`assets/image/`.

- **Resepsi (acara utama)** — Minggu, 27 Desember 2026, 10.00–13.00 WIB,
  di Saung Engkong, Jl. A. Damyati No.11, Sukarasa, Tangerang
- **Akad Nikah** — Jumat, 25 Desember 2026, 08.00 WIB, di kediaman mempelai
  wanita (alamat tidak dipublikasikan pada undangan ini)

---

## 1. Struktur Proyek

```
weeding-invitation/
├── index.html              # Halaman undangan utama
├── generator.html          # Admin tool: pembuat link personal
├── README.md
├── supabase/
│   └── schema.sql         # Grant + RLS + realtime untuk tabel kehadiran
└── assets/
    ├── css/
    │   └── style.css        # Design system + semua styling
    ├── image/
    │   ├── Video-Giff-Wanita.mp4  # Video mempelai wanita
    │   └── Video-Giff-Pria.mp4    # Video mempelai pria
    └── js/
        ├── main.js          # Cover, countdown, nav, copy rekening, progress, musik
        ├── guestbook.js     # Form RSVP + daftar ucapan realtime
        ├── supabase.js      # Koneksi & helper Supabase (tabel kehadiran)
        └── generator.js     # Logika generator link
```

### Teknologi

| Bagian | Dipakai |
|---|---|
| Markup | HTML5 semantik |
| Styling | CSS custom (design token) + Tailwind Play CDN `3.4.17` |
| Logika | Vanilla JavaScript ES Modules |
| Data ucapan | Supabase (Postgres + Realtime, SDK JS v2 via ESM CDN) |
| Font | Google Fonts — Cormorant Garamond, Jost, Amiri |
| Peta | Google Maps Embed |

> Tailwind dimuat dengan `corePlugins: { preflight: false }` agar reset
> bawaannya tidak menimpa design system di `assets/css/style.css`.

---

## 2. Menjalankan Secara Lokal

Karena memakai ES Modules (`import`), halaman **tidak bisa** dibuka lewat
`file://`. Jalankan server statis lokal:

```bash
# Python (biasanya sudah tersedia)
python3 -m http.server 8765

# atau Node
npx serve .
```

Lalu buka <http://localhost:8765/>.

---

## 3. Deploy ke GitHub Pages

1. Buat repository baru di GitHub, misalnya `wedding-invitation`.
2. Unggah seluruh isi folder ini ke **root** repository (bukan di dalam
   sub-folder tambahan):

   ```bash
   git init
   git add .
   git commit -m "Undangan pernikahan Caca & Berly"
   git branch -M main
   git remote add origin https://github.com/USERNAME/wedding-invitation.git
   git push -u origin main
   ```

3. Di GitHub: **Settings → Pages**.
   - **Source**: *Deploy from a branch*
   - **Branch**: `main` — folder `/ (root)`
   - Simpan, lalu tunggu 1–2 menit.
4. Situs tersedia di:

   ```
   https://USERNAME.github.io/wedding-invitation/
   ```

5. Buka `generator.html` di URL tersebut, isi nama tamu, lalu bagikan link
   yang dihasilkan. Generator otomatis mendeteksi base URL halaman (termasuk
   sub-folder GitHub Pages), jadi tidak perlu diisi manual.

> **Pratinjau tautan** belum memakai `og:image`. Pratinjau WhatsApp akan
> menampilkan judul + deskripsi teks. Bila ingin pratinjau bergambar,
> tambahkan satu tag `<meta property="og:image" ...>` (lihat bagian 6).

---

## 4. Supabase — Tabel & Kebijakan Akses

Data ucapan disimpan di **Supabase** (Postgres) pada tabel `public.kehadiran`,
dan halaman mendengarkan perubahan lewat **Supabase Realtime**.

### 4.1 Fakta penting tentang Publishable Key

> **`sb_publishable_...` bukan password dan aman dipublikasikan** di kode
> frontend. Ia hanya mengidentifikasi project; proteksi data **sepenuhnya**
> bergantung pada **RLS policy + GRANT** di database.
>
> **`sb_secret_...` adalah rahasia.** Jangan pernah menaruhnya di HTML/JS yang
> dikirim ke browser, jangan di-commit, dan jangan dipakai di halaman statis.
> Hanya untuk server/admin (mis. skrip moderasi lokal, Supabase CLI).

Struktur tabel:

```
public.kehadiran
├── id           bigint identity   (PK)
├── created_at   timestamptz       default now()
├── nama         varchar           nama tamu
├── kehadiran    varchar           'Hadir' | 'Tidak Hadir'
├── jumlah_tamu  smallint          jumlah orang (0 bila tidak hadir)
└── ucapan        text              doa/ucapan tamu
```

### 4.2 Jalankan SQL setup (sekali saja)

1. Buka <https://supabase.com/dashboard> → project **`dyvwdjhlbaqsjghktscm`**
2. **SQL Editor → New query**
3. Salin seluruh isi `supabase/schema.sql`, lalu **Run**

Tanpa langkah ini, browser akan mendapat error `permission denied for table
kehadiran` (grant belum diberikan) atau insert ditolak (RLS tanpa policy).

Skrip tersebut:

- menambah kolom **`jumlah_tamu`** bila belum ada,
- memberi **GRANT** `select, insert` untuk role `anon`/`authenticated`,
- mengaktifkan **RLS** dengan policy: publik hanya boleh baca + tambah,
- mengaktifkan **Realtime** untuk tabel tersebut.

### 4.3 Aturan yang diterapkan (setara rules server-side)

- **Anti-spam modifikasi** — tamu hanya bisa `INSERT`. Tidak ada policy
  `UPDATE`/`DELETE` untuk `anon`, jadi ucapan lama tidak bisa diubah/dihapus.
- **Validasi di database** — panjang nama 2–60, `kehadiran` harus `Hadir`/`Tidak
  Hadir`, `jumlah_tamu` 0–10 (0 bila tidak hadir), ucapan maks. 500 karakter.
  Request manual lewat `curl` pun ikut ditolak.
- **Moderasi admin** — gunakan `service_role`/secret key dari lokal (mis.
  Supabase SQL Editor: `delete from public.kehadiran where id = 123;`).

### 4.4 Yang tidak boleh dilakukan

- ❌ Jangan memakai `sb_secret_...` di file frontend mana pun.
- ❌ Jangan membuat policy `for all to anon using (true)` — itu membuka
  edit/hapus untuk semua orang.
- ❌ Jangan menyimpan data sensitif (NIK, alamat lengkap, no. telepon).
  Yang tersimpan hanya nama, status kehadiran, jumlah tamu, dan ucapan.

---

## 5. Mengganti Konfigurasi Supabase

Semua ada di `assets/js/supabase.js`:

```js
export const SUPABASE_URL = "https://<project-ref>.supabase.co";
export const SUPABASE_KEY = "sb_publishable_...";   // HANYA publishable key
export const TABLE = "kehadiran";
```

Saat migrasi ke project lain: ganti `SUPABASE_URL` + `SUPABASE_KEY`, lalu
jalankan `supabase/schema.sql` di project baru tersebut. Bila nama tabel/kolom
berbeda, sesuaikan `TABLE`, `COLUMNS`, dan `mapRow()` di file yang sama.

---

## 6. Foto Mempelai &amp; Ornamen

Mempelai kini ditampilkan sebagai video pendek (tanpa audio, seperti GIF)
pada kartu `#mempelai`:

- **Video mempelai wanita** — `assets/image/Video-Giff-Wanita.mp4`
- **Video mempelai pria** — `assets/image/Video-Giff-Pria.mp4`

Markup tiap video berada di dalam `.person`, dibungkus `<figure class="person__photo">`
dengan `<video autoplay loop muted playsinline preload="metadata">` dan
`aria-label` yang bermakna. Rasio bingkai 3:4 dengan `object-fit: cover` —
cukup ganti file videonya dengan nama yang sama bila ingin memperbarui.

Sisanya tetap tanpa file gambar:

- **Ornamen bunga** adalah `<svg>` inline (lihat sprite ikon di awal
  `index.html`).
- **Tekstur kertas** adalah gradien radial CSS (`.grain`).
- **Favicon** adalah SVG `data:` URI di `<head>`.

> Pratinjau WhatsApp belum memakai `og:image`. Bila ingin pratinjau
> bergambar, tambahkan satu tag `<meta property="og:image" ...>` yang
> menunjuk ke salah satu file foto di atas (disarankan gambar persegi/landscape).

---

## 7. Generator Link Personal

`generator.html` membuat URL seperti:

```
https://USERNAME.github.io/wedding-invitation/?to=Pak+Budi+Santoso
```

- Nama diambil dari parameter `?to=` dan ditampilkan sebagai
  *"Kepada Yth. …"* pada sampul. Bila kosong, muncul **"Tamu Undangan"**.
- Nama juga otomatis mengisi kolom *Nama Tamu* pada form RSVP.
- Tombol **Share WhatsApp** memakai `https://wa.me/?text=…` dengan pesan
  yang sudah di-`encodeURIComponent`.
- Riwayat 12 nama terakhir disimpan di `localStorage` browser admin saja —
  tidak dikirim ke mana pun.
- Generator **hanya membuat link**; tidak membuat data RSVP.

### Mengubah base URL default

Generator mendeteksi otomatis dari `window.location`, sehingga aman untuk
GitHub Pages sub-folder maupun domain sendiri. Bila ingin mengunci ke satu
URL tetap, ubah fungsi `defaultBase()` di `assets/js/generator.js`:

```js
function defaultBase() {
  return "https://USERNAME.github.io/wedding-invitation/";
}
```

Field *Base URL* di halaman generator juga bisa diisi manual per-sesi.

---

## 8. Kustomisasi Cepat

| Yang ingin diubah | Lokasi |
|---|---|
| Nama, tanggal, teks undangan | `index.html` |
| Tanggal target countdown | `assets/js/main.js` → `MAIN_EVENT_DATE` (resepsi) |
| Warna & radius (design token) | `assets/css/style.css` → `:root` |
| Nomor rekening & nama pemilik | `index.html` → `.bank-card` (`data-copy-account`, `data-account`) |
| Template pesan WhatsApp | `assets/js/generator.js` → `buildWaMessage()` |
| Musik latar | `assets/js/main.js` → `MUSIC_SRC`, `MUSIC_AUTOPLAY` |
| Teks footer | `index.html` → `<footer class="footer">` |
| Tanggal & lokasi di file kalender (.ics) | `assets/js/main.js` → `buildIcs()` |
| Tombol *Simpan Tanggal* / *Bagikan* | `index.html` → `.event-actions` |

### Tombol *Simpan Tanggal* & *Bagikan Undangan*

- **Simpan Tanggal** mengunduh file `khoirunnisa-berly.ics` berisi dua agenda
  (Resepsi terlebih dahulu, lalu Akad Nikah, masing-masing dengan lokasinya
  sendiri). Di Android/iOS file ini bisa langsung dibuka ke
  Google Calendar atau Apple Calendar. Zona waktu dikirim dalam UTC (08.00 WIB
  = 01.00Z) supaya tidak perlu blok `VTIMEZONE` dan tetap tepat di semua
  aplikasi kalender.
- **Bagikan Undangan** memakai `navigator.share` bila didukung (WhatsApp,
  Telegram, dsb). Jika perangkat/browser tidak mendukung, tautan halaman
  otomatis **disalin ke clipboard** dan muncul toast konfirmasi.

### Musik latar

File lagu ada di `assets/Rizky-Febian-Lagu.mp3` dan sudah terpasang:

```js
const MUSIC_SRC = "assets/Rizky-Febian-Lagu.mp3";
const MUSIC_AUTOPLAY = true;
```

- Musik mulai diputar saat tamu menekan tombol **Buka Undangan** (klik itu
  memenuhi kebijakan autoplay browser). Lagu berulang terus (`loop`).
- Tombol FAB di kanan bawah berfungsi sebagai **play/pause**. Ikon berdenyut
  saat musik sedang diputar.
- Set `MUSIC_AUTOPLAY = false` bila ingin musik hanya berbunyi setelah tamu
  menekan tombol FAB. Biarkan `MUSIC_SRC` kosong untuk menyembunyikan tombolnya.
- Volume awal `0.55`; ubah di `setupMusic()` bila perlu.

---

## 9. Aksesibilitas & Performa

- Navigasi bawah & peta diberi label ARIA; ikon dekoratif `aria-hidden`.
- Seluruh animasi dihormati oleh `prefers-reduced-motion`.
- Countdown berhenti saat tab tidak aktif (hemat baterai), dan setelah acara
  lewat menampilkan pesan doa, bukan angka negatif.
- Peta memakai `loading="lazy"`; Supabase diimpor dinamis sehingga kegagalan
  jaringan tidak memblokir tampilan undangan.
- Form mencegah submit ganda, punya status loading, cooldown 60 detik, dan
  semua pesan tamu di-escape sebelum dirender (anti-XSS).
- **Tanpa JavaScript** halaman tetap terbaca: ada blok `<noscript>` yang
  mengubah sampul menjadi header statis, menyembunyikan tombol buka, dan
  menampilkan seluruh konten (termasuk elemen `reveal`).
- Teks Arab memakai `lang="ar"` + `dir="rtl"` agar pelafalan pembaca layar
  benar; nama tamu dari `?to=` di-escape dan dibatasi 80 karakter.

---

## 10. Uji Responsif

Sudah diuji tanpa scroll horizontal pada lebar **320, 375, 390, 430, 768,
1024, dan 1440 px**, termasuk sampul, countdown, form, peta, dan generator.
Mode **landscape** (844×390 dan 667×375) juga diuji — sampul berubah menjadi
dua kolom sehingga tombol *Buka Undangan* tetap terlihat tanpa perlu scroll.

---

## 11. Lisensi & Kredit

Kode undangan ini bebas dipakai dan dimodifikasi untuk keperluan pribadi.
Font dari Google Fonts mengikuti lisensi masing-masing (OFL). Tidak ada aset
gambar berhak cipta yang disertakan.

Made with love. 🤍
