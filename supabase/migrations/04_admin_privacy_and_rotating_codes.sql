-- ============================================================
-- 04: Admin approval, profile privacy, rotating check-in codes,
--     leaderboard and platform stats
--
--   * Organisations are approved by an admin before their owner becomes
--     a coordinator (fixes instant self-promotion, and fixes the old
--     auto-promotion, which the role-protection trigger silently undid)
--   * Users can no longer edit their own role, verification status or
--     active flag, or create an organisation in someone else's name
--   * Profiles (email, phone, ...) are visible only to the owner, admins
--     and approved coordinators
--   * Event check-in uses a 6-character code that changes every minute,
--     shown as a QR code; a photo of an old code stops working
--   * Leaderboard and platform stats come from SECURITY DEFINER functions
--     that expose only names and totals
--
-- Run after 01, 02 and 03. Safe to re-run.
-- ============================================================

-- ------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin');
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION is_coordinator()
RETURNS boolean AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'coordinator');
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- "Trusted" = no signed-in user (SQL editor, service role, migrations) or an admin.
CREATE OR REPLACE FUNCTION is_trusted_caller()
RETURNS boolean AS $$
  SELECT auth.uid() IS NULL OR is_admin();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 1. Profiles: privacy and protected fields
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Users can view all profiles" ON profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Admins and coordinators can view profiles" ON profiles;
DROP POLICY IF EXISTS "Admins can update any profile" ON profiles;

CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

-- Coordinators need names/emails to search volunteers and record attendance.
CREATE POLICY "Admins and coordinators can view profiles"
  ON profiles FOR SELECT TO authenticated
  USING (is_admin() OR is_coordinator());

CREATE POLICY "Admins can update any profile"
  ON profiles FOR UPDATE TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

-- Replaces the 01 trigger function: non-admins cannot change role,
-- verification status, active flag or email on any profile.
CREATE OR REPLACE FUNCTION prevent_role_self_change()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT is_trusted_caller() THEN
    NEW.role = OLD.role;
    NEW.verification_status = OLD.verification_status;
    NEW.is_active = OLD.is_active;
    NEW.email = OLD.email;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- A self-inserted profile always starts as an unverified volunteer.
CREATE OR REPLACE FUNCTION protect_profile_insert()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT is_trusted_caller() THEN
    NEW.role = 'volunteer';
    NEW.verification_status = 'pending';
    NEW.is_active = true;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS protect_profile_insert ON profiles;
CREATE TRIGGER protect_profile_insert
  BEFORE INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION protect_profile_insert();

-- ------------------------------------------------------------
-- 2. Organisations: own registrations only, admin approval
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Any user can submit org registration" ON organizations;
DROP POLICY IF EXISTS "Users can register their own organization" ON organizations;
CREATE POLICY "Users can register their own organization"
  ON organizations FOR INSERT TO authenticated
  WITH CHECK (coordinator_id = auth.uid());

CREATE OR REPLACE FUNCTION protect_org_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT is_trusted_caller() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_verified = false;
    ELSE
      NEW.is_verified = OLD.is_verified;
      NEW.coordinator_id = OLD.coordinator_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS protect_org_fields ON organizations;
CREATE TRIGGER protect_org_fields
  BEFORE INSERT OR UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION protect_org_fields();

-- Promotion now happens when an admin approves the organisation.
DROP TRIGGER IF EXISTS auto_promote_coordinator ON organizations;

CREATE OR REPLACE FUNCTION promote_coordinator_on_verify()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_verified AND NEW.coordinator_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NOT OLD.is_verified) THEN
    UPDATE profiles
    SET role = 'coordinator'
    WHERE id = NEW.coordinator_id AND role = 'volunteer';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS promote_coordinator_on_verify ON organizations;
CREATE TRIGGER promote_coordinator_on_verify
  AFTER INSERT OR UPDATE OF is_verified ON organizations
  FOR EACH ROW EXECUTE FUNCTION promote_coordinator_on_verify();

-- Existing organisations whose owner is already a coordinator stay usable.
UPDATE organizations o
SET is_verified = true
FROM profiles p
WHERE p.id = o.coordinator_id AND p.role IN ('coordinator', 'admin') AND NOT o.is_verified;

-- Only approved organisations can create or manage events.
DROP POLICY IF EXISTS "Organization coordinators can manage their events" ON events;
CREATE POLICY "Organization coordinators can manage their events"
  ON events FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM organizations o
    WHERE o.id = events.organization_id AND o.coordinator_id = auth.uid() AND o.is_verified
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM organizations o
    WHERE o.id = events.organization_id AND o.coordinator_id = auth.uid() AND o.is_verified
  ));

-- ------------------------------------------------------------
-- 3. Rotating check-in codes
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS event_checkin_secrets (
  event_id uuid PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  secret text NOT NULL DEFAULT (md5(random()::text || clock_timestamp()::text) || md5(gen_random_uuid()::text)),
  created_at timestamptz DEFAULT now()
);
-- RLS on with no policies: only SECURITY DEFINER functions can read it.
ALTER TABLE event_checkin_secrets ENABLE ROW LEVEL SECURITY;

-- Pure function: useless without the secret, so safe to leave callable.
CREATE OR REPLACE FUNCTION checkin_code(p_secret text, p_event_id uuid, p_window bigint)
RETURNS text AS $$
  SELECT upper(left(md5(p_secret || ':' || p_event_id::text || ':' || p_window::text), 6));
$$ LANGUAGE sql IMMUTABLE;

-- Codes change every 60 seconds; a code is accepted for up to 3 minutes.
CREATE OR REPLACE FUNCTION current_checkin_window()
RETURNS bigint AS $$
  SELECT floor(extract(epoch FROM now()) / 60)::bigint;
$$ LANGUAGE sql STABLE;

-- For the event's coordinator (approved org) or an admin.
CREATE OR REPLACE FUNCTION get_event_checkin_code(p_event_id uuid)
RETURNS json AS $$
DECLARE
  v_title text;
  v_secret text;
  v_window bigint := current_checkin_window();
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  SELECT e.title INTO v_title
  FROM events e JOIN organizations o ON o.id = e.organization_id
  WHERE e.id = p_event_id
    AND (is_admin() OR (o.coordinator_id = auth.uid() AND o.is_verified));

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'forbidden');
  END IF;

  INSERT INTO event_checkin_secrets (event_id) VALUES (p_event_id)
  ON CONFLICT (event_id) DO NOTHING;
  SELECT secret INTO v_secret FROM event_checkin_secrets WHERE event_id = p_event_id;

  RETURN json_build_object(
    'success', true,
    'code', checkin_code(v_secret, p_event_id, v_window),
    'expires_at', to_timestamp((v_window + 1) * 60),
    'event_title', v_title
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Replaces the 03 version, which accepted the (static) event id.
DROP FUNCTION IF EXISTS scan_attendance(uuid);

CREATE OR REPLACE FUNCTION scan_attendance(p_code text)
RETURNS json AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_window bigint := current_checkin_window();
  v_event_id uuid;
  v_event record;
  v_att record;
  v_reg_id uuid;
  v_reg_status text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  IF length(v_code) <> 6 THEN
    RETURN json_build_object('success', false, 'error', 'invalid_code');
  END IF;

  -- Find the event whose current (or last two) code matches
  SELECT e.id INTO v_event_id
  FROM events e
  JOIN event_checkin_secrets s ON s.event_id = e.id
  WHERE e.status IN ('published', 'ongoing')
    AND now() BETWEEN e.start_time - interval '1 hour' AND e.end_time + interval '2 hours'
    AND v_code IN (
      checkin_code(s.secret, e.id, v_window),
      checkin_code(s.secret, e.id, v_window - 1),
      checkin_code(s.secret, e.id, v_window - 2)
    )
  LIMIT 1;

  IF v_event_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'invalid_code');
  END IF;

  SELECT id, title, start_time, end_time, volunteers_needed, volunteers_registered
  INTO v_event
  FROM events
  WHERE id = v_event_id
  FOR UPDATE;

  SELECT id, check_out_time INTO v_att
  FROM attendance
  WHERE event_id = v_event_id AND volunteer_id = v_uid
  ORDER BY check_in_time DESC
  LIMIT 1;

  -- Open record -> check out (capped at the event's end)
  IF FOUND AND v_att.check_out_time IS NULL THEN
    UPDATE attendance
    SET check_out_time = LEAST(now(), v_event.end_time)
    WHERE id = v_att.id;
    RETURN json_build_object('success', true, 'action', 'checked_out', 'event_title', v_event.title);
  END IF;

  IF FOUND THEN
    RETURN json_build_object('success', false, 'error', 'already_completed', 'event_title', v_event.title);
  END IF;

  IF now() < v_event.start_time - interval '1 hour' THEN
    RETURN json_build_object('success', false, 'error', 'too_early', 'event_title', v_event.title);
  END IF;
  IF now() > v_event.end_time THEN
    RETURN json_build_object('success', false, 'error', 'event_ended', 'event_title', v_event.title);
  END IF;

  SELECT id, status INTO v_reg_id, v_reg_status
  FROM event_registrations
  WHERE event_id = v_event_id AND volunteer_id = v_uid;

  IF v_reg_id IS NULL OR v_reg_status = 'cancelled' THEN
    IF v_event.volunteers_registered >= v_event.volunteers_needed THEN
      RETURN json_build_object('success', false, 'error', 'event_full', 'event_title', v_event.title);
    END IF;

    IF v_reg_id IS NULL THEN
      INSERT INTO event_registrations (event_id, volunteer_id, status)
      VALUES (v_event_id, v_uid, 'confirmed');
    ELSE
      UPDATE event_registrations
      SET status = 'confirmed', registered_at = now()
      WHERE id = v_reg_id;
    END IF;

    UPDATE events
    SET volunteers_registered = volunteers_registered + 1
    WHERE id = v_event_id;
  END IF;

  INSERT INTO attendance (event_id, volunteer_id, check_in_time, verification_method)
  VALUES (v_event_id, v_uid, now(), 'qr_code');

  RETURN json_build_object('success', true, 'action', 'checked_in', 'event_title', v_event.title);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 4. Leaderboard and platform stats (names and totals only)
-- ------------------------------------------------------------
DROP FUNCTION IF EXISTS get_leaderboard(integer);
CREATE FUNCTION get_leaderboard(p_limit integer DEFAULT 10)
RETURNS TABLE (volunteer_id uuid, full_name text, college_name text, hours numeric, events bigint) AS $$
  SELECT p.id, p.full_name, p.college_name,
         ROUND(SUM(a.hours_completed), 1) AS hours,
         COUNT(DISTINCT a.event_id) AS events
  FROM attendance a
  JOIN profiles p ON p.id = a.volunteer_id
  WHERE auth.uid() IS NOT NULL
    AND a.check_out_time IS NOT NULL
    AND a.hours_completed > 0
    AND p.is_active
  GROUP BY p.id, p.full_name, p.college_name
  ORDER BY hours DESC, events DESC, p.full_name
  LIMIT LEAST(GREATEST(coalesce(p_limit, 10), 1), 100);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION get_platform_stats()
RETURNS json AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN NULL ELSE json_build_object(
    'volunteers', (SELECT COUNT(*) FROM profiles WHERE role = 'volunteer' AND is_active),
    'organizations', (SELECT COUNT(*) FROM organizations WHERE is_verified),
    'events_completed', (SELECT COUNT(DISTINCT event_id) FROM attendance WHERE check_out_time IS NOT NULL),
    'total_hours', (SELECT COALESCE(ROUND(SUM(hours_completed), 1), 0) FROM attendance WHERE check_out_time IS NOT NULL)
  ) END;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 5. Execute permissions
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION scan_attendance(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_event_checkin_code(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_leaderboard(integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_platform_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION scan_attendance(text) TO authenticated;
GRANT EXECUTE ON FUNCTION get_event_checkin_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_leaderboard(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION get_platform_stats() TO authenticated;
