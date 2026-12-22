
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'volunteer' CHECK (role IN ('volunteer', 'coordinator', 'admin')),
  phone text,
  college_name text,
  location text,
  bio text,
  avatar_url text,
  verification_document_url text,
  verification_status text DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view all profiles"
  ON profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

-- ============================================================
-- TABLE: volunteer_skills
-- Skills a volunteer has listed on their profile.
-- ============================================================
CREATE TABLE IF NOT EXISTS volunteer_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  skill_name text NOT NULL,
  proficiency text DEFAULT 'beginner' CHECK (proficiency IN ('beginner', 'intermediate', 'expert')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE volunteer_skills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view volunteer skills"
  ON volunteer_skills FOR SELECT TO authenticated USING (true);

CREATE POLICY "Volunteers can manage own skills"
  ON volunteer_skills FOR ALL TO authenticated
  USING (volunteer_id = auth.uid()) WITH CHECK (volunteer_id = auth.uid());

-- ============================================================
-- TABLE: volunteer_availability
-- Days/times a volunteer is available each week.
-- ============================================================
CREATE TABLE IF NOT EXISTS volunteer_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day_of_week text NOT NULL CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')),
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE volunteer_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view availability"
  ON volunteer_availability FOR SELECT TO authenticated USING (true);

CREATE POLICY "Volunteers can manage own availability"
  ON volunteer_availability FOR ALL TO authenticated
  USING (volunteer_id = auth.uid()) WITH CHECK (volunteer_id = auth.uid());

-- ============================================================
-- TABLE: organizations
-- NGOs and schools that post volunteer events.
-- ============================================================
CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('ngo', 'school', 'community_center')),
  description text,
  location text,
  contact_email text,
  contact_phone text,
  coordinator_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  logo_url text,
  is_verified boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view organizations"
  ON organizations FOR SELECT TO authenticated USING (true);

-- Allow any authenticated user to submit a new org registration
CREATE POLICY "Any user can submit org registration"
  ON organizations FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY "Coordinators can manage their organizations"
  ON organizations FOR ALL TO authenticated
  USING (coordinator_id = auth.uid()) WITH CHECK (coordinator_id = auth.uid());

CREATE POLICY "Admins can manage all organizations"
  ON organizations FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

-- ============================================================
-- TABLE: events
-- Volunteer opportunities posted by organizations.
-- ============================================================
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  category text NOT NULL,
  required_skills text[] DEFAULT '{}',
  location text NOT NULL,
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  volunteers_needed integer DEFAULT 1,
  volunteers_registered integer DEFAULT 0,
  is_recurring boolean DEFAULT false,
  recurrence_pattern text,
  status text DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'ongoing', 'completed', 'cancelled')),
  qr_code_data text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view published events"
  ON events FOR SELECT TO authenticated
  USING (status IN ('published', 'ongoing', 'completed'));

CREATE POLICY "Organization coordinators can manage their events"
  ON events FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM organizations
    WHERE organizations.id = events.organization_id
    AND organizations.coordinator_id = auth.uid()
  ));

CREATE POLICY "Admins can manage all events"
  ON events FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

-- ============================================================
-- TABLE: event_registrations
-- Tracks which volunteers have signed up for which events.
-- ============================================================
CREATE TABLE IF NOT EXISTS event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  volunteer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status text DEFAULT 'registered' CHECK (status IN ('registered', 'confirmed', 'cancelled', 'completed')),
  registered_at timestamptz DEFAULT now(),
  notes text,
  UNIQUE(event_id, volunteer_id)
);

ALTER TABLE event_registrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Volunteers can view own registrations"
  ON event_registrations FOR SELECT TO authenticated
  USING (volunteer_id = auth.uid());

CREATE POLICY "Coordinators can view registrations for their events"
  ON event_registrations FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM events e JOIN organizations o ON e.organization_id = o.id
    WHERE e.id = event_registrations.event_id AND o.coordinator_id = auth.uid()
  ));

CREATE POLICY "Admins can view all registrations"
  ON event_registrations FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

CREATE POLICY "Volunteers can register for events"
  ON event_registrations FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = auth.uid());

CREATE POLICY "Volunteers can update own registrations"
  ON event_registrations FOR UPDATE TO authenticated
  USING (volunteer_id = auth.uid()) WITH CHECK (volunteer_id = auth.uid());

-- ============================================================
-- TABLE: attendance
-- Check-in / check-out records. Hours are auto-calculated on checkout.
-- ============================================================
CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  volunteer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  check_in_time timestamptz NOT NULL DEFAULT now(),
  check_out_time timestamptz,
  hours_completed decimal(5,2) DEFAULT 0,
  marked_by uuid REFERENCES profiles(id),
  verification_method text DEFAULT 'qr_code' CHECK (verification_method IN ('qr_code', 'manual', 'gps')),
  notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Volunteers can view own attendance"
  ON attendance FOR SELECT TO authenticated
  USING (volunteer_id = auth.uid());

CREATE POLICY "Coordinators can view attendance for their events"
  ON attendance FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM events e JOIN organizations o ON e.organization_id = o.id
    WHERE e.id = attendance.event_id AND o.coordinator_id = auth.uid()
  ));

CREATE POLICY "Admins can view all attendance"
  ON attendance FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

-- Coordinators can record manual attendance
CREATE POLICY "Coordinators can mark attendance"
  ON attendance FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM events e JOIN organizations o ON e.organization_id = o.id
    WHERE e.id = attendance.event_id AND o.coordinator_id = auth.uid()
  ));

-- Volunteers can self-check-in via QR code
CREATE POLICY "Volunteers can self check-in via QR"
  ON attendance FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = auth.uid());

CREATE POLICY "Coordinators can update attendance"
  ON attendance FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM events e JOIN organizations o ON e.organization_id = o.id
    WHERE e.id = attendance.event_id AND o.coordinator_id = auth.uid()
  ));

CREATE POLICY "Volunteers can update own attendance"
  ON attendance FOR UPDATE TO authenticated
  USING (volunteer_id = auth.uid());

CREATE POLICY "Admins can manage all attendance"
  ON attendance FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

-- ============================================================
-- TABLE: badges
-- Achievement definitions (created by admins, earned by volunteers).
-- ============================================================
CREATE TABLE IF NOT EXISTS badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  icon text NOT NULL,
  color text NOT NULL,
  requirement_type text NOT NULL CHECK (requirement_type IN ('hours', 'events', 'skill', 'special')),
  requirement_value integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view badges"
  ON badges FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage badges"
  ON badges FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

-- ============================================================
-- TABLE: volunteer_badges
-- Junction table — tracks which badges each volunteer has earned.
-- ============================================================
CREATE TABLE IF NOT EXISTS volunteer_badges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  badge_id uuid NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
  earned_at timestamptz DEFAULT now(),
  notes text,
  UNIQUE(volunteer_id, badge_id)
);

ALTER TABLE volunteer_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view volunteer badges"
  ON volunteer_badges FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins and coordinators can award badges"
  ON volunteer_badges FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role IN ('admin', 'coordinator')
  ));

-- ============================================================
-- TABLE: certificates
-- Volunteer hour certificates issued after completing events.
-- ============================================================
CREATE TABLE IF NOT EXISTS certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  certificate_number text UNIQUE NOT NULL,
  total_hours decimal(8,2) NOT NULL,
  events_completed integer NOT NULL,
  issued_date date DEFAULT CURRENT_DATE,
  valid_until date,
  issued_by uuid REFERENCES profiles(id),
  certificate_url text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE certificates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Volunteers can view own certificates"
  ON certificates FOR SELECT TO authenticated
  USING (volunteer_id = auth.uid());

CREATE POLICY "Coordinators and admins can view all certificates"
  ON certificates FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role IN ('admin', 'coordinator')
  ));

CREATE POLICY "Coordinators and admins can issue certificates"
  ON certificates FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role IN ('admin', 'coordinator')
  ));

-- Volunteers can generate their own certificate
CREATE POLICY "Volunteers can generate own certificates"
  ON certificates FOR INSERT TO authenticated
  WITH CHECK (volunteer_id = auth.uid());

-- ============================================================
-- SEED DATA: Default badges
-- ============================================================
INSERT INTO badges (name, description, icon, color, requirement_type, requirement_value) VALUES
  ('First Step',         'Complete your first volunteer event',     'award',     '#10B981', 'events', 1),
  ('Dedicated Helper',   'Complete 5 volunteer events',             'star',      '#3B82F6', 'events', 5),
  ('Community Champion', 'Complete 20 volunteer events',            'trophy',    '#F59E0B', 'events', 20),
  ('Time Keeper',        'Complete 10 hours of volunteering',       'clock',     '#8B5CF6', 'hours',  10),
  ('Marathon Volunteer', 'Complete 50 hours of volunteering',       'zap',       '#EF4444', 'hours',  50),
  ('Teaching Star',      'Excel in teaching activities',            'book-open', '#EC4899', 'skill',  0)
ON CONFLICT DO NOTHING;

-- ============================================================
-- INDEXES — for faster queries on commonly filtered columns
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_profiles_role                  ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_verification_status   ON profiles(verification_status);
CREATE INDEX IF NOT EXISTS idx_events_status                  ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_start_time              ON events(start_time);
CREATE INDEX IF NOT EXISTS idx_event_registrations_volunteer  ON event_registrations(volunteer_id);
CREATE INDEX IF NOT EXISTS idx_event_registrations_event      ON event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_attendance_volunteer           ON attendance(volunteer_id);
CREATE INDEX IF NOT EXISTS idx_attendance_event               ON attendance(event_id);

-- ============================================================
-- FUNCTION: Keep updated_at current on profiles and events
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_events_updated_at
  BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================
-- FUNCTION: Auto-calculate hours when a volunteer checks out
-- ============================================================
CREATE OR REPLACE FUNCTION calculate_attendance_hours()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.check_out_time IS NOT NULL AND NEW.check_in_time IS NOT NULL THEN
    NEW.hours_completed = ROUND(
      EXTRACT(EPOCH FROM (NEW.check_out_time - NEW.check_in_time)) / 3600.0,
      2
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_hours_on_checkout
  BEFORE UPDATE ON attendance
  FOR EACH ROW
  WHEN (NEW.check_out_time IS NOT NULL AND OLD.check_out_time IS NULL)
  EXECUTE FUNCTION calculate_attendance_hours();

-- ============================================================
-- FUNCTION: Prevent non-admin users from escalating their own role
-- ============================================================
CREATE OR REPLACE FUNCTION prevent_role_self_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    IF auth.uid() = NEW.id AND OLD.role != 'admin' THEN
      NEW.role = OLD.role; -- silently revert the change
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER prevent_role_escalation
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION prevent_role_self_change();

-- ============================================================
-- FUNCTION: Auto-create a profile row when a new user signs up
-- Runs with SECURITY DEFINER so it bypasses RLS restrictions.
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, verification_status, is_active)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'volunteer',
    'pending',
    true
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger: fires after a new row is inserted into auth.users
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
