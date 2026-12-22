-- ============================================================
-- 05: Profile photos
--
--   * Public "avatars" storage bucket (JPEG/PNG/WebP, max 2 MB). Each user
--     can only add, replace or delete files in their own folder <user id>/.
--   * profiles.avatar_url stores the STORAGE PATH ("<user id>/<file>"), not
--     a URL; the app turns it into the public URL. The check below means a
--     profile can only point at its owner's folder, never at an outside
--     server whose address would then load in other people's browsers.
--   * The leaderboard returns the photo path so it can show faces.
-- Safe to run more than once.
-- ============================================================

-- 1. Bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Who can write (reads go through the public URL and need no policy)
DROP POLICY IF EXISTS "Users read own avatar files" ON storage.objects;
CREATE POLICY "Users read own avatar files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users upload own avatar" ON storage.objects;
CREATE POLICY "Users upload own avatar"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users replace own avatar" ON storage.objects;
CREATE POLICY "Users replace own avatar"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Users delete own avatar" ON storage.objects;
CREATE POLICY "Users delete own avatar"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 3. avatar_url may only name a file in the owner's own folder
UPDATE profiles SET avatar_url = NULL
WHERE avatar_url IS NOT NULL AND avatar_url NOT LIKE id::text || '/%';

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_avatar_path_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_avatar_path_check
  CHECK (avatar_url IS NULL OR (avatar_url LIKE id::text || '/%' AND avatar_url NOT LIKE '%..%'));

-- 4. Leaderboard with photos
DROP FUNCTION IF EXISTS get_leaderboard(integer);
CREATE FUNCTION get_leaderboard(p_limit integer DEFAULT 10)
RETURNS TABLE (volunteer_id uuid, full_name text, college_name text, avatar_url text, hours numeric, events bigint) AS $$
  SELECT p.id, p.full_name, p.college_name, p.avatar_url,
         ROUND(SUM(a.hours_completed), 1) AS hours,
         COUNT(DISTINCT a.event_id) AS events
  FROM attendance a
  JOIN profiles p ON p.id = a.volunteer_id
  WHERE auth.uid() IS NOT NULL
    AND a.check_out_time IS NOT NULL
    AND a.hours_completed > 0
    AND p.is_active
  GROUP BY p.id, p.full_name, p.college_name, p.avatar_url
  ORDER BY hours DESC, events DESC, p.full_name
  LIMIT LEAST(GREATEST(coalesce(p_limit, 10), 1), 100);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION get_leaderboard(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_leaderboard(integer) TO authenticated;
