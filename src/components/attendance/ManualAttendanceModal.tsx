import { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { supabase, VolunteerSummary } from '../../lib/supabase';
import { fromLocalInput, toLocalInput } from '../../lib/datetime';
import { useAuth } from '../../contexts/AuthContext';
import { Search, User } from 'lucide-react';
import toast from 'react-hot-toast';

interface ManualAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId: string;
  onSuccess: () => void;
  // Pass these in when editing an existing record
  initialVolunteer?: VolunteerSummary;
  initialData?: {
    checkInTime: string;
    checkOutTime: string;
  };
}

export function ManualAttendanceModal({
  isOpen,
  onClose,
  eventId,
  onSuccess,
  initialVolunteer,
  initialData,
}: ManualAttendanceModalProps) {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [volunteers, setVolunteers] = useState<VolunteerSummary[]>([]);
  const [selectedVolunteer, setSelectedVolunteer] = useState<VolunteerSummary | null>(null);
  const [checkInTime, setCheckInTime] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('');

  // Reset the form whenever the modal opens, pre-filling data if we're editing
  useEffect(() => {
    if (isOpen) {
      if (initialVolunteer) {
        setSelectedVolunteer(initialVolunteer);
        setSearchTerm('');
      } else {
        setSearchTerm('');
        setSelectedVolunteer(null);
      }

      // datetime-local inputs use local time; the database stores UTC
      if (initialData) {
        setCheckInTime(toLocalInput(initialData.checkInTime));
        setCheckOutTime(toLocalInput(initialData.checkOutTime));
      } else {
        setCheckInTime(toLocalInput(new Date()));
        setCheckOutTime('');
      }
      setVolunteers([]);
    }
  }, [isOpen, initialVolunteer, initialData]);

  // Live search for volunteers with a short debounce to avoid hammering the DB
  useEffect(() => {
    const searchVolunteers = async () => {
      if (searchTerm.length < 2) {
        setVolunteers([]);
        return;
      }

      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('role', 'volunteer')
        .or(`full_name.ilike.%${searchTerm.replace(/[%,()]/g, '')}%,email.ilike.%${searchTerm.replace(/[%,()]/g, '')}%`)
        .limit(5);

      if (data) setVolunteers(data);
    };

    const timeoutId = setTimeout(searchVolunteers, 300);
    return () => clearTimeout(timeoutId);
  }, [searchTerm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVolunteer) return;

    const checkIn = fromLocalInput(checkInTime);
    const checkOut = fromLocalInput(checkOutTime);
    if (!checkIn) {
      toast.error('Please enter a check-in time.');
      return;
    }
    if (checkOut && checkOut < checkIn) {
      toast.error('Check-out must be after check-in.');
      return;
    }

    setLoading(true);
    try {
      // Check if an attendance record already exists for this volunteer+event
      const { data: existing } = await supabase
        .from('attendance')
        .select('id')
        .eq('event_id', eventId)
        .eq('volunteer_id', selectedVolunteer.id)
        .maybeSingle();

      if (existing) {
        // Update the existing record (e.g. coordinator is correcting a time)
        const { error } = await supabase
          .from('attendance')
          .update({
            check_in_time: checkIn,
            check_out_time: checkOut,
            verification_method: 'manual',
            marked_by: profile?.id,
          })
          .eq('id', existing.id);

        if (error) throw error;
      } else {
        // First-time entry for this volunteer
        const { error } = await supabase
          .from('attendance')
          .insert({
            event_id: eventId,
            volunteer_id: selectedVolunteer.id,
            check_in_time: checkIn,
            check_out_time: checkOut,
            verification_method: 'manual',
            marked_by: profile?.id,
          });

        if (error) throw error;
      }

      toast.success('Attendance saved. Hours are calculated automatically.');
      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error saving attendance:', error);
      toast.error('Failed to save attendance record. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={initialVolunteer ? 'Edit attendance' : 'Add attendance'}>
      <form onSubmit={handleSubmit} className="space-y-6 p-6">
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-300">
            Select Volunteer
          </label>

          {!selectedVolunteer ? (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search by name or email..."
                className="w-full pl-10 pr-4 py-2 rounded-md border border-gray-600 bg-gray-800 text-white focus:ring-2 focus:ring-blue-500 outline-none"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {volunteers.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-gray-800 border border-gray-700 rounded-md shadow-lg max-h-48 overflow-y-auto">
                  {volunteers.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className="w-full text-left px-4 py-2 hover:bg-gray-700 flex items-center gap-2"
                      onClick={() => {
                        setSelectedVolunteer(v);
                        setSearchTerm('');
                      }}
                    >
                      <User size={16} />
                      <div>
                        <p className="font-medium text-sm text-white">{v.full_name}</p>
                        <p className="text-xs text-gray-500">{v.email}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            // Show the selected volunteer with an option to change
            <div className="flex items-center justify-between p-3 bg-blue-900/20 rounded-md border border-blue-800">
              <div className="flex items-center gap-3">
                <div className="bg-blue-800 p-2 rounded-full">
                  <User size={16} className="text-blue-300" />
                </div>
                <div>
                  <p className="font-medium text-sm text-slate-200">
                    {selectedVolunteer.full_name}
                  </p>
                  <p className="text-xs text-blue-300">
                    {selectedVolunteer.email}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedVolunteer(null)}
              >
                Change
              </Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Check In Time"
            type="datetime-local"
            value={checkInTime}
            onChange={(e) => setCheckInTime(e.target.value)}
            required
          />
          <Input
            label="Check Out Time"
            type="datetime-local"
            value={checkOutTime}
            onChange={(e) => setCheckOutTime(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!selectedVolunteer || loading} isLoading={loading}>
            Save Record
          </Button>
        </div>
      </form>
    </Modal>
  );
}
