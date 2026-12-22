-- ============================================================
-- 03: Secure attendance, certificates and registration
--
-- Closes ways a signed-in volunteer could inflate their own record:
--   * volunteers inserted/updated attendance rows directly (any hours,
--     any check-in time)            -> scan_attendance() RPC only
--   * volunteers self-issued certificates with client-sent totals
--                                   -> issue_certificate() RPC only
--   * register/unregister RPCs trusted a p_volunteer_id argument
--                                   -> must match auth.uid() (or admin)
--   * QR check-in inserted registrations directly, skipping the
--     capacity check                -> handled inside scan_attendance()
--
-- Also fixes hours not being computed for manual (coordinator) entries
-- and for corrections to already-closed records.
--
-- Run after 01_schema.sql and 02_functions_and_triggers.sql.
-- ============================================================

-- ------------------------------------------------------------
-- Helper: is the current user an admin?
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin');
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 1. Attendance: volunteers no longer write rows directly
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Volunteers can self check-in via QR" ON attendance;
DROP POLICY IF EXISTS "Volunteers can update own attendance" ON attendance;

-- Registrations go through register_for_event / unregister_from_event /
-- scan_attendance so the capacity counter stays correct and a volunteer
-- cannot mark their own registration 'completed'.
DROP POLICY IF EXISTS "Volunteers can register for events" ON event_registrations;
DROP POLICY IF EXISTS "Volunteers can update own registrations" ON event_registrations;

-- ------------------------------------------------------------
-- 2. Hours are always computed by the database
--    (insert, check-out, and coordinator corrections)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION calculate_attendance_hours()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.check_out_time IS NOT NULL AND NEW.check_in_time IS NOT NULL THEN
    IF NEW.check_out_time < NEW.check_in_time THEN
      RAISE EXCEPTION 'Check-out time cannot be before check-in time';
    END IF;
    NEW.hours_completed = ROUND(
      EXTRACT(EPOCH FROM (NEW.check_out_time - NEW.check_in_time)) / 3600.0,
      2
    );
  ELSE
    NEW.hours_completed = 0;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS calculate_hours_on_checkout ON attendance;
DROP TRIGGER IF EXISTS calculate_hours ON attendance;
CREATE TRIGGER calculate_hours
  BEFORE INSERT OR UPDATE ON attendance
  FOR EACH ROW EXECUTE FUNCTION calculate_attendance_hours();

-- Re-check badges whenever a closed record's hours change
-- (first check-out, or a coordinator correction).
DROP TRIGGER IF EXISTS award_badges_on_checkout ON attendance;
CREATE TRIGGER award_badges_on_checkout
  AFTER UPDATE ON attendance
  FOR EACH ROW
  WHEN (NEW.check_out_time IS NOT NULL AND NEW.hours_completed IS DISTINCT FROM OLD.hours_completed)
  EXECUTE FUNCTION check_and_award_badges();

-- Mark the registration completed on check-out, including manual entries
-- that are inserted with a check-out time already set.
CREATE OR REPLACE FUNCTION complete_registration_on_checkout()
RETURNS trigger AS $$
BEGIN
  IF NEW.check_out_time IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.check_out_time IS NULL) THEN
    UPDATE event_registrations
    SET status = 'completed'
    WHERE event_id = NEW.event_id
      AND volunteer_id = NEW.volunteer_id
      AND status IN ('registered', 'confirmed');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS complete_reg_on_checkout ON attendance;
CREATE TRIGGER complete_reg_on_checkout
  AFTER INSERT OR UPDATE ON attendance
  FOR EACH ROW
  WHEN (NEW.check_out_time IS NOT NULL)
  EXECUTE FUNCTION complete_registration_on_checkout();

-- ------------------------------------------------------------
-- 3. Registration RPCs act only for the caller (admins may act for anyone)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION register_for_event(p_event_id uuid, p_volunteer_id uuid)
RETURNS json AS $$
DECLARE
  v_needed integer;
  v_registered integer;
  v_status text;
  v_reg_id uuid;
  v_reg_status text;
BEGIN
  IF auth.uid() IS NULL OR (p_volunteer_id IS DISTINCT FROM auth.uid() AND NOT is_admin()) THEN
    RETURN json_build_object('success', false, 'error', 'forbidden');
  END IF;

  -- Lock the event row first so concurrent registrations queue up
  SELECT volunteers_needed, volunteers_registered, status
  INTO v_needed, v_registered, v_status
  FROM events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND OR v_status NOT IN ('published', 'ongoing') THEN
    RETURN json_build_object('success', false, 'error', 'event_not_found');
  END IF;

  SELECT id, status INTO v_reg_id, v_reg_status
  FROM event_registrations
  WHERE event_id = p_event_id AND volunteer_id = p_volunteer_id;

  IF v_reg_id IS NOT NULL AND v_reg_status != 'cancelled' THEN
    RETURN json_build_object('success', false, 'error', 'already_registered');
  END IF;

  IF v_registered >= v_needed THEN
    RETURN json_build_object('success', false, 'error', 'event_full');
  END IF;

  IF v_reg_id IS NOT NULL THEN
    -- Re-activate a previously cancelled registration (unique per event+volunteer)
    UPDATE event_registrations
    SET status = 'registered', registered_at = now()
    WHERE id = v_reg_id;
  ELSE
    INSERT INTO event_registrations (event_id, volunteer_id, status)
    VALUES (p_event_id, p_volunteer_id, 'registered');
  END IF;

  UPDATE events
  SET volunteers_registered = volunteers_registered + 1
  WHERE id = p_event_id;

  RETURN json_build_object('success', true, 'error', null);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION unregister_from_event(p_event_id uuid, p_volunteer_id uuid)
RETURNS json AS $$
DECLARE
  v_reg_id uuid;
BEGIN
  IF auth.uid() IS NULL OR (p_volunteer_id IS DISTINCT FROM auth.uid() AND NOT is_admin()) THEN
    RETURN json_build_object('success', false, 'error', 'forbidden');
  END IF;

  -- Lock the event row so the counter update is serialised
  PERFORM 1 FROM events WHERE id = p_event_id FOR UPDATE;

  SELECT id INTO v_reg_id
  FROM event_registrations
  WHERE event_id = p_event_id AND volunteer_id = p_volunteer_id
    AND status IN ('registered', 'confirmed');

  IF v_reg_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'not_registered');
  END IF;

  UPDATE event_registrations SET status = 'cancelled' WHERE id = v_reg_id;

  UPDATE events
  SET volunteers_registered = GREATEST(volunteers_registered - 1, 0)
  WHERE id = p_event_id;

  RETURN json_build_object('success', true, 'error', null);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 4. QR check-in / check-out for the signed-in volunteer
--
--   * Check-in is accepted from 1 hour before the event starts until it
--     ends. If the volunteer is not registered, a spot is taken (capacity
--     is enforced).
--   * Check-out time is capped at the event's end time, so a forgotten
--     check-out cannot add days of hours.
--   * One attendance record per volunteer per event.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION scan_attendance(p_event_id uuid)
RETURNS json AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_event record;
  v_att record;
  v_reg_id uuid;
  v_reg_status text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  SELECT id, title, status, start_time, end_time, volunteers_needed, volunteers_registered
  INTO v_event
  FROM events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND OR v_event.status NOT IN ('published', 'ongoing') THEN
    RETURN json_build_object('success', false, 'error', 'event_not_found');
  END IF;

  SELECT id, check_out_time INTO v_att
  FROM attendance
  WHERE event_id = p_event_id AND volunteer_id = v_uid
  ORDER BY check_in_time DESC
  LIMIT 1;

  -- Open record -> check out
  IF FOUND AND v_att.check_out_time IS NULL THEN
    UPDATE attendance
    SET check_out_time = LEAST(now(), v_event.end_time)
    WHERE id = v_att.id;
    RETURN json_build_object('success', true, 'action', 'checked_out', 'event_title', v_event.title);
  END IF;

  -- Closed record -> already done
  IF FOUND THEN
    RETURN json_build_object('success', false, 'error', 'already_completed', 'event_title', v_event.title);
  END IF;

  -- No record -> check in, within the event window only
  IF now() < v_event.start_time - interval '1 hour' THEN
    RETURN json_build_object('success', false, 'error', 'too_early', 'event_title', v_event.title);
  END IF;
  IF now() > v_event.end_time THEN
    RETURN json_build_object('success', false, 'error', 'event_ended', 'event_title', v_event.title);
  END IF;

  SELECT id, status INTO v_reg_id, v_reg_status
  FROM event_registrations
  WHERE event_id = p_event_id AND volunteer_id = v_uid;

  IF v_reg_id IS NULL OR v_reg_status = 'cancelled' THEN
    IF v_event.volunteers_registered >= v_event.volunteers_needed THEN
      RETURN json_build_object('success', false, 'error', 'event_full', 'event_title', v_event.title);
    END IF;

    IF v_reg_id IS NULL THEN
      INSERT INTO event_registrations (event_id, volunteer_id, status)
      VALUES (p_event_id, v_uid, 'confirmed');
    ELSE
      UPDATE event_registrations
      SET status = 'confirmed', registered_at = now()
      WHERE id = v_reg_id;
    END IF;

    UPDATE events
    SET volunteers_registered = volunteers_registered + 1
    WHERE id = p_event_id;
  END IF;

  INSERT INTO attendance (event_id, volunteer_id, check_in_time, verification_method)
  VALUES (p_event_id, v_uid, now(), 'qr_code');

  RETURN json_build_object('success', true, 'action', 'checked_in', 'event_title', v_event.title);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 5. Certificates are issued by the database from real attendance
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Volunteers can generate own certificates" ON certificates;
DROP POLICY IF EXISTS "Coordinators and admins can issue certificates" ON certificates;
DROP POLICY IF EXISTS "Admins can issue certificates" ON certificates;

CREATE POLICY "Admins can issue certificates"
  ON certificates FOR INSERT TO authenticated
  WITH CHECK (is_admin());

-- Returns the caller's latest certificate if their totals have not changed
-- since it was issued; otherwise issues a new one.
CREATE OR REPLACE FUNCTION issue_certificate()
RETURNS json AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_hours decimal(8,2);
  v_events integer;
  v_cert certificates%ROWTYPE;
  v_number text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  SELECT COALESCE(SUM(hours_completed), 0), COUNT(DISTINCT event_id)
  INTO v_hours, v_events
  FROM attendance
  WHERE volunteer_id = v_uid AND check_out_time IS NOT NULL AND hours_completed > 0;

  IF v_hours <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'no_hours');
  END IF;

  SELECT * INTO v_cert
  FROM certificates
  WHERE volunteer_id = v_uid
  ORDER BY created_at DESC
  LIMIT 1;

  IF FOUND AND v_cert.total_hours = v_hours AND v_cert.events_completed = v_events THEN
    RETURN json_build_object(
      'success', true, 'is_new', false,
      'certificate_number', v_cert.certificate_number,
      'total_hours', v_cert.total_hours,
      'events_completed', v_cert.events_completed,
      'issued_date', v_cert.issued_date
    );
  END IF;

  v_number := 'VC-' || to_char(now(), 'YYYYMMDD') || '-'
              || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  INSERT INTO certificates (volunteer_id, certificate_number, total_hours, events_completed, issued_by)
  VALUES (v_uid, v_number, v_hours, v_events, v_uid)
  RETURNING * INTO v_cert;

  RETURN json_build_object(
    'success', true, 'is_new', true,
    'certificate_number', v_cert.certificate_number,
    'total_hours', v_cert.total_hours,
    'events_completed', v_cert.events_completed,
    'issued_date', v_cert.issued_date
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ------------------------------------------------------------
-- 6. Only signed-in users may call the RPCs
-- ------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION scan_attendance(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION issue_certificate() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION register_for_event(uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION unregister_from_event(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION scan_attendance(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION issue_certificate() TO authenticated;
GRANT EXECUTE ON FUNCTION register_for_event(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION unregister_from_event(uuid, uuid) TO authenticated;
