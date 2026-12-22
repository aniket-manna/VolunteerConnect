<div align="center">

<img src="https://img.shields.io/badge/VolunteerConnect-Platform-3b82f6?style=for-the-badge&logo=heart&logoColor=white" alt="VolunteerConnect" />

# 🤝 VolunteerConnect

### *Bridging the gap between passionate volunteers and impactful organizations*

[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vite](https://img.shields.io/badge/Vite-Build-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-lightgrey?style=flat-square)](LICENSE)

<br />

> A full-stack volunteer management platform that connects college students with NGOs, schools, and community organizations — with role-based dashboards, rotating QR check-in, smart event matching, verified hours, badges and printable certificates.

</div>

---

## ✨ Features

### 👥 For Volunteers
- 📋 **Profile setup** — skills (with proficiency) and weekly availability
- 🖼️ **Profile photo** — upload, change or remove it on the Profile page; it's cropped to a square in the browser and also shows in the menu and on the leaderboard
- 🏞️ **Cover photo** — swap the wide photo across the top of your profile for your own, or go back to the default
- 🎯 **Smart Matches** — events ranked by your skills, location, weekly availability, start date and remaining spots, with the reasons shown
- 📱 **QR check-in / check-out** — scan the event's code with the camera or type its 6 characters
- ⏱️ **Verified hours** — computed by the database from check-in and check-out times
- 🏆 **Badges** — awarded automatically at hour and event milestones
- 📜 **Printable certificate** — totals come from verified attendance; print or save as PDF
- 🔔 **Notifications** — badges earned, events starting soon, events happening now, new opportunities
- 📊 **Leaderboard and activity timeline**

### 🏢 For Coordinators
- 📅 **Event management** — create, edit, cancel; required skills feed Smart Matches
- 🔐 **Rotating check-in code** — a QR code that changes every minute, so a photo of an old code is useless
- ✅ **Live attendance** — see who is on site, check volunteers in by email, check them out, or correct times
- 📊 **Organisation dashboard** — registrations, hours over the last 14 days, events by category

### 🛡️ For Admins
- 🏛️ **Organisation approval** — a volunteer who registers an organisation becomes its coordinator only after an admin approves it
- 👤 **Volunteer verification** — verify or decline volunteer profiles; verified status appears on certificates
- 🏅 **Badge management** — create automatic (hours/events) or admin-awarded badges, and award them
- 📈 **Platform dashboard** — totals, trends and a queue of items waiting for review

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18 + TypeScript, React Router |
| **Build tool** | Vite |
| **Styling** | Tailwind CSS, Framer Motion |
| **Backend & Auth** | Supabase (PostgreSQL, Auth, Row Level Security) |
| **Charts** | Recharts |
| **QR** | @yudiel/react-qr-scanner (scan), qrcode.react (display) |
| **Tests** | Vitest + PGlite (real Postgres in-process) |

---

## 🚀 Demo setup (run locally, ~10 minutes)

The app runs on your laptop at `http://localhost:5173`; only the database lives in a free Supabase project.

### 1. Create the Supabase project
1. Sign in at [supabase.com](https://supabase.com) and create a **new project** (free tier is fine). Wait until it says it is ready.
2. Open **SQL Editor → New query**, paste the whole of [`supabase/setup_demo.sql`](supabase/setup_demo.sql) and click **Run**. If Supabase warns about *destructive operations* or *tables without RLS*, choose **Run without RLS** (the script turns RLS on for every table itself). The last result should say `Demo data ready`.
3. Open **Authentication → Sign In / Providers → Email** and turn **off** "Confirm email" (so sign-ups during the demo work immediately; the free tier only sends a few emails per hour).
4. Open **Authentication → URL Configuration** and set **Site URL** to `http://localhost:5173`.

### 2. Connect the app
1. Open **Project Settings → API** (or **Data API**) and copy the **Project URL** and the **anon / publishable** key.
2. In this folder, copy `.env.example` to `.env` and paste them in:
   ```env
   VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

### 3. Run it
```bash
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173).

### Demo accounts
All demo accounts use the password **`Demo@1234`**.

| Email | Role | What to show |
|---|---|---|
| `volunteer@example.com` | Volunteer (Aarav) | Smart Matches, 13.5 verified hours, badges, certificate, check-in to "Food Drive" (happening now) |
| `coordinator@example.com` | Coordinator (Green Earth Foundation) | Dashboard, create event, Attendance → *Show check-in code* |
| `admin@example.com` | Admin | Approve "Paws & Claws Rescue", verify Kabir and Neha, badges |
| `applicant@example.com` | Volunteer (Neha) | Has a pending organisation request — becomes a coordinator once the admin approves |

Five more volunteers (`diya@`, `kabir@`, `meera@`, `rohan@` …`example.com`) fill the leaderboard.

> **Before the demo:** run [`supabase/seed_demo.sql`](supabase/seed_demo.sql) again in the SQL Editor. It resets the demo data and moves all event dates relative to *now*, so "Food Drive" is live for about 36 hours.

### Suggested 5-minute walkthrough
1. **Volunteer** (normal window): Home → *Smart Matches* (note the reasons) → Events → Profile (hours, badges, timeline) → *Certificate*.
2. **Coordinator** (private/incognito window): Attendance → event "Food Drive" → *Show check-in code*.
3. **Volunteer**: *Scan QR* → type the 6-character code → checked in. Submit it again → checked out, hours recorded.
4. **Coordinator**: the live list updates; Dashboard → *Create Event* with required skills.
5. **Admin**: Admin console → approve *Paws & Claws Rescue* → log in as `applicant@example.com`: she is now a coordinator.

---

## 🧪 Tests

```bash
npm test          # 42 tests: database security rules + matching/time/certificate logic
npm run lint
npm run typecheck
```

The database tests run every migration on a real Postgres (PGlite) with a stand-in for Supabase's auth, then act as different users to check that, for example, a volunteer cannot write their own attendance, an old check-in code is rejected, and a self-registered organisation cannot create events until approved.

---

## 🗂️ Project Structure

```
VolunteerConnect/
├── src/
│   ├── components/
│   │   ├── attendance/        # Rotating check-in code, manual attendance modal
│   │   ├── ui/                # Button, Card, Badge, Modal, …
│   │   ├── Layout.tsx         # Navigation
│   │   ├── NotificationCenter.tsx
│   │   └── RequireRole.tsx    # Role-guarded routes
│   ├── contexts/              # AuthContext, ThemeContext
│   ├── lib/
│   │   ├── supabase.ts        # Client + shared types
│   │   ├── matching.ts        # Smart Matches scoring
│   │   ├── datetime.ts        # Local time <-> UTC helpers
│   │   ├── certificate.ts     # Printable certificate
│   │   └── constants.ts
│   └── pages/                 # Home, Events, For You, Profile, Leaderboard, Dashboard,
│                              # Attendance, Check In, Admin, Partner, Resources, Auth …
├── supabase/
│   ├── migrations/            # 01 schema · 02 functions · 03 secure attendance · 04 admin & privacy · 05 profile photos · 06 cover photos
│   ├── seed_demo.sql          # Demo users and data (re-runnable reset)
│   └── setup_demo.sql         # Generated: all migrations + seed in one file (npm run db:bundle)
├── tests/                     # Vitest: database.test.ts, logic.test.ts
└── scripts/bundle-sql.mjs
```

---

## 🗄️ Database Overview

11 tables, all with **Row Level Security**:

```
profiles               → accounts, roles, verification status, photo (private: owner, admins, coordinators)
volunteer_skills       → skills and proficiency
volunteer_availability → weekly availability
organizations          → NGOs, schools, community groups (approved by an admin)
events                 → opportunities (only approved organisations can create them)
event_registrations    → sign-ups (only through capacity-checked functions)
attendance             → check-in / check-out (hours computed by the database)
badges                 → badge definitions
volunteer_badges       → badges earned
certificates           → issued certificates (only from verified totals)
event_checkin_secrets  → per-event secret behind the rotating code (no direct access)

storage: avatars       → profile and cover photos (public bucket; each user can only write their own folder)
```

Business rules live in the database, so they hold for any client:
- **Atomic registration** with row locking, so events cannot be over-filled
- **Check-in/out by rotating code** (`scan_attendance`), with a check-in window and check-out capped at the event's end
- **Hours, badges and registration status** maintained by triggers
- **Admin approval** before an organisation owner becomes a coordinator
- **Protected fields**: users cannot change their own role, verification status or organisation approval
- **Leaderboard and stats** from functions that expose only names, photos and totals
- **Profile and cover photos** can only point at a file in the owner's own storage folder, never an outside URL

---

## 🔐 Role System

| Role | How you get it | Capabilities |
|---|---|---|
| `volunteer` | Sign up | Browse, register, check in/out, Smart Matches, badges, certificate |
| `coordinator` | Admin approves your organisation | Manage your organisation's events, show check-in codes, record attendance |
| `admin` | Set in the database | Approve organisations, verify volunteers, manage badges, platform dashboard |

Roles are enforced in the UI (role-guarded routes) **and** in PostgreSQL (RLS policies, triggers and `SECURITY DEFINER` functions).

---

## 📄 License

Proprietary, all rights reserved. No part of this project may be copied, modified or distributed without written permission — see [LICENSE](LICENSE).
