import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, CheckCircle, Hourglass } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { motion } from 'framer-motion';
import { supabase, Organization } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../hooks/usePageTitle';
import toast from 'react-hot-toast';

export function OrgSignup() {
  usePageTitle('Partner With Us');
  const { profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [existing, setExisting] = useState<Organization | null | undefined>(undefined);

  // Show the status of an existing application instead of a blank form
  useEffect(() => {
    if (!profile) return;
    supabase.from('organizations').select('*').eq('coordinator_id', profile.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        setExisting((data as Organization | null) ?? null);
        // Approved since last load? pick up the coordinator role
        if (data?.is_verified && profile.role === 'volunteer') refreshProfile();
      });
  }, [profile, refreshProfile]);
  const [formData, setFormData] = useState({
    name: '',
    type: 'ngo',
    location: '',
    description: '',
    website: '',
    email: '',
    phone: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);

    try {
      const { data, error } = await supabase.from('organizations').insert({
        name: formData.name,
        type: formData.type as 'ngo' | 'school' | 'community_center',
        location: formData.location,
        description: formData.description,
        contact_email: formData.email || profile.email,
        contact_phone: formData.phone,
        coordinator_id: profile.id,
      }).select().single();

      if (error) throw error;

      // An admin reviews the request; approval makes this user a coordinator.
      setExisting(data as Organization);
      toast.success('Request submitted for admin approval.');
    } catch (error) {
      console.error('Error submitting org registration:', error);
      toast.error('Failed to submit registration. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (existing === undefined) {
    return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" /></div>;
  }

  if (existing && !existing.is_verified) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center max-w-md mx-auto p-8">
          <div className="w-16 h-16 bg-amber-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <Hourglass className="text-amber-400" size={32} />
          </div>
          <h2 className="text-2xl font-bold text-white mb-4">Waiting for approval</h2>
          <p className="text-slate-300 mb-8">
            Your request for <span className="font-semibold">{existing.name}</span> is with the VolunteerConnect admins.
            Once it is approved you become this organisation's coordinator and can create events.
          </p>
          <Button onClick={() => navigate('/')} variant="outline">Return Home</Button>
        </motion.div>
      </div>
    );
  }

  if (existing && existing.is_verified) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center max-w-md mx-auto p-8"
        >
          <div className="w-16 h-16 bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="text-green-400" size={32} />
          </div>
          <h2 className="text-2xl font-bold text-white mb-4">{existing.name} is approved</h2>
          <p className="text-slate-300 mb-8">
            You are its coordinator. Create events and run check-in from your dashboard.
          </p>
          <Button onClick={() => navigate('/dashboard')}>
            Go to Dashboard
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold text-white">Partner with Us</h1>
        <p className="text-slate-300">Register your NGO or school. An admin reviews each request; once approved you become its coordinator.</p>
      </div>

      <Card>
        <CardHeader>
          <h2 className="text-xl font-semibold text-white flex items-center gap-2">
            <Building2 size={20} className="text-blue-400" />
            Organization Details
          </h2>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid md:grid-cols-2 gap-4">
              <Input
                label="Organization Name"
                placeholder="e.g. Green Earth Foundation"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  Organization Type
                </label>
                <select
                  className="w-full px-4 py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                >
                  <option value="ngo">NGO / Non-Profit</option>
                  <option value="school">School / Educational Inst.</option>
                  <option value="community_center">Community Group</option>
                </select>
              </div>
            </div>

            <Input
              label="Location"
              placeholder="e.g. South Delhi, NCR"
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              required
            />

            <div className="grid md:grid-cols-2 gap-4">
              <Input
                label="Contact Email"
                type="email"
                placeholder="org@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
              <Input
                label="Contact Phone"
                type="tel"
                placeholder="+91 98765 43210"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">
                Description
              </label>
              <textarea
                className="w-full px-4 py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                rows={4}
                placeholder="Describe your organization's mission and what kind of volunteers you're looking for..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div className="flex justify-end pt-4">
              <Button type="submit" isLoading={loading}>
                Submit for approval
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
