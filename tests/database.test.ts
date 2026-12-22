// Database tests: run every migration on a real Postgres (PGlite) and
// check the security rules and business logic as different users.
import { beforeAll, describe, expect, it } from 'vitest';
import { addUser, as, createDb, Db, errorOf, one, rpc, sqlFile } from './supabaseStub';

type Res = { success: boolean; error?: string; action?: string; code?: string; is_new?: boolean; [k: string]: unknown };

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const COORD = '00000000-0000-4000-8000-0000000000c0';
const VOL_A = '00000000-0000-4000-8000-00000000000a';
const VOL_B = '00000000-0000-4000-8000-00000000000b';
const NEWBIE = '00000000-0000-4000-8000-00000000000e';
const ORG = '10000000-0000-4000-8000-000000000001';
const ev = (n: number) => `e0000000-0000-4000-8000-00000000000${n}`;
const NOW = ev(1), FULL = ev(2), LATER = ev(3), CAPPED = ev(4), MANUAL = ev(5), DRAFT = ev(6);

let db: Db;

async function codeFor(eventId: string, uid = COORD) {
  const r = await rpc<Res>(db, uid, `get_event_checkin_code('${eventId}')`);
  expect(r.success).toBe(true);
  return r.code as string;
}

beforeAll(async () => {
  db = await createDb();
  for (const [id, email] of [[ADMIN, 'admin@t.test'], [COORD, 'coord@t.test'], [VOL_A, 'a@t.test'], [VOL_B, 'b@t.test'], [NEWBIE, 'n@t.test']]) {
    await addUser(db, id, email);
  }
  await db.exec(`
    UPDATE profiles SET role = 'admin' WHERE id = '${ADMIN}';
    INSERT INTO organizations (id, name, type, coordinator_id, is_verified) VALUES ('${ORG}', 'Org', 'ngo', '${COORD}', true);
    INSERT INTO events (id, organization_id, title, category, location, start_time, end_time, volunteers_needed, status) VALUES
      ('${NOW}',    '${ORG}', 'Now',    'Health', 'X', now() - interval '3 hours', now() + interval '1 hour', 10, 'published'),
      ('${FULL}',   '${ORG}', 'Full',   'Health', 'X', now() - interval '1 hour',  now() + interval '1 hour', 1,  'published'),
      ('${LATER}',  '${ORG}', 'Later',  'Health', 'X', now() + interval '5 hours', now() + interval '7 hours', 10, 'published'),
      ('${CAPPED}', '${ORG}', 'Capped', 'Health', 'X', now() - interval '3 hours', now() + interval '1 hour', 10, 'published'),
      ('${MANUAL}', '${ORG}', 'Manual', 'Health', 'X', now() - interval '5 hours', now() - interval '1 hour', 10, 'published'),
      ('${DRAFT}',  '${ORG}', 'Draft',  'Health', 'X', now() - interval '1 hour',  now() + interval '1 hour', 10, 'draft');
  `);
});

describe('migrations', () => {
  it('re-applying 03 to 06 is safe', async () => {
    await db.exec(sqlFile('migrations/03_secure_attendance_and_certificates.sql'));
    await db.exec(sqlFile('migrations/04_admin_privacy_and_rotating_codes.sql'));
    await db.exec(sqlFile('migrations/05_profile_photos.sql'));
    await db.exec(sqlFile('migrations/06_profile_covers.sql'));
    // 03 recreates the old uuid version; 04 must remove it again
    const r = await one<{ n: number }>(db, `SELECT count(*)::int n FROM pg_proc WHERE proname = 'scan_attendance'`);
    expect(r.n).toBe(1);
  });

  it('new sign-ups get a volunteer profile', async () => {
    const p = await one<{ role: string; verification_status: string }>(db, `SELECT role, verification_status FROM profiles WHERE id = '${NEWBIE}'`);
    expect(p).toEqual({ role: 'volunteer', verification_status: 'pending' });
  });
});

describe('profiles: privacy and protected fields', () => {
  it('a volunteer sees only their own profile', async () => {
    const rows = await as<{ id: string }>(db, VOL_A, `SELECT id FROM profiles`);
    expect(rows.map(r => r.id)).toEqual([VOL_A]);
  });

  it('admins and coordinators can see volunteer profiles', async () => {
    expect((await as(db, ADMIN, `SELECT id FROM profiles`)).length).toBe(5);
    expect((await as(db, COORD, `SELECT id FROM profiles`)).length).toBe(5);
  });

  it('anonymous visitors see no profiles', async () => {
    expect(await as(db, null, `SELECT id FROM profiles`)).toEqual([]);
  });

  it('a volunteer cannot make themselves admin or verified', async () => {
    await as(db, VOL_A, `UPDATE profiles SET role = 'admin', verification_status = 'approved', bio = 'hi' WHERE id = '${VOL_A}'`);
    const p = await one<{ role: string; verification_status: string; bio: string }>(db, `SELECT role, verification_status, bio FROM profiles WHERE id = '${VOL_A}'`);
    expect(p).toEqual({ role: 'volunteer', verification_status: 'pending', bio: 'hi' });
  });

  it('a volunteer cannot edit someone else', async () => {
    await as(db, VOL_A, `UPDATE profiles SET bio = 'hacked' WHERE id = '${VOL_B}'`);
    expect((await one<{ bio: string | null }>(db, `SELECT bio FROM profiles WHERE id = '${VOL_B}'`)).bio).toBeNull();
  });

  it('an admin can verify a volunteer', async () => {
    await as(db, ADMIN, `UPDATE profiles SET verification_status = 'approved' WHERE id = '${VOL_B}'`);
    expect((await one<{ s: string }>(db, `SELECT verification_status s FROM profiles WHERE id = '${VOL_B}'`)).s).toBe('approved');
  });
});

describe('profile photos', () => {
  const upload = (uid: string, name: string) =>
    errorOf(db, uid, `INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', '${name}')`);

  it('a user can upload into their own folder only', async () => {
    expect(await upload(VOL_A, `${VOL_A}/me.jpg`)).toBeNull();
    expect(await upload(VOL_A, `${VOL_B}/me.jpg`)).toMatch(/row-level security/);
    expect(await upload(VOL_A, `me.jpg`)).toMatch(/row-level security/);
    expect(await errorOf(db, null, `INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', '${VOL_A}/x.jpg')`)).toMatch(/row-level security/);
  });

  it("a user cannot delete or overwrite someone else's photo", async () => {
    expect(await upload(VOL_B, `${VOL_B}/me.jpg`)).toBeNull();
    await as(db, VOL_A, `DELETE FROM storage.objects WHERE name = '${VOL_B}/me.jpg'`);
    await as(db, VOL_A, `UPDATE storage.objects SET name = '${VOL_A}/stolen.jpg' WHERE name = '${VOL_B}/me.jpg'`);
    expect((await one<{ n: number }>(db, `SELECT count(*)::int n FROM storage.objects WHERE name = '${VOL_B}/me.jpg'`)).n).toBe(1);
  });

  it('the profile can only point at a file in its own folder', async () => {
    await as(db, VOL_A, `UPDATE profiles SET avatar_url = '${VOL_A}/me.jpg' WHERE id = '${VOL_A}'`);
    expect((await one<{ a: string }>(db, `SELECT avatar_url a FROM profiles WHERE id = '${VOL_A}'`)).a).toBe(`${VOL_A}/me.jpg`);
    for (const bad of ['https://tracker.example/pixel.gif', `${VOL_B}/me.jpg`, `${VOL_A}/../${VOL_B}/me.jpg`]) {
      expect(await errorOf(db, VOL_A, `UPDATE profiles SET avatar_url = '${bad}' WHERE id = '${VOL_A}'`)).toMatch(/profiles_avatar_path_check/);
    }
  });

  it('the cover photo follows the same own-folder rule', async () => {
    await as(db, VOL_A, `UPDATE profiles SET cover_url = '${VOL_A}/cover-1.jpg' WHERE id = '${VOL_A}'`);
    expect((await one<{ c: string }>(db, `SELECT cover_url c FROM profiles WHERE id = '${VOL_A}'`)).c).toBe(`${VOL_A}/cover-1.jpg`);
    for (const bad of ['https://tracker.example/pixel.gif', `${VOL_B}/cover-1.jpg`, `${VOL_A}/../${VOL_B}/cover-1.jpg`]) {
      expect(await errorOf(db, VOL_A, `UPDATE profiles SET cover_url = '${bad}' WHERE id = '${VOL_A}'`)).toMatch(/profiles_cover_path_check/);
    }
  });
});

describe('organisations: admin approval', () => {
  const REQ = '10000000-0000-4000-8000-0000000000f1';

  it('cannot register an organisation for someone else', async () => {
    const e = await errorOf(db, VOL_A, `INSERT INTO organizations (name, type, coordinator_id) VALUES ('X', 'ngo', '${VOL_B}')`);
    expect(e).toMatch(/row-level security/);
  });

  it('a self-registered organisation starts unverified and the owner stays a volunteer', async () => {
    await as(db, NEWBIE, `INSERT INTO organizations (id, name, type, coordinator_id, is_verified) VALUES ('${REQ}', 'Mine', 'ngo', '${NEWBIE}', true)`);
    const o = await one<{ v: boolean }>(db, `SELECT is_verified v FROM organizations WHERE id = '${REQ}'`);
    expect(o.v).toBe(false);
    expect((await one<{ role: string }>(db, `SELECT role FROM profiles WHERE id = '${NEWBIE}'`)).role).toBe('volunteer');
  });

  it('the owner cannot approve their own organisation', async () => {
    await as(db, NEWBIE, `UPDATE organizations SET is_verified = true WHERE id = '${REQ}'`);
    expect((await one<{ v: boolean }>(db, `SELECT is_verified v FROM organizations WHERE id = '${REQ}'`)).v).toBe(false);
  });

  it('an unapproved organisation cannot create events', async () => {
    const e = await errorOf(db, NEWBIE, `INSERT INTO events (organization_id, title, category, location, start_time, end_time) VALUES ('${REQ}', 'T', 'Health', 'X', now(), now() + interval '1 hour')`);
    expect(e).toMatch(/row-level security/);
  });

  it('admin approval promotes the owner to coordinator', async () => {
    await as(db, ADMIN, `UPDATE organizations SET is_verified = true WHERE id = '${REQ}'`);
    expect((await one<{ role: string }>(db, `SELECT role FROM profiles WHERE id = '${NEWBIE}'`)).role).toBe('coordinator');
    await as(db, NEWBIE, `INSERT INTO events (organization_id, title, category, location, start_time, end_time, status) VALUES ('${REQ}', 'Mine', 'Health', 'X', now() + interval '1 day', now() + interval '25 hours', 'published')`);
    expect((await one<{ n: number }>(db, `SELECT count(*)::int n FROM events WHERE organization_id = '${REQ}'`)).n).toBe(1);
  });
});

describe('registration', () => {
  it('cannot register or cancel for someone else', async () => {
    expect((await rpc<Res>(db, VOL_A, `register_for_event('${LATER}', '${VOL_B}')`)).error).toBe('forbidden');
    expect((await rpc<Res>(db, VOL_A, `unregister_from_event('${LATER}', '${VOL_B}')`)).error).toBe('forbidden');
  });

  it('cannot insert a registration directly', async () => {
    expect(await errorOf(db, VOL_A, `INSERT INTO event_registrations (event_id, volunteer_id) VALUES ('${FULL}', '${VOL_A}')`)).toMatch(/row-level security/);
  });

  it('cannot register for a draft event', async () => {
    expect((await rpc<Res>(db, VOL_A, `register_for_event('${DRAFT}', '${VOL_A}')`)).error).toBe('event_not_found');
  });

  it('register, reject duplicate, cancel, re-register keeps the counter right', async () => {
    expect((await rpc<Res>(db, VOL_A, `register_for_event('${LATER}', '${VOL_A}')`)).success).toBe(true);
    expect((await rpc<Res>(db, VOL_A, `register_for_event('${LATER}', '${VOL_A}')`)).error).toBe('already_registered');
    expect((await rpc<Res>(db, VOL_A, `unregister_from_event('${LATER}', '${VOL_A}')`)).success).toBe(true);
    expect((await rpc<Res>(db, VOL_A, `register_for_event('${LATER}', '${VOL_A}')`)).success).toBe(true);
    expect((await one<{ n: number }>(db, `SELECT volunteers_registered n FROM events WHERE id = '${LATER}'`)).n).toBe(1);
  });
});

describe('attendance with rotating codes', () => {
  it('volunteers cannot write attendance directly', async () => {
    const e = await errorOf(db, VOL_A, `INSERT INTO attendance (event_id, volunteer_id, check_in_time, check_out_time) VALUES ('${NOW}', '${VOL_A}', now() - interval '100 hours', now())`);
    expect(e).toMatch(/row-level security/);
  });

  it('only the event coordinator or an admin can get the code', async () => {
    expect((await rpc<Res>(db, VOL_A, `get_event_checkin_code('${NOW}')`)).error).toBe('forbidden');
    expect((await rpc<Res>(db, NEWBIE, `get_event_checkin_code('${NOW}')`)).error).toBe('forbidden');
    expect((await rpc<Res>(db, ADMIN, `get_event_checkin_code('${NOW}')`)).success).toBe(true);
    const code = await codeFor(NOW);
    expect(code).toMatch(/^[0-9A-F]{6}$/);
  });

  it('volunteers cannot read the secret behind the code', async () => {
    expect(await as(db, VOL_A, `SELECT * FROM event_checkin_secrets`)).toEqual([]);
  });

  it('the old static QR (event id) and wrong codes are rejected', async () => {
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('${NOW}')`)).error).toBe('invalid_code');
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('ZZZZZZ')`)).error).toBe('invalid_code');
  });

  it('a code from 5 minutes ago no longer works', async () => {
    const old = await one<{ c: string }>(db, `SELECT checkin_code(secret, event_id, current_checkin_window() - 5) c FROM event_checkin_secrets WHERE event_id = '${NOW}'`);
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('${old.c}')`)).error).toBe('invalid_code');
  });

  it('check in, check out, then reject a third scan', async () => {
    const code = await codeFor(NOW);
    const r1 = await rpc<Res>(db, VOL_A, `scan_attendance('${code.toLowerCase()}')`);
    expect(r1).toMatchObject({ success: true, action: 'checked_in' });
    expect((await one<{ n: number }>(db, `SELECT volunteers_registered n FROM events WHERE id = '${NOW}'`)).n).toBe(1);

    // the volunteer tries to back-date their check-in: no effect
    await as(db, VOL_A, `UPDATE attendance SET check_in_time = now() - interval '100 hours' WHERE volunteer_id = '${VOL_A}'`);
    expect((await one<{ ok: boolean }>(db, `SELECT check_in_time > now() - interval '1 minute' ok FROM attendance WHERE volunteer_id = '${VOL_A}' AND event_id = '${NOW}'`)).ok).toBe(true);

    await db.exec(`UPDATE attendance SET check_in_time = now() - interval '2 hours' WHERE volunteer_id = '${VOL_A}' AND event_id = '${NOW}'`);
    expect(await rpc<Res>(db, VOL_A, `scan_attendance('${code}')`)).toMatchObject({ success: true, action: 'checked_out' });
    expect(Number((await one<{ h: string }>(db, `SELECT hours_completed h FROM attendance WHERE volunteer_id = '${VOL_A}' AND event_id = '${NOW}'`)).h)).toBe(2);
    expect((await one<{ s: string }>(db, `SELECT status s FROM event_registrations WHERE volunteer_id = '${VOL_A}' AND event_id = '${NOW}'`)).s).toBe('completed');
    expect((await one<{ n: number }>(db, `SELECT count(*)::int n FROM volunteer_badges vb JOIN badges b ON b.id = vb.badge_id WHERE vb.volunteer_id = '${VOL_A}' AND b.name = 'First Step'`)).n).toBe(1);
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('${code}')`)).error).toBe('already_completed');
  });

  it('check-in respects capacity', async () => {
    expect((await rpc<Res>(db, VOL_B, `register_for_event('${FULL}', '${VOL_B}')`)).success).toBe(true);
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('${await codeFor(FULL)}')`)).error).toBe('event_full');
  });

  it('check-in more than an hour early is rejected', async () => {
    await codeFor(LATER);
    // LATER starts in 5 hours, outside the code lookup window, so its code is unknown yet
    const c = await one<{ c: string }>(db, `SELECT checkin_code(secret, event_id, current_checkin_window()) c FROM event_checkin_secrets WHERE event_id = '${LATER}'`);
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('${c.c}')`)).error).toBe('invalid_code');
  });

  it('a late check-out is capped at the event end', async () => {
    const code = await codeFor(CAPPED);
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('${code}')`)).success).toBe(true);
    await db.exec(`
      UPDATE events SET end_time = now() - interval '30 minutes' WHERE id = '${CAPPED}';
      UPDATE attendance SET check_in_time = now() - interval '2 hours' WHERE volunteer_id = '${VOL_A}' AND event_id = '${CAPPED}';`);
    expect((await rpc<Res>(db, VOL_A, `scan_attendance('${code}')`)).action).toBe('checked_out');
    expect(Number((await one<{ h: string }>(db, `SELECT hours_completed h FROM attendance WHERE volunteer_id = '${VOL_A}' AND event_id = '${CAPPED}'`)).h)).toBe(1.5);
  });

  it('manual entries by the coordinator get real hours, badges and completion', async () => {
    await db.exec(`INSERT INTO event_registrations (event_id, volunteer_id) VALUES ('${MANUAL}', '${VOL_B}')`);
    await as(db, COORD, `INSERT INTO attendance (event_id, volunteer_id, check_in_time, check_out_time, verification_method, hours_completed)
      VALUES ('${MANUAL}', '${VOL_B}', now() - interval '4 hours', now() - interval '1 hour', 'manual', 999)`);
    expect(Number((await one<{ h: string }>(db, `SELECT hours_completed h FROM attendance WHERE volunteer_id = '${VOL_B}' AND event_id = '${MANUAL}'`)).h)).toBe(3);
    expect((await one<{ n: number }>(db, `SELECT count(*)::int n FROM volunteer_badges WHERE volunteer_id = '${VOL_B}'`)).n).toBe(1);
    expect((await one<{ s: string }>(db, `SELECT status s FROM event_registrations WHERE volunteer_id = '${VOL_B}' AND event_id = '${MANUAL}'`)).s).toBe('completed');

    await as(db, COORD, `UPDATE attendance SET check_in_time = now() - interval '5 hours' WHERE volunteer_id = '${VOL_B}' AND event_id = '${MANUAL}'`);
    expect(Number((await one<{ h: string }>(db, `SELECT hours_completed h FROM attendance WHERE volunteer_id = '${VOL_B}' AND event_id = '${MANUAL}'`)).h)).toBe(4);

    const e = await errorOf(db, COORD, `UPDATE attendance SET check_out_time = check_in_time - interval '1 hour' WHERE volunteer_id = '${VOL_B}' AND event_id = '${MANUAL}'`);
    expect(e).toMatch(/before check-in/);
  });
});

describe('certificates', () => {
  it('cannot be inserted directly by volunteers or coordinators', async () => {
    for (const uid of [VOL_A, COORD]) {
      const e = await errorOf(db, uid, `INSERT INTO certificates (volunteer_id, certificate_number, total_hours, events_completed) VALUES ('${VOL_A}', 'FAKE-${uid}', 500, 50)`);
      expect(e).toMatch(/row-level security/);
    }
  });

  it('are issued from real totals, and reused while totals are unchanged', async () => {
    expect((await rpc<Res>(db, NEWBIE, `issue_certificate()`)).error).toBe('no_hours');
    const first = await rpc<Res>(db, VOL_A, `issue_certificate()`);
    expect(first).toMatchObject({ success: true, is_new: true, total_hours: 3.5, events_completed: 2 });
    const again = await rpc<Res>(db, VOL_A, `issue_certificate()`);
    expect(again).toMatchObject({ is_new: false, certificate_number: first.certificate_number });
  });
});

describe('leaderboard and stats', () => {
  it('a volunteer sees everyone on the leaderboard, with names and totals only', async () => {
    const rows = await as<{ r: Record<string, unknown> }>(db, VOL_A, `SELECT row_to_json(l) r FROM get_leaderboard(10) l`);
    const board = rows.map(x => x.r);
    expect(board.map(b => b.volunteer_id)).toEqual([VOL_B, VOL_A]);
    expect(Object.keys(board[0]).sort()).toEqual(['avatar_url', 'college_name', 'events', 'full_name', 'hours', 'volunteer_id']);
  });

  it('anonymous visitors get nothing', async () => {
    expect(await as(db, null, `SELECT * FROM get_leaderboard(10)`)).toEqual([]);
    expect((await rpc(db, null, `get_platform_stats()`))).toBeNull();
  });

  it('platform stats add up', async () => {
    const s = await rpc<Record<string, number>>(db, VOL_A, `get_platform_stats()`);
    expect(s).toMatchObject({ events_completed: 3, total_hours: 7.5, organizations: 2 });
  });
});

describe('demo seed', () => {
  it('loads, and can be re-run to reset the demo', async () => {
    const seeded = await createDb({ seed: true });
    await seeded.exec(sqlFile('seed_demo.sql'));
    const counts = await one<Record<string, number>>(seeded, `SELECT
      (SELECT count(*)::int FROM profiles WHERE email LIKE '%@example.com') users,
      (SELECT count(*)::int FROM organizations WHERE NOT is_verified) pending_orgs,
      (SELECT count(*)::int FROM events) events,
      (SELECT count(*)::int FROM volunteer_badges) badges`);
    expect(counts).toMatchObject({ users: 9, pending_orgs: 1, events: 12 });
    expect(counts.badges).toBeGreaterThan(5);

    const aarav = 'd0000000-0000-4000-8000-000000000004';
    const roles = await seeded.query<{ email: string; role: string }>(`SELECT email, role FROM profiles WHERE role <> 'volunteer' ORDER BY email`);
    expect(roles.rows).toEqual([
      { email: 'admin@example.com', role: 'admin' },
      { email: 'coordinator2@example.com', role: 'coordinator' },
      { email: 'coordinator@example.com', role: 'coordinator' },
    ]);
    const hours = await one<{ h: string }>(seeded, `SELECT sum(hours_completed) h FROM attendance WHERE volunteer_id = '${aarav}'`);
    expect(Number(hours.h)).toBe(13.5);

    // the "happening now" event accepts a check-in from Aarav with the coordinator's code
    const coord = 'd0000000-0000-4000-8000-000000000002';
    const food = 'e0000000-0000-4000-8000-000000000006';
    const code = (await rpc<Res>(seeded, coord, `get_event_checkin_code('${food}')`)).code;
    expect(await rpc<Res>(seeded, aarav, `scan_attendance('${code}')`)).toMatchObject({ success: true, action: 'checked_in' });
  });

  it('the one-file setup (setup_demo.sql) works on an empty project', async () => {
    const fresh = await createDb({ migrate: false });
    await fresh.exec(sqlFile('setup_demo.sql'));
    const n = await one<{ n: number }>(fresh, `SELECT count(*)::int n FROM profiles WHERE email LIKE '%@example.com'`);
    expect(n.n).toBe(9);
  });
});
