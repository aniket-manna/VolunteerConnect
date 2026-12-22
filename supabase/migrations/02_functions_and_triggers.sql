
CREATE OR REPLACE FUNCTION register_for_event(p_event_id uuid, p_volunteer_id uuid)
RETURNS json AS $$
DECLARE
  v_needed integer;
  v_registered integer;
  v_existing_id uuid;
  v_result json;
BEGIN
  -- Check if already registered (idempotency)
  SELECT id INTO v_existing_id
  FROM event_registrations
  WHERE event_id = p_event_id AND volunteer_id = p_volunteer_id AND status != 'cancelled';

  IF v_existing_id IS NOT NULL THEN
    RETURN json_build_object('success', false, 'error', 'already_registered');
  END IF;

  -- Lock the event row to prevent race conditions
  SELECT volunteers_needed, volunteers_registered
  INTO v_needed, v_registered
  FROM events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'event_not_found');
  END IF;

  -- Check capacity
  IF v_registered >= v_needed THEN
    RETURN json_build_object('success', false, 'error', 'event_full');
  END IF;

  -- Insert registration
  INSERT INTO event_registrations (event_id, volunteer_id, status)
  VALUES (p_event_id, p_volunteer_id, 'registered');

  -- Increment counter
  UPDATE events
  SET volunteers_registered = volunteers_registered + 1
  WHERE id = p_event_id;

  RETURN json_build_object('success', true, 'error', null);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================
-- 2. UNREGISTER FROM EVENT (atomic decrement)
-- =============================================
CREATE OR REPLACE FUNCTION unregister_from_event(p_event_id uuid, p_volunteer_id uuid)
RETURNS json AS $$
DECLARE
  v_reg_id uuid;
BEGIN
  -- Find active registration
  SELECT id INTO v_reg_id
  FROM event_registrations
  WHERE event_id = p_event_id AND volunteer_id = p_volunteer_id AND status = 'registered';

  IF v_reg_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'not_registered');
  END IF;

  -- Cancel registration
  UPDATE event_registrations SET status = 'cancelled' WHERE id = v_reg_id;

  -- Decrement counter (never below 0)
  UPDATE events
  SET volunteers_registered = GREATEST(volunteers_registered - 1, 0)
  WHERE id = p_event_id;

  RETURN json_build_object('success', true, 'error', null);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================
-- 3. AUTOMATIC BADGE AWARDING
-- =============================================
-- Called after attendance checkout, checks thresholds and awards badges.
CREATE OR REPLACE FUNCTION check_and_award_badges()
RETURNS trigger AS $$
DECLARE
  v_total_hours decimal;
  v_total_events integer;
  v_badge record;
BEGIN
  -- Only run on checkout (when hours are calculated)
  IF NEW.check_out_time IS NULL OR NEW.hours_completed IS NULL OR NEW.hours_completed = 0 THEN
    RETURN NEW;
  END IF;

  -- Calculate totals for this volunteer
  SELECT
    COALESCE(SUM(hours_completed), 0),
    COUNT(*)
  INTO v_total_hours, v_total_events
  FROM attendance
  WHERE volunteer_id = NEW.volunteer_id AND check_out_time IS NOT NULL;

  -- Check each badge
  FOR v_badge IN
    SELECT id, requirement_type, requirement_value FROM badges
  LOOP
    -- Skip if already earned
    IF EXISTS (
      SELECT 1 FROM volunteer_badges
      WHERE volunteer_id = NEW.volunteer_id AND badge_id = v_badge.id
    ) THEN
      CONTINUE;
    END IF;

    -- Check threshold
    IF (v_badge.requirement_type = 'events' AND v_total_events >= v_badge.requirement_value) OR
       (v_badge.requirement_type = 'hours' AND v_total_hours >= v_badge.requirement_value) THEN
      INSERT INTO volunteer_badges (volunteer_id, badge_id, notes)
      VALUES (NEW.volunteer_id, v_badge.id, 'Auto-awarded on ' || NOW()::date);
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: fires after attendance is updated (checkout)
DROP TRIGGER IF EXISTS award_badges_on_checkout ON attendance;
CREATE TRIGGER award_badges_on_checkout
  AFTER UPDATE ON attendance
  FOR EACH ROW
  WHEN (NEW.check_out_time IS NOT NULL AND OLD.check_out_time IS NULL)
  EXECUTE FUNCTION check_and_award_badges();

-- Also fire on INSERT with checkout already set (manual attendance)
DROP TRIGGER IF EXISTS award_badges_on_insert ON attendance;
CREATE TRIGGER award_badges_on_insert
  AFTER INSERT ON attendance
  FOR EACH ROW
  WHEN (NEW.check_out_time IS NOT NULL AND NEW.hours_completed > 0)
  EXECUTE FUNCTION check_and_award_badges();

-- =============================================
-- 4. COORDINATOR AUTO-PROMOTION ON ORG SIGNUP
-- =============================================
CREATE OR REPLACE FUNCTION promote_to_coordinator_on_org_create()
RETURNS trigger AS $$
BEGIN
  -- Only promote if user is currently a volunteer
  UPDATE profiles
  SET role = 'coordinator'
  WHERE id = NEW.coordinator_id AND role = 'volunteer';

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS auto_promote_coordinator ON organizations;
CREATE TRIGGER auto_promote_coordinator
  AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION promote_to_coordinator_on_org_create();

-- =============================================
-- 5. AUTO-COMPLETE EVENT REGISTRATIONS ON CHECKOUT
-- =============================================
-- When a volunteer checks out, mark their registration as 'completed'
CREATE OR REPLACE FUNCTION complete_registration_on_checkout()
RETURNS trigger AS $$
BEGIN
  IF NEW.check_out_time IS NOT NULL AND OLD.check_out_time IS NULL THEN
    UPDATE event_registrations
    SET status = 'completed'
    WHERE event_id = NEW.event_id
      AND volunteer_id = NEW.volunteer_id
      AND status IN ('registered', 'confirmed');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS complete_reg_on_checkout ON attendance;
CREATE TRIGGER complete_reg_on_checkout
  AFTER UPDATE ON attendance
  FOR EACH ROW
  WHEN (NEW.check_out_time IS NOT NULL AND OLD.check_out_time IS NULL)
  EXECUTE FUNCTION complete_registration_on_checkout();
