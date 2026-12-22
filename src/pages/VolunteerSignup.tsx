import { useEffect, useState } from 'react';
import { Save, ArrowRight, ArrowLeft, CheckCircle } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent } from '../components/ui/Card';
import { useAuth } from '../contexts/AuthContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { supabase } from '../lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { SKILLS, DAYS } from '../lib/constants';

const steps = [
  { id: 1, title: 'Basic Info', description: 'Your details' },
  { id: 2, title: 'Skills', description: 'Your expertise' },
  { id: 3, title: 'Availability', description: 'Your time' },
];

export function VolunteerSignup() {
  usePageTitle('Profile Setup');
  const { profile, refreshProfile } = useAuth();
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    phone: profile?.phone || '',
    college_name: profile?.college_name || '',
    location: profile?.location || '',
    bio: profile?.bio || '',
  });
  const [selectedSkills, setSelectedSkills] = useState<Array<{ skill: string; proficiency: string }>>([]);
  const [availability, setAvailability] = useState<Array<{ day: string; start: string; end: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  // Start from what is already saved, so re-saving never wipes skills or availability
  useEffect(() => {
    if (!profile) return;
    Promise.all([
      supabase.from('volunteer_skills').select('skill_name, proficiency').eq('volunteer_id', profile.id),
      supabase.from('volunteer_availability').select('day_of_week, start_time, end_time').eq('volunteer_id', profile.id),
    ]).then(([skillsRes, availRes]) => {
      setSelectedSkills((skillsRes.data || []).map(s => ({ skill: s.skill_name, proficiency: s.proficiency ?? 'beginner' })));
      setAvailability((availRes.data || []).map(a => ({ day: a.day_of_week, start: a.start_time.slice(0, 5), end: a.end_time.slice(0, 5) })));
    });
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- load once per user

  const toggleSkill = (skill: string) => {
    const exists = selectedSkills.find(s => s.skill === skill);
    if (exists) {
      setSelectedSkills(selectedSkills.filter(s => s.skill !== skill));
    } else {
      setSelectedSkills([...selectedSkills, { skill, proficiency: 'intermediate' }]);
    }
  };

  const addAvailability = () => {
    setAvailability([...availability, { day: 'Monday', start: '09:00', end: '17:00' }]);
  };

  const removeAvailability = (index: number) => {
    setAvailability(availability.filter((_, i) => i !== index));
  };

  const updateAvailability = (index: number, field: string, value: string) => {
    const updated = [...availability];
    updated[index] = { ...updated[index], [field]: value };
    setAvailability(updated);
  };

  const handleSubmit = async () => {
    if (!profile) return;
    if (availability.some(a => !a.start || !a.end || a.end <= a.start)) {
      toast.error('Each availability slot must end after it starts.');
      return;
    }

    setLoading(true);
    try {
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          phone: formData.phone,
          college_name: formData.college_name,
          location: formData.location,
          bio: formData.bio,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (profileError) throw profileError;

      const { error: deleteSkillsError } = await supabase
        .from('volunteer_skills')
        .delete()
        .eq('volunteer_id', profile.id);

      if (deleteSkillsError) throw deleteSkillsError;

      if (selectedSkills.length > 0) {
        const { error: skillsError } = await supabase
          .from('volunteer_skills')
          .insert(
            selectedSkills.map(s => ({
              volunteer_id: profile.id,
              skill_name: s.skill,
              proficiency: s.proficiency,
            }))
          );

        if (skillsError) throw skillsError;
      }

      const { error: deleteAvailError } = await supabase
        .from('volunteer_availability')
        .delete()
        .eq('volunteer_id', profile.id);

      if (deleteAvailError) throw deleteAvailError;

      if (availability.length > 0) {
        const { error: availError } = await supabase
          .from('volunteer_availability')
          .insert(
            availability.map(a => ({
              volunteer_id: profile.id,
              day_of_week: a.day,
              start_time: a.start,
              end_time: a.end,
            }))
          );

        if (availError) throw availError;
      }

      await refreshProfile();
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      console.error('Error updating profile:', err);
      toast.error('Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const nextStep = () => setCurrentStep(prev => Math.min(prev + 1, 3));
  const prevStep = () => setCurrentStep(prev => Math.max(prev - 1, 1));

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold text-white">Complete Your Profile</h1>
        <p className="text-slate-300">Step {currentStep} of 3: {steps[currentStep - 1].description}</p>
      </div>

      {/* Progress Bar */}
      <div className="relative">
        <div className="absolute top-1/2 left-0 w-full h-1 bg-slate-800 -translate-y-1/2 rounded-full" />
        <div
          className="absolute top-1/2 left-0 h-1 bg-blue-600 -translate-y-1/2 rounded-full transition-all duration-300"
          style={{ width: `${((currentStep - 1) / 2) * 100}%` }}
        />
        <div className="relative flex justify-between">
          {steps.map((step) => (
            <div key={step.id} className="flex flex-col items-center gap-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors duration-300 ${step.id <= currentStep
                  ? 'bg-blue-600 text-black'
                  : 'bg-slate-800 text-slate-400'
                  }`}
              >
                {step.id < currentStep ? <CheckCircle size={16} /> : step.id}
              </div>
              <span className={`text-xs font-medium ${step.id <= currentStep ? 'text-blue-400' : 'text-slate-300'
                }`}>
                {step.title}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {currentStep === 1 && (
                <div className="space-y-4">
                  <div className="grid md:grid-cols-2 gap-4">
                    <Input
                      label="Phone Number"
                      type="tel"
                      placeholder="+91 98765 43210"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      required
                    />
                    <Input
                      label="College/University"
                      type="text"
                      placeholder="Delhi University, IIT Delhi..."
                      value={formData.college_name}
                      onChange={(e) => setFormData({ ...formData, college_name: e.target.value })}
                      required
                    />
                  </div>
                  <Input
                    label="Location"
                    type="text"
                    placeholder="South Delhi, Rohini, Noida..."
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    required
                  />
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-1.5">
                      Bio
                    </label>
                    <textarea
                      className="w-full px-4 py-2 rounded-lg border border-slate-600 bg-slate-800 text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      rows={4}
                      placeholder="Tell us about yourself and your motivation for volunteering..."
                      value={formData.bio}
                      onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="text-center">
                    <h3 className="text-lg font-semibold text-white mb-2">Select Your Skills</h3>
                    <p className="text-sm text-slate-400">Choose skills you can contribute to projects</p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3">
                    {SKILLS.map(skill => (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        className={`px-4 py-2 rounded-full text-sm font-medium transition-all transform hover:scale-105 ${selectedSkills.find(s => s.skill === skill)
                          ? 'bg-blue-600 text-black shadow-md'
                          : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                          }`}
                      >
                        {skill}
                      </button>
                    ))}
                  </div>
                  {selectedSkills.length === 0 && (
                    <p className="text-center text-amber-400 text-sm">
                      Please select at least one skill to proceed.
                    </p>
                  )}
                </div>
              )}

              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-white">Weekly Availability</h3>
                    <Button type="button" onClick={addAvailability} size="sm" variant="secondary">
                      Add Time Slot
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {availability.length === 0 ? (
                      <div className="text-center py-8 border-2 border-dashed border-slate-700 rounded-lg">
                        <p className="text-slate-400 mb-2">
                          No availability added yet
                        </p>
                        <Button type="button" onClick={addAvailability} size="sm" variant="outline">
                          Add Your First Slot
                        </Button>
                      </div>
                    ) : (
                      availability.map((slot, index) => (
                        <div key={index} className="flex gap-3 items-end bg-slate-800/50 p-4 rounded-lg">
                          <div className="flex-1">
                            <label className="block text-xs font-medium text-slate-400 mb-1">Day</label>
                            <select
                              className="w-full px-3 py-2 rounded-md border border-slate-600 bg-slate-800 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              value={slot.day}
                              onChange={(e) => updateAvailability(index, 'day', e.target.value)}
                            >
                              {DAYS.map(day => (
                                <option key={day} value={day}>{day}</option>
                              ))}
                            </select>
                          </div>
                          <div className="flex-1">
                            <label className="block text-xs font-medium text-slate-400 mb-1">Start</label>
                            <input
                              type="time"
                              value={slot.start}
                              onChange={(e) => updateAvailability(index, 'start', e.target.value)}
                              className="w-full px-3 py-2 rounded-md border border-slate-600 bg-slate-800 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                          <div className="flex-1">
                            <label className="block text-xs font-medium text-slate-400 mb-1">End</label>
                            <input
                              type="time"
                              value={slot.end}
                              onChange={(e) => updateAvailability(index, 'end', e.target.value)}
                              className="w-full px-3 py-2 rounded-md border border-slate-600 bg-slate-800 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>
                          <Button type="button" variant="danger" size="sm" onClick={() => removeAvailability(index)}>
                            Remove
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="flex justify-between mt-8 pt-6 border-t border-slate-800">
            <Button
              variant="outline"
              onClick={prevStep}
              disabled={currentStep === 1}
              className={currentStep === 1 ? 'invisible' : ''}
            >
              <ArrowLeft size={16} className="mr-2" />
              Back
            </Button>

            {currentStep < 3 ? (
              <Button onClick={nextStep}>
                Next Step
                <ArrowRight size={16} className="ml-2" />
              </Button>
            ) : (
              <Button onClick={handleSubmit} isLoading={loading}>
                <Save size={16} className="mr-2" />
                Save Profile
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {
        success && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 bg-green-900/20 border border-green-800 rounded-lg text-center"
          >
            <p className="text-green-400 font-medium flex items-center justify-center gap-2">
              <CheckCircle size={20} />
              Profile updated successfully!
            </p>
          </motion.div>
        )
      }
    </div>
  );
}
