-- RIZZ BLOG: jalankan seluruh SQL ini di Supabase Dashboard > SQL Editor.
-- Auth > Providers: aktifkan Anonymous Sign-Ins sebelum deploy.

create extension if not exists pgcrypto;

create table if not exists public.rizz_site_settings (
  singleton boolean primary key default true check (singleton = true),
  owner_id uuid unique references auth.users(id) on delete restrict,
  claimed_at timestamptz
);

insert into public.rizz_site_settings(singleton) values (true)
on conflict (singleton) do nothing;

create table if not exists public.rizz_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id),
  title text,
  body text,
  image_url text,
  link_label text,
  link_url text,
  created_at timestamptz not null default now(),
  constraint rizz_post_has_content check (
    nullif(trim(coalesce(title,'')), '') is not null or
    nullif(trim(coalesce(body,'')), '') is not null or
    nullif(trim(coalesce(image_url,'')), '') is not null or
    nullif(trim(coalesce(link_url,'')), '') is not null
  )
);

alter table public.rizz_site_settings enable row level security;
alter table public.rizz_posts enable row level security;

-- Pengunjung boleh membaca status owner dan semua postingan.
drop policy if exists "Public can read site settings" on public.rizz_site_settings;
create policy "Public can read site settings"
on public.rizz_site_settings for select using (true);

drop policy if exists "Anyone can read posts" on public.rizz_posts;
create policy "Anyone can read posts"
on public.rizz_posts for select using (true);

-- Hanya user yang UID-nya tercatat sebagai owner boleh mengelola konten.
drop policy if exists "Owner can create posts" on public.rizz_posts;
create policy "Owner can create posts"
on public.rizz_posts for insert to authenticated
with check (
  auth.uid() = author_id and exists (
    select 1 from public.rizz_site_settings s
    where s.singleton = true and s.owner_id = auth.uid()
  )
);

drop policy if exists "Owner can update posts" on public.rizz_posts;
create policy "Owner can update posts"
on public.rizz_posts for update to authenticated
using (exists (
  select 1 from public.rizz_site_settings s
  where s.singleton = true and s.owner_id = auth.uid()
))
with check (exists (
  select 1 from public.rizz_site_settings s
  where s.singleton = true and s.owner_id = auth.uid()
));

drop policy if exists "Owner can delete posts" on public.rizz_posts;
create policy "Owner can delete posts"
on public.rizz_posts for delete to authenticated
using (exists (
  select 1 from public.rizz_site_settings s
  where s.singleton = true and s.owner_id = auth.uid()
));

-- Atomic one-time claim. Concurrent first visitors cannot both become owner.
create or replace function public.claim_rizz_owner()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  insert into public.rizz_site_settings(singleton, owner_id, claimed_at)
  values (true, auth.uid(), now())
  on conflict (singleton) do nothing;

  select owner_id into v_owner
  from public.rizz_site_settings
  where singleton = true;

  return v_owner;
end;
$$;

revoke all on function public.claim_rizz_owner() from public;
grant execute on function public.claim_rizz_owner() to authenticated;

-- Storage bucket untuk foto postingan.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rizz-images', 'rizz-images', true, 8388608,
        array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set
  public = true,
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Public can view Rizz images" on storage.objects;
create policy "Public can view Rizz images"
on storage.objects for select
using (bucket_id = 'rizz-images');

drop policy if exists "Only Rizz owner can upload images" on storage.objects;
create policy "Only Rizz owner can upload images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'rizz-images'
  and exists (
    select 1 from public.rizz_site_settings s
    where s.singleton = true and s.owner_id = auth.uid()
  )
);

drop policy if exists "Only Rizz owner can delete images" on storage.objects;
create policy "Only Rizz owner can delete images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'rizz-images'
  and exists (
    select 1 from public.rizz_site_settings s
    where s.singleton = true and s.owner_id = auth.uid()
  )
);