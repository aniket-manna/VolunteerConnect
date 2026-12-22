import { InputHTMLAttributes, forwardRef, useId } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

// DESIGN.md text-input: transparent, bottom hairline only, turns white on focus; mono uppercase label.
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, className = '', id, ...props }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block font-mono text-[11px] uppercase tracking-[2px] text-slate-400 mb-1">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={`h-11 w-full border-0 border-b bg-transparent px-0 py-3 text-base text-white placeholder-slate-600 transition-colors focus:outline-none focus:ring-0 ${
            error ? 'border-red-400 focus:border-red-400' : 'border-slate-700 focus:border-white'
          } ${className}`}
          {...props}
        />
        {error && <p id={`${inputId}-error`} className="mt-1.5 text-sm text-red-400">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
