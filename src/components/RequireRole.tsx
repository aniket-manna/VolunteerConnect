import { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Profile } from '../lib/supabase';
import { Button } from './ui/Button';

type Role = Profile['role'];

/** Renders children only for the given roles; everyone else sees a friendly message. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { profile } = useAuth();
  const navigate = useNavigate();

  if (profile && roles.includes(profile.role)) return <>{children}</>;

  const who = roles.map(r => `${r}s`).join(' and ');
  return (
    <div className="max-w-md mx-auto py-20 text-center space-y-4">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-900/20 flex items-center justify-center">
        <ShieldAlert className="text-amber-400" size={28} />
      </div>
      <h1 className="text-xl font-bold text-white">This page is for {who}</h1>
      <p className="text-slate-400 text-sm">
        You are signed in as a <span className="font-semibold capitalize">{profile?.role}</span>.
      </p>
      <Button onClick={() => navigate('/')}>Go to Home</Button>
    </div>
  );
}
