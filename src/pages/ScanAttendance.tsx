import { useState } from 'react';
import { Scanner } from '@yudiel/react-qr-scanner';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { usePageTitle } from '../hooks/usePageTitle';
import { supabase, RpcResult } from '../lib/supabase';
import { CheckCircle, XCircle, Camera, CameraOff, KeyRound } from 'lucide-react';
import toast from 'react-hot-toast';

type ScanResult = RpcResult<{ action: 'checked_in' | 'checked_out'; event_title: string }>;

const SCAN_ERRORS: Record<string, string> = {
  not_authenticated: 'You must be logged in to check in.',
  invalid_code: 'That code is not valid. Codes change every minute — ask the coordinator for the current one.',
  already_completed: 'You have already checked in and out of this event.',
  too_early: 'Check-in opens 1 hour before the event starts.',
  event_ended: 'This event has already ended.',
  event_full: 'This event is full, so you cannot check in.',
};

export function ScanAttendance() {
  usePageTitle('Check In');
  const [cameraOn, setCameraOn] = useState(false);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const submitCode = async (raw: string) => {
    const value = raw.trim();
    if (!value || loading) return;
    setCameraOn(false);
    setLoading(true);
    setMessage(null);

    try {
      // Check-in / check-out, registration and hours are all handled by the
      // database, so they cannot be altered from the browser.
      const { data, error } = await supabase.rpc('scan_attendance', { p_code: value });
      if (error) throw error;

      const res = data as ScanResult;
      if (!res.success) {
        setMessage({ type: 'error', text: SCAN_ERRORS[res.error ?? ''] ?? 'Failed to process attendance.' });
        return;
      }

      const out = res.action === 'checked_out';
      setMessage({ type: 'success', text: `Checked ${out ? 'out of' : 'in to'} ${res.event_title}${out ? ' — your hours have been recorded.' : '. Scan again when you leave.'}` });
      toast.success(`Checked ${out ? 'out of' : 'in to'} ${res.event_title}`);
      setCode('');
    } catch (error) {
      console.error('Scan error:', error);
      setMessage({ type: 'error', text: 'Failed to process attendance. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-8 px-4 space-y-4">
      <Card>
        <CardHeader>
          <h1 className="text-2xl font-bold text-center text-white">Check in / Check out</h1>
          <p className="text-sm text-center text-slate-400 mt-1">
            Scan the code shown by the event coordinator, or type its 6 characters.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col items-center space-y-5">
          {cameraOn ? (
            <div className="w-full aspect-square bg-black rounded-lg overflow-hidden relative">
              <Scanner
                onScan={(result) => {
                  if (result && result.length > 0) submitCode(result[0].rawValue);
                }}
                onError={(error) => console.warn(error)}
              />
              <div className="absolute inset-0 border-2 border-white/50 m-8 rounded-lg pointer-events-none" />
              <p className="absolute bottom-4 left-0 right-0 text-center text-white text-sm">Point the camera at the event QR code</p>
            </div>
          ) : (
            <Button variant="outline" className="w-full" onClick={() => { setMessage(null); setCameraOn(true); }}>
              <Camera size={18} /> Scan QR with camera
            </Button>
          )}
          {cameraOn && (
            <Button variant="ghost" size="sm" onClick={() => setCameraOn(false)}>
              <CameraOff size={16} /> Stop camera
            </Button>
          )}

          <div className="w-full flex items-center gap-3 text-xs text-slate-400 uppercase tracking-wider">
            <div className="flex-1 h-px bg-slate-700" /> or <div className="flex-1 h-px bg-slate-700" />
          </div>

          <form className="w-full flex gap-2" onSubmit={(e) => { e.preventDefault(); submitCode(code); }}>
            <div className="relative flex-1">
              <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                aria-label="Event code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6))}
                placeholder="A1B2C3"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-600 bg-slate-800 text-white font-mono tracking-[0.25em] uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <Button type="submit" isLoading={loading} disabled={code.length !== 6}>Submit</Button>
          </form>

          {message && (
            <div className={`w-full rounded-lg p-4 flex gap-3 items-start ${message.type === 'success'
              ? 'bg-green-900/20 border border-green-800'
              : 'bg-red-900/20 border border-red-800'}`}>
              {message.type === 'success'
                ? <CheckCircle className="text-green-400 flex-shrink-0" size={20} />
                : <XCircle className="text-red-400 flex-shrink-0" size={20} />}
              <p className={`text-sm font-medium ${message.type === 'success' ? 'text-green-400' : 'text-red-400'}`}>
                {message.text}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
