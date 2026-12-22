import { ReactNode } from 'react';

interface BadgeProps {
  children: ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info';
  size?: 'sm' | 'md';
  className?: string;
}

// DESIGN.md category-tag: no fill, the mono uppercase type is the tag. A hairline keeps status tags scannable.
export function Badge({ children, variant = 'default', size = 'md', className = '' }: BadgeProps) {
  const variants = {
    default: 'border-slate-700 text-slate-400',
    success: 'border-green-800 text-green-400',
    warning: 'border-yellow-800 text-yellow-400',
    danger: 'border-red-800 text-red-400',
    info: 'border-blue-800 text-blue-400',
  };

  const sizes = {
    sm: 'px-1.5 py-0.5 text-[10px]',
    md: 'px-2 py-1 text-[11px]',
  };

  return (
    <span className={`inline-flex items-center gap-1 border font-mono uppercase leading-none tracking-[2px] ${variants[variant]} ${sizes[size]} ${className}`}>
      {children}
    </span>
  );
}
