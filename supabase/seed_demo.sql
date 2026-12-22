-- ============================================================
-- Demo data for VolunteerConnect
--
-- Run in the Supabase SQL Editor AFTER migrations 01-06.
-- Re-running it resets the demo: it deletes the demo users and demo
-- organisations (and everything attached to them) and creates them again
-- with event dates relative to now. Users you created yourself are kept.
--
-- Demo accounts (all use the password  Demo@1234 ):
--   admin@example.com          Admin           approves orgs, verifies volunteers, manages badges
--   coordinator@example.com    Coordinator     Green Earth Foundation (approved)
--   coordinator2@example.com   Coordinator     Shiksha Learning Trust (approved)
--   volunteer@example.com      Volunteer       Aarav Sharma - has history, badges, an event happening now
--   applicant@example.com      Volunteer       Neha Verma - has a pending organisation request
--   diya@example.com, kabir@example.com, meera@example.com, rohan@example.com
--                              Volunteers      fill the leaderboard
-- ============================================================

-- ------------------------------------------------------------
-- 0. Remove previous demo data
-- ------------------------------------------------------------
DELETE FROM organizations WHERE id IN (
  'a0000000-0000-4000-8000-000000000001',
  'a0000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000003'
);
DELETE FROM certificates WHERE volunteer_id IN (SELECT id FROM auth.users WHERE email LIKE '%@example.com')
   OR issued_by IN (SELECT id FROM auth.users WHERE email LIKE '%@example.com');
DELETE FROM auth.users WHERE email LIKE '%@example.com';

-- ------------------------------------------------------------
-- 1. Users (auth.users + auth.identities); profiles are created by trigger
-- ------------------------------------------------------------
DROP TABLE IF EXISTS demo_users;
CREATE TEMP TABLE demo_users (id uuid, email text, full_name text);
INSERT INTO demo_users VALUES
  ('d0000000-0000-4000-8000-000000000001', 'admin@example.com',        'Priya Nair'),
  ('d0000000-0000-4000-8000-000000000002', 'coordinator@example.com',  'Rahul Mehta'),
  ('d0000000-0000-4000-8000-000000000003', 'coordinator2@example.com', 'Anita Rao'),
  ('d0000000-0000-4000-8000-000000000004', 'volunteer@example.com',    'Aarav Sharma'),
  ('d0000000-0000-4000-8000-000000000005', 'applicant@example.com',    'Neha Verma'),
  ('d0000000-0000-4000-8000-000000000006', 'diya@example.com',         'Diya Patel'),
  ('d0000000-0000-4000-8000-000000000007', 'kabir@example.com',        'Kabir Singh'),
  ('d0000000-0000-4000-8000-000000000008', 'meera@example.com',        'Meera Iyer'),
  ('d0000000-0000-4000-8000-000000000009', 'rohan@example.com',        'Rohan Gupta');

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
SELECT
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('Demo@1234', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name),
  now() - interval '30 days', now(),
  '', '', '', ''
FROM demo_users u;

INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
SELECT u.id::text, u.id,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
FROM demo_users u;

-- ------------------------------------------------------------
-- 2. Profiles
-- ------------------------------------------------------------
UPDATE profiles SET role = 'admin', verification_status = 'approved', location = 'New Delhi',
  bio = 'Platform administrator.', created_at = now() - interval '30 days'
WHERE id = 'd0000000-0000-4000-8000-000000000001';

UPDATE profiles AS p SET
  college_name = v.college, location = v.location, bio = v.bio, phone = v.phone,
  verification_status = v.status, created_at = now() - interval '30 days'
FROM (VALUES
  ('d0000000-0000-4000-8000-000000000002'::uuid, NULL, 'South Delhi', 'Programme lead at Green Earth Foundation.', '+91 98100 00002', 'approved'),
  ('d0000000-0000-4000-8000-000000000003'::uuid, NULL, 'Noida', 'Runs after-school learning centres.', '+91 98100 00003', 'approved'),
  ('d0000000-0000-4000-8000-000000000004'::uuid, 'IIT Delhi', 'Delhi', 'Final-year student who loves teaching and organising events.', '+91 98100 00004', 'approved'),
  ('d0000000-0000-4000-8000-000000000005'::uuid, 'Delhi University', 'Delhi', 'Animal lover; starting a rescue group.', '+91 98100 00005', 'pending'),
  ('d0000000-0000-4000-8000-000000000006'::uuid, 'Delhi University', 'Delhi', 'Environment club secretary.', NULL, 'approved'),
  ('d0000000-0000-4000-8000-000000000007'::uuid, 'Jamia Millia Islamia', 'Delhi', 'Coder and weekend tutor.', NULL, 'pending'),
  ('d0000000-0000-4000-8000-000000000008'::uuid, 'IIIT Delhi', 'Delhi', 'Public health student.', NULL, 'approved'),
  ('d0000000-0000-4000-8000-000000000009'::uuid, 'NSUT', 'Gurugram', 'Sports and fitness volunteer.', NULL, 'approved')
) AS v(id, college, location, bio, phone, status)
WHERE p.id = v.id;

-- Skills and availability for the main demo volunteer and a few others
INSERT INTO volunteer_skills (volunteer_id, skill_name, proficiency) VALUES
  ('d0000000-0000-4000-8000-000000000004', 'Teaching', 'expert'),
  ('d0000000-0000-4000-8000-000000000004', 'Event Planning', 'intermediate'),
  ('d0000000-0000-4000-8000-000000000004', 'First Aid', 'beginner'),
  ('d0000000-0000-4000-8000-000000000004', 'Tech Support', 'intermediate'),
  ('d0000000-0000-4000-8000-000000000006', 'Event Planning', 'expert'),
  ('d0000000-0000-4000-8000-000000000007', 'Tech Support', 'expert'),
  ('d0000000-0000-4000-8000-000000000007', 'Teaching', 'intermediate'),
  ('d0000000-0000-4000-8000-000000000008', 'First Aid', 'expert'),
  ('d0000000-0000-4000-8000-000000000009', 'Sports Coaching', 'expert');

INSERT INTO volunteer_availability (volunteer_id, day_of_week, start_time, end_time)
SELECT 'd0000000-0000-4000-8000-000000000004', d, '08:00', '20:00'
FROM unnest(ARRAY['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']) AS d;

-- ------------------------------------------------------------
-- 3. Organisations (two approved, one pending request)
-- ------------------------------------------------------------
INSERT INTO organizations (id, name, type, description, location, contact_email, contact_phone, coordinator_id, is_verified) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'Green Earth Foundation', 'ngo',
   'Clean-ups, tree planting and food drives across Delhi NCR.', 'South Delhi',
   'coordinator@example.com', '+91 98100 00002', 'd0000000-0000-4000-8000-000000000002', true),
  ('a0000000-0000-4000-8000-000000000002', 'Shiksha Learning Trust', 'school',
   'Free after-school tutoring and digital literacy for children.', 'Noida',
   'coordinator2@example.com', '+91 98100 00003', 'd0000000-0000-4000-8000-000000000003', true),
  ('a0000000-0000-4000-8000-000000000003', 'Paws & Claws Rescue', 'community_center',
   'Student-run animal rescue and adoption drives.', 'North Delhi',
   'applicant@example.com', '+91 98100 00005', 'd0000000-0000-4000-8000-000000000005', false);

-- ------------------------------------------------------------
-- 4. Events: 5 past, 1 happening now, 6 upcoming
--    Times are set in Indian Standard Time (change DEMO_TZ below if needed),
--    so events start at sensible hours whenever the seed is run.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.at_local(p_days integer, p_time text)
RETURNS timestamptz LANGUAGE sql AS $$
  SELECT (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + make_interval(days => p_days) + p_time::time)
         AT TIME ZONE 'Asia/Kolkata'   -- DEMO_TZ
$$;
INSERT INTO events (id, organization_id, title, description, category, required_skills, location,
                    start_time, end_time, volunteers_needed, status) VALUES
  -- past
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Yamuna Riverbank Clean-up',
   'Collect and sort plastic waste along the Yamuna ghats.', 'Environment', ARRAY['Event Planning'], 'Kalindi Kunj, Delhi',
   pg_temp.at_local(-14, '08:00'), pg_temp.at_local(-14, '08:00') + interval '4 hours', 25, 'completed'),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Tree Plantation Drive',
   'Plant 300 saplings with local residents.', 'Environment', ARRAY[]::text[], 'Sanjay Van, Delhi',
   pg_temp.at_local(-10, '09:00'), pg_temp.at_local(-10, '09:00') + interval '3 hours', 30, 'completed'),
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002', 'Weekend Maths Tutoring',
   'Help class 8 students prepare for exams.', 'Teaching', ARRAY['Teaching'], 'Sector 62, Noida',
   pg_temp.at_local(-7, '10:00'), pg_temp.at_local(-7, '10:00') + interval '3 hours', 10, 'completed'),
  ('e0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', 'Community Health Camp',
   'Registration desk and first-aid support at a free health camp.', 'Health', ARRAY['First Aid'], 'Govindpuri, Delhi',
   pg_temp.at_local(-4, '09:00'), pg_temp.at_local(-4, '09:00') + interval '5 hours', 15, 'completed'),
  ('e0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000002', 'Digital Literacy Workshop',
   'Teach senior citizens to use UPI and video calls safely.', 'Technology', ARRAY['Tech Support','Teaching'], 'Sector 18, Noida',
   pg_temp.at_local(-2, '14:00'), pg_temp.at_local(-2, '14:00') + interval '3 hours', 12, 'completed'),
  -- happening now (open for check-in for the next 36 hours)
  ('e0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000001', 'Food Drive at Community Kitchen',
   'Sort donations and pack ration kits. Check in with the event code at the desk.', 'Community Service', ARRAY['Event Planning'], 'Lajpat Nagar, Delhi',
   date_trunc('hour', now()) - interval '1 hour', date_trunc('hour', now()) + interval '35 hours', 20, 'published'),
  -- upcoming
  ('e0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000002', 'Coding Club for Kids',
   'Introduce children to Scratch programming.', 'Technology', ARRAY['Tech Support','Teaching'], 'Sector 62, Noida',
   pg_temp.at_local(2, '15:00'), pg_temp.at_local(2, '15:00') + interval '3 hours', 8, 'published'),
  ('e0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000001', 'Blood Donation Camp',
   'Manage queues and refreshments for donors.', 'Health', ARRAY['First Aid','Event Planning'], 'Connaught Place, Delhi',
   pg_temp.at_local(3, '10:00'), pg_temp.at_local(3, '10:00') + interval '6 hours', 15, 'published'),
  ('e0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000002', 'Library Book Sorting',
   'Catalogue donated books for the school library.', 'Education', ARRAY[]::text[], 'Sector 18, Noida',
   pg_temp.at_local(4, '11:00'), pg_temp.at_local(4, '11:00') + interval '4 hours', 6, 'published'),
  ('e0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', 'Old Age Home Visit',
   'Spend an afternoon with residents: music, games and conversation.', 'Social Service', ARRAY['Music'], 'Saket, Delhi',
   pg_temp.at_local(5, '16:00'), pg_temp.at_local(5, '16:00') + interval '3 hours', 10, 'published'),
  ('e0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-000000000001', 'Marathon Water Station',
   'Hand out water and track runners at kilometre 10.', 'Sports', ARRAY['Sports Coaching','First Aid'], 'Rajpath, Delhi',
   pg_temp.at_local(8, '07:00'), pg_temp.at_local(8, '07:00') + interval '5 hours', 6, 'published'),
  ('e0000000-0000-4000-8000-00000000000c', 'a0000000-0000-4000-8000-000000000002', 'Exam Prep Mentoring',
   'One-to-one mentoring for class 10 board exams.', 'Mentoring', ARRAY['Teaching'], 'Sector 62, Noida',
   pg_temp.at_local(10, '17:00'), pg_temp.at_local(10, '17:00') + interval '2 hours', 10, 'published');

-- ------------------------------------------------------------
-- 5. Registrations and attendance for past events
--    (hours, badges and registration status are set by triggers)
-- ------------------------------------------------------------
DROP TABLE IF EXISTS demo_attendance;
CREATE TEMP TABLE demo_attendance (event_id uuid, volunteer_id uuid, hours numeric);
INSERT INTO demo_attendance VALUES
  -- Aarav (main demo volunteer): 4 events, 13.5 h
  ('e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000004', 4),
  ('e0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000004', 3),
  ('e0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000004', 4.5),
  ('e0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000004', 2),
  -- Diya: 5 events
  ('e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000006', 4),
  ('e0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000006', 3),
  ('e0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000006', 3),
  ('e0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000006', 5),
  ('e0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000006', 3),
  -- Kabir
  ('e0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000007', 3),
  ('e0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000007', 3),
  -- Meera
  ('e0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000008', 2.5),
  ('e0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000008', 5),
  -- Rohan
  ('e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000009', 3.5),
  -- Neha
  ('e0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000005', 3);

INSERT INTO event_registrations (event_id, volunteer_id, status, registered_at)
SELECT da.event_id, da.volunteer_id, 'registered', e.start_time - interval '3 days'
FROM demo_attendance da JOIN events e ON e.id = da.event_id;

INSERT INTO attendance (event_id, volunteer_id, check_in_time, check_out_time, verification_method, marked_by)
SELECT da.event_id, da.volunteer_id, e.start_time,
       e.start_time + make_interval(mins => (da.hours * 60)::int),
       CASE WHEN da.volunteer_id = 'd0000000-0000-4000-8000-000000000007' THEN 'manual' ELSE 'qr_code' END,
       CASE WHEN da.volunteer_id = 'd0000000-0000-4000-8000-000000000007' THEN o.coordinator_id END
FROM demo_attendance da
JOIN events e ON e.id = da.event_id
JOIN organizations o ON o.id = e.organization_id;

-- Upcoming / current registrations
INSERT INTO event_registrations (event_id, volunteer_id, status) VALUES
  ('e0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000004', 'registered'),
  ('e0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000006', 'registered'),
  ('e0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000008', 'registered'),
  ('e0000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000004', 'registered'),
  ('e0000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000008', 'registered'),
  ('e0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-000000000006', 'registered'),
  ('e0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-000000000007', 'registered'),
  ('e0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-000000000008', 'registered'),
  ('e0000000-0000-4000-8000-00000000000b', 'd0000000-0000-4000-8000-000000000009', 'registered'),
  ('e0000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000007', 'registered');

-- One volunteer is checked in right now (shows on the coordinator's live list)
INSERT INTO attendance (event_id, volunteer_id, check_in_time, verification_method)
VALUES ('e0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000006', now() - interval '40 minutes', 'qr_code');

-- Keep registration counters in step with the rows above
UPDATE events e
SET volunteers_registered = (
  SELECT COUNT(*) FROM event_registrations r
  WHERE r.event_id = e.id AND r.status <> 'cancelled'
)
WHERE e.organization_id IN ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002');

-- Back-date badges to when they were earned (they were awarded just now by triggers)
UPDATE volunteer_badges vb
SET earned_at = sub.earned_at
FROM (
  SELECT vb2.id, MAX(a.check_out_time) AS earned_at
  FROM volunteer_badges vb2
  JOIN attendance a ON a.volunteer_id = vb2.volunteer_id AND a.check_out_time IS NOT NULL
  WHERE vb2.volunteer_id IN (SELECT id FROM demo_users)
  GROUP BY vb2.id
) sub
WHERE vb.id = sub.id;

-- A special badge awarded by the admin
INSERT INTO volunteer_badges (volunteer_id, badge_id, notes, earned_at)
SELECT 'd0000000-0000-4000-8000-000000000004', id, 'Awarded for the tutoring programme', now() - interval '6 days'
FROM badges WHERE name = 'Teaching Star'
ON CONFLICT (volunteer_id, badge_id) DO NOTHING;

-- Summary
SELECT 'Demo data ready' AS status,
       (SELECT COUNT(*) FROM demo_users) AS users,
       (SELECT COUNT(*) FROM events WHERE organization_id IN ('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002')) AS events,
       (SELECT COUNT(*) FROM attendance WHERE volunteer_id IN (SELECT id FROM demo_users)) AS attendance_rows;

DROP TABLE IF EXISTS demo_attendance;
DROP TABLE IF EXISTS demo_users;
