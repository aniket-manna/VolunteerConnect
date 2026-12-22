import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase, RpcResult } from '../../lib/supabase';

interface QRCodeGeneratorProps {
  eventId: string;
  eventName: string;
}

type CodeResult = RpcResult<{ code: string; expires_at: string; event_title: string }>;

/**
 * Shows the event's check-in code as a QR code plus the 6 characters to type.
 * The code comes from the database and changes every minute, so a photo of an
 * old code cannot be used to check in from somewhere else.
 */
export function QRCodeGenerator({ eventId, eventName }: QRCodeGeneratorProps) {
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const fetchCode = useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc('get_event_checkin_code', { p_event_id: eventId });
    const res = data as CodeResult | null;
    if (rpcError || !res?.success || !res.code || !res.expires_at) {
      setError(res?.error === 'forbidden' ? 'Only this event\'s coordinator can show its code.' : 'Could not load the check-in code.');
      return;
    }
    setError(null);
    setCode(res.code);
    setExpiresAt(new Date(res.expires_at).getTime());
  }, [eventId]);

  useEffect(() => { fetchCode(); }, [fetchCode]);

  // Count down, and fetch the next code as soon as this one rotates
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) fetchCode();
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt, fetchCode]);

  return (
    <div className="p-6 flex flex-col items-center space-y-4">
      <p className="text-sm font-semibold text-slate-300 text-center">{eventName}</p>
      {error ? (
        <p className="text-sm text-red-400 text-center py-10">{error}</p>
      ) : !code ? (
        <div className="w-[232px] h-[232px] rounded-lg bg-slate-700 animate-pulse" />
      ) : (
        <>
          <div className="bg-white p-4 rounded-lg shadow-sm border">
            <QRCodeSVG value={code} size={200} level="M" includeMargin={false} />
          </div>
          <div className="text-center">
            <p className="text-xs uppercase tracking-wider text-slate-500">Or type this code</p>
            <p className="font-mono text-4xl font-bold tracking-[0.3em] text-white mt-1">{code}</p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <RefreshCw size={12} className={secondsLeft <= 5 ? 'animate-spin' : ''} />
            New code in {secondsLeft}s
          </div>
        </>
      )}
      <p className="text-xs text-slate-400 text-center flex items-start gap-1.5 max-w-xs">
        <ShieldCheck size={14} className="flex-shrink-0 mt-0.5 text-emerald-400" />
        Volunteers scan once to check in and again to check out. Codes change every minute and stop working after 3 minutes.
      </p>
    </div>
  );
}
