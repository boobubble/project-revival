-- Profile images: cover image column + public storage bucket.
-- Run in Supabase Dashboard -> SQL Editor. Safe to run twice (idempotent).

-- 1) Cover image column on profiles (avatar_url already exists).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cover_url text;

-- 2) Public bucket so every surface (chat rows, feed, leaderboards, profile hero)
--    can render avatar/cover without a signed-URL round trip.
insert into storage.buckets (id, name, public)
values ('profile-assets', 'profile-assets', true)
on conflict (id) do update set public = true;

-- 3) Storage policies: read is public; writes only to the caller's own files.
drop policy if exists "Public read profile assets" on storage.objects;
create policy "Public read profile assets" on storage.objects
  for select using (bucket_id = 'profile-assets');

drop policy if exists "Own avatar uploads" on storage.objects;
create policy "Own avatar uploads" on storage.objects
  for insert with check (
    bucket_id = 'profile-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = 'avatars'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Own cover uploads" on storage.objects;
create policy "Own cover uploads" on storage.objects
  for insert with check (
    bucket_id = 'profile-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = 'covers'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Own avatar updates" on storage.objects;
create policy "Own avatar updates" on storage.objects
  for update using (
    bucket_id = 'profile-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = 'avatars'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Own cover updates" on storage.objects;
create policy "Own cover updates" on storage.objects
  for update using (
    bucket_id = 'profile-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = 'covers'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Own avatar deletes" on storage.objects;
create policy "Own avatar deletes" on storage.objects
  for delete using (
    bucket_id = 'profile-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = 'avatars'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

drop policy if exists "Own cover deletes" on storage.objects;
create policy "Own cover deletes" on storage.objects
  for delete using (
    bucket_id = 'profile-assets'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = 'covers'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- 4) Optional: make the social_page RPC also return coverUrl, so the profile
--    hero can rely on the normal page data instead of a side fetch.
--     (Applied as a patch via CREATE OR REPLACE is complex; instead we only
--     extend it when the RPC source is available. The client-side fallback in
--     workspace.tsx already handles this, so this step is NOT required.)
