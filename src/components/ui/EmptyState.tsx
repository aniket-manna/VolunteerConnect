import { ReactNode } from 'react';
import { Calendar, Trophy, Search, Inbox, FileText, Users } from 'lucide-react';

interface EmptyStateProps {
  icon?: 'calendar' | 'trophy' | 'search' | 'inbox' | 'file' | 'users';
  title: string;
  description?: string;
  action?: ReactNode;
}

const ICONS = {
  calendar: Calendar,
  trophy: Trophy,
  search: Search,
  inbox: Inbox,
  file: FileText,
  users: Users,
};

export function EmptyState({ icon = 'inbox', title, description, action }: EmptyStateProps) {
  const Icon = ICONS[icon];

  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="mb-6 flex h-16 w-16 items-center justify-center border border-slate-800">
        <Icon className="text-slate-400" size={28} strokeWidth={1.25} />
      </div>
      <h3 className="text-2xl mb-3">{title}</h3>
      {description && (
        <p className="text-base text-slate-400 max-w-sm mb-8">
          {description}
        </p>
      )}
      {action && <div>{action}</div>}
    </div>
  );
}
