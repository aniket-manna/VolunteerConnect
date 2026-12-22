// Photography and video used across the signed-in app: Unsplash photos stored in /public/images/app as
// <id>-800.webp and <id>-1600.webp, and short Pexels loops in /public/videos, so nothing depends on venue wifi.
// A new photo id needs both files downloaded (https://images.unsplash.com/photo-<id>?w=<800|1600>&q=70&fm=webp&fit=crop).
export const photo = (id: string, w = 1600) => `/images/app/${id}-${w <= 800 ? 800 : 1600}.webp`;

// Background video only on screens 768px and wider, and not in data-saver mode or on a 2g/3g connection
// (as on the landing page); everyone else keeps the still photo.
export const canPlayVideo = () => {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !matchMedia('(max-width: 767px)').matches && !(net && (net.saveData || /2g|3g/.test(net.effectiveType ?? '')));
};

const FALLBACK = '1531206715517-5c0ba140b2b8'; // hands stacked together

const CATEGORY_PHOTOS: Record<string, string> = {
  Environment: '1618477461853-cf6ed80faba5', // beach clean-up
  Education: '1529390079861-591de354faf5', // child writing in class
  'Social Service': '1593113598332-cd288d649433', // packing donation boxes
  Technology: '1559136555-9303baea8ebd', // open-plan office with computers
  'Animal Welfare': '1450778869180-41d0601e046e', // dog and cat
  Culture: '1460661419201-fd4cecdf8a8b', // paint brushes
  Teaching: '1509062522246-3755977927d7', // teacher and classroom
  Mentoring: '1544027993-37dbfe43562a', // two hands reaching
  'Community Service': '1559027615-cd4628902d4a', // volunteer in a red shirt
  Fundraising: '1469571486292-0ba58a3f068b', // painted heart on hands
  Sports: '1461896836934-ffe607ba8211', // sprint start on a track
  Health: '1576091160550-2173dba999ef', // laptop and stethoscope
};

export const categoryPhoto = (category: string | undefined, w = 800) =>
  photo(CATEGORY_PHOTOS[category ?? ''] ?? FALLBACK, w);

export interface Backdrop { photo: string; video?: string }

// Full-screen backdrop behind each page; the glass panels sit on top of it.
const BACKDROPS: Record<string, Backdrop> = {
  '/': { photo: '1559027615-cd4628902d4a', video: '/videos/park-loop.mp4' },
  '/events': { photo: FALLBACK },
  '/suggestions': { photo: '1488521787991-ed7bbaae773c' }, // smiling children
  '/leaderboard': { photo: '1511632765486-a01980e01a18', video: '/videos/highfive-loop.mp4' }, // friends at sunset
  '/resources': { photo: '1509062522246-3755977927d7' },
  '/org-signup': { photo: '1469571486292-0ba58a3f068b' }, // painted heart on hands
  '/profile': { photo: '1542601906990-b4d3fb778b09' }, // seedling
  '/signup': { photo: '1527525443983-6e60c75fff46' }, // hands on a log
  '/scanner': { photo: '1559027615-cd4628902d4a' },
  '/scan-attendance': { photo: '1559027615-cd4628902d4a' },
  '/dashboard': { photo: '1517048676732-d65bc937f952' }, // meeting table
  '/admin': { photo: '1559136555-9303baea8ebd' },
};

export const backdropFor = (path: string): Backdrop => BACKDROPS[path] ?? { photo: FALLBACK };
