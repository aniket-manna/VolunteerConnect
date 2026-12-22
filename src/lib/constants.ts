export const EVENT_CATEGORIES = [
  'Environment',
  'Education',
  'Social Service',
  'Technology',
  'Animal Welfare',
  'Culture',
  'Teaching',
  'Mentoring',
  'Community Service',
  'Fundraising',
  'Sports',
  'Health',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const SKILLS = [
  'Teaching', 'Mentoring', 'Tech Support', 'Content Writing',
  'Event Planning', 'Photography', 'Graphic Design', 'Public Speaking',
  'First Aid', 'Fundraising', 'Sports Coaching', 'Music',
] as const;

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
