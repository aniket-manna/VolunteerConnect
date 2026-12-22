import { useCallback, useEffect, useState } from 'react';
import { Calendar, Users, Clock, TrendingUp, Plus, Edit, Trash2, BarChart3, PieChart, ShieldCheck, ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonStats } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { usePageTitle } from '../hooks/usePageTitle';
import { supabase, Event } from '../lib/supabase';
import { EVENT_CATEGORIES, SKILLS } from '../lib/constants';
import { eventPhase, fromLocalInput, toLocalInput } from '../lib/datetime';
import { motion } from 'framer-motion';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart as RPieChart, Pie, Cell,
} from 'recharts';
import toast from 'react-hot-toast';

const CHART_COLORS = ['#ffffff', '#5fa657', '#d4a017', '#e0685c', '#c3d9f3', '#999999', '#e6e6e6', '#666666'];

export function Dashboard() {
  const { profile } = useAuth();
  usePageTitle('Dashboard');
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalVolunteers: 0, totalEvents: 0, activeEvents: 0, totalHours: 0 });
  const [events, setEvents] = useState<Event[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [hoursData, setHoursData] = useState<{ name: string; hours: number }[]>([]);
  const [categoryData, setCategoryData] = useState<{ name: string; value: number }[]>([]);
  const [pending, setPending] = useState({ orgs: 0, volunteers: 0 });

  const [formData, setFormData] = useState({
    title: '', description: '', category: 'Environment', location: '',
    start_time: '', end_time: '', volunteers_needed: 10, required_skills: [] as string[],
  });

  const loadDashboard = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      if (profile.role === 'admin') {
        const { count: volCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'volunteer');
        const { count: evtCount } = await supabase.from('events').select('*', { count: 'exact', head: true });
        const { count: activeCount } = await supabase.from('events').select('*', { count: 'exact', head: true }).eq('status', 'published');
        const { data: allHours } = await supabase.from('attendance').select('hours_completed');
        const total = allHours?.reduce((a, c) => a + (Number(c.hours_completed) || 0), 0) || 0;
        setStats({ totalVolunteers: volCount || 0, totalEvents: evtCount || 0, activeEvents: activeCount || 0, totalHours: Math.round(total) });
        const { data: allEvents } = await supabase.from('events').select('*').order('start_time', { ascending: false }).limit(50);
        setEvents(allEvents || []);
        const [{ count: pendingOrgs }, { count: pendingVols }] = await Promise.all([
          supabase.from('organizations').select('*', { count: 'exact', head: true }).eq('is_verified', false),
          supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'volunteer').eq('verification_status', 'pending'),
        ]);
        setPending({ orgs: pendingOrgs || 0, volunteers: pendingVols || 0 });
      } else {
        const { data: org } = await supabase.from('organizations').select('*').eq('coordinator_id', profile.id).limit(1).maybeSingle();
        if (org) {
          const { data: orgEvents } = await supabase.from('events').select('*').eq('organization_id', org.id).order('start_time', { ascending: false });
          setEvents(orgEvents || []);
          const activeCount = orgEvents?.filter(e => e.status !== 'cancelled' && eventPhase(e.start_time, e.end_time) !== 'ended').length || 0;
          const { data: attendanceData } = await supabase.from('attendance').select('hours_completed, event:events!inner(organization_id)').eq('event.organization_id', org.id);
          const totalH = attendanceData?.reduce((a, c) => a + (Number(c.hours_completed) || 0), 0) || 0;
          const { count: regCount } = await supabase.from('event_registrations').select('*, event:events!inner(organization_id)', { count: 'exact', head: true }).eq('event.organization_id', org.id).neq('status', 'cancelled');
          setStats({ totalVolunteers: regCount || 0, totalEvents: orgEvents?.length || 0, activeEvents: activeCount, totalHours: Math.round(totalH) });
        }
      }

      // Hours per day for the last 14 calendar days (days with no hours show 0).
      // RLS limits coordinators to their own events' attendance.
      const DAYS_SHOWN = 14;
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() - (DAYS_SHOWN - 1));
      const { data: att } = await supabase
        .from('attendance')
        .select('check_in_time, hours_completed')
        .not('check_out_time', 'is', null)
        .gte('check_in_time', since.toISOString());

      const dayKey = (d: Date) => `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}`;
      const days = new Map<string, number>();
      for (let i = 0; i < DAYS_SHOWN; i++) {
        const d = new Date(since);
        d.setDate(since.getDate() + i);
        days.set(dayKey(d), 0);
      }
      (att || []).forEach(r => {
        const key = dayKey(new Date(r.check_in_time));
        if (days.has(key)) days.set(key, (days.get(key) || 0) + (Number(r.hours_completed) || 0));
      });
      setHoursData(Array.from(days, ([name, hours]) => ({ name, hours: Math.round(hours * 10) / 10 })));
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  useEffect(() => {
    const catMap = new Map<string, number>();
    events.forEach(e => catMap.set(e.category, (catMap.get(e.category) || 0) + 1));
    setCategoryData(Array.from(catMap.entries()).map(([name, value]) => ({ name, value })));
  }, [events]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const start = fromLocalInput(formData.start_time);
    const end = fromLocalInput(formData.end_time);
    if (!start || !end) { toast.error('Please enter a start and end time.'); return; }
    if (end <= start) { toast.error('The event must end after it starts.'); return; }
    if (editingEvent && formData.volunteers_needed < editingEvent.volunteers_registered) {
      toast.error(`${editingEvent.volunteers_registered} volunteers are already registered; capacity cannot be lower.`);
      return;
    }
    // datetime-local values are local time; store them as UTC instants
    const payload = { ...formData, start_time: start, end_time: end };
    setFormLoading(true);
    try {
      const { data: org } = await supabase.from('organizations').select('id').eq('coordinator_id', profile!.id).limit(1).maybeSingle();
      if (!org) { toast.error('Please register an organization first.'); return; }

      if (editingEvent) {
        const { error } = await supabase.from('events').update(payload).eq('id', editingEvent.id);
        if (error) throw error;
        toast.success('Event updated!');
      } else {
        const { error } = await supabase.from('events').insert({ ...payload, organization_id: org.id, status: 'published', volunteers_registered: 0, is_recurring: false });
        if (error) throw error;
        toast.success('Event created!');
      }
      setShowCreateForm(false);
      setEditingEvent(null);
      setFormData({ title: '', description: '', category: 'Environment', location: '', start_time: '', end_time: '', volunteers_needed: 10, required_skills: [] });
      await loadDashboard();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save event');
    } finally {
      setFormLoading(false);
    }
  };

  // Events with registrations are cancelled (so volunteers' history is kept);
  // events nobody has joined can be deleted outright.
  const handleDeleteEvent = async (event: Event) => {
    const hasVolunteers = event.volunteers_registered > 0;
    const question = hasVolunteers
      ? `Cancel "${event.title}"? ${event.volunteers_registered} registered volunteer(s) will no longer see it. Attendance already recorded is kept.`
      : `Delete "${event.title}"? This cannot be undone.`;
    if (!confirm(question)) return;
    try {
      const { error } = hasVolunteers
        ? await supabase.from('events').update({ status: 'cancelled' }).eq('id', event.id)
        : await supabase.from('events').delete().eq('id', event.id);
      if (error) throw error;
      toast.success(hasVolunteers ? 'Event cancelled' : 'Event deleted');
      await loadDashboard();
    } catch { toast.error('Failed to update event'); }
  };

  const startEdit = (event: Event) => {
    setFormData({
      title: event.title, description: event.description || '', category: event.category,
      location: event.location, start_time: toLocalInput(event.start_time), end_time: toLocalInput(event.end_time),
      volunteers_needed: event.volunteers_needed, required_skills: event.required_skills || [],
    });
    setEditingEvent(event);
    setShowCreateForm(true);
  };

  const statCards = [
    { icon: Users, label: profile?.role === 'admin' ? 'Volunteers' : 'Sign-ups', value: stats.totalVolunteers, color: 'text-blue-400', bg: 'bg-blue-900/20' },
    { icon: Calendar, label: 'Total Events', value: stats.totalEvents, color: 'text-emerald-400', bg: 'bg-emerald-900/20' },
    { icon: TrendingUp, label: 'Active', value: stats.activeEvents, color: 'text-amber-400', bg: 'bg-amber-900/20' },
    { icon: Clock, label: 'Total Hours', value: stats.totalHours, color: 'text-purple-400', bg: 'bg-purple-900/20' },
  ];

  if (!profile || (profile.role !== 'coordinator' && profile.role !== 'admin')) {
    return (
      <div className="max-w-4xl mx-auto py-16">
        <EmptyState icon="users" title="Dashboard access restricted" description="This page is available to coordinators and admins." action={<Button onClick={() => navigate('/events')}>Browse Events</Button>} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Dashboard</h1>
          <p className="text-slate-300 mt-1">
            {profile.role === 'admin' ? 'Platform overview' : 'Manage your organization & events'}
          </p>
        </div>
        {profile.role === 'coordinator' && (
          <Button onClick={() => { setShowCreateForm(true); setEditingEvent(null); setFormData({ title: '', description: '', category: 'Environment', location: '', start_time: '', end_time: '', volunteers_needed: 10, required_skills: [] }); }} className="font-semibold">
            <Plus size={18} /> Create Event
          </Button>
        )}
      </div>

      {profile.role === 'admin' && (pending.orgs > 0 || pending.volunteers > 0) && (
        <button onClick={() => navigate('/admin')} className="w-full text-left">
          <Card className="border-amber-800 bg-amber-900/10 hover:shadow-md transition-shadow">
            <CardContent className="py-4 flex items-center gap-4">
              <ShieldCheck className="text-amber-400 flex-shrink-0" size={24} />
              <p className="flex-1 text-sm text-slate-300">
                <span className="font-bold">Waiting for you:</span> {pending.orgs} organisation request{pending.orgs === 1 ? '' : 's'} and {pending.volunteers} volunteer verification{pending.volunteers === 1 ? '' : 's'}.
              </p>
              <span className="text-sm font-semibold text-amber-400 flex items-center gap-1">Review <ArrowRight size={14} /></span>
            </CardContent>
          </Card>
        </button>
      )}

      {/* Stats */}
      {loading ? <SkeletonStats count={4} /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
                <Card>
                  <CardContent className="py-5">
                    <div className="flex items-center gap-4">
                      <div className={`p-3 rounded-xl ${s.bg}`}><Icon className={s.color} size={22} /></div>
                      <div>
                        <p className="text-3xl font-bold text-white">{s.value}</p>
                        <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{s.label}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Charts */}
      {!loading && (hoursData.length > 0 || categoryData.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-6">
          {hoursData.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <BarChart3 size={18} className="text-blue-400" />
                  <h3 className="font-bold text-white">Verified hours, last 14 days</h3>
                </div>
              </CardHeader>
              <CardContent className="pb-6">
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={hoursData}>
                    <defs>
                      <linearGradient id="hoursGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity={0.15} />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#999999' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#999999' }} axisLine={false} tickLine={false} width={30} />
                    <Tooltip contentStyle={{ borderRadius: 0, background: '#141414', border: '1px solid #262626', color: '#e6e6e6', fontSize: 12 }} />
                    <Area type="monotone" dataKey="hours" stroke="#ffffff" strokeWidth={2} fill="url(#hoursGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
          {categoryData.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <PieChart size={18} className="text-purple-400" />
                  <h3 className="font-bold text-white">Events by Category</h3>
                </div>
              </CardHeader>
              <CardContent className="pb-6 flex items-center gap-6">
                <ResponsiveContainer width="50%" height={200}>
                  <RPieChart>
                    <Pie data={categoryData} cx="50%" cy="50%" outerRadius={80} innerRadius={50} dataKey="value" paddingAngle={3} strokeWidth={0}>
                      {categoryData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 0, background: '#141414', border: '1px solid #262626', color: '#e6e6e6', fontSize: 12 }} />
                  </RPieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-2">
                  {categoryData.map((entry, i) => (
                    <div key={entry.name} className="flex items-center gap-2 text-sm">
                      <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span className="text-slate-400 truncate">{entry.name}</span>
                      <span className="ml-auto font-bold text-white">{entry.value}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Create/Edit Form */}
      {showCreateForm && (
        <Card className="border-blue-800 bg-blue-900/10">
          <CardHeader>
            <h2 className="text-xl font-bold text-white">{editingEvent ? 'Edit Event' : 'Create New Event'}</h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateEvent} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">Title *</label>
                  <input required className="w-full px-3 py-2.5 rounded-xl border border-slate-600 bg-slate-800 text-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">Category</label>
                  <select className="w-full px-3 py-2.5 rounded-xl border border-slate-600 bg-slate-800 text-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm" value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })}>
                    {EVENT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">Description</label>
                <textarea rows={3} className="w-full px-3 py-2.5 rounded-xl border border-slate-600 bg-slate-800 text-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm resize-none" value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">Location *</label>
                  <input required className="w-full px-3 py-2.5 rounded-xl border border-slate-600 bg-slate-800 text-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm" value={formData.location} onChange={e => setFormData({ ...formData, location: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">Volunteers Needed</label>
                  <input type="number" min={1} className="w-full px-3 py-2.5 rounded-xl border border-slate-600 bg-slate-800 text-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm" value={formData.volunteers_needed} onChange={e => setFormData({ ...formData, volunteers_needed: parseInt(e.target.value) || 1 })} />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">Start *</label>
                  <input required type="datetime-local" className="w-full px-3 py-2.5 rounded-xl border border-slate-600 bg-slate-800 text-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm" value={formData.start_time} onChange={e => setFormData({ ...formData, start_time: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">End *</label>
                  <input required type="datetime-local" className="w-full px-3 py-2.5 rounded-xl border border-slate-600 bg-slate-800 text-white focus:ring-2 focus:ring-blue-500 focus:outline-none text-sm" value={formData.end_time} onChange={e => setFormData({ ...formData, end_time: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">Required skills <span className="font-normal text-slate-400">(used for Smart Matches)</span></label>
                <div className="flex flex-wrap gap-2">
                  {SKILLS.map(skill => {
                    const on = formData.required_skills.includes(skill);
                    return (
                      <button type="button" key={skill}
                        onClick={() => setFormData({ ...formData, required_skills: on ? formData.required_skills.filter(s => s !== skill) : [...formData.required_skills, skill] })}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${on ? 'bg-blue-600 text-black border-blue-600' : 'bg-slate-800 text-slate-300 border-slate-600 hover:border-blue-400'}`}>
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <Button type="submit" isLoading={formLoading} className="font-semibold">{editingEvent ? 'Update Event' : 'Publish Event'}</Button>
                <Button type="button" variant="outline" onClick={() => { setShowCreateForm(false); setEditingEvent(null); }}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Events List */}
      <Card>
        <CardHeader>
          <h2 className="text-xl font-bold text-white">Events ({events.length})</h2>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <EmptyState icon="calendar" title="No events yet" description={profile.role === 'coordinator' ? 'Create your first event to start recruiting volunteers.' : 'No events on the platform yet.'} />
          ) : (
            <div className="space-y-3">
              {events.map((event, i) => (
                <motion.div key={event.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}
                  className="flex items-center gap-4 p-4 rounded-xl border border-slate-800 hover:bg-slate-800/50 transition-colors group">
                  {(() => {
                    const phase = event.status === 'cancelled' ? 'cancelled' : eventPhase(event.start_time, event.end_time);
                    return <div className={`w-2 h-12 rounded-full flex-shrink-0 ${phase === 'live' ? 'bg-emerald-500' : phase === 'upcoming' ? 'bg-blue-500' : phase === 'cancelled' ? 'bg-red-400' : 'bg-slate-300'}`} />;
                  })()}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-sm text-white truncate">{event.title}</h3>
                    <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                      <span>{new Date(event.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      <span className="truncate">{event.location}</span>
                      {(() => {
                        const phase = event.status === 'cancelled' ? 'cancelled' : eventPhase(event.start_time, event.end_time);
                        const label = { live: 'live now', upcoming: 'upcoming', ended: 'ended', cancelled: 'cancelled' }[phase];
                        const variant = phase === 'live' ? 'success' : phase === 'upcoming' ? 'info' : phase === 'cancelled' ? 'danger' : 'default';
                        return <Badge size="sm" variant={variant}>{label}</Badge>;
                      })()}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-bold text-white">{event.volunteers_registered}/{event.volunteers_needed}</p>
                    <p className="text-[10px] text-slate-400 uppercase">volunteers</p>
                  </div>
                  {profile.role === 'coordinator' && event.status !== 'cancelled' && (
                    <div className="flex gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                      <button title="Edit" onClick={() => startEdit(event)} className="p-2 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-blue-400"><Edit size={16} /></button>
                      <button title={event.volunteers_registered > 0 ? 'Cancel event' : 'Delete event'} onClick={() => handleDeleteEvent(event)} className="p-2 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-red-400"><Trash2 size={16} /></button>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
