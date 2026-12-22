import { useCallback, useEffect, useState } from 'react';
import { Heart, Users, Award, TrendingUp, ArrowRight, Calendar, Clock, MapPin, Sparkles, Star, ChevronRight } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { categoryPhoto, photo } from '../lib/media';
import { greetingFor } from '../lib/datetime';
import { supabase, Event, Organization, PlatformStats } from '../lib/supabase';

interface EventWithOrg extends Event {
  organization?: Organization;
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

export function Home() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  usePageTitle('');

  const [upcomingEvents, setUpcomingEvents] = useState<EventWithOrg[]>([]);
  const [myStats, setMyStats] = useState({ hours: 0, events: 0, badges: 0 });
  const [platform, setPlatform] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const isVolunteer = profile?.role === 'volunteer';


  const loadHomeData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [{ data: events }, { data: stats }, { data: attendance }, { count: evtCount }, { count: badgeCount }] = await Promise.all([
        supabase
          .from('events')
          .select('*, organization:organizations(*)')
          .in('status', ['published', 'ongoing'])
          .gte('end_time', new Date().toISOString())
          .order('start_time', { ascending: true })
          .limit(3),
        supabase.rpc('get_platform_stats'),
        supabase.from('attendance').select('hours_completed').eq('volunteer_id', profile.id),
        supabase.from('event_registrations').select('*', { count: 'exact', head: true }).eq('volunteer_id', profile.id).neq('status', 'cancelled'),
        supabase.from('volunteer_badges').select('*', { count: 'exact', head: true }).eq('volunteer_id', profile.id),
      ]);
      setUpcomingEvents((events || []) as EventWithOrg[]);
      setPlatform((stats as PlatformStats | null) ?? null);
      const hours = attendance?.reduce((a, c) => a + (Number(c.hours_completed) || 0), 0) || 0;
      setMyStats({ hours: Math.round(hours * 10) / 10, events: evtCount || 0, badges: badgeCount || 0 });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => { loadHomeData(); }, [loadHomeData]);

  const show = (n: number | undefined) => (loading ? '…' : (n ?? 0).toLocaleString());

  const features = [
    { icon: Heart, title: 'Make an Impact', description: 'Connect with local NGOs and schools to create meaningful change in your community', color: 'text-rose-400', bg: 'bg-rose-900/20' },
    { icon: Users, title: 'Find Your Fit', description: 'Smart matching ranks opportunities by your skills, location and weekly availability', color: 'text-blue-400', bg: 'bg-blue-900/20' },
    { icon: Award, title: 'Track Progress', description: 'Earn badges, track verified hours, and print certificates for your portfolio', color: 'text-amber-400', bg: 'bg-amber-900/20' },
    { icon: TrendingUp, title: 'Grow Together', description: 'Join a community of passionate volunteers and develop new skills', color: 'text-emerald-400', bg: 'bg-emerald-900/20' },
  ];

  const volunteerActions = [
    { label: 'Browse Events', desc: 'Find opportunities near you', page: '/events', icon: Calendar },
    { label: 'Smart Matches', desc: 'Ranked for your skills & time', page: '/suggestions', icon: Sparkles },
    { label: 'My Profile', desc: 'View stats & badges', page: '/profile', icon: Star },
  ];

  const coordinatorActions = [
    { label: 'Dashboard', desc: 'Manage events & volunteers', page: '/dashboard', icon: TrendingUp },
    { label: 'Scan Attendance', desc: 'Check in volunteers', page: '/scanner', icon: Award },
    { label: 'Browse Events', desc: 'View all events', page: '/events', icon: Calendar },
  ];

  const adminActions = [
    { label: 'Admin Console', desc: 'Approve orgs & volunteers', page: '/admin', icon: Users },
    { label: 'Dashboard', desc: 'Platform analytics', page: '/dashboard', icon: TrendingUp },
    { label: 'Leaderboard', desc: 'View rankings', page: '/leaderboard', icon: Award },
  ];

  const quickActions = profile?.role === 'coordinator' ? coordinatorActions : profile?.role === 'admin' ? adminActions : volunteerActions;

  return (
    <div className="space-y-16 pt-2 pb-12 relative overflow-hidden">
      {/* ── Hero ── */}
      <div className="text-center max-w-5xl mx-auto space-y-8 px-4 pt-6">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <div className="glass inline-flex max-w-full items-center gap-2 mb-8 rounded-full px-4 py-2 font-mono text-[11px] uppercase tracking-[1px] sm:tracking-[2px] text-slate-200">
            <Sparkles size={15} className="flex-shrink-0" />
            <span className="truncate">{greetingFor(new Date().getHours())}, {profile?.full_name?.split(' ')[0] || 'Volunteer'}</span>
          </div>
          <h1 className="text-4xl md:text-6xl text-white mb-8 leading-[1.1]">
            Connect, Contribute,<br />
            <span className="text-slate-300">
              Create Change
            </span>
          </h1>
          <p className="text-xl md:text-2xl text-slate-300 mb-10 leading-relaxed max-w-3xl mx-auto">
            Find volunteering that fits your skills, check in with a QR code, and build a verified record of your impact.
          </p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="flex flex-wrap justify-center gap-4">
          <Button size="lg" onClick={() => navigate('/events')}
          >
            Browse Events <ArrowRight size={18} />
          </Button>
          {profile?.role === 'volunteer' && (
            <Button size="lg" variant="outline" onClick={() => navigate('/suggestions')}
            >
              <Sparkles size={18} /> Smart Matches
            </Button>
          )}
          {(profile?.role === 'coordinator' || profile?.role === 'admin') && (
            <Button size="lg" variant="outline" onClick={() => navigate('/dashboard')}
            >
              <TrendingUp size={18} /> Dashboard
            </Button>
          )}
        </motion.div>
      </div>

      {/* ── Quick Actions ── */}
      <motion.div variants={container} initial="hidden" whileInView="show" viewport={{ once: true }} className="grid sm:grid-cols-3 gap-5">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <motion.div key={action.page} variants={item}>
              <button onClick={() => navigate(action.page)}
                className="glass flex flex-col w-full h-full text-left group p-6 hover:border-white/30 transition-colors duration-300">
                <div className="w-12 h-12 border border-slate-700 flex items-center justify-center text-white mb-6 transition-colors duration-300 group-hover:border-white">
                  <Icon size={20} strokeWidth={1.5} />
                </div>
                <h3 className="text-xl text-white mb-2">{action.label}</h3>
                <p className="text-sm text-slate-400">{action.desc}</p>
                <div className="flex items-center gap-1 mt-auto pt-4 font-mono text-[11px] uppercase tracking-[2px] text-blue-400">
                  Open <ChevronRight size={12} />
                </div>
              </button>
            </motion.div>
          );
        })}
      </motion.div>

      {/* ── Your Impact (stats) ── */}
      <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}>
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-white mb-2">
            {isVolunteer ? 'Your Impact' : 'Platform Stats'}
          </h2>
          <p className="text-slate-300">
            {isVolunteer ? 'Track your volunteering journey' : 'Community impact at a glance'}
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {(isVolunteer ? [
            { value: show(myStats.hours), label: 'Hours Volunteered', icon: Clock, color: 'text-blue-400', bg: 'bg-blue-900/20' },
            { value: show(myStats.events), label: 'Events Joined', icon: Calendar, color: 'text-emerald-400', bg: 'bg-emerald-900/20' },
            { value: show(myStats.badges), label: 'Badges Earned', icon: Award, color: 'text-amber-400', bg: 'bg-amber-900/20' },
          ] : [
            { value: show(platform?.volunteers), label: 'Volunteers', icon: Users, color: 'text-blue-400', bg: 'bg-blue-900/20' },
            { value: show(platform?.organizations), label: 'Partner Organisations', icon: Heart, color: 'text-emerald-400', bg: 'bg-emerald-900/20' },
            { value: show(platform?.total_hours), label: 'Verified Hours', icon: Clock, color: 'text-amber-400', bg: 'bg-amber-900/20' },
          ]).map((stat, i) => {
            const Icon = stat.icon;
            return (
              <motion.div key={i} initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}>
                <Card className="text-center py-2 hover:shadow-lg transition-shadow">
                  <CardContent className="py-8">
                    <div className={`w-14 h-14 rounded-2xl ${stat.bg} flex items-center justify-center mx-auto mb-4`}>
                      <Icon className={stat.color} size={28} />
                    </div>
                    <div className="text-4xl font-extrabold text-white mb-1 tracking-tight">{stat.value}</div>
                    <p className="text-sm text-slate-400 font-medium">{stat.label}</p>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* ── Upcoming Events ── */}
      {upcomingEvents.length > 0 && (
        <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }}>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-2xl font-bold text-white">Upcoming Events</h2>
            <Link to="/events" className="flex items-center gap-1 py-2 text-sm font-semibold text-blue-400 hover:underline">
              View all <ArrowRight size={14} />
            </Link>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {upcomingEvents.map((event, i) => {
              const spotsLeft = event.volunteers_needed - event.volunteers_registered;
              const pct = Math.min((event.volunteers_registered / event.volunteers_needed) * 100, 100);
              return (
                <motion.div key={event.id} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }}>
                  <Card hover className="group h-full">
                    <div className="relative h-40 overflow-hidden">
                      <img src={categoryPhoto(event.category)} alt="" loading="lazy" className="h-full w-full object-cover brightness-[.8] transition-transform duration-700 group-hover:scale-105" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    </div>
                    <CardContent className="py-5">
                      <div className="flex items-center justify-between mb-3">
                        <Badge variant="default" size="sm">{event.category}</Badge>
                        {spotsLeft <= 3 && spotsLeft > 0 && <span className="text-xs font-bold text-amber-400">Almost full</span>}
                        {spotsLeft <= 0 && <span className="text-xs font-bold text-red-400">Full</span>}
                      </div>
                      <h3 className="font-bold text-white mb-3 line-clamp-2">{event.title}</h3>
                      <div className="space-y-2 text-xs text-slate-400 mb-4">
                        <div className="flex items-center gap-2"><Calendar size={13} />{new Date(event.start_time).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>
                        <div className="flex items-center gap-2"><Clock size={13} />{new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                        <div className="flex items-center gap-2"><MapPin size={13} /><span className="line-clamp-1">{event.location}</span></div>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-slate-400">{event.volunteers_registered}/{event.volunteers_needed} volunteers</span>
                        </div>
                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${spotsLeft <= 3 ? 'bg-amber-500' : 'bg-blue-500'}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* ── Features Grid ── */}
      <motion.div variants={container} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-100px" }}>
        <h2 className="text-2xl font-bold text-white text-center mb-2">Why VolunteerConnect?</h2>
        <p className="text-slate-300 text-center mb-8 max-w-xl mx-auto">Everything you need to find, track, and grow your volunteering journey</p>
        <div className="grid md:grid-cols-2 gap-6">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <motion.div key={index} variants={item}>
                <Card hover className="h-full">
                  <CardContent className="py-8">
                    <div className="flex items-start gap-5">
                      <div className={`p-4 rounded-2xl ${feature.bg} flex-shrink-0`}>
                        <Icon className={feature.color} size={28} />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold text-white mb-2">{feature.title}</h3>
                        <p className="text-slate-400 leading-relaxed">{feature.description}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* ── CTA Banner ── */}
      {profile?.role === 'volunteer' && (
        <motion.div initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
          <Card className="border-0 overflow-hidden relative isolate">
            <img src={photo('1542601906990-b4d3fb778b09', 1600)} alt=""
              className="absolute inset-0 -z-10 h-full w-full object-cover brightness-[.4]" loading="lazy" />
            <CardContent className="py-16 md:py-20 text-center relative z-10">
              <h2 className="text-3xl md:text-5xl text-white mb-5">
                Ready to Start Volunteering?
              </h2>
              <p className="text-slate-200 mb-10 max-w-2xl mx-auto text-lg leading-relaxed">
                Complete your profile to unlock personalized event recommendations based on your skills, interests, and availability.
              </p>
              <Button size="lg" onClick={() => navigate('/signup')}
                className="bg-white/10 backdrop-blur-xl">
                Complete Your Profile <ArrowRight size={18} />
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* ── Platform Stats Footer ── */}
      <div className="grid md:grid-cols-3 gap-8 pt-12 border-t border-slate-800">
        {[
          { value: show(platform?.volunteers), label: 'Volunteers on the platform' },
          { value: show(platform?.events_completed), label: 'Events with verified attendance' },
          { value: show(platform?.total_hours), label: 'Hours contributed' },
        ].map((stat, index) => (
          <motion.div key={index} initial={{ opacity: 0, scale: 0.5 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}
            transition={{ delay: index * 0.15, type: 'spring', stiffness: 100 }} className="text-center">
            <div className="font-display text-5xl md:text-6xl text-white mb-3">{stat.value}</div>
            <p className="font-mono text-[11px] uppercase tracking-[2px] text-slate-300">{stat.label}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
