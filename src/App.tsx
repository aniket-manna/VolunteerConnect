import { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Auth } from './pages/Auth';
import { Home } from './pages/Home';
import { VolunteerSignup } from './pages/VolunteerSignup';
import { RoleSuggestions } from './pages/RoleSuggestions';
import { Events } from './pages/Events';
import { Profile } from './pages/Profile';
import { AttendanceScanner } from './pages/AttendanceScanner';
import { ScanAttendance } from './pages/ScanAttendance';
import { Dashboard } from './pages/Dashboard';
import { Leaderboard } from './pages/Leaderboard';
import { OrgSignup } from './pages/OrgSignup';
import { Resources } from './pages/Resources';
import { NotFound } from './pages/NotFound';
import { ResetPassword } from './pages/ResetPassword';
import { Admin } from './pages/Admin';
import { Layout } from './components/Layout';
import { RequireRole } from './components/RequireRole';
import { isSupabaseConfigured } from './lib/supabase';
import { Toaster } from 'react-hot-toast';

function SetupNeeded() {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
      <div className="max-w-lg bg-slate-900 border border-slate-800 p-8 space-y-4">
        <h1 className="text-xl font-bold text-white">Connect VolunteerConnect to Supabase</h1>
        <p className="text-sm text-slate-400">
          The app could not find its Supabase settings. Copy <code>.env.example</code> to <code>.env</code>,
          fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> from your Supabase
          project (Project Settings → API), then restart <code>npm run dev</code>.
        </p>
        <p className="text-sm text-slate-400">The README's "Demo setup" section has the full steps.</p>
      </div>
    </div>
  );
}

// The landing page is a static file outside the React app, so it needs a full page load.
function ToLanding() {
  useEffect(() => { window.location.replace('/landing.html'); }, []);
  return null;
}

function AppContent() {
  const { user, profile, loading } = useAuth();

  if (!isSupabaseConfigured) return <SetupNeeded />;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center" role="status">
          <div className="animate-spin rounded-full h-10 w-10 border border-slate-800 border-t-white mx-auto mb-6"></div>
          <p className="font-mono text-[11px] uppercase tracking-[2px] text-slate-400">Loading…</p>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <Routes>
        <Route path="/" element={<ToLanding />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* /login and any deep link (e.g. /events) show sign-in, then stay on that path once signed in */}
        <Route path="*" element={<Auth />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/signup" element={<VolunteerSignup />} />
        <Route path="/suggestions" element={<RequireRole roles={['volunteer']}><RoleSuggestions /></RequireRole>} />
        <Route path="/events" element={<Events />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/org-signup" element={<RequireRole roles={['volunteer', 'coordinator']}><OrgSignup /></RequireRole>} />
        <Route path="/resources" element={<Resources />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/scanner" element={<RequireRole roles={['coordinator']}><AttendanceScanner /></RequireRole>} />
        <Route path="/scan-attendance" element={<RequireRole roles={['volunteer']}><ScanAttendance /></RequireRole>} />
        <Route path="/dashboard" element={<RequireRole roles={['coordinator', 'admin']}><Dashboard /></RequireRole>} />
        <Route path="/admin" element={<RequireRole roles={['admin']}><Admin /></RequireRole>} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/404" element={<NotFound />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
    </Layout>
  );
}

function App() {
  return (
    <>
      <AuthProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            // DESIGN.md look (as on the landing and sign-in pages): square glass panel, serif body text, weight 400
            style: {
              borderRadius: 0,
              background: 'rgba(20, 20, 20, 0.85)',
              backdropFilter: 'blur(20px) saturate(160%)',
              WebkitBackdropFilter: 'blur(20px) saturate(160%)',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.12)',
              color: '#e6e6e6',
              fontFamily: '"Cormorant Garamond", Garamond, "Times New Roman", serif',
              fontSize: '16px',
              fontWeight: 400,
              lineHeight: 1.5,
              padding: '12px 16px',
            },
            success: {
              iconTheme: { primary: '#5fa657', secondary: '#000000' },
            },
            error: {
              iconTheme: { primary: '#d4a017', secondary: '#000000' },
            },
            loading: {
              iconTheme: { primary: '#ffffff', secondary: '#3a3a3a' },
            },
          }}
        />
        <AppContent />
      </AuthProvider>
    </>
  );
}

export default App;
