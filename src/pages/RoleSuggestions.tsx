import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, MapPin, Clock, Users, Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardFooter } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { supabase, Event, Organization } from '../lib/supabase';
import { scoreEvent, AvailabilitySlot, VolunteerSkill } from '../lib/matching';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';

interface EventWithOrg extends Event {
  organization?: Organization;
  matchScore?: number;
  matchReasons?: string[];
}

export function RoleSuggestions() {
  usePageTitle('For You');
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [events, setEvents] = useState<EventWithOrg[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [minMatchScore, setMinMatchScore] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [{ data: skillsData }, { data: availabilityData }, { data: registrations }, { data: eventsData }] = await Promise.all([
        supabase.from('volunteer_skills').select('skill_name, proficiency').eq('volunteer_id', profile.id),
        supabase.from('volunteer_availability').select('day_of_week, start_time, end_time').eq('volunteer_id', profile.id),
        supabase.from('event_registrations').select('event_id').eq('volunteer_id', profile.id).neq('status', 'cancelled'),
        supabase
          .from('events')
          .select('*, organization:organizations(*)')
          .eq('status', 'published')
          .gte('start_time', new Date().toISOString())
          .order('start_time', { ascending: true })
          .limit(30),
      ]);

      const userSkills = (skillsData || []) as VolunteerSkill[];
      const availability = (availabilityData || []) as AvailabilitySlot[];
      const alreadyRegistered = new Set((registrations || []).map(r => r.event_id));
      setSkills(userSkills.map(s => s.skill_name));

      // Rule-based matching (see src/lib/matching.ts): skills, location,
      // weekly availability, start date and remaining spots.
      const scored = ((eventsData || []) as EventWithOrg[])
        .filter(e => !alreadyRegistered.has(e.id))
        .map(event => {
          const { score, reasons } = scoreEvent(event, { skills: userSkills, availability, location: profile.location });
          return { ...event, matchScore: score, matchReasons: reasons };
        })
        .sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
      setEvents(scored);
    } catch (error) {
      console.error('Error loading suggestions:', error);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredEvents = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return events
      .filter(e => (e.matchScore || 0) >= minMatchScore)
      .filter(e => !q
        || e.title.toLowerCase().includes(q)
        || e.description?.toLowerCase().includes(q)
        || e.organization?.name.toLowerCase().includes(q));
  }, [events, minMatchScore, searchTerm]);

  const handleRegister = async (eventId: string) => {
    if (!profile) return;
    setRegisteringId(eventId);

    try {
      const { data, error } = await supabase.rpc('register_for_event', {
        p_event_id: eventId,
        p_volunteer_id: profile.id,
      });

      if (error) throw error;

      if (data && !data.success) {
        if (data.error === 'already_registered') {
          toast.error('You are already registered for this event.');
        } else if (data.error === 'event_full') {
          toast.error('Sorry, this event is already full.');
        } else {
          toast.error('Could not register.');
        }
        return;
      }

      await loadData();
      toast.success('Successfully registered for the event!');
    } catch (error) {
      console.error('Error registering:', error);
      toast.error('Failed to register. Please try again.');
    } finally {
      setRegisteringId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-yellow-900/30 rounded-full">
            <Sparkles className="text-yellow-400" size={24} />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white">For You</h1>
            <p className="text-slate-300">Smart matches ranked by your skills, location and availability</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search recommendations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-64"
            />
          </div>
          <select
            value={minMatchScore}
            onChange={(e) => setMinMatchScore(Number(e.target.value))}
            className="px-4 py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={0}>All Matches</option>
            <option value={50}>50%+ Match</option>
            <option value={80}>80%+ Match</option>
          </select>
        </div>
      </div>

      {skills.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card className="border-amber-800 bg-amber-900/10">
            <CardContent className="py-8 text-center">
              <Sparkles className="mx-auto mb-4 text-amber-400" size={40} />
              <h3 className="text-lg font-semibold text-white mb-2">Unlock Better Recommendations</h3>
              <p className="text-slate-400 mb-6 max-w-md mx-auto">
                Complete your profile with skills and availability to get personalized event matches tailored just for you.
              </p>
              <Button onClick={() => navigate('/signup')} variant="primary">
                Complete Profile
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence>
          {filteredEvents.map((event, index) => {
            const spotsLeft = event.volunteers_needed - event.volunteers_registered;
            const matchPercentage = event.matchScore || 0;

            return (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card hover className="flex flex-col h-full relative overflow-hidden">
                  {matchPercentage >= 80 && (
                    <div className="absolute top-0 right-0 bg-green-500 text-white text-xs font-bold px-3 py-1 rounded-bl-lg z-10">
                      Top Match
                    </div>
                  )}

                  <CardHeader className="space-y-3 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-lg text-white line-clamp-2">
                        {event.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${matchPercentage >= 80 ? 'bg-green-500' :
                            matchPercentage >= 50 ? 'bg-blue-500' : 'bg-slate-400'
                            }`}
                          style={{ width: `${matchPercentage}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-400">
                        {matchPercentage}% Match
                      </span>
                    </div>
                    {event.organization && (
                      <p className="text-sm font-medium text-slate-400">
                        {event.organization.name}
                      </p>
                    )}
                  </CardHeader>

                  <CardContent className="flex-1 space-y-4">
                    <p className="text-sm text-slate-300 line-clamp-2">
                      {event.description}
                    </p>

                    <div className="space-y-2.5 text-sm">
                      <div className="flex items-center gap-2.5 text-slate-400">
                        <MapPin size={16} className="flex-shrink-0" />
                        <span className="line-clamp-1">{event.location}</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-slate-400">
                        <Clock size={16} className="flex-shrink-0" />
                        <span>{new Date(event.start_time).toLocaleDateString()} • {new Date(event.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <div className="flex items-center gap-2.5 text-slate-400">
                        <Users size={16} className="flex-shrink-0" />
                        <span>{spotsLeft} spot{spotsLeft !== 1 ? 's' : ''} left</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {event.required_skills?.slice(0, 3).map(skill => (
                        <Badge key={skill} size="sm" variant="default">
                          {skill}
                        </Badge>
                      ))}
                      {event.required_skills && event.required_skills.length > 3 && (
                        <Badge size="sm" variant="default">+{event.required_skills.length - 3}</Badge>
                      )}
                    </div>

                    {event.matchReasons && event.matchReasons.length > 0 && (
                      <div className="pt-3 border-t border-slate-800">
                        <p className="text-xs font-semibold text-blue-400 mb-1.5 flex items-center gap-1">
                          <Sparkles size={12} />
                          Why this matches:
                        </p>
                        <ul className="text-xs text-slate-400 space-y-1">
                          {event.matchReasons.slice(0, 2).map((reason, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="mt-1 w-1 h-1 rounded-full bg-slate-400 flex-shrink-0" />
                              {reason}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>

                  <CardFooter className="pt-2">
                    <Button
                      onClick={() => handleRegister(event.id)}
                      className="w-full"
                      disabled={spotsLeft <= 0 || registeringId === event.id}
                      isLoading={registeringId === event.id}
                    >
                      {spotsLeft > 0 ? 'Register to Help' : 'Event Full'}
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {filteredEvents.length === 0 && skills.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <Card>
            <CardContent className="py-16 text-center">
              <Search className="mx-auto mb-4 text-slate-400" size={48} />
              <p className="text-lg font-medium text-slate-400 mb-2">
                No matching events found
              </p>
              <p className="text-slate-500">
                Try adjusting your filters or check back later for new opportunities.
              </p>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
}
