import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Users, Award, Check, X, Search, Plus, Trash2, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { usePageTitle } from '../hooks/usePageTitle';
import { supabase, Organization, Profile, Badge as BadgeDef, firstOf } from '../lib/supabase';
import toast from 'react-hot-toast';

type Tab = 'orgs' | 'volunteers' | 'badges';
type OrgRow = Organization & { coordinator?: Pick<Profile, 'full_name' | 'email'> };
type OrgQueryRow = Organization & { coordinator: OrgRow['coordinator'] | OrgRow['coordinator'][] | null };
type VolunteerRow = Pick<Profile, 'id' | 'full_name' | 'email' | 'college_name' | 'location' | 'verification_status' | 'created_at'>;
type BadgeRow = BadgeDef & { earned: number };

const ORG_TYPES: Record<Organization['type'], string> = { ngo: 'NGO', school: 'School', community_center: 'Community group' };
const BADGE_COLORS = ['#5fa657', '#ffffff', '#d4a017', '#c3d9f3', '#e0685c', '#e6e6e6', '#999999'];

export function Admin() {
  usePageTitle('Admin');
  const [tab, setTab] = useState<Tab>('orgs');
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerRow[]>([]);
  const [badges, setBadges] = useState<BadgeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [o, v, b, vb] = await Promise.all([
      supabase.from('organizations')
        .select('*, coordinator:profiles!organizations_coordinator_id_fkey(full_name, email)')
        .order('is_verified', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase.from('profiles')
        .select('id, full_name, email, college_name, location, verification_status, created_at')
        .eq('role', 'volunteer')
        .order('created_at', { ascending: false }),
      supabase.from('badges').select('*').order('requirement_type').order('requirement_value'),
      supabase.from('volunteer_badges').select('badge_id'),
    ]);
    setOrgs(((o.data || []) as OrgQueryRow[]).map(r => ({ ...r, coordinator: firstOf(r.coordinator) })));
    setVolunteers((v.data || []) as VolunteerRow[]);
    const counts = new Map<string, number>();
    (vb.data || []).forEach(r => counts.set(r.badge_id, (counts.get(r.badge_id) || 0) + 1));
    setBadges(((b.data || []) as BadgeDef[]).map(x => ({ ...x, earned: counts.get(x.id) || 0 })));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const pendingOrgs = orgs.filter(o => !o.is_verified).length;
  const pendingVols = volunteers.filter(v => v.verification_status === 'pending').length;

  const tabs: { id: Tab; label: string; icon: typeof Building2; count?: number }[] = [
    { id: 'orgs', label: 'Organisations', icon: Building2, count: pendingOrgs },
    { id: 'volunteers', label: 'Volunteers', icon: Users, count: pendingVols },
    { id: 'badges', label: 'Badges', icon: Award },
  ];

  // ----- organisations -----
  const approveOrg = async (org: OrgRow) => {
    setBusyId(org.id);
    const { error } = await supabase.from('organizations').update({ is_verified: true }).eq('id', org.id);
    setBusyId(null);
    if (error) return toast.error('Could not approve');
    toast.success(`${org.name} approved — ${org.coordinator?.full_name ?? 'its owner'} is now a coordinator`);
    load();
  };

  const rejectOrg = async (org: OrgRow) => {
    if (!confirm(`Reject and remove the request from ${org.name}? The applicant stays a volunteer and can apply again.`)) return;
    setBusyId(org.id);
    const { error } = await supabase.from('organizations').delete().eq('id', org.id);
    setBusyId(null);
    if (error) return toast.error('Could not reject');
    toast.success('Request rejected');
    load();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 py-8">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-blue-900/20 rounded-xl"><ShieldCheck className="text-blue-400" size={24} /></div>
        <div>
          <h1 className="text-3xl font-bold text-white">Admin console</h1>
          <p className="text-slate-300">Approve partner organisations, verify volunteers and manage badges</p>
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-800">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${tab === t.id ? 'border-blue-600 text-blue-400' : 'border-transparent text-slate-300 hover:text-white'}`}>
              <Icon size={16} /> {t.label}
              {!!t.count && <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-900/40 text-amber-300">{t.count}</span>}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" /></div>
      ) : tab === 'orgs' ? (
        <Card>
          <CardContent className="p-0">
            {orgs.length === 0 ? (
              <EmptyState icon="users" title="No organisations yet" description="Requests appear here when a volunteer registers an organisation." />
            ) : (
              <div className="divide-y divide-slate-800">
                {orgs.map(org => (
                  <div key={org.id} className="p-5 flex flex-col md:flex-row md:items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-white">{org.name}</h3>
                        <Badge size="sm">{ORG_TYPES[org.type]}</Badge>
                        {org.is_verified ? <Badge size="sm" variant="success">Approved</Badge> : <Badge size="sm" variant="warning">Pending</Badge>}
                      </div>
                      {org.description && <p className="text-sm text-slate-400 mt-1 line-clamp-2">{org.description}</p>}
                      <p className="text-xs text-slate-500 mt-2">
                        {org.location && <>{org.location} · </>}
                        Applicant: <span className="font-medium">{org.coordinator?.full_name ?? 'unknown'}</span>
                        {org.coordinator?.email && <> ({org.coordinator.email})</>}
                        {' · '}requested {new Date(org.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    {!org.is_verified && (
                      <div className="flex gap-2 flex-shrink-0">
                        <Button size="sm" onClick={() => approveOrg(org)} isLoading={busyId === org.id}><Check size={16} /> Approve</Button>
                        <Button size="sm" variant="outline" onClick={() => rejectOrg(org)} disabled={busyId === org.id}><X size={16} /> Reject</Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : tab === 'volunteers' ? (
        <VolunteersTab volunteers={volunteers} badges={badges} onChange={load} />
      ) : (
        <BadgesTab badges={badges} onChange={load} />
      )}
    </div>
  );
}

function VolunteersTab({ volunteers, badges, onChange }: { volunteers: VolunteerRow[]; badges: BadgeRow[]; onChange: () => void }) {
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const manualBadges = badges.filter(b => b.requirement_type === 'skill' || b.requirement_type === 'special');

  const shown = useMemo(() => {
    const term = q.toLowerCase();
    return volunteers
      .filter(v => filter === 'all' || v.verification_status === 'pending')
      .filter(v => !term || v.full_name.toLowerCase().includes(term) || v.email.toLowerCase().includes(term) || v.college_name?.toLowerCase().includes(term));
  }, [volunteers, filter, q]);

  const setStatus = async (v: VolunteerRow, status: 'approved' | 'rejected') => {
    setBusyId(v.id);
    const { error } = await supabase.from('profiles').update({ verification_status: status }).eq('id', v.id);
    setBusyId(null);
    if (error) return toast.error('Could not update');
    toast.success(`${v.full_name} ${status === 'approved' ? 'verified' : 'marked as not verified'}`);
    onChange();
  };

  const award = async (v: VolunteerRow, badgeId: string) => {
    if (!badgeId) return;
    const badge = badges.find(b => b.id === badgeId);
    const { error } = await supabase.from('volunteer_badges').insert({ volunteer_id: v.id, badge_id: badgeId, notes: 'Awarded by admin' });
    if (error) return toast.error(error.code === '23505' ? `${v.full_name} already has this badge` : 'Could not award badge');
    toast.success(`Awarded "${badge?.name}" to ${v.full_name}`);
    onChange();
  };

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="flex bg-slate-800 rounded-lg p-1 w-fit">
          {(['pending', 'all'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold ${filter === f ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-500'}`}>
              {f === 'pending' ? 'Waiting for verification' : 'All volunteers'}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, email, college"
            className="pl-9 pr-3 py-2 rounded-lg border border-slate-600 bg-slate-800 text-sm text-white w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {shown.length === 0 ? (
          <EmptyState icon="users" title={filter === 'pending' ? 'No one is waiting' : 'No volunteers found'} description={filter === 'pending' ? 'All volunteer profiles have been reviewed.' : 'Try a different search.'} />
        ) : (
          <div className="divide-y divide-slate-800">
            {shown.map(v => (
              <div key={v.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-900/30 text-blue-300 font-bold flex items-center justify-center flex-shrink-0">
                  {v.full_name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-white">{v.full_name}</p>
                    {v.verification_status === 'approved' && <Badge size="sm" variant="success">Verified</Badge>}
                    {v.verification_status === 'pending' && <Badge size="sm" variant="warning">Pending</Badge>}
                    {v.verification_status === 'rejected' && <Badge size="sm" variant="danger">Not verified</Badge>}
                  </div>
                  <p className="text-xs text-slate-500 truncate">{v.email}{v.college_name ? ` · ${v.college_name}` : ''}{v.location ? ` · ${v.location}` : ''}</p>
                </div>
                <div className="flex gap-2 items-center flex-wrap">
                  {v.verification_status !== 'approved' && (
                    <Button size="sm" onClick={() => setStatus(v, 'approved')} isLoading={busyId === v.id}><Check size={14} /> Verify</Button>
                  )}
                  {v.verification_status === 'pending' && (
                    <Button size="sm" variant="outline" onClick={() => setStatus(v, 'rejected')} disabled={busyId === v.id}><X size={14} /> Decline</Button>
                  )}
                  {manualBadges.length > 0 && (
                    <select aria-label={`Award a badge to ${v.full_name}`} value="" onChange={e => award(v, e.target.value)}
                      className="px-2 py-1.5 rounded-lg border border-slate-600 bg-slate-800 text-xs text-slate-200">
                      <option value="">Award badge…</option>
                      {manualBadges.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BadgesTab({ badges, onChange }: { badges: BadgeRow[]; onChange: () => void }) {
  const empty = { name: '', description: '', requirement_type: 'hours' as BadgeDef['requirement_type'], requirement_value: 10, color: BADGE_COLORS[0] };
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const automatic = form.requirement_type === 'hours' || form.requirement_type === 'events';

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const { error } = await supabase.from('badges').insert({
      name: form.name.trim(),
      description: form.description.trim() || null,
      icon: 'award',
      color: form.color,
      requirement_type: form.requirement_type,
      requirement_value: automatic ? Math.max(1, form.requirement_value) : 0,
    });
    setSaving(false);
    if (error) return toast.error('Could not create badge');
    toast.success(`Badge "${form.name}" created`);
    setForm(empty);
    onChange();
  };

  const remove = async (b: BadgeRow) => {
    if (!confirm(`Delete "${b.name}"? It will also be removed from ${b.earned} volunteer(s).`)) return;
    const { error } = await supabase.from('badges').delete().eq('id', b.id);
    if (error) return toast.error('Could not delete badge');
    toast.success('Badge deleted');
    onChange();
  };

  const rule = (b: BadgeDef) =>
    b.requirement_type === 'hours' ? `Automatic at ${b.requirement_value} hours`
      : b.requirement_type === 'events' ? `Automatic at ${b.requirement_value} event${b.requirement_value === 1 ? '' : 's'}`
        : 'Awarded by an admin';

  const input = 'w-full px-3 py-2 rounded-lg border border-slate-600 bg-slate-800 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2">
        <CardContent className="p-0">
          <div className="divide-y divide-slate-800">
            {badges.map(b => (
              <div key={b.id} className="p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${b.color}22` }}>
                  <Award size={20} style={{ color: b.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-white">{b.name}</p>
                  <p className="text-xs text-slate-500">{rule(b)}{b.description ? ` · ${b.description}` : ''}</p>
                </div>
                <span className="text-xs text-slate-500 whitespace-nowrap">{b.earned} earned</span>
                <button title="Delete badge" onClick={() => remove(b)} className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800"><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><h2 className="font-bold text-white">New badge</h2></CardHeader>
        <CardContent>
          <form onSubmit={create} className="space-y-3">
            <input required placeholder="Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className={input} />
            <input placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className={input} />
            <select value={form.requirement_type} onChange={e => setForm({ ...form, requirement_type: e.target.value as BadgeDef['requirement_type'] })} className={input}>
              <option value="hours">Automatic: after N hours</option>
              <option value="events">Automatic: after N events</option>
              <option value="skill">Skill badge (awarded by admin)</option>
              <option value="special">Special badge (awarded by admin)</option>
            </select>
            {automatic && (
              <input type="number" min={1} value={form.requirement_value} onChange={e => setForm({ ...form, requirement_value: parseInt(e.target.value) || 1 })} className={input} aria-label="Threshold" />
            )}
            <div className="flex gap-2">
              {BADGE_COLORS.map(c => (
                <button type="button" key={c} aria-label={`Colour ${c}`} onClick={() => setForm({ ...form, color: c })}
                  className={`w-7 h-7 rounded-full border-2 ${form.color === c ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: c }} />
              ))}
            </div>
            <Button type="submit" className="w-full" isLoading={saving}><Plus size={16} /> Create badge</Button>
            {automatic && <p className="text-xs text-slate-500">Volunteers receive it automatically at their next check-out once they reach the threshold.</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
