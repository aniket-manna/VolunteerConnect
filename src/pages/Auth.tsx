import { useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { usePageTitle } from '../hooks/usePageTitle';
import toast from 'react-hot-toast';
import { canPlayVideo, photo } from '../lib/media';

// Styled to DESIGN.md, like public/landing.html: black canvas, uppercase tracked display type,
// serif body, mono labels, underline-only inputs, transparent pill buttons, glass only over photography.

type Mode = 'login' | 'signup' | 'forgot';

const COPY: Record<Mode, { title: string; lede: string; submit: string; pageTitle: string }> = {
  login: {
    title: 'Welcome back',
    lede: 'Sign in to find events, check in on site and see every verified hour.',
    submit: 'Sign in',
    pageTitle: 'Sign in',
  },
  signup: {
    title: 'Create your account',
    lede: 'One profile for your skills, your week and every hour you give.',
    submit: 'Create account',
    pageTitle: 'Create account',
  },
  forgot: {
    title: 'Reset password',
    lede: "Enter your email and we'll send you a link to choose a new password.",
    submit: 'Send reset link',
    pageTitle: 'Reset password',
  },
};

const EASE = [0.16, 1, 0.3, 1] as const;
const mono = 'font-vc-mono text-[11px] uppercase tracking-[2px]';
const glass =
  'border border-white/25 bg-white/10 backdrop-blur-[20px] backdrop-saturate-[1.6] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]';

function Field({ label, hint, id, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; id: string; hint?: string }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className={`${mono} text-[#999]`}>{label}</label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
        className="h-11 w-full rounded-none border-0 border-b border-[#3a3a3a] bg-transparent px-0 py-3 font-vc-text text-base text-white placeholder:text-[#666] focus:border-white focus:shadow-[0_1px_0_0_#fff] focus:outline-none"
      />
      {hint && <p id={`${id}-hint`} className="font-vc-text text-sm text-[#999]">{hint}</p>}
    </div>
  );
}

export function Auth() {
  // landing-page sign-up links pass ?mode=signup so new visitors don't land on "Welcome back"
  const [mode, setMode] = useState<Mode>(() =>
    new URLSearchParams(window.location.search).get('mode') === 'signup' ? 'signup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [videoOn, setVideoOn] = useState(false);
  const [videoPaused, setVideoPaused] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduceMotion = useReducedMotion();

  const { signIn, signUp } = useAuth();
  const copy = COPY[mode];
  usePageTitle(copy.pageTitle);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        if (!email.trim()) throw new Error('Please enter your email address');
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success('Password reset email sent! Check your inbox.');
        setMode('login');
      } else if (mode === 'signup') {
        if (!fullName.trim()) throw new Error('Full name is required');
        await signUp(email, password, fullName);
      } else {
        await signIn(email, password);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  const toggleVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { void v.play().catch(() => {}); setVideoPaused(false); }
    else { v.pause(); setVideoPaused(true); }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-black text-[#cccccc] antialiased lg:flex-row">
        {/* Photo / video panel */}
        <div className="relative isolate h-[34vh] min-h-[240px] overflow-hidden lg:sticky lg:top-0 lg:h-screen lg:w-1/2">
          <img
            src={photo('1542601906990-b4d3fb778b09', 1600)}
            alt="Cupped hands holding a small green seedling"
            className="absolute inset-0 -z-10 h-full w-full object-cover brightness-[.45]"
          />
          {!reduceMotion && canPlayVideo() && (
            <video
              ref={videoRef}
              src="/videos/highfive-loop.mp4"
              muted
              loop
              playsInline
              autoPlay
              aria-hidden="true"
              onPlaying={() => setVideoOn(true)}
              className={`absolute inset-0 -z-10 h-full w-full object-cover brightness-[.45] transition-opacity duration-[1400ms] ${videoOn ? 'opacity-100' : 'opacity-0'}`}
            />
          )}

          <a
            href="/landing.html"
            className="absolute left-4 top-5 font-vc-display text-sm uppercase leading-none tracking-[6px] text-white sm:left-10"
          >
            VolunteerConnect
          </a>

          <motion.div
            className="absolute inset-x-4 bottom-6 hidden max-w-xl sm:inset-x-10 sm:bottom-10 lg:block"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.2, ease: EASE, delay: 0.3 }}
          >
            <p className={`${mono} mb-4 text-white`}>Students · NGOs · Schools · Community organisations</p>
            <p className="font-vc-display text-5xl uppercase leading-[1.15] tracking-[3px] text-white">Every hour, verified</p>
            <p className={`mt-6 max-w-md p-4 font-vc-text text-base text-[#e6e6e6] ${glass}`}>
              Check in with a rotating code, check out when you leave. Your hours, badges and certificate come straight from real attendance.
            </p>
          </motion.div>

          {videoOn && (
            <button
              type="button"
              onClick={toggleVideo}
              aria-pressed={videoPaused}
              aria-label={videoPaused ? 'Play background video' : 'Pause background video'}
              className={`absolute bottom-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full text-white sm:bottom-10 sm:right-10 ${glass}`}
            >
              {videoPaused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
            </button>
          )}
        </div>

        {/* Form panel */}
        <main className="flex flex-1 items-center justify-center px-4 py-16 sm:px-10 lg:py-24">
          <div className="w-full max-w-[400px]">
            {mode !== 'forgot' && (
              <div className="mb-12 flex gap-8 border-b border-[#262626]">
                {(['login', 'signup'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    aria-pressed={mode === m}
                    className={`-mb-px border-b pb-3 ${mono} text-xs ${mode === m ? 'border-white text-white' : 'border-transparent text-[#999]'}`}
                  >
                    {m === 'login' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>
            )}

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.45, ease: EASE }}
              >
                <h1 className="font-vc-display text-[32px] uppercase leading-[1.2] tracking-[2px] text-white">{copy.title}</h1>
                <p className="mt-3 font-vc-text text-base text-[#cccccc]">{copy.lede}</p>

                <form onSubmit={handleSubmit} className="mt-10 grid gap-8">
                  {mode === 'signup' && (
                    <Field id="auth-name" label="Full name" type="text" autoComplete="name" placeholder="Your name"
                      value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                  )}
                  <Field id="auth-email" label="Email address" type="email" autoComplete="email" placeholder="you@example.com"
                    value={email} onChange={(e) => setEmail(e.target.value)} required />
                  {mode !== 'forgot' && (
                    <Field id="auth-password" label="Password" type="password" placeholder="••••••••"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      hint={mode === 'signup' ? 'At least 6 characters.' : undefined}
                      value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
                  )}

                  {error && (
                    <p role="alert" className="border-l border-[#d4a017] pl-3 font-vc-text text-sm text-[#e6e6e6]">{error}</p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    aria-busy={loading}
                    className="inline-flex h-11 w-full items-center justify-center rounded-full border border-white bg-transparent px-8 font-vc-mono text-sm uppercase leading-none tracking-[2.5px] text-white active:opacity-60 disabled:cursor-wait disabled:opacity-50"
                  >
                    {loading ? 'Please wait…' : copy.submit}
                  </button>
                </form>

                <div className="mt-8 flex flex-wrap justify-between gap-4">
                  {mode === 'login' && (
                    <button type="button" onClick={() => switchMode('forgot')} className={`${mono} text-[#c3d9f3] underline underline-offset-4`}>
                      Forgot password?
                    </button>
                  )}
                  {mode === 'forgot' && (
                    <button type="button" onClick={() => switchMode('login')} className={`${mono} text-[#c3d9f3] underline underline-offset-4`}>
                      ← Back to sign in
                    </button>
                  )}
                  <a href="/landing.html" className={`${mono} text-[#999]`}>Back to home</a>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
