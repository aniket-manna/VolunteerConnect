# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Volunteers:** college students looking for volunteer work. They mostly use phones, especially at the event itself, where they check in and out by scanning a QR code or typing its 6-character code.
- **Coordinators:** staff of an approved organisation (an NGO, school or community group). They mostly work at a laptop to create and manage events, show the rotating check-in code and keep attendance correct.
- **Admins:** platform operators, mostly at a laptop. They approve organisations, verify volunteers, manage badges and watch platform totals.

## Product Purpose

VolunteerConnect connects college students with NGOs, schools and community organisations. It covers the whole loop: finding a suitable event, registering, proving you attended, and leaving with verified hours, badges and a printable certificate.

Right now it is a **college project that is judged in a live demo**. Success means the demo walkthrough in README.md works from start to finish, across all three roles, and convinces the evaluators. It is not being run for real users yet.

## Positioning

Three strengths carry equal weight, and none of them leads:

1. **Hours you can trust.** Attendance is proven with a check-in QR code that changes every minute. The database calculates the hours from check-in and check-out times, and certificates use only those verified totals.
2. **Smart Matches.** Events are ranked by a volunteer's skills, location, weekly availability, start date and remaining spots, and the reasons for each match are shown.
3. **Recognition.** Badges are awarded at hour and event milestones, alongside a leaderboard, an activity timeline and a printable certificate.

A plain sign-up sheet can't offer any of these, because they depend on business rules enforced by the database: row-level security, atomic registration that can't be over-filled, and roles and approvals that users can't grant themselves.

## Operating Context

- Volunteers use it on a phone at the event site to check in and out. Camera access helps, and the typed 6-character code is the fallback.
- Coordinators show the check-in code on a screen at the event and watch the live attendance list.
- The demo runs locally at `http://localhost:5173` against a free Supabase project. Before each demo, `supabase/seed_demo.sql` is run again so the event dates move relative to now and "Food Drive" is live.
- The demo is shown in several windows at once, one per role (a normal window and private windows), with the demo accounts listed in README.md.

## Capabilities and Constraints

- Stack: React 18 + TypeScript, Vite, Tailwind CSS, Framer Motion, Supabase (Postgres, Auth, RLS), Recharts, and QR libraries for scanning and display. Tests use Vitest with PGlite.
- Roles: `volunteer` (signs up), `coordinator` (only after an admin approves their organisation), `admin` (set directly in the database).
- Business rules live in the database and must hold for any client: atomic registration, a check-in window, check-out capped at the event's end, hours and badges maintained by triggers, protected fields, and profile or cover photos limited to the owner's own storage folder.
- The marketing landing page is a static file (`public/landing.html`) that sits outside the React app.
- Copy uses British spelling ("organisation") and Indian context (names such as Aarav, Diya and Kabir).

## Evidence on Hand

- The demo dataset in `supabase/seed_demo.sql`: 4 role accounts and 5 extra volunteers for the leaderboard. Aarav has 13.5 verified hours, Green Earth Foundation is a coordinator organisation, and Paws & Claws Rescue is pending approval.
- Footage in `public/videos/`: `beach.mp4`, `highfive.mp4`, `park.mp4`.
- Academic documents in the folder above this one: the project synopsis, two progress reports and the project report (PDFs).
- There are no real users, partner organisations, testimonials or usage figures. Future work must not invent any.

## Product Principles

1. **The demo path is sacred.** Every change must keep the README walkthrough working for all three roles.
2. **Trust is shown, not claimed.** Verified hours, approvals and certificates should make visible why they can be believed.
3. **Phones on site, laptops at the desk.** Check-in and the volunteer flows must work one-handed on a phone. Coordinator and admin work is built for a laptop.
4. **Rules live in the database.** The UI reflects what the database enforces and never stands in for it.

## Accessibility & Inclusion

No formal standard has been set. Reduced-motion is already respected on the landing page. Check-in must keep its typed-code fallback for people whose camera fails or who can't use one.
