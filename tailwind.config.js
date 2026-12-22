// The whole app follows DESIGN.md: one dark theme (the system has no light mode), monochrome with an
// ice-blue link colour, square corners except pills, no shadows, weight 400 everywhere, and a serif
// body / condensed uppercase display / mono label trio. Existing Tailwind classes are remapped here so
// pages keep their markup; every colour class in src/ is written for a black background.

const DISPLAY = ['"Saira Condensed"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'];
const TEXT = ['"Cormorant Garamond"', 'Garamond', '"Times New Roman"', 'serif'];
const MONO = ['"JetBrains Mono"', 'ui-monospace', '"SF Mono"', '"Cascadia Mono"', 'monospace'];

// Neutral scale for a black canvas: 950 canvas, 900 card, 800 hairline, 700 strong hairline, 400/500 muted, 300 body.
const neutral = {
  50: '#ffffff', 100: '#f2f2f2', 200: '#e6e6e6', 300: '#cccccc', 400: '#999999', 500: '#999999',
  600: '#666666', 700: '#3a3a3a', 800: '#262626', 900: '#141414', 950: '#000000',
};

// Blue was the old accent. 300/400 (links, text) become the link ice-blue; 500-700 (buttons, bars,
// focus rings) become the white primary; the rest are near-black tints.
const blue = {
  50: '#141414', 100: '#1f1f1f', 200: '#262626', 300: '#c3d9f3', 400: '#c3d9f3', 500: '#ffffff',
  600: '#ffffff', 700: '#e6e6e6', 800: '#262626', 900: '#141414', 950: '#0d0d0d',
};

// Build a scale around one base colour: light tints for text on black, darker shades for tinted fills.
const mix = (hex, target, amount) => {
  const a = hex.match(/\w\w/g).map((h) => parseInt(h, 16));
  const b = target.match(/\w\w/g).map((h) => parseInt(h, 16));
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('');
};
const scale = (base) => ({
  50: mix(base, '#ffffff', 0.9), 100: mix(base, '#ffffff', 0.8), 200: mix(base, '#ffffff', 0.6),
  300: mix(base, '#ffffff', 0.3), 400: base, 500: base, 600: mix(base, '#000000', 0.15),
  700: mix(base, '#000000', 0.3), 800: mix(base, '#000000', 0.5), 900: mix(base, '#000000', 0.7),
  950: mix(base, '#000000', 0.82),
});
const success = scale('#5fa657'); // DESIGN.md success
const warning = scale('#d4a017'); // DESIGN.md warning
const danger = scale('#e0685c'); // not in DESIGN.md: destructive actions and errors still need a signal
const ice = scale('#c3d9f3'); // DESIGN.md link colour, standing in for the old purple/indigo category accents

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    borderRadius: { none: '0', sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0', '2xl': '0', '3xl': '0', full: '9999px' },
    boxShadow: { none: 'none', sm: 'none', DEFAULT: 'none', md: 'none', lg: 'none', xl: 'none', '2xl': 'none', inner: 'none' },
    fontWeight: {
      thin: '400', extralight: '400', light: '400', normal: '400', medium: '400', semibold: '400', bold: '400', extrabold: '400', black: '400',
    },
    extend: {
      colors: {
        slate: neutral, gray: neutral, zinc: neutral, neutral, stone: neutral,
        blue, sky: ice, cyan: ice, indigo: ice, violet: ice, purple: ice, fuchsia: ice,
        green: success, emerald: success, lime: success, teal: success,
        amber: warning, yellow: warning, orange: warning,
        red: danger, rose: danger, pink: danger,
      },
      fontFamily: {
        sans: TEXT,
        mono: MONO,
        display: DISPLAY,
        'vc-display': DISPLAY,
        'vc-text': TEXT,
        'vc-mono': MONO,
      },
      // The serif body face has a small x-height, so the small steps run a size larger than Tailwind's default.
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.25rem' }],
        sm: ['0.9375rem', { lineHeight: '1.4rem' }],
        base: ['1.0625rem', { lineHeight: '1.6rem' }],
      },
      animation: {
        shimmer: 'shimmer 2s ease-in-out infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
    },
  },
  plugins: [],
};
