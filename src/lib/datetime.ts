// <input type="datetime-local"> works in the browser's local time with no
// timezone ("2026-11-16T10:00"), while the database stores UTC instants.
// Converting through these helpers keeps times correct in every timezone.

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO timestamp (or Date) -> value for a datetime-local input, in local time. */
export function toLocalInput(value: string | Date | null | undefined): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local value (local time) -> ISO timestamp in UTC. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export type EventPhase = 'upcoming' | 'live' | 'ended';

export function eventPhase(startIso: string, endIso: string, now = new Date()): EventPhase {
  if (now < new Date(startIso)) return 'upcoming';
  if (now <= new Date(endIso)) return 'live';
  return 'ended';
}

/** "2 hours ago", "in 3 days", ... */
export function relativeTime(iso: string, now = new Date()): string {
  const diffSec = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400], ['hour', 3600], ['minute', 60],
  ];
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const [unit, secs] of units) {
    if (abs >= secs) return rtf.format(Math.round(diffSec / secs), unit);
  }
  return 'just now';
}

/** Greeting for the hour of day (0-23) in the user's own time zone. */
export function greetingFor(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Up late';
}
