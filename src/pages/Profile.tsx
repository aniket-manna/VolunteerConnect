import { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Clock, Calendar, Printer, Trophy, Star, Edit3, Check, X, ShieldCheck, Hourglass, Camera, Trash2, ImageIcon } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ProgressRing } from '../components/ui/ProgressRing';
import { EmptyState } from '../components/ui/EmptyState';
import { SkeletonProfile } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { supabase, VolunteerBadge, Badge as BadgeDef, CertificateResult, firstOf } from '../lib/supabase';
import { photo } from '../lib/media';
import { uploadProfilePhoto, removeProfilePhoto, avatarUrl, PhotoKind } from '../lib/avatar';
import { Avatar } from '../components/ui/Avatar';
import { certificateHtml } from '../lib/certificate';
import { Modal } from '../components/ui/Modal';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';

interface AttendanceWithEvent {
  id: string;
  hours_completed: number;
  check_in_time: string;
  check_out_time: string | null;
  event: { title: string; start_time: string } | { title: string; start_time: string }[] | null;
}

type BadgeRow = VolunteerBadge & { badge?: BadgeDef | BadgeDef[] };

interface TimelineItem {
  id: string;
  type: 'attendance' | 'badge' | 'joined';
  title: string;
  subtitle?: string;
  date: string;
  color: string;
}

export function Profile() {
  const { profile, refreshProfile } = useAuth();
  usePageTitle('My Profile');
  const [stats, setStats] = useState({ totalHours: 0, eventsCompleted: 0, upcomingEvents: 0 });
  const [badges, setBadges] = useState<VolunteerBadge[]>([]);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [certLoading, setCertLoading] = useState(false);
  const [certHtml, setCertHtml] = useState<string | null>(null);
  const certFrame = useRef<HTMLIFrameElement>(null);
  const [editField, setEditField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [photoBusy, setPhotoBusy] = useState<PhotoKind | null>(null);
  const photoNoun = { avatar: 'Profile photo', cover: 'Cover photo' };

  const handlePhotoChosen = async (kind: PhotoKind, input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file || !profile) return;
    setPhotoBusy(kind);
    try {
      await uploadProfilePhoto(kind, profile.id, file, kind === 'avatar' ? profile.avatar_url : profile.cover_url);
      await refreshProfile();
      toast.success(`${photoNoun[kind]} updated`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not upload the photo');
    } finally {
      setPhotoBusy(null);
      input.value = ''; // lets the same file be chosen again
    }
  };

  const handlePhotoRemove = async (kind: PhotoKind) => {
    const path = kind === 'avatar' ? profile?.avatar_url : profile?.cover_url;
    if (!profile || !path) return;
    setPhotoBusy(kind);
    try {
      await removeProfilePhoto(kind, profile.id, path);
      await refreshProfile();
      toast.success(`${photoNoun[kind]} removed`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove the photo');
    } finally {
      setPhotoBusy(null);
    }
  };

  const nextBadgeMilestone = stats.totalHours < 10 ? 10 : stats.totalHours < 50 ? 50 : 100;

  const loadProfileData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const { data: attendanceData } = await supabase
        .from('attendance')
        .select('id, hours_completed, check_in_time, check_out_time, event:events(title, start_time)')
        .eq('volunteer_id', profile.id)
        .order('check_in_time', { ascending: false });

      const attendanceRows = (attendanceData || []) as AttendanceWithEvent[];
      const totalHours = attendanceRows.reduce((acc, curr) => acc + (Number(curr.hours_completed) || 0), 0);

      const { count: completedCount } = await supabase
        .from('event_registrations')
        .select('*', { count: 'exact', head: true })
        .eq('volunteer_id', profile.id)
        .eq('status', 'completed');

      const { count: upcomingCount } = await supabase
        .from('event_registrations')
        .select('*', { count: 'exact', head: true })
        .eq('volunteer_id', profile.id)
        .eq('status', 'registered');

      setStats({
        totalHours: Math.round(totalHours * 10) / 10,
        eventsCompleted: completedCount || 0,
        upcomingEvents: upcomingCount || 0,
      });

      const { data: badgesData } = await supabase
        .from('volunteer_badges')
        .select('*, badge:badges(*)')
        .eq('volunteer_id', profile.id)
        .order('earned_at', { ascending: false });

      const mappedBadges: VolunteerBadge[] = ((badgesData || []) as BadgeRow[]).map(vb => ({
        ...vb,
        badge: firstOf(vb.badge),
      }));
      setBadges(mappedBadges);

      // unified timeline
      const items: TimelineItem[] = [];

      attendanceRows.forEach(r => {
        const evt = firstOf(r.event);
        if (!evt) return;
        items.push({
          id: r.id,
          type: 'attendance',
          title: r.check_out_time ? `Completed "${evt.title}"` : `Checked in to "${evt.title}"`,
          subtitle: r.check_out_time ? `${Number(r.hours_completed) || 0} hours` : 'In progress',
          date: r.check_in_time,
          color: r.check_out_time ? '#5fa657' : '#d4a017',
        });
      });

      mappedBadges.forEach(vb => {
        items.push({
          id: `badge-${vb.id}`,
          type: 'badge',
          title: `Earned "${vb.badge?.name}"`,
          subtitle: vb.badge?.description,
          date: vb.earned_at,
          color: vb.badge?.color || '#ffffff',
        });
      });

      items.push({
        id: 'joined',
        type: 'joined',
        title: 'Joined Volunteer Connect',
        date: profile.created_at,
        color: '#c3d9f3',
      });

      items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setTimeline(items.slice(0, 10));
    } catch (error) {
      console.error('Error loading profile data:', error);
      toast.error('Failed to load profile data');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => { loadProfileData(); }, [loadProfileData]);

  const handleInlineEdit = async (field: string) => {
    if (!profile || !editValue.trim()) {
      setEditField(null);
      return;
    }
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ [field]: editValue.trim() })
        .eq('id', profile.id);
      if (error) throw error;
      await refreshProfile();
      toast.success('Profile updated');
    } catch {
      toast.error('Failed to update');
    }
    setEditField(null);
  };

  const startEdit = (field: string, currentValue: string) => {
    setEditField(field);
    setEditValue(currentValue || '');
  };

  const handleDownloadCertificate = async () => {
    if (!profile) return;
    setCertLoading(true);
    try {
      // Totals are computed by the database from checked-out attendance,
      // so a certificate cannot be issued with made-up hours.
      const { data, error } = await supabase.rpc('issue_certificate');
      if (error) throw error;

      const cert = data as CertificateResult;
      if (!cert.success || !cert.certificate_number) {
        toast.error(cert.error === 'no_hours'
          ? 'Complete at least one event (check in and out) to earn a certificate.'
          : 'Failed to generate certificate');
        return;
      }

      // Shown in an in-app preview (no pop-up to be blocked), printable from there
      setCertHtml(certificateHtml({
        volunteerName: profile.full_name,
        collegeName: profile.college_name,
        certificateNumber: cert.certificate_number,
        totalHours: Number(cert.total_hours),
        eventsCompleted: Number(cert.events_completed),
        issuedDate: cert.issued_date ?? new Date().toISOString().slice(0, 10),
        verifiedVolunteer: profile.verification_status === 'approved',
      }));
      if (cert.is_new) toast.success(`Certificate ${cert.certificate_number} issued`);
    } catch {
      toast.error('Failed to generate certificate');
    } finally {
      setCertLoading(false);
    }
  };

  const EditableField = ({ field, label, value }: { field: string; label: string; value?: string }) => (
    <div className="group flex items-center gap-2">
      {editField === field ? (
        <div className="flex items-center gap-2 flex-1">
          <input
            autoFocus
            className="px-2 py-1 bg-slate-800 border border-slate-600 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleInlineEdit(field)}
          />
          <button onClick={() => handleInlineEdit(field)} aria-label="Save" className="p-2 text-green-400 hover:bg-green-900/20 rounded">
            <Check size={16} />
          </button>
          <button onClick={() => setEditField(null)} aria-label="Cancel" className="p-2 text-slate-400 hover:bg-slate-800 rounded">
            <X size={16} />
          </button>
        </div>
      ) : (
        <>
          <span className="text-sm text-slate-400">{value || `Add ${label.toLowerCase()}`}</span>
          <button
            onClick={() => startEdit(field, value || '')}
            aria-label={`Edit ${label.toLowerCase()}`}
            className="-m-1.5 p-2.5 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 text-slate-400 hover:text-blue-400 transition-opacity rounded"
          >
            <Edit3 size={14} />
          </button>
        </>
      )}
    </div>
  );

  if (loading) return <div className="max-w-6xl mx-auto py-8"><SkeletonProfile /></div>;

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-8">
      {/* Hero Card */}
      <Card className="overflow-hidden">
        <div className="relative">
          <div className="absolute inset-x-0 top-0 h-32 sm:h-40">
            <img src={avatarUrl(profile?.cover_url) ?? photo('1469571486292-0ba58a3f068b', 1600)} alt="" className="h-full w-full object-cover brightness-75" />
            {photoBusy === 'cover' && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/50" role="status" aria-label="Saving cover photo">
                <span className="h-6 w-6 animate-spin rounded-full border border-slate-700 border-t-white" />
              </span>
            )}
            {/* z-10 keeps these above the card content, which starts inside the cover */}
            <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
              <label className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/30 bg-black/55 px-3 font-mono text-[10px] uppercase tracking-[2px] text-white backdrop-blur-sm transition-colors hover:border-white focus-within:outline focus-within:outline-1 focus-within:outline-offset-2 focus-within:outline-[#c3d9f3] ${photoBusy ? 'pointer-events-none opacity-50' : ''}`}>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/*" className="sr-only"
                  disabled={!!photoBusy} onChange={e => handlePhotoChosen('cover', e.currentTarget)} />
                <ImageIcon size={13} /> Change cover
              </label>
              {profile?.cover_url && (
                <button type="button" onClick={() => handlePhotoRemove('cover')} disabled={!!photoBusy} aria-label="Remove cover photo"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/30 bg-black/55 text-white backdrop-blur-sm transition-colors hover:border-red-400 hover:text-red-400 disabled:opacity-50">
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>
          <CardContent className="relative pt-24 sm:pt-32 pb-8">
            <div className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
              <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6 w-full md:w-auto">
                <div className="flex w-36 flex-shrink-0 flex-col items-center gap-3">
                  <div className="relative">
                    <Avatar path={profile?.avatar_url} name={profile?.full_name} className="h-24 w-24 text-4xl" />
                    {photoBusy === 'avatar' && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/60" role="status" aria-label="Saving photo">
                        <span className="h-6 w-6 animate-spin rounded-full border border-slate-700 border-t-white" />
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-slate-600 px-3 font-mono text-[10px] uppercase tracking-[2px] text-slate-200 transition-colors hover:border-white hover:text-white focus-within:outline focus-within:outline-1 focus-within:outline-offset-2 focus-within:outline-[#c3d9f3] ${photoBusy ? 'pointer-events-none opacity-50' : ''}`}>
                      <input type="file" accept="image/jpeg,image/png,image/webp,image/*" className="sr-only"
                        disabled={!!photoBusy} onChange={e => handlePhotoChosen('avatar', e.currentTarget)} />
                      <Camera size={13} /> {profile?.avatar_url ? 'Change' : 'Add photo'}
                    </label>
                    {profile?.avatar_url && (
                      <button type="button" onClick={() => handlePhotoRemove('avatar')} disabled={!!photoBusy} aria-label="Remove photo"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-600 text-slate-300 transition-colors hover:border-red-400 hover:text-red-400 disabled:opacity-50">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="pb-1 min-w-0 text-center sm:text-left">
                  <h1 className="text-2xl font-bold text-white mb-1">{profile?.full_name}</h1>
                  <p className="text-slate-400 text-sm break-all">{profile?.email}</p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-2">
                    <Badge variant="info" size="sm">{profile?.role}</Badge>
                    {profile?.verification_status === 'approved' && <Badge variant="success" size="sm"><ShieldCheck size={12} className="mr-1" />Verified</Badge>}
                    {profile?.verification_status === 'pending' && profile.role === 'volunteer' && <Badge variant="warning" size="sm"><Hourglass size={12} className="mr-1" />Verification pending</Badge>}
                    {profile?.verification_status === 'rejected' && <Badge variant="danger" size="sm">Verification declined</Badge>}
                  </div>
                </div>
              </div>
              {profile?.role === 'volunteer' && (
                <Button onClick={handleDownloadCertificate} variant="outline" className="font-semibold" isLoading={certLoading}>
                  <Printer size={18} />
                  Certificate
                </Button>
              )}
            </div>

            <div className="mt-6 grid sm:grid-cols-2 gap-x-8 gap-y-2 pl-0 md:pl-[168px]">
              <EditableField field="college_name" label="College" value={profile?.college_name} />
              <EditableField field="location" label="Location" value={profile?.location} />
              <EditableField field="bio" label="Bio" value={profile?.bio} />
              <EditableField field="phone" label="Phone" value={profile?.phone} />
            </div>
          </CardContent>
        </div>
      </Card>

      {/* Stats Row */}
      <div className="grid md:grid-cols-4 gap-6">
        <Card className="md:col-span-1">
          <CardContent className="py-6 flex justify-center">
            <ProgressRing
              value={stats.totalHours}
              max={nextBadgeMilestone}
              label="hours"
              sublabel={`Next badge at ${nextBadgeMilestone}h`}
              color="#ffffff"
            />
          </CardContent>
        </Card>

        {[
          { icon: Calendar, value: stats.eventsCompleted, label: 'Events Completed', color: 'text-emerald-400' },
          { icon: Clock, value: stats.upcomingEvents, label: 'Upcoming Events', color: 'text-amber-400' },
          { icon: Trophy, value: badges.length, label: 'Badges Earned', color: 'text-purple-400' },
        ].map((stat, i) => {
          const Icon = stat.icon;
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>
              <Card className="h-full">
                <CardContent className="py-6">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-slate-800 rounded-xl">
                      <Icon className={stat.color} size={24} />
                    </div>
                    <div>
                      <p className="text-3xl font-bold text-white">{stat.value}</p>
                      <p className="text-sm text-slate-400 font-medium">{stat.label}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Badges */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Award className="text-blue-400" size={22} />
            <h2 className="text-xl font-bold text-white">Achievements</h2>
          </div>
        </CardHeader>
        <CardContent>
          {badges.length === 0 ? (
            <EmptyState icon="trophy" title="No badges earned yet" description="Complete events and log hours to start earning achievement badges!" />
          ) : (
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
              {badges.map((vb, i) => (
                <motion.div
                  key={vb.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.05 }}
                  className="p-5 rounded-xl border border-slate-700 bg-slate-800/30 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start gap-4">
                    <div className="p-3 rounded-xl" style={{ backgroundColor: (vb.badge?.color || '#ffffff') + '15' }}>
                      <Star style={{ color: vb.badge?.color }} size={22} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-white text-sm">{vb.badge?.name}</h3>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">{vb.badge?.description}</p>
                      <p className="text-xs text-slate-400 mt-2">{new Date(vb.earned_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Timeline */}
      <Card>
        <CardHeader>
          <h2 className="text-xl font-bold text-white">Activity Timeline</h2>
        </CardHeader>
        <CardContent>
          {timeline.length === 0 ? (
            <EmptyState icon="calendar" title="No activity yet" description="Register for events and check in to build your timeline!" />
          ) : (
            <div className="relative">
              <div className="absolute left-[19px] top-2 bottom-2 w-0.5 bg-slate-800" />
              <div className="space-y-6">
                {timeline.map((item, i) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex gap-4 relative"
                  >
                    <div className="flex-shrink-0 w-10 h-10 rounded-full bg-slate-900 border-2 flex items-center justify-center z-10"
                      style={{ borderColor: item.color }}>
                      {item.type === 'attendance' ? (
                        <Clock size={16} style={{ color: item.color }} />
                      ) : item.type === 'badge' ? (
                        <Star size={16} style={{ color: item.color }} />
                      ) : (
                        <Award size={16} style={{ color: item.color }} />
                      )}
                    </div>
                    <div className="flex-1 pb-2">
                      <p className="font-semibold text-sm text-white">{item.title}</p>
                      {item.subtitle && <p className="text-xs text-slate-400 mt-0.5">{item.subtitle}</p>}
                      <p className="text-xs text-slate-400 mt-1">
                        {new Date(item.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal isOpen={!!certHtml} onClose={() => setCertHtml(null)} title="Your certificate" size="xl">
        <div className="p-4 space-y-4">
          <iframe
            ref={certFrame}
            title="Certificate preview"
            srcDoc={certHtml ?? ''}
            onLoad={(e) => {
              // Scale the A4 page down to fit the preview; print CSS resets it to full size
              const doc = e.currentTarget.contentDocument;
              const page = doc?.querySelector<HTMLElement>('.page');
              if (doc && page) doc.body.style.zoom = String(e.currentTarget.clientWidth / page.offsetWidth);
            }}
            className="w-full aspect-[297/210] rounded-lg border border-slate-700 bg-white"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCertHtml(null)}>Close</Button>
            <Button onClick={() => certFrame.current?.contentWindow?.print()}>
              <Printer size={18} /> Print / Save as PDF
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
