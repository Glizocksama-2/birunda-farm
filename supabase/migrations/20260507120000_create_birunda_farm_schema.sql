create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.farm_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_date date not null default current_date,
  category text not null check (category in ('agricultural', 'transport', 'livestock', 'poultry')),
  item text not null,
  item_type text,
  activity text,
  quantity numeric(12, 2) not null default 0 check (quantity >= 0),
  rate numeric(12, 2) not null default 0 check (rate >= 0),
  total_cost numeric(14, 2) generated always as (quantity * rate) stored,
  vendor text,
  remarks text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists farm_entries_set_updated_at on public.farm_entries;
create trigger farm_entries_set_updated_at
before update on public.farm_entries
for each row execute function public.set_updated_at();

create index if not exists farm_entries_owner_date_idx
  on public.farm_entries (owner_id, entry_date desc, created_at desc);

create index if not exists farm_entries_category_idx
  on public.farm_entries (owner_id, category);

alter table public.farm_entries enable row level security;

drop policy if exists "Users can read own farm entries" on public.farm_entries;
create policy "Users can read own farm entries"
on public.farm_entries
for select
to authenticated
using (owner_id = auth.uid());

drop policy if exists "Users can insert own farm entries" on public.farm_entries;
create policy "Users can insert own farm entries"
on public.farm_entries
for insert
to authenticated
with check (owner_id = auth.uid());

drop policy if exists "Users can update own farm entries" on public.farm_entries;
create policy "Users can update own farm entries"
on public.farm_entries
for update
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "Users can delete own farm entries" on public.farm_entries;
create policy "Users can delete own farm entries"
on public.farm_entries
for delete
to authenticated
using (owner_id = auth.uid());

create table if not exists public.farm_entry_media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_id uuid not null references public.farm_entries(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  media_type text not null check (media_type in ('image', 'video', 'other')),
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists farm_entry_media_entry_idx
  on public.farm_entry_media (entry_id);

alter table public.farm_entry_media enable row level security;

drop policy if exists "Users can read own farm media rows" on public.farm_entry_media;
create policy "Users can read own farm media rows"
on public.farm_entry_media
for select
to authenticated
using (owner_id = auth.uid());

drop policy if exists "Users can insert own farm media rows" on public.farm_entry_media;
create policy "Users can insert own farm media rows"
on public.farm_entry_media
for insert
to authenticated
with check (
  owner_id = auth.uid()
  and exists (
    select 1
    from public.farm_entries
    where farm_entries.id = farm_entry_media.entry_id
      and farm_entries.owner_id = auth.uid()
  )
);

drop policy if exists "Users can delete own farm media rows" on public.farm_entry_media;
create policy "Users can delete own farm media rows"
on public.farm_entry_media
for delete
to authenticated
using (owner_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'farm-media',
  'farm-media',
  false,
  209715200,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/quicktime',
    'video/webm'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can read own farm storage objects" on storage.objects;
create policy "Users can read own farm storage objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'farm-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users can insert own farm storage objects" on storage.objects;
create policy "Users can insert own farm storage objects"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'farm-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users can update own farm storage objects" on storage.objects;
create policy "Users can update own farm storage objects"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'farm-media'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'farm-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "Users can delete own farm storage objects" on storage.objects;
create policy "Users can delete own farm storage objects"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'farm-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);
