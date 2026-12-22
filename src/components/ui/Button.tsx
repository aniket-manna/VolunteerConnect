import { ButtonHTMLAttributes, ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
  isLoading?: boolean;
}

// DESIGN.md button-primary: transparent pill, 1px outline, mono uppercase label with wide tracking
// (a little tighter on phones so labels like "Complete your profile" stay on one line).
export function Button({
  variant = 'primary',
  size = 'md',
  children,
  isLoading,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  const baseStyles =
    'inline-flex items-center justify-center gap-2 rounded-full bg-transparent font-mono uppercase leading-none tracking-[1.5px] sm:tracking-[2.5px] transition-colors duration-200 active:opacity-60 disabled:cursor-not-allowed disabled:opacity-50';

  const variants = {
    primary: 'border border-white text-white hover:bg-white/10',
    secondary: 'border border-slate-700 text-slate-200 hover:border-slate-400',
    outline: 'border border-slate-600 text-slate-200 hover:border-white',
    ghost: 'border border-transparent text-slate-300 hover:text-white',
    danger: 'border border-red-400 text-red-400 hover:bg-red-400/10',
  };

  const sizes = {
    sm: 'h-9 px-4 text-[11px]',
    md: 'h-11 px-5 sm:px-6 text-[13px]',
    lg: 'h-12 px-5 sm:px-8 text-[13px] sm:text-[14px]',
  };

  return (
    <button
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <>
          <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          Loading…
        </>
      ) : children}
    </button>
  );
}
