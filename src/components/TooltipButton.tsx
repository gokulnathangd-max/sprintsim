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
  const sizeClass = size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-2 text-xs';

  const variantClass = disabled
    ? 'bg-subtle text-ink-faint border border-hairline cursor-not-allowed opacity-70'
    : variant === 'primary'
    ? 'btn-primary'
    : variant === 'danger'
    ? 'bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] border border-[#FECACA]'
    : variant === 'secondary'
    ? 'bg-surface text-ink hover:bg-subtle border border-hairline'
    : 'bg-transparent text-ink-secondary hover:bg-subtle border border-transparent';

  return (
    <div className="relative group inline-flex">
      <button
        type="button"
        onClick={() => {
          if (!disabled) onClick();
        }}
        aria-disabled={disabled}
        title={disabled ? disabledReason : undefined}
        className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] font-medium transition-colors ${sizeClass} ${variantClass} ${className}`}
      >
        {children}
      </button>
      {disabled && disabledReason && (
        <div
          role="tooltip"
          className="hidden group-hover:block group-focus-within:block pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-[70] w-56 rounded-[4px] bg-[#111315] text-[#F3F4F6] text-[11px] leading-snug px-2.5 py-2 shadow-lg text-left border border-[#373E4C]"
        >
          {disabledReason}
        </div>
      )}
    </div>
  );
}
