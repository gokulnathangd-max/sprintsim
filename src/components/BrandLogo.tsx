import { ReactNode } from 'react';

/**
 * BrandLogo — redesigned with clean SVG aesthetic
 * Inspiration: Linear mark, Stripe wordmark, Vercel font treatment
 * Features: scalable SVG, light/dark adaptation, consistent visual weight
 */
export function BrandLogo({ size = 'md', variant = 'auto', showTagline = false }: { size?: 'sm' | 'md' | 'lg'; variant?: 'auto' | 'light-on-dark'; showTagline?: boolean }) {
  const iconDim = size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-[14px]' : size === 'lg' ? 'text-xl' : 'text-[16px]';
  
  // Primary ink for light, inverted for dark
  const primaryInk = variant === 'light-on-dark' ? 'text-white' : 'text-[#0F172A] dark:text-[#F8FAFC]';
  // Secondary/sim accent color
  const simInk = variant === 'light-on-dark' ? 'text-[#38BDF8]' : 'text-[#0E7490] dark:text-[#38BDF8]';
  
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        {/* Primary forward flow — single clean accent path */}
        <path
          d="M18 24L30 12H46L40 6M46 12L40 18"
          stroke="var(--accent, #38BDF8)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner S-curve — surface stroke */}
        <path
          d="M28 15L16 26C14 28 14 31 16 33L27 41H39"
          stroke="currentColor"
          strokeOpacity="0.15"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Return loop — muted accent */}
        <path
          d="M16 51H33L45 38C47 36 47 32 45 30L35 21H22"
          stroke="#1D4ED8"
          strokeOpacity="0.5"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Status nodes */}
        <circle cx="21" cy="21" r="2.5" fill="#0EA5E9" />
        <circle cx="41" cy="41" r="2.5" fill="#10B981" />
      </svg>
      <div className="leading-none">
        <div className={`${textSize} font-bold tracking-tight`}>
          <span className={primaryInk}>Sprint</span>
          <span className={simInk}>Sim</span>
        </div>
        {showTagline && (
          <div
            className={`text-[9px] font-medium tracking-[0.12em] uppercase mt-1 ${variant === 'light-on-dark' ? 'text-slate-300/70' : 'text-ink-muted'}`}>
            Engineering Sprint Simulator
          </div>
        )}
      </div>
    </div>
  );
}