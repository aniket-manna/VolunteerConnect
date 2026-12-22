-- ============================================================
-- 06: Profile cover photos
--
--   * profiles.cover_url holds the storage path of the wide photo shown
--     across the top of a profile. It lives in the same "avatars" bucket
--     and folder as the profile photo, so the 05 storage rules already
--     cover it; like avatar_url it may only point into the owner's folder.
-- Run AFTER 05. Safe to run more than once.
-- ============================================================

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cover_url text;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_cover_path_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_cover_path_check
  CHECK (cover_url IS NULL OR (cover_url LIKE id::text || '/%' AND cover_url NOT LIKE '%..%'));
