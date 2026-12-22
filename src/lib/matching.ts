// Rule-based event matching for the "For You" page.
// Each rule adds points and a human-readable reason; the score is capped at 100.

export interface MatchableEvent {
  required_skills?: string[] | null;
  location: string;
  start_time: string;
  end_time: string;
  volunteers_needed: number;
  volunteers_registered: number;
}

export interface VolunteerSkill {
  skill_name: string;
  proficiency?: string | null;
}

export interface AvailabilitySlot {
  day_of_week: string;
  start_time: string; // "HH:MM" or "HH:MM:SS"
  end_time: string;
}

export interface MatchInput {
  skills: VolunteerSkill[];
  availability: AvailabilitySlot[];
  location?: string | null;
  now?: Date;
}

export const MATCH_POINTS = {
  skill: 25,          // per required skill the volunteer has
  expertBonus: 5,     // extra per matching skill at "expert" level
  location: 20,
  availability: 15,
  startingSoon: 10,   // within 72 hours
  limitedSpots: 10,   // 1-3 spots left
} as const;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** True when the event's start (local time) falls inside one of the volunteer's weekly slots. */
export function fitsAvailability(startIso: string, slots: AvailabilitySlot[]): boolean {
  const start = new Date(startIso);
  const day = DAY_NAMES[start.getDay()];
  const at = start.getHours() * 60 + start.getMinutes();
  return slots.some(s => s.day_of_week === day && at >= minutes(s.start_time) && at < minutes(s.end_time));
}

export function scoreEvent(event: MatchableEvent, input: MatchInput): { score: number; reasons: string[] } {
  const now = input.now ?? new Date();
  let score = 0;
  const reasons: string[] = [];

  const required = (event.required_skills ?? []).map(s => s.toLowerCase());
  const matched = input.skills.filter(s => required.includes(s.skill_name.toLowerCase()));
  if (matched.length > 0) {
    score += matched.length * MATCH_POINTS.skill;
    const experts = matched.filter(s => s.proficiency === 'expert').length;
    score += experts * MATCH_POINTS.expertBonus;
    reasons.push(`Matches ${matched.length} of ${required.length} required skill${required.length === 1 ? '' : 's'}`);
  }

  const loc = input.location?.trim().toLowerCase();
  if (loc && event.location.toLowerCase().includes(loc)) {
    score += MATCH_POINTS.location;
    reasons.push('Near your location');
  }

  if (input.availability.length > 0 && fitsAvailability(event.start_time, input.availability)) {
    score += MATCH_POINTS.availability;
    reasons.push('Fits your availability');
  }

  const hoursUntil = (new Date(event.start_time).getTime() - now.getTime()) / 3_600_000;
  if (hoursUntil > 0 && hoursUntil < 72) {
    score += MATCH_POINTS.startingSoon;
    reasons.push('Starting soon');
  }

  const spotsLeft = event.volunteers_needed - event.volunteers_registered;
  if (spotsLeft > 0 && spotsLeft <= 3) {
    score += MATCH_POINTS.limitedSpots;
    reasons.push('Only a few spots left');
  }

  if (reasons.length === 0) reasons.push('New opportunity');
  return { score: Math.min(100, score), reasons };
}
