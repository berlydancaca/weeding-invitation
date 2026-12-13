-- ============================================================================
-- Supabase setup — tabel kehadiran untuk undangan pernikahan
-- Jalankan di Supabase Dashboard → SQL Editor → New query → Run.
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Kolom tambahan
-- Tabel asli belum punya jumlah tamu. Undangan menyimpan jumlah orang yang
-- hadir, jadi tambahkan kolomnya. Bila Anda tidak butuh, hapus kolom ini dan
-- hapus juga `jumlah_tamu` pada policy INSERT & kode assets/js/supabase.js.
-- ---------------------------------------------------------------------------
alter table public.kehadiran
  add column if not exists jumlah_tamu smallint not null default 0
    check (jumlah_tamu between 0 and 10);

comment on table public.kehadiran is
  'RSVP & ucapan tamu undangan pernikahan Khoirunnisa & Berly.';

-- ---------------------------------------------------------------------------
-- 2. Index untuk query "urutkan terbaru"
-- ---------------------------------------------------------------------------
create index if not exists kehadiran_created_at_idx
  on public.kehadiran (created_at desc);

-- ---------------------------------------------------------------------------
-- 3. Hak akses (GRANT) — wajib, tanpa ini anon/service_role kena "permission denied"
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select, insert on public.kehadiran to anon, authenticated;
grant select, insert, update, delete on public.kehadiran to service_role;

-- Supabase anon key memakai role `anon`; pastikan sequence ikut bisa dipakai
-- agar kolom id (identity) terisi otomatis.
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Row Level Security
-- Tamu (anon): hanya boleh BACA dan TAMBAH, tidak boleh ubah/hapus.
-- Admin (service_role / secret key): bebas — dipakai untuk moderasi spam.
-- ---------------------------------------------------------------------------
alter table public.kehadiran enable row level security;

drop policy if exists "kehadiran public read" on public.kehadiran;
create policy "kehadiran public read"
  on public.kehadiran
  for select
  to anon, authenticated
  using (true);

drop policy if exists "kehadiran public insert" on public.kehadiran;
create policy "kehadiran public insert"
  on public.kehadiran
  for insert
  to anon, authenticated
  with check (
    -- nama: wajib, 2–60 karakter
    nama is not null
    and char_length(btrim(nama)) between 2 and 60

    -- kehadiran: wajib salah satu nilai
    and kehadiran in ('Hadir', 'Tidak Hadir')

    -- jumlah_tamu: 0–10, harus 0 bila tidak hadir
    and jumlah_tamu between 0 and 10
    and (kehadiran = 'Hadir' or jumlah_tamu = 0)

    -- ucapan: opsional, maksimal 500 karakter
    and (ucapan is null or char_length(ucapan) <= 500)
  );

-- Tidak ada policy UPDATE/DELETE untuk anon → perubahan data lama ditolak.

-- ---------------------------------------------------------------------------
-- 5. Realtime — beri tahu halaman undangan saat ada ucapan baru
-- ---------------------------------------------------------------------------
-- Aktifkan publikasi realtime untuk tabel ini.
-- (Bila `alter publication ... add table` error karena sudah ada, abaikan saja.)
do $$
begin
  alter publication supabase_realtime add table public.kehadiran;
exception
  when duplicate_object then null;
  when others then null;
end $$;

-- Supabase Realtime butuh REPLICA IDENTITY FULL untuk payload DELETE/UPDATE.
alter table public.kehadiran replica identity full;

-- ---------------------------------------------------------------------------
-- 6. (Opsional) Hapus semua ucapan spam — jalankan satu per satu.
-- ---------------------------------------------------------------------------
-- delete from public.kehadiran where id = 123;
-- truncate public.kehadiran restart identity;
