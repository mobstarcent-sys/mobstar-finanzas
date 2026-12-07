-- Optional ciphertext sync for Mobstar Finanzas.
-- The app encrypts the backup on the device (AES-GCM). This table never stores plaintext.
-- Run it in the Supabase SQL editor, then set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
-- at build time. Leave those unset and the app stays fully local.

create table if not exists public.mobstar_sync (
  id text primary key,
  ciphertext text not null,
  iv text not null,
  salt text not null,
  kdf_iters integer not null,
  updated_at timestamptz not null default now(),
  constraint mobstar_sync_id_check check (id = 'libros'),
  constraint mobstar_sync_size_check check (char_length(ciphertext) between 1 and 8000000)
);

alter table public.mobstar_sync enable row level security;

revoke all on table public.mobstar_sync from public;
grant select, insert, update on table public.mobstar_sync to anon, authenticated;

create policy "leer el respaldo cifrado"
  on public.mobstar_sync
  for select
  to anon, authenticated
  using (true);

create policy "crear el respaldo cifrado"
  on public.mobstar_sync
  for insert
  to anon, authenticated
  with check (id = 'libros');

create policy "reemplazar el respaldo cifrado"
  on public.mobstar_sync
  for update
  to anon, authenticated
  using (id = 'libros')
  with check (id = 'libros');
