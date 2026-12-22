import { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  hover?: boolean;
}

// DESIGN.md card surface as frosted glass over the page backdrop: square, hairline outline.
export function Card({ children, className = '', hover = false }: CardProps) {
  return (
    <div
      className={`glass overflow-hidden ${
        hover ? 'transition-colors duration-200 hover:border-white/30' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-6 py-5 border-b border-white/10 ${className}`}>{children}</div>;
}

export function CardContent({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-6 py-5 ${className}`}>{children}</div>;
}

export function CardFooter({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-6 py-5 border-t border-white/10 ${className}`}>{children}</div>;
}
