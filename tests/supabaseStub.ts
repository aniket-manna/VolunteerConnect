// Spins up an in-memory Postgres (PGlite) that imitates the parts of
// Supabase the migrations rely on: the auth schema, auth.uid(), the
// anon/authenticated roles, pgcrypto in the extensions schema, the
// storage buckets/objects tables (with RLS on, as in Supabase), and
// Supabase's default EXECUTE grants on new functions.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SUPABASE_DIR = fileURLToPath(new URL('../supabase', import.meta.url));

export const MIGRATIONS = [
  'migrations/01_schema.sql',
  'migrations/02_functions_and_triggers.sql',
  'migrations/03_secure_attendance_and_certificates.sql',
  'migrations/04_admin_privacy_and_rotating_codes.sql',
  'migrations/05_profile_photos.sql',
  'migrations/06_profile_covers.sql',
];

export function sqlFile(path: string) {
  return readFileSync(join(SUPABASE_DIR, path), 'utf8');
}

export async function createDb({ seed = false, migrate = true } = {}) {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE SCHEMA auth;
    CREATE SCHEMA extensions;
    CREATE TABLE auth.users (
      instance_id uuid, id uuid PRIMARY KEY, aud text, role text, email text,
      encrypted_password text, email_confirmed_at timestamptz,
      raw_app_meta_data jsonb, raw_user_meta_data jsonb,
      created_at timestamptz, updated_at timestamptz,
      confirmation_token text, email_change text, email_change_token_new text, recovery_token text
    );
    CREATE TABLE auth.identities (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id text, user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
      identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz
    );
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    -- pgcrypto stand-ins (only the seed uses them, to hash demo passwords)
    CREATE FUNCTION extensions.gen_salt(text) RETURNS text LANGUAGE sql AS $$ SELECT 'salt' $$;
    CREATE FUNCTION extensions.crypt(text, text) RETURNS text LANGUAGE sql AS $$ SELECT md5($1 || $2) $$;
    -- Supabase Storage tables and helper (only the columns the migrations use)
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets (
      id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false,
      file_size_limit bigint, allowed_mime_types text[]
    );
    CREATE TABLE storage.objects (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id),
      name text NOT NULL, owner uuid DEFAULT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    );
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
      $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    GRANT USAGE ON SCHEMA storage TO anon, authenticated;
    GRANT ALL ON storage.objects TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION storage.foldername(text) TO anon, authenticated;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
    -- Supabase default privileges: new tables/functions in public are granted to both roles
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
  `);
  if (migrate) for (const file of MIGRATIONS) await db.exec(sqlFile(file));
  // Supabase grants these by default on everything in public
  await db.exec(`
    GRANT USAGE ON SCHEMA public TO anon, authenticated;
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
  `);
  if (seed) await db.exec(sqlFile('seed_demo.sql'));
  return db;
}

export type Db = Awaited<ReturnType<typeof createDb>>;

/** Run SQL as a signed-in user (RLS applies). uid = null runs as anon. */
export async function as<T = Record<string, unknown>>(db: Db, uid: string | null, sql: string) {
  const role = uid ? 'authenticated' : 'anon';
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.jwt.claim.sub', '${uid ?? ''}', false);`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`);
  }
}

export async function rpc<T = Record<string, unknown>>(db: Db, uid: string | null, call: string): Promise<T> {
  const rows = await as<{ r: T }>(db, uid, `SELECT ${call} AS r`);
  return rows[0].r;
}

export async function errorOf(db: Db, uid: string | null, sql: string) {
  try {
    await as(db, uid, sql);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

export async function one<T = Record<string, unknown>>(db: Db, sql: string): Promise<T> {
  return (await db.query<T>(sql)).rows[0];
}

/** Create a user the way Supabase sign-up does (the trigger makes the profile). */
export async function addUser(db: Db, id: string, email: string) {
  await db.query(`INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, '{}')`, [id, email]);
}
