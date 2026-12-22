import { ReactNode, useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Home, Calendar, User, Sparkles, QrCode, LayoutDashboard, Trophy, BookOpen, Building2, Menu, X, ShieldCheck } from 'lucide-react';
import { NotificationCenter } from './NotificationCenter';
import { useAuth } from '../contexts/AuthContext';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { backdropFor, canPlayVideo, photo } from '../lib/media';
import { Avatar } from './ui/Avatar';

interface LayoutProps {
  children: ReactNode;
}

// DESIGN.md chrome: transparent-to-glass nav, wide-tracked wordmark, mono uppercase links, hairlines only.
const glass = 'bg-black/40 backdrop-blur-xl backdrop-saturate-150';
const monoLink = 'font-mono text-[11px] uppercase tracking-[2px]';

export function Layout({ children }: LayoutProps) {
  const { profile, signOut } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMenuOpen]);

  const handleSignOut = async () => {
    try { await signOut(); } catch (error) { console.error('Error signing out:', error); }
  };

  const navItems = [
    { path: '/', label: 'Home', icon: Home, roles: ['volunteer', 'coordinator', 'admin'] },
    { path: '/events', label: 'Events', icon: Calendar, roles: ['volunteer', 'coordinator', 'admin'] },
    { path: '/suggestions', label: 'For You', icon: Sparkles, roles: ['volunteer'] },
    { path: '/leaderboard', label: 'Leaderboard', icon: Trophy, roles: ['volunteer', 'coordinator', 'admin'] },
    { path: '/resources', label: 'Resources', icon: BookOpen, roles: ['volunteer', 'coordinator', 'admin'] },
    { path: '/org-signup', label: 'Partner', icon: Building2, roles: ['volunteer'] },
    { path: '/profile', label: 'Profile', icon: User, roles: ['volunteer', 'coordinator', 'admin'] },
    { path: '/scan-attendance', label: 'Scan QR', icon: QrCode, roles: ['volunteer'] },
    { path: '/scanner', label: 'Attendance', icon: QrCode, roles: ['coordinator'] },
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['coordinator', 'admin'] },
    { path: '/admin', label: 'Admin', icon: ShieldCheck, roles: ['admin'] },
  ];

  const visibleNavItems = navItems.filter(item => profile && item.roles.includes(profile.role));

  // Desktop top nav: key pages only
  const topNavItems = visibleNavItems.filter(item =>
    ['/', '/events', '/suggestions', '/scan-attendance', '/scanner', '/leaderboard', '/dashboard', '/admin'].includes(item.path)
  );

  // Mobile bottom nav
  const mobileNavItems = visibleNavItems.filter(item =>
    ['/', '/events', '/scan-attendance', '/scanner', '/dashboard', '/admin', '/profile'].includes(item.path)
  ).slice(0, 5);

  const backdrop = backdropFor(location.pathname);
  const reduceMotion = useReducedMotion();

  return (
    // isolate: lets the -z-10 backdrop sit above this div's black background
    <div className="relative isolate min-h-screen bg-slate-950 pb-16 md:pb-0">
      {/* Page backdrop: photo (or looping video) per section, darkened so text and glass stay readable */}
      <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden">
        <AnimatePresence initial={false}>
          <motion.div key={backdrop.video ?? backdrop.photo} className="absolute inset-0"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
            <img src={photo(backdrop.photo, 2000)} alt="" className="h-full w-full object-cover" />
            {backdrop.video && !reduceMotion && canPlayVideo() && (
              <video src={backdrop.video} autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />
            )}
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/75 to-black/90" />
      </div>

      {/* Top nav */}
      <nav className={`sticky top-0 z-50 border-b border-white/10 ${glass}`} aria-label="Primary">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-14 items-center justify-between gap-6">
            <div className="flex items-center gap-10">
              <Link to="/" className="font-display text-sm uppercase leading-none tracking-[6px] text-white">
                VolunteerConnect
              </Link>
              <div className="hidden lg:flex items-center gap-6">
                {topNavItems.map(item => {
                  const isActive = location.pathname === item.path;
                  return (
                    <Link key={item.path} to={item.path} aria-current={isActive ? 'page' : undefined}
                      className={`relative py-5 ${monoLink} transition-colors ${isActive ? 'text-white' : 'text-slate-400 hover:text-white'}`}>
                      {item.label}
                      {isActive && (
                        <motion.div layoutId="navIndicator" className="absolute -bottom-px left-0 right-0 h-px bg-white" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <NotificationCenter />
              <Link to="/profile" className="hidden md:flex items-center gap-3 pl-4 border-l border-white/10">
                <Avatar path={profile?.avatar_url} name={profile?.full_name} className="h-8 w-8 rounded-full text-sm" />
                <span className="text-left">
                  <span className="block text-sm leading-none text-white">{profile?.full_name?.split(' ')[0]}</span>
                  <span className={`block mt-1 font-mono text-[10px] uppercase tracking-[2px] text-slate-400`}>{profile?.role}</span>
                </span>
              </Link>
              <button onClick={() => setIsMenuOpen(true)} aria-label="Open menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-700 text-slate-300 transition-colors hover:border-white hover:text-white">
                <Menu size={18} />
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Slide-over menu */}
      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsMenuOpen(false)} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50" />
            <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              role="dialog" aria-modal="true" aria-label="Menu"
              className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-white/10 bg-slate-900/90 backdrop-blur-xl sm:w-[360px]">
              <div className="flex items-center justify-between gap-4 border-b border-slate-800 p-5">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar path={profile?.avatar_url} name={profile?.full_name} className="h-10 w-10 rounded-full text-lg" />
                  <div className="min-w-0">
                    <p className="truncate text-base text-white">{profile?.full_name}</p>
                    <p className="truncate font-mono text-[10px] uppercase tracking-[2px] text-slate-400">{profile?.role} · {profile?.email}</p>
                  </div>
                </div>
                <button onClick={() => setIsMenuOpen(false)} aria-label="Close menu"
                  className="inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-slate-700 text-slate-300 transition-colors hover:border-white hover:text-white">
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5">
                {visibleNavItems.map(item => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.path;
                  return (
                    <Link key={item.path} to={item.path} onClick={() => setIsMenuOpen(false)} aria-current={isActive ? 'page' : undefined}
                      className={`flex items-center gap-4 border-b border-slate-800 py-4 ${monoLink} transition-colors ${isActive ? 'text-white' : 'text-slate-400 hover:text-white'}`}>
                      <Icon size={16} strokeWidth={1.5} />
                      <span className="flex-1">{item.label}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  );
                })}
              </div>

              <div className="border-t border-slate-800 p-5">
                <button onClick={() => { handleSignOut(); setIsMenuOpen(false); }}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-red-400 font-mono text-[13px] uppercase tracking-[2.5px] text-red-400 transition-colors hover:bg-red-400/10">
                  <LogOut size={16} />
                  Sign out
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <AnimatePresence mode="wait">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer (desktop) */}
      <footer className="hidden md:block border-t border-slate-800 mt-24">
        <div className="max-w-7xl mx-auto flex flex-col items-center gap-4 px-4 py-12 sm:px-6 lg:px-8">
          <span className="font-display text-sm uppercase leading-none tracking-[6px] text-white">VolunteerConnect</span>
          <p className="text-sm text-slate-400">© 2026 VolunteerConnect</p>
        </div>
      </footer>

      {/* Mobile bottom nav */}
      <nav className={`md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 ${glass}`} aria-label="Primary mobile">
        <div className="flex items-stretch justify-around">
          {mobileNavItems.map(item => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link key={item.path} to={item.path} aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-1 flex-col items-center justify-center gap-1 py-2.5 transition-colors ${isActive ? 'text-white' : 'text-slate-400'}`}>
                {isActive && <motion.div layoutId="mobileNav" className="absolute top-0 h-px w-10 bg-white" />}
                <Icon size={18} strokeWidth={isActive ? 2 : 1.5} />
                <span className="font-mono text-[9px] uppercase tracking-[1.5px]">{item.label === 'Dashboard' ? 'Dash' : item.label === 'Scan QR' ? 'Scan' : item.label === 'Leaderboard' ? 'Ranks' : item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
