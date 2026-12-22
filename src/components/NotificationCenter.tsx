import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, Info, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { supabase, firstOf } from '../lib/supabase';
import { relativeTime } from '../lib/datetime';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'info' | 'warning';
  time: string; // ISO, used for sorting and "2 hours ago"
  link?: string;
}

type Named = { name?: string; title?: string; full_name?: string; start_time?: string; end_time?: string };
const pick = <T extends Named>(v: T | T[] | null | undefined) => firstOf(v);

const DAY = 86_400_000;

/** Builds notifications from live data for the signed-in user's role. */
async function loadNotifications(userId: string, role: string): Promise<Notification[]> {
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const out: Notification[] = [];

  if (role === 'volunteer') {
    const [badges, regs, newEvents] = await Promise.all([
      supabase.from('volunteer_badges').select('id, earned_at, badge:badges(name)').eq('volunteer_id', userId).gte('earned_at', iso(now - 30 * DAY)),
      supabase.from('event_registrations').select('id, event:events(id, title, start_time, end_time)').eq('volunteer_id', userId).in('status', ['registered', 'confirmed']),
      supabase.from('events').select('id, title, location, created_at').eq('status', 'published').gte('created_at', iso(now - 3 * DAY)).gte('start_time', iso(now)).order('created_at', { ascending: false }).limit(3),
    ]);

    (badges.data || []).forEach(b => out.push({
      id: `badge-${b.id}`, type: 'success', time: b.earned_at, link: '/profile',
      title: 'Badge earned', message: `You earned "${pick(b.badge as Named)?.name ?? 'a badge'}". Nice work!`,
    }));

    (regs.data || []).forEach(r => {
      const e = pick(r.event as Named);
      if (!e?.start_time || !e.end_time) return;
      const start = new Date(e.start_time).getTime();
      const end = new Date(e.end_time).getTime();
      if (start <= now && now <= end) {
        out.push({ id: `live-${r.id}`, type: 'info', time: e.start_time, link: '/scan-attendance',
          title: 'Happening now', message: `"${e.title}" has started. Check in with the event code.` });
      } else if (start > now && start - now < 2 * DAY) {
        out.push({ id: `soon-${r.id}`, type: 'warning', time: iso(now), link: '/events',
          title: 'Event reminder', message: `"${e.title}" starts ${relativeTime(e.start_time)}.` });
      }
    });

    (newEvents.data || []).forEach(e => out.push({
      id: `new-${e.id}`, type: 'info', time: e.created_at, link: '/suggestions',
      title: 'New opportunity', message: `"${e.title}" in ${e.location} is open for volunteers.`,
    }));
  }

  if (role === 'coordinator') {
    const { data: orgs } = await supabase.from('organizations').select('id').eq('coordinator_id', userId);
    const orgIds = (orgs || []).map(o => o.id);
    if (orgIds.length > 0) {
      const [regs, soon] = await Promise.all([
        supabase.from('event_registrations')
          .select('id, registered_at, status, volunteer:profiles!event_registrations_volunteer_id_fkey(full_name), event:events!inner(title, organization_id)')
          .in('event.organization_id', orgIds)
          .neq('status', 'cancelled')
          .gte('registered_at', iso(now - 7 * DAY))
          .order('registered_at', { ascending: false })
          .limit(8),
        supabase.from('events').select('id, title, start_time').in('organization_id', orgIds).eq('status', 'published')
          .gte('start_time', iso(now)).lte('start_time', iso(now + DAY)),
      ]);
      (regs.data || []).forEach(r => out.push({
        id: `reg-${r.id}`, type: 'info', time: r.registered_at, link: '/scanner',
        title: 'New registration', message: `${pick(r.volunteer as Named)?.full_name ?? 'A volunteer'} signed up for "${pick(r.event as Named)?.title}".`,
      }));
      (soon.data || []).forEach(e => out.push({
        id: `csoon-${e.id}`, type: 'warning', time: iso(now), link: '/scanner',
        title: 'Event within 24 hours', message: `"${e.title}" starts ${relativeTime(e.start_time)}. Open Attendance to show the check-in code.`,
      }));
    }
  }

  if (role === 'admin') {
    const [orgs, vols] = await Promise.all([
      supabase.from('organizations').select('id, name, created_at').eq('is_verified', false).order('created_at', { ascending: false }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'volunteer').eq('verification_status', 'pending'),
    ]);
    (orgs.data || []).forEach(o => out.push({
      id: `org-${o.id}`, type: 'warning', time: o.created_at, link: '/admin',
      title: 'Organisation awaiting approval', message: `${o.name} wants to join as a partner.`,
    }));
    if (vols.count) out.push({
      id: `vols-${vols.count}`, type: 'info', time: iso(now), link: '/admin',
      title: 'Volunteer verifications', message: `${vols.count} volunteer profile${vols.count === 1 ? '' : 's'} waiting for verification.`,
    });
  }

  return out.sort((a, b) => b.time.localeCompare(a.time)).slice(0, 15);
}

// Read state is a per-browser convenience, so localStorage is enough here.
const readKey = (userId: string) => `vc-read-notifications-${userId}`;
function loadReadIds(userId: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(readKey(userId)) || '[]')); } catch { return new Set(); }
}
function saveReadIds(userId: string, ids: Set<string>) {
  try { localStorage.setItem(readKey(userId), JSON.stringify([...ids].slice(-200))); } catch { /* storage unavailable */ }
}

export function NotificationCenter() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const dropdownRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (!profile) return;
    try {
      setNotifications(await loadNotifications(profile.id, profile.role));
    } catch (e) {
      console.error('Failed to load notifications', e);
    }
  }, [profile]);

  useEffect(() => {
    if (!profile) return;
    setReadIds(loadReadIds(profile.id));
    refresh();
    const id = setInterval(refresh, 60_000);
    return () => clearInterval(id);
  }, [profile, refresh]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) setIsOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsOpen(false); };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const markRead = (ids: string[]) => {
    if (!profile) return;
    const next = new Set(readIds);
    ids.forEach(id => next.add(id));
    setReadIds(next);
    saveReadIds(profile.id, next);
  };

  const unreadCount = notifications.filter(n => !readIds.has(n.id)).length;

  const getIcon = (type: Notification['type']) => {
    switch (type) {
      case 'success': return <Check size={16} className="text-green-400" />;
      case 'warning': return <AlertTriangle size={16} className="text-amber-400" />;
      default: return <Info size={16} className="text-blue-400" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`}
        onClick={() => { setIsOpen(!isOpen); if (!isOpen) refresh(); }}
        className="relative p-2 rounded-md text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-slate-900">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-4 top-16 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80 overflow-hidden z-50 border border-white/15 bg-[#141414] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="font-semibold text-white">Notifications</h3>
              {unreadCount > 0 && (
                <button onClick={() => markRead(notifications.map(n => n.id))} className="text-xs text-blue-400 hover:underline">
                  Mark all as read
                </button>
              )}
            </div>

            <div className="max-h-[min(400px,60vh)] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-sm">You're all caught up</div>
              ) : (
                <div className="divide-y divide-slate-800">
                  {notifications.map((n) => {
                    const unread = !readIds.has(n.id);
                    return (
                      <button
                        key={n.id}
                        onClick={() => { markRead([n.id]); if (n.link) { navigate(n.link); setIsOpen(false); } }}
                        className={`w-full text-left p-4 hover:bg-slate-800/50 transition-colors ${unread ? 'bg-blue-900/10' : ''}`}
                      >
                        <div className="flex gap-3">
                          <div className="mt-0.5 self-start p-1.5 rounded-full bg-slate-800 flex-shrink-0">{getIcon(n.type)}</div>
                          <div className="flex-1 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className={`text-sm font-medium ${unread ? 'text-white' : 'text-slate-400'}`}>{n.title}</p>
                              <span className="text-xs text-slate-400 whitespace-nowrap">{relativeTime(n.time)}</span>
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{n.message}</p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
