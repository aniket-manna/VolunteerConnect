import { useCallback, useEffect, useState, useMemo } from 'react';
import { Calendar, MapPin, Clock, Users, Search, QrCode, XCircle, Timer } from 'lucide-react';
import { Card, CardContent, CardHeader, CardFooter } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonCard } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { Modal } from '../components/ui/Modal';
import { QRCodeGenerator } from '../components/attendance/QRCodeGenerator';
import { supabase, Event, Organization } from '../lib/supabase';
import { eventPhase } from '../lib/datetime';
import { EVENT_CATEGORIES } from '../lib/constants';
import { categoryPhoto } from '../lib/media';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

interface EventWithOrg extends Event {
  organization?: Organization;
}

function Countdown({ targetDate }: { targetDate: string }) {
  const [timeLeft, setTimeLeft] = useState('');
  useEffect(() => {
    const update = () => {
      const diff = new Date(targetDate).getTime() - Date.now();
      if (diff <= 0) { setTimeLeft('Started'); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      if (h > 24) { setTimeLeft(`${Math.floor(h / 24)}d ${h % 24}h`); }
      else { setTimeLeft(`${h}h ${m}m`); }
    };
    update();
    const interval = setInterval(update, 60000);
    return () => clearInterval(interval);
  }, [targetDate]);
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-400 bg-amber-900/20 px-2 py-1 rounded-full">
      <Timer size={12} />
      {timeLeft}
    </span>
  );
}

export function Events() {
  const { profile } = useAuth();
  usePageTitle('Events');
  const [events, setEvents] = useState<EventWithOrg[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [selectedQREvent, setSelectedQREvent] = useState<EventWithOrg | null>(null);
  const [detailEvent, setDetailEvent] = useState<EventWithOrg | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [registeredEventIds, setRegisteredEventIds] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<'all' | 'mine'>('all');

  const isVolunteer = profile?.role === 'volunteer';

  const loadRegistrations = useCallback(async () => {
    if (!profile) return;
    const { data } = await supabase.from('event_registrations').select('event_id').eq('volunteer_id', profile.id).in('status', ['registered', 'confirmed']);
    if (data) setRegisteredEventIds(new Set(data.map(r => r.event_id)));
  }, [profile]);

  // Upcoming events and events happening right now (not yet ended)
  const loadEvents = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('events')
      .select('*, organization:organizations(*)')
      .in('status', ['published', 'ongoing'])
      .gte('end_time', new Date().toISOString())
      .order('start_time', { ascending: true });
    if (error) toast.error('Failed to load events');
    setEvents((data || []) as EventWithOrg[]);
    setLoading(false);
  }, []);

  useEffect(() => { loadEvents(); loadRegistrations(); }, [loadEvents, loadRegistrations]);

  const filteredEvents = useMemo(() => {
    let filtered = [...events];
    if (tab === 'mine') filtered = filtered.filter(e => registeredEventIds.has(e.id));
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      filtered = filtered.filter(e => e.title.toLowerCase().includes(q) || e.description?.toLowerCase().includes(q) || e.location.toLowerCase().includes(q));
    }
    if (selectedCategory !== 'All') filtered = filtered.filter(e => e.category === selectedCategory);
    const now = new Date();
    if (dateFilter === 'today') { const t = new Date(now); t.setDate(t.getDate() + 1); filtered = filtered.filter(e => new Date(e.start_time) < t); }
    else if (dateFilter === 'week') { const t = new Date(now); t.setDate(t.getDate() + 7); filtered = filtered.filter(e => new Date(e.start_time) < t); }
    else if (dateFilter === 'month') { const t = new Date(now); t.setMonth(t.getMonth() + 1); filtered = filtered.filter(e => new Date(e.start_time) < t); }
    return filtered;
  }, [events, searchTerm, selectedCategory, dateFilter, tab, registeredEventIds]);

  const handleRegister = async (eventId: string) => {
    if (!profile) return;
    setActionLoadingId(eventId);
    try {
      const { data, error } = await supabase.rpc('register_for_event', { p_event_id: eventId, p_volunteer_id: profile.id });
      if (error) throw error;
      if (data && !data.success) {
        toast.error(data.error === 'already_registered' ? 'Already registered.' : data.error === 'event_full' ? 'Event is full.' : 'Could not register.');
        return;
      }
      setRegisteredEventIds(prev => new Set(prev).add(eventId));
      await loadEvents();
      toast.success('🎉 Successfully registered!');
    } catch { toast.error('Failed to register.'); }
    finally { setActionLoadingId(null); }
  };

  const handleUnregister = async (eventId: string) => {
    if (!profile) return;
    setActionLoadingId(eventId);
    try {
      const { data, error } = await supabase.rpc('unregister_from_event', { p_event_id: eventId, p_volunteer_id: profile.id });
      if (error) throw error;
      if (data && !data.success) { toast.error('Could not cancel.'); return; }
      setRegisteredEventIds(prev => { const n = new Set(prev); n.delete(eventId); return n; });
      await loadEvents();
      toast.success('Registration cancelled.');
    } catch { toast.error('Failed to cancel.'); }
    finally { setActionLoadingId(null); }
  };

  const isStartingSoon = (date: string) => {
    const diff = new Date(date).getTime() - Date.now();
    return diff > 0 && diff < 86400000;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">Events</h1>
          <p className="text-slate-300 mt-1">Browse and register for volunteer opportunities</p>
        </div>
        {isVolunteer && <div className="flex bg-slate-800 rounded-xl p-1">
          {(['all', 'mine'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all ${tab === t ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-400'}`}>
              {t === 'all' ? 'All Events' : `My Events (${registeredEventIds.size})`}
            </button>
          ))}
        </div>}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="py-5">
          <div className="flex flex-col md:flex-row gap-4 mb-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input type="text" placeholder="Search events..." className="w-full pl-10 pr-4 py-2.5 border border-white/15 bg-black/30 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
            <select className="px-4 py-2.5 border border-white/15 bg-black/30 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" value={dateFilter} onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}>
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            {['All', ...EVENT_CATEGORIES].map(cat => (
              <button key={cat} onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${selectedCategory === cat ? 'bg-white text-black' : 'border border-white/15 text-slate-300 hover:border-white/40'}`}>
                {cat}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <p className="text-sm text-slate-300 font-medium">{filteredEvents.length} event{filteredEvents.length !== 1 ? 's' : ''}</p>

      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : filteredEvents.length === 0 ? (
        <Card>
          <EmptyState icon={tab === 'mine' ? 'calendar' : 'search'} title={tab === 'mine' ? "You haven't registered for any events" : "No events found"} description={tab === 'mine' ? 'Browse all events to find opportunities that match your skills.' : 'Try adjusting your filters or check back later.'} action={tab === 'mine' ? <Button onClick={() => setTab('all')}>Browse All Events</Button> : undefined} />
        </Card>
      ) : (
        <motion.div layout className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence>
            {filteredEvents.map((event, i) => {
              const spotsLeft = event.volunteers_needed - event.volunteers_registered;
              const isFull = spotsLeft <= 0;
              const isAlmostFull = spotsLeft <= 3 && spotsLeft > 0;
              const isRegistered = registeredEventIds.has(event.id);
              const soon = isStartingSoon(event.start_time);
              const live = eventPhase(event.start_time, event.end_time) === 'live';

              return (
                <motion.div key={event.id} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ delay: i * 0.03 }}>
                  <Card hover className={`group flex flex-col h-full relative ${isRegistered ? 'ring-2 ring-blue-500/30' : ''}`}>
                    {isRegistered && (
                      <div className="absolute top-3 right-3 z-10">
                        <Badge variant="info" size="sm">✓ Registered</Badge>
                      </div>
                    )}
                    <div className="cursor-pointer" onClick={() => setDetailEvent(event)}>
                      <div className="relative h-40 overflow-hidden">
                        <img src={categoryPhoto(event.category)} alt="" loading="lazy" className="h-full w-full object-cover brightness-[.8] transition-transform duration-700 group-hover:scale-105" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      </div>
                      <CardHeader className="space-y-2 pb-2">
                        <div className="flex items-start justify-between gap-2 pr-20">
                          <h3 className="font-bold text-white line-clamp-2">{event.title}</h3>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant={isAlmostFull ? 'warning' : 'default'} size="sm">{event.category}</Badge>
                          {live && <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-900/20 px-2 py-1 rounded-full"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />Live now</span>}
                          {soon && <Countdown targetDate={event.start_time} />}
                        </div>
                        {event.organization && <p className="text-xs font-medium text-slate-400">{event.organization.name}</p>}
                      </CardHeader>
                      <CardContent className="flex-1 space-y-3 pt-0">
                        <p className="text-sm text-slate-400 line-clamp-2">{event.description}</p>
                        <div className="space-y-2 text-xs text-slate-400">
                          <div className="flex items-center gap-2"><Calendar size={14} />{new Date(event.start_time).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>
                          <div className="flex items-center gap-2"><Clock size={14} />{new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(event.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                          <div className="flex items-center gap-2"><MapPin size={14} /><span className="line-clamp-1">{event.location}</span></div>
                        </div>
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="text-slate-500">{event.volunteers_registered}/{event.volunteers_needed} volunteers</span>
                            {isAlmostFull && <span className="text-amber-400 font-bold">Almost Full!</span>}
                            {isFull && <span className="text-red-400 font-bold">Full</span>}
                          </div>
                          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <motion.div
                              className={`h-full rounded-full ${isFull ? 'bg-red-500' : isAlmostFull ? 'bg-amber-500' : 'bg-blue-500'}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min((event.volunteers_registered / event.volunteers_needed) * 100, 100)}%` }}
                              transition={{ duration: 0.8, delay: i * 0.05 }}
                            />
                          </div>
                        </div>
                        {event.required_skills && event.required_skills.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {event.required_skills.slice(0, 3).map(s => <Badge key={s} size="sm" variant="default">{s}</Badge>)}
                            {event.required_skills.length > 3 && <Badge size="sm" variant="default">+{event.required_skills.length - 3}</Badge>}
                          </div>
                        )}
                      </CardContent>
                    </div>
                    <CardFooter className="pt-2 flex gap-2">
                      {!isVolunteer ? (
                        event.organization?.coordinator_id === profile?.id ? null : (
                          <Button variant="outline" onClick={() => setDetailEvent(event)} className="flex-1">View details</Button>
                        )
                      ) : isRegistered ? (
                        <Button onClick={() => handleUnregister(event.id)} variant="danger" className="flex-1" isLoading={actionLoadingId === event.id}>
                          <XCircle size={15} className="mr-1" /> Cancel
                        </Button>
                      ) : (
                        <Button onClick={() => handleRegister(event.id)} className="flex-1" disabled={isFull || actionLoadingId === event.id} isLoading={actionLoadingId === event.id}>
                          {isFull ? 'Full' : 'Register'}
                        </Button>
                      )}
                      {profile?.role === 'coordinator' && event.organization?.coordinator_id === profile.id && (
                        <Button variant="outline" onClick={() => setSelectedQREvent(event)} className="flex-1"><QrCode size={16} /> Check-in code</Button>
                      )}
                    </CardFooter>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Event Detail Modal */}
      {detailEvent && (
        <Modal isOpen={!!detailEvent} onClose={() => setDetailEvent(null)} title={detailEvent.title} size="lg">
          <img src={categoryPhoto(detailEvent.category, 1200)} alt="" className="h-48 w-full object-cover brightness-[.85]" />
          <div className="p-6 space-y-6">
            {detailEvent.organization && (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-900/30 flex items-center justify-center text-blue-400 font-bold text-sm">{detailEvent.organization.name.charAt(0)}</div>
                <div>
                  <p className="font-semibold text-white text-sm">{detailEvent.organization.name}</p>
                  <p className="text-xs text-slate-500">{detailEvent.organization.type?.replace('_', ' ')}</p>
                </div>
              </div>
            )}
            <p className="text-slate-300 leading-relaxed">{detailEvent.description || 'No description provided.'}</p>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-3 text-slate-400"><Calendar size={18} className="text-blue-400" /><div><p className="font-medium text-white">{new Date(detailEvent.start_time).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p><p className="text-xs">{new Date(detailEvent.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(detailEvent.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p></div></div>
              <div className="flex items-center gap-3 text-slate-400"><MapPin size={18} className="text-emerald-400" /><p className="font-medium text-white">{detailEvent.location}</p></div>
              <div className="flex items-center gap-3 text-slate-400"><Users size={18} className="text-purple-400" /><p><span className="font-medium text-white">{detailEvent.volunteers_registered}</span> / {detailEvent.volunteers_needed} registered</p></div>
            </div>
            {detailEvent.required_skills && detailEvent.required_skills.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Required Skills</p>
                <div className="flex flex-wrap gap-2">{detailEvent.required_skills.map(s => <Badge key={s} variant="default">{s}</Badge>)}</div>
              </div>
            )}
            <div className="pt-4 border-t border-slate-800">
              {!isVolunteer ? (
                <p className="text-sm text-slate-500 text-center">Volunteers register for events from this page.</p>
              ) : registeredEventIds.has(detailEvent.id) ? (
                <Button onClick={() => { handleUnregister(detailEvent.id); setDetailEvent(null); }} variant="danger" className="w-full">Cancel Registration</Button>
              ) : (
                <Button onClick={() => { handleRegister(detailEvent.id); setDetailEvent(null); }} className="w-full" disabled={detailEvent.volunteers_registered >= detailEvent.volunteers_needed}>
                  {detailEvent.volunteers_registered >= detailEvent.volunteers_needed ? 'Event Full' : 'Register to Help'}
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
      {selectedQREvent && <Modal isOpen={!!selectedQREvent} onClose={() => setSelectedQREvent(null)} title="Check-in code"><QRCodeGenerator eventId={selectedQREvent.id} eventName={selectedQREvent.title} /></Modal>}
    </div>
  );
}
