interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'auto' | 'light-on-dark';
  showTagline?: boolean;
}

export function BrandLogo({
  size = 'md',
  variant = 'auto',
  showTagline = false,
}: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize =
    size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-xl' : 'text-[17px]';

  const sprintInk =
    variant === 'light-on-dark' ? 'text-white' : 'text-[#0F172A] dark:text-[#F8FAFC]';
  const simInk =
    variant === 'light-on-dark' ? 'text-[#60A5FA]' : 'text-[#1D4ED8] dark:text-[#60A5FA]';
  const primaryStroke = variant === 'light-on-dark' ? '#E2E8F0' : 'currentColor';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0 text-[#0F172A] dark:text-[#E2E8F0]`}
        aria-hidden="true"
      >
        {/* Upper-right sweeping arrow */}
        <path
          d="M19 25L31 12H48L43 6M48 12L42 18"
          stroke="#2563EB"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Inner S-curve forward flow */}
        <path
          d="M28 15L16 27C14 29 14 32 16 34L27 42H41"
          stroke={primaryStroke}
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M36 37L42 42L36 47"
          stroke={primaryStroke}
          strokeWidth="4.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Lower-left return loop arrow */}
        <path
          d="M16 52H34L47 39C49 37 49 33 47 31L36 22H23"
          stroke="#1D4ED8"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M28 17L22 22L28 27"
          stroke="#1D4ED8"
          strokeWidth="4.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Accent status nodes */}
        <circle cx="22" cy="22" r="2.6" fill="#06B6D4" />
        <circle cx="42" cy="42" r="2.6" fill="#10B981" />
      </svg>

      <div className="leading-none">
        <div className={`${textSize} font-bold tracking-tight`}>
          <span className={sprintInk}>Sprint</span>
          <span className={simInk}>Sim</span>
        </div>
        {showTagline && (
          <div
            className={`text-[9px] font-medium tracking-[0.14em] uppercase mt-1 ${
              variant === 'light-on-dark' ? 'text-slate-300/80' : 'text-ink-muted'
            }`}
          >
            Corporate Sprint Simulator
          </div>
        )}
      </div>
    </div>
  );
}
