import { useCallback, useEffect, useState } from 'react';
import { QrCode, CheckCircle, Calendar, Plus, Edit, LogOut } from 'lucide-react';
import { ManualAttendanceModal } from '../components/attendance/ManualAttendanceModal';
import { QRCodeGenerator } from '../components/attendance/QRCodeGenerator';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { supabase, Event, VolunteerSummary, firstOf } from '../lib/supabase';
import { eventPhase } from '../lib/datetime';
import toast from 'react-hot-toast';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AttendanceRow {
  id: string;
  check_in_time: string;
  check_out_time: string | null;
  hours_completed: number;
  verification_method: string;
  volunteer: VolunteerSummary;
}

type AttendanceQueryRow = Omit<AttendanceRow, 'volunteer'> & { volunteer: VolunteerSummary | VolunteerSummary[] | null };

export function AttendanceScanner() {
  const { profile } = useAuth();
  usePageTitle('Attendance');
  const [events, setEvents] = useState<Event[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [lookup, setLookup] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [attendanceList, setAttendanceList] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState<AttendanceRow | null>(null);

  const loadCoordinatorEvents = useCallback(async () => {
    if (!profile) return;
    const { data: orgs } = await supabase.from('organizations').select('id').eq('coordinator_id', profile.id);
    if (!orgs || orgs.length === 0) return;

    // Events that are running now, start soon, or ended in the last 24 hours
    const { data } = await supabase
      .from('events')
      .select('*')
      .in('organization_id', orgs.map(o => o.id))
      .in('status', ['published', 'ongoing'])
      .gte('end_time', new Date(Date.now() - 24 * 3600 * 1000).toISOString())
      .order('start_time', { ascending: true });

    const list = (data || []) as Event[];
    setEvents(list);
    setSelectedEvent(prev => prev ?? list.find(e => eventPhase(e.start_time, e.end_time) === 'live') ?? list[0] ?? null);
  }, [profile]);

  const loadAttendance = useCallback(async () => {
    if (!selectedEvent) return;
    const { data } = await supabase
      .from('attendance')
      .select('id, check_in_time, check_out_time, hours_completed, verification_method, volunteer:profiles!attendance_volunteer_id_fkey(id, full_name, email)')
      .eq('event_id', selectedEvent.id)
      .order('check_in_time', { ascending: false });

    const rows = ((data || []) as AttendanceQueryRow[])
      .map(r => ({ ...r, volunteer: firstOf(r.volunteer) }))
      .filter((r): r is AttendanceRow => Boolean(r.volunteer));
    setAttendanceList(rows);
  }, [selectedEvent]);

  useEffect(() => { loadCoordinatorEvents(); }, [loadCoordinatorEvents]);
  useEffect(() => { loadAttendance(); }, [loadAttendance]);

  // Keep the live list fresh while volunteers check themselves in
  useEffect(() => {
    if (!selectedEvent) return;
    const id = setInterval(loadAttendance, 10_000);
    return () => clearInterval(id);
  }, [selectedEvent, loadAttendance]);

  const handleCheckIn = async () => {
    const value = lookup.trim();
    if (!selectedEvent || !value) {
      setMessage({ type: 'error', text: 'Enter a volunteer email or ID' });
      return;
    }
    setLoading(true);
    setMessage(null);

    try {
      const query = supabase.from('profiles').select('id, full_name');
      const { data: volunteer } = await (UUID_PATTERN.test(value)
        ? query.eq('id', value)
        : query.ilike('email', value)
      ).maybeSingle();

      if (!volunteer) {
        setMessage({ type: 'error', text: 'No volunteer found with that email or ID' });
        return;
      }

      const { data: registration } = await supabase
        .from('event_registrations')
        .select('id')
        .eq('event_id', selectedEvent.id)
        .eq('volunteer_id', volunteer.id)
        .neq('status', 'cancelled')
        .maybeSingle();

      if (!registration) {
        setMessage({ type: 'error', text: `${volunteer.full_name} is not registered for this event` });
        return;
      }

      const { data: existing } = await supabase
        .from('attendance')
        .select('id')
        .eq('event_id', selectedEvent.id)
        .eq('volunteer_id', volunteer.id)
        .maybeSingle();

      if (existing) {
        setMessage({ type: 'error', text: `${volunteer.full_name} is already checked in` });
        return;
      }

      const { error } = await supabase.from('attendance').insert({
        event_id: selectedEvent.id,
        volunteer_id: volunteer.id,
        marked_by: profile?.id,
        verification_method: 'manual',
        check_in_time: new Date().toISOString(),
      });
      if (error) throw error;

      setMessage({ type: 'success', text: `${volunteer.full_name} checked in` });
      setLookup('');
      await loadAttendance();
    } catch (error) {
      console.error('Error checking in:', error);
      setMessage({ type: 'error', text: 'Failed to check in volunteer' });
    } finally {
      setLoading(false);
    }
  };

  const handleCheckOut = async (record: AttendanceRow) => {
    if (!selectedEvent) return;
    const end = new Date(selectedEvent.end_time);
    const checkOut = new Date() > end ? end : new Date();
    const { error } = await supabase
      .from('attendance')
      .update({ check_out_time: checkOut.toISOString(), marked_by: profile?.id })
      .eq('id', record.id);
    if (error) {
      toast.error('Could not check out');
      return;
    }
    toast.success(`${record.volunteer.full_name} checked out`);
    await loadAttendance();
  };

  const checkedIn = attendanceList.filter(r => !r.check_out_time).length;

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Attendance</h1>
          <p className="text-slate-300">Show the live check-in code, or check volunteers in yourself</p>
        </div>
        {selectedEvent && (
          <Button onClick={() => setShowCode(true)} size="lg" className="font-semibold">
            <QrCode size={20} /> Show check-in code
          </Button>
        )}
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-white">Event</h2>
                <Calendar className="text-blue-400" size={24} />
              </div>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p className="text-slate-400 text-center py-4">
                  No current or upcoming events. Create one from the Dashboard.
                </p>
              ) : (
                <select
                  className="w-full px-4 py-2 rounded-lg border border-gray-600 bg-gray-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={selectedEvent?.id || ''}
                  onChange={(e) => {
                    setSelectedEvent(events.find(ev => ev.id === e.target.value) || null);
                    setMessage(null);
                  }}
                >
                  {events.map(event => {
                    const phase = eventPhase(event.start_time, event.end_time);
                    return (
                      <option key={event.id} value={event.id}>
                        {phase === 'live' ? '● Live now — ' : ''}{event.title} — {new Date(event.start_time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                      </option>
                    );
                  })}
                </select>
              )}
            </CardContent>
          </Card>

          {selectedEvent && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold text-white">Check in a volunteer</h2>
                  <Button size="sm" variant="outline" onClick={() => { setEditingAttendance(null); setShowManualModal(true); }}>
                    <Plus size={16} /> Add with times
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Volunteer email or ID</label>
                  <input
                    type="text"
                    placeholder="e.g. volunteer@example.com"
                    className="w-full px-4 py-3 rounded-lg border border-gray-600 bg-gray-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={lookup}
                    onChange={(e) => setLookup(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleCheckIn(); }}
                  />
                </div>

                <Button onClick={handleCheckIn} className="w-full" isLoading={loading} size="lg">
                  <CheckCircle size={20} /> Check in now
                </Button>

                {message && (
                  <div className={`p-4 rounded-lg ${message.type === 'success'
                    ? 'bg-green-900/20 border border-green-800'
                    : 'bg-red-900/20 border border-red-800'}`}>
                    <p className={`font-medium ${message.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>
                      {message.text}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div>
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">Live attendance</h2>
                <div className="flex gap-1">
                  <Badge variant="success" size="sm">{checkedIn} in</Badge>
                  <Badge size="sm">{attendanceList.length} total</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {attendanceList.length === 0 ? (
                <p className="text-slate-400 text-sm text-center py-4">No check-ins yet</p>
              ) : (
                <div className="space-y-3 max-h-[500px] overflow-y-auto">
                  {attendanceList.map(record => (
                    <div key={record.id} className="p-3 bg-gray-700/50 rounded-lg">
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-white truncate">{record.volunteer.full_name}</p>
                          <p className="text-xs text-slate-400 mt-1">
                            {new Date(record.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            {record.check_out_time
                              ? ` – ${new Date(record.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${Number(record.hours_completed)}h`
                              : ' · on site'}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 uppercase">{record.verification_method === 'qr_code' ? 'QR code' : 'Manual'}</p>
                        </div>
                        <div className="flex gap-1 flex-shrink-0">
                          {!record.check_out_time && (
                            <Button size="sm" variant="ghost" title="Check out now" onClick={() => handleCheckOut(record)}>
                              <LogOut size={14} />
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" title="Edit times" onClick={() => { setEditingAttendance(record); setShowManualModal(true); }}>
                            <Edit size={14} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {selectedEvent && (
        <ManualAttendanceModal
          isOpen={showManualModal}
          onClose={() => setShowManualModal(false)}
          eventId={selectedEvent.id}
          onSuccess={loadAttendance}
          initialVolunteer={editingAttendance?.volunteer}
          initialData={editingAttendance ? {
            checkInTime: editingAttendance.check_in_time,
            checkOutTime: editingAttendance.check_out_time ?? '',
          } : undefined}
        />
      )}

      {selectedEvent && (
        <Modal isOpen={showCode} onClose={() => { setShowCode(false); loadAttendance(); }} title="Check-in code">
          <QRCodeGenerator eventId={selectedEvent.id} eventName={selectedEvent.title} />
        </Modal>
      )}
    </div>
  );
}
