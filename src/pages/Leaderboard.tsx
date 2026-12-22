import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Trophy, Medal, Award, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/Skeleton';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAuth } from '../contexts/AuthContext';
import { supabase, LeaderboardRow } from '../lib/supabase';
import { Avatar } from '../components/ui/Avatar';

interface LeaderboardEntry {
  id: string;
  full_name: string;
  college_name: string | null;
  avatar_url: string | null;
  hours_volunteered: number;
  events_attended: number;
}

export function Leaderboard() {
  usePageTitle('Leaderboard');
  const { profile } = useAuth();
  const [volunteers, setVolunteers] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Totals are computed in the database, which only returns names, photos and totals,
    // so every volunteer can see the whole leaderboard without seeing private data.
    supabase.rpc('get_leaderboard', { p_limit: 10 }).then(({ data, error }) => {
      if (error) console.error('Error loading leaderboard:', error);
      setVolunteers(((data || []) as LeaderboardRow[]).map(r => ({
        id: r.volunteer_id,
        full_name: r.full_name,
        college_name: r.college_name,
        avatar_url: r.avatar_url,
        hours_volunteered: Number(r.hours),
        events_attended: Number(r.events),
      })));
      setLoading(false);
    });
  }, []);

  const getRankStyle = (index: number) => {
    if (index === 0) return { icon: <Trophy size={24} />, color: 'text-yellow-400', bg: 'bg-yellow-900/20', border: 'border-yellow-800', ring: 'ring-yellow-500/20' };
    if (index === 1) return { icon: <Medal size={24} />, color: 'text-slate-400', bg: 'bg-slate-800', border: 'border-slate-700', ring: 'ring-slate-400/20' };
    if (index === 2) return { icon: <Medal size={24} />, color: 'text-amber-400', bg: 'bg-amber-900/20', border: 'border-amber-800', ring: 'ring-amber-700/20' };
    return { icon: <span className="text-lg font-bold text-slate-400">{index + 1}</span>, color: 'text-slate-400', bg: '', border: 'border-slate-800', ring: '' };
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-8">
      <div className="text-center space-y-3">
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="inline-flex items-center gap-2 px-4 py-2 bg-yellow-900/20 rounded-full text-yellow-400 font-medium text-sm">
          <Trophy size={16} /> Top Volunteers
        </motion.div>
        <motion.h1 initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-4xl font-bold text-white">Leaderboard</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="text-slate-300">Celebrating our most dedicated community heroes</motion.p>
      </div>

      {/* Top 3 Podium */}
      {volunteers.length >= 3 && (
        <div className="flex items-end justify-center gap-4 pt-4 pb-2">
          {[1, 0, 2].map(idx => {
            const v = volunteers[idx];
            const height = idx === 0 ? 'h-32' : idx === 1 ? 'h-24' : 'h-20';
            const rank = getRankStyle(idx);
            return (
              <motion.div key={v.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + idx * 0.15 }}
                className="flex flex-col items-center gap-2 w-28">
                <Avatar path={v.avatar_url} name={v.full_name} className={`w-16 h-16 rounded-full text-xl ${idx === 0 ? 'ring-4 ' + rank.ring : ''}`} />
                <p className="text-sm font-bold text-white text-center truncate w-full">{v.full_name.split(' ')[0]}</p>
                <div className={`w-full ${height} rounded-t-xl ${rank.bg} border ${rank.border} flex flex-col items-center justify-center`}>
                  <span className={`text-2xl font-bold ${rank.color}`}>{v.hours_volunteered}</span>
                  <span className="text-[10px] text-slate-300 uppercase font-semibold tracking-wider">hours</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {loading ? <SkeletonList count={5} /> : volunteers.length === 0 ? (
        <Card>
          <EmptyState icon="trophy" title="No leaderboard data yet" description="Start volunteering and check in at events to appear on the leaderboard!" />
        </Card>
      ) : (
        <div className="space-y-3">
          {volunteers.map((v, index) => {
            const rank = getRankStyle(index);
            const isMe = profile?.id === v.id;
            return (
              <motion.div key={v.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.05 }}>
                <Card className={`border ${rank.border} ${isMe ? 'ring-2 ring-blue-500/30 bg-blue-900/10' : ''} transition-all hover:shadow-md`}>
                  <CardContent className="py-4 flex items-center gap-3 sm:gap-4">
                    <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl ${rank.bg} flex items-center justify-center flex-shrink-0 ${rank.color}`}>
                      {rank.icon}
                    </div>
                    <Avatar path={v.avatar_url} name={v.full_name} className="w-10 h-10 sm:w-11 sm:h-11 rounded-full text-lg" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-white truncate">{v.full_name}</h3>
                        {isMe && <span className="flex-shrink-0 text-[10px] bg-blue-900/30 text-blue-400 px-2 py-0.5 rounded-full font-bold uppercase">You</span>}
                      </div>
                      {/* On phones the college gets its own line and the hours (already shown on the right) are dropped, so nothing gets squeezed */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                        {v.college_name && <span className="basis-full truncate sm:basis-auto">{v.college_name}</span>}
                        <span className="flex items-center gap-1 whitespace-nowrap"><Award size={12} />{v.events_attended} event{v.events_attended === 1 ? '' : 's'}</span>
                        <span className="hidden sm:flex items-center gap-1 whitespace-nowrap"><TrendingUp size={12} />{v.hours_volunteered}h total</span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-2xl font-bold text-white">{v.hours_volunteered}</div>
                      <div className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider">hours</div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
