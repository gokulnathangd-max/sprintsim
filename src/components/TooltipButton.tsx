import type { ReactNode } from 'react';

interface TooltipButtonProps {
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
  children: ReactNode;
  className?: string;
}

export function TooltipButton({
  onClick,
  disabled = false,
  disabledReason,
  variant = 'primary',
  size = 'sm',
  children,
  className = '',
}: TooltipButtonProps) {
  const sizeClass = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm';

  const variantClass = disabled
    ? 'bg-[#F1F5F9] text-[#94A3B8] border border-[#E2E8F0] cursor-not-allowed'
    : variant === 'primary'
    ? 'bg-[#0F172A] text-white hover:bg-[#1E293B] border border-[#0F172A]'
    : variant === 'danger'
    ? 'bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] border border-[#FECACA]'
    : variant === 'secondary'
    ? 'bg-white text-[#0F172A] hover:bg-[#F8FAFC] border border-[#E2E8F0]'
    : 'bg-transparent text-[#475569] hover:bg-[#F1F5F9] border border-transparent';

  return (
    <div className="relative group inline-flex">
      <button
        type="button"
        onClick={() => {
          if (!disabled) onClick();
        }}
        aria-disabled={disabled}
        title={disabled ? disabledReason : undefined}
        className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors ${sizeClass} ${variantClass} ${className}`}
      >
        {children}
      </button>
      {disabled && disabledReason && (
        <div
          role="tooltip"
          className="hidden group-hover:block group-focus-within:block pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-[70] w-56 rounded-md bg-[#0F172A] text-white text-[11px] leading-snug px-2.5 py-2 shadow-lg text-left border border-[#334155]"
        >
          {disabledReason}
        </div>
      )}
    </div>
  );
}
