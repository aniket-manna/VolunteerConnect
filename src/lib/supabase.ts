import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Supabase now calls this the "publishable" key; older projects call it the "anon" key. Either works.
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;

/** False when .env is missing; the app then shows setup instructions instead of a blank page. */
export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('your-project')
);

export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl! : 'http://localhost:54321',
  isSupabaseConfigured ? supabaseAnonKey! : 'not-configured'
);

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  role: 'volunteer' | 'coordinator' | 'admin';
  phone?: string;
  college_name?: string;
  location?: string;
  bio?: string;
  avatar_url?: string | null; // storage path in the avatars bucket, see lib/avatar.ts
  cover_url?: string | null; // same, for the wide photo across the top of the profile
  verification_document_url?: string;
  verification_status: 'pending' | 'approved' | 'rejected';
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type Event = {
  id: string;
  organization_id: string;
  title: string;
  description?: string;
  category: string;
  required_skills?: string[];
  location: string;
  start_time: string;
  end_time: string;
  volunteers_needed: number;
  volunteers_registered: number;
  is_recurring: boolean;
  recurrence_pattern?: string;
  status: 'draft' | 'published' | 'ongoing' | 'completed' | 'cancelled';
  qr_code_data?: string;
  created_at: string;
  updated_at: string;
};

export type Organization = {
  id: string;
  name: string;
  type: 'ngo' | 'school' | 'community_center';
  description?: string;
  location?: string;
  contact_email?: string;
  contact_phone?: string;
  coordinator_id?: string;
  logo_url?: string;
  is_verified: boolean;
  created_at: string;
};

export type Badge = {
  id: string;
  name: string;
  description?: string;
  icon: string;
  color: string;
  requirement_type: 'hours' | 'events' | 'skill' | 'special';
  requirement_value: number;
  created_at: string;
};

export type VolunteerBadge = {
  id: string;
  volunteer_id: string;
  badge_id: string;
  earned_at: string;
  notes?: string;
  badge?: Badge;
};

export type RegistrationStatus = 'registered' | 'confirmed' | 'cancelled' | 'completed';

export type AttendanceRecord = {
  id: string;
  event_id: string;
  volunteer_id: string;
  check_in_time: string;
  check_out_time?: string | null;
  hours_completed: number;
  verification_method: 'qr_code' | 'manual' | 'gps';
};

export type VolunteerSummary = Pick<Profile, 'id' | 'full_name' | 'email'>;

export type LeaderboardRow = {
  volunteer_id: string;
  full_name: string;
  college_name: string | null;
  avatar_url: string | null;
  hours: number;
  events: number;
};

export type PlatformStats = {
  volunteers: number;
  organizations: number;
  events_completed: number;
  total_hours: number;
};

/** Shape returned by the JSON RPCs (register_for_event, scan_attendance, ...). */
export type RpcResult<T = Record<string, never>> = { success: boolean; error?: string | null } & Partial<T>;

export type CertificateResult = RpcResult<{
  is_new: boolean;
  certificate_number: string;
  total_hours: number;
  events_completed: number;
  issued_date: string;
}>;

/** Supabase returns a to-one join as an object, but its types sometimes say array. */
export function firstOf<T>(value: T | T[] | null | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}
