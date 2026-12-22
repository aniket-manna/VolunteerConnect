import { useState } from 'react';
import { avatarUrl } from '../../lib/avatar';

interface AvatarProps {
  path?: string | null;
  name?: string | null;
  /** Size, shape and text size, e.g. "h-8 w-8 rounded-full text-sm" */
  className?: string;
}

// Profile photo, or the first letter of the name when there is none (or it fails to load).
// Decorative: the person's name is always shown next to it.
export function Avatar({ path, name, className = 'h-10 w-10 rounded-full text-base' }: AvatarProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = avatarUrl(path);
  const initial = name?.trim().charAt(0).toUpperCase() || '?';

  return (
    <span aria-hidden="true" className={`relative inline-flex flex-shrink-0 items-center justify-center overflow-hidden border border-white/20 bg-black font-display text-white ${className}`}>
      {src && failed !== src ? (
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(src)} />
      ) : (
        initial
      )}
    </span>
  );
}
