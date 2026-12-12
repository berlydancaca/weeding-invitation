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
└── assets/
    ├── css/
    │   └── style.css        # Design system + semua styling
    ├── image/
    │   ├── photo_perempuan.jpeg  # Foto mempelai wanita
    │   └── photo_lelaki.jpeg     # Foto mempelai pria
    └── js/
        ├── main.js          # Cover, countdown, nav, copy rekening, progress, musik
        ├── guestbook.js     # Form RSVP + daftar ucapan realtime
        ├── firebase.js      # Konfigurasi & helper Firebase Realtime Database
        └── generator.js     # Logika generator link
```

### Teknologi

| Bagian | Dipakai |
|---|---|
| Markup | HTML5 semantik |
| Styling | CSS custom (design token) + Tailwind Play CDN `3.4.17` |
| Logika | Vanilla JavaScript ES Modules |
| Data ucapan | Firebase Realtime Database (SDK modular v12.0.0) |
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

## 4. Firebase Realtime Database & Security Rules

### 4.1 Fakta penting tentang API Key

> **Firebase Web API Key BUKAN password dan bukan rahasia.**
> Nilai itu hanya pengenal project dan memang aman dipublikasikan di kode
> frontend. Siapa pun bisa melihatnya — itu normal.
>
> Perlindungan data **sepenuhnya** bergantung pada **Realtime Database
> Security Rules**. Tanpa rules yang benar, database bisa dibaca/ditulis
> siapa saja yang tahu `databaseURL` — meskipun halamannya terlihat biasa.

Struktur data:

```
wedding/
└── wishes/
    └── -Nxxxxxxxxxxxxxxxxxxx/     # push() key
        ├── name:       "Pak Budi"
        ├── attendance: "Hadir" | "Tidak Hadir"
        ├── guestCount: 2
        ├── message:    "Semoga sakinah..."
        └── timestamp:  1800000000000   # serverTimestamp()
```

### 4.2 Buka Firebase Console

1. <https://console.firebase.google.com/> → project **`weeding-invitation-7abc6`**
2. **Build → Realtime Database → Rules**
3. Ganti isi rules dengan konfigurasi berikut, lalu **Publish**.

### 4.3 Contoh Security Rules (produksi)

```json
{
  "rules": {
    "wedding": {
      "wishes": {
        /* Wajib agar query orderByChild("timestamp") + limitToLast
           tidak ditolak dengan error "Index not defined". */
        ".indexOn": ["timestamp"],

        /* Publik boleh membaca daftar ucapan... */
        ".read": true,

        /* ...tetapi hanya boleh MENAMBAH entri baru (push), bukan
           menimpa/menghapus entri yang sudah ada. */
        ".write": false,

        "$wishId": {
          ".write": "!data.exists() && newData.exists()",

          ".validate": "newData.hasChildren(['name','attendance','guestCount','message','timestamp'])",

          "name": {
            ".validate": "newData.isString() && newData.val().length >= 2 && newData.val().length <= 60"
          },
          "attendance": {
            ".validate": "newData.isString() && (newData.val() === 'Hadir' || newData.val() === 'Tidak Hadir')"
          },
          "guestCount": {
            ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 10 && newData.val() === Math.floor(newData.val())"
          },
          "message": {
            ".validate": "newData.isString() && newData.val().length <= 500"
          },
          "timestamp": {
            ".validate": "newData.isNumber() && newData.val() > 0"
          },
          "$other": { ".validate": false }
        }
      }
    },

    /* Selain path di atas: tolak semua. */
    "$other": { ".read": false, ".write": false }
  }
}
```

Yang dicakup rules di atas:

- **Anti-spam modifikasi** — tamu baru hanya bisa `push` (append). Tidak bisa
  mengedit atau menghapus ucapan yang sudah ada.
- **Validasi tipe & panjang** di sisi server, bukan hanya di JS — jadi
  request manual lewat `curl` pun ikut ditolak.
- **Field liar ditolak** lewat `"$other": { ".validate": false }`.
- **`.indexOn`** wajib ada agar query Firestore/Firebase tidak error. Kode di
  `firebase.js` tetap punya fallback (membaca seluruh data lalu memotong di
  klien) bila index belum aktif — tetapi mengaktifkan index jauh lebih hemat.

### 4.4 Siapa yang boleh menghapus ucapan spam?

Dengan rules di atas, **tidak ada** klien yang bisa menghapus. Hapus manual
lewat **Realtime Database → Data** di Firebase Console.

### 4.5 Yang tidak boleh dilakukan

- ❌ Jangan memakai mode `".read": true, ".write": true` di level root.
- ❌ Jangan mengandalkan validasi frontend saja — selalu duplikasi di rules.
- ❌ Jangan menyimpan data sensitif (NIK, alamat lengkap, no. telepon,
  data rekening bertanda tangan, dsb.). Yang tersimpan hanyalah nama tamu,
  status kehadiran, jumlah tamu, dan pesan ucapan.

---

## 5. Mengganti Konfigurasi Firebase

Edit `assets/js/firebase.js` bagian `firebaseConfig`. Cukup ganti nilai
`databaseURL`, `projectId`, `apiKey`, dan kawan-kawan dengan milik project
Anda. `WISHES_PATH` (`"wedding/wishes"`) bisa diubah bila ingin nama path lain
— sesuaikan juga rules-nya.

---

## 6. Foto Mempelai &amp; Ornamen

Foto mempelai kini dipakai pada kartu `#mempelai`:

- **Foto mempelai wanita** — `assets/image/photo_perempuan.jpeg`
- **Foto mempelai pria** — `assets/image/photo_lelaki.jpeg`

Markup tiap foto berada di dalam `.person`, dibungkus `<figure class="person__photo">`
dengan `loading="lazy"`, `decoding="async"`, dan `alt` yang bermakna. Rasio
bingkai 3:4 dengan `object-fit: cover` — cukup ganti file gambarnya dengan
nama yang sama bila ingin memperbarui foto.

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

File lagu ada di `assets/lagu-westlife.m4a` (AAC) dan sudah terpasang:

```js
const MUSIC_SRC = "assets/lagu-westlife.m4a";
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
- Peta memakai `loading="lazy"`; Firebase diimpor dinamis sehingga kegagalan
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
