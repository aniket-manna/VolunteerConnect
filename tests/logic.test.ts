import { describe, expect, it } from 'vitest';
import { scoreEvent, fitsAvailability, MATCH_POINTS } from '../src/lib/matching';
import { toLocalInput, fromLocalInput, eventPhase, greetingFor } from '../src/lib/datetime';
import { certificateHtml } from '../src/lib/certificate';
import { photoProblem, centreCrop } from '../src/lib/avatar';

// A Saturday at 10:00 local time
const saturday10 = new Date(2026, 10, 21, 10, 0);
const event = (over: Partial<Parameters<typeof scoreEvent>[0]> = {}) => ({
  required_skills: ['Teaching', 'First Aid'],
  location: 'Sector 62, Noida',
  start_time: saturday10.toISOString(),
  end_time: new Date(saturday10.getTime() + 3 * 3600_000).toISOString(),
  volunteers_needed: 10,
  volunteers_registered: 2,
  ...over,
});
const farAway = new Date(2026, 9, 1); // weeks before the event: not "starting soon"

describe('smart matching', () => {
  it('scores skills, expert bonus, location and availability', () => {
    const { score, reasons } = scoreEvent(event(), {
      skills: [{ skill_name: 'teaching', proficiency: 'expert' }, { skill_name: 'Music' }],
      availability: [{ day_of_week: 'Saturday', start_time: '09:00:00', end_time: '17:00:00' }],
      location: 'Noida',
      now: farAway,
    });
    expect(score).toBe(MATCH_POINTS.skill + MATCH_POINTS.expertBonus + MATCH_POINTS.location + MATCH_POINTS.availability);
    expect(reasons).toEqual(['Matches 1 of 2 required skills', 'Near your location', 'Fits your availability']);
  });

  it('adds urgency and scarcity, and caps at 100', () => {
    const now = new Date(saturday10.getTime() - 24 * 3600_000);
    const { score, reasons } = scoreEvent(event({ volunteers_registered: 8 }), {
      skills: [{ skill_name: 'Teaching', proficiency: 'expert' }, { skill_name: 'First Aid', proficiency: 'expert' }],
      availability: [{ day_of_week: 'Saturday', start_time: '08:00', end_time: '12:00' }],
      location: 'noida',
      now,
    });
    expect(score).toBe(100);
    expect(reasons).toContain('Starting soon');
    expect(reasons).toContain('Only a few spots left');
  });

  it('falls back to "New opportunity" when nothing matches', () => {
    expect(scoreEvent(event(), { skills: [], availability: [], now: farAway })).toEqual({ score: 0, reasons: ['New opportunity'] });
  });

  it('availability checks the day and the time window', () => {
    const slot = (day: string, s: string, e: string) => [{ day_of_week: day, start_time: s, end_time: e }];
    expect(fitsAvailability(saturday10.toISOString(), slot('Saturday', '10:00', '11:00'))).toBe(true);
    expect(fitsAvailability(saturday10.toISOString(), slot('Saturday', '11:00', '12:00'))).toBe(false);
    expect(fitsAvailability(saturday10.toISOString(), slot('Sunday', '00:00', '23:59'))).toBe(false);
  });
});

describe('datetime helpers', () => {
  it('round-trips a datetime-local value through UTC without shifting it', () => {
    const local = '2026-11-16T10:30';
    expect(toLocalInput(fromLocalInput(local))).toBe(local);
  });

  it('handles empty and invalid values', () => {
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('not a date')).toBe('');
    expect(fromLocalInput('')).toBeNull();
  });

  it('classifies event phases', () => {
    const s = '2026-11-16T10:00:00Z', e = '2026-11-16T12:00:00Z';
    expect(eventPhase(s, e, new Date('2026-11-16T09:00:00Z'))).toBe('upcoming');
    expect(eventPhase(s, e, new Date('2026-11-16T11:00:00Z'))).toBe('live');
    expect(eventPhase(s, e, new Date('2026-11-16T13:00:00Z'))).toBe('ended');
  });
});

describe('certificate', () => {
  it('escapes names so they cannot inject HTML', () => {
    const html = certificateHtml({
      volunteerName: '<script>alert(1)</script>', collegeName: 'A & B', certificateNumber: 'VC-1',
      totalHours: 13.5, eventsCompleted: 4, issuedDate: '2026-11-15', verifiedVolunteer: true,
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).toContain('13.5');
    expect(html).toContain('Identity verified');
  });
});

describe('profile photos', () => {
  it('accepts images up to 15 MB and rejects other files', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 4_000_000 })).toBeNull();
    expect(photoProblem({ type: 'image/heic', size: 1_000 })).toBeNull(); // the browser decides if it can read it
    expect(photoProblem({ type: 'application/pdf', size: 1_000 })).toMatch(/image file/);
    expect(photoProblem({ type: 'image/png', size: 16 * 1024 * 1024 })).toMatch(/too large/);
  });

  it('crops the centre square of landscape and portrait photos', () => {
    expect(centreCrop(4000, 3000, 1)).toEqual({ sx: 500, sy: 0, sw: 3000, sh: 3000 });
    expect(centreCrop(1080, 1920, 1)).toEqual({ sx: 0, sy: 420, sw: 1080, sh: 1080 });
    expect(centreCrop(512, 512, 1)).toEqual({ sx: 0, sy: 0, sw: 512, sh: 512 });
  });

  it('crops a 3:1 cover strip from wide, tall and very wide photos', () => {
    expect(centreCrop(4500, 3000, 3)).toEqual({ sx: 0, sy: 750, sw: 4500, sh: 1500 });
    expect(centreCrop(1080, 1920, 3)).toEqual({ sx: 0, sy: 780, sw: 1080, sh: 360 });
    expect(centreCrop(6000, 1000, 3)).toEqual({ sx: 1500, sy: 0, sw: 3000, sh: 1000 });
  });
});

describe('home greeting', () => {
  it('follows the time of day, including the small hours', () => {
    expect([0, 2, 4].map(greetingFor)).toEqual(['Up late', 'Up late', 'Up late']);
    expect([5, 9, 11].map(greetingFor)).toEqual(['Good morning', 'Good morning', 'Good morning']);
    expect([12, 16].map(greetingFor)).toEqual(['Good afternoon', 'Good afternoon']);
    expect([17, 21].map(greetingFor)).toEqual(['Good evening', 'Good evening']);
    expect(greetingFor(22)).toBe('Up late');
  });
});
