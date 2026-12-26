import { ReactNode } from 'react';

/**
 * TooltipButton — redesigned with accessible tooltip
 * Inspiration: Linear's hover helpers, Vercel's subtle overlays
 * Features: focus-visible for keyboard, subtle fade, proper aria-label
 */
export function TooltipButton({
  children,
  tooltip,
  delayShow = 150,
  delayHide = 300,
}: {
  children: ReactNode;
  tooltip: string;
  delayShow?: number;
  delayHide?: number;
}) {
  const [isVisible, setIsVisible] = useState(false);
  const [isFocus, setIsFocus] = useState(false);
  const [tooltipTimeouts, setTooltipTimeouts] = useState<{
    showTimeout: NodeJS.Timeout | null;
    hideTimeout: NodeJS.Timeout | null;
  }>({ showTimeout: null, hideTimeout: null });

  // Show tooltip on hover/focus
  const showTooltip = () => {
    if (tooltipTimeouts.showTimeout) clearTimeout(tooltipTimeouts.showTimeout);
    tooltipTimeouts.showTimeout = setTimeout(() => setIsVisible(true), delayShow);
  };

  // Hide tooltip
  const hideTooltip = () => {
    if (tooltipTimeouts.hideTimeout) clearTimeout(tooltipTimeouts.hideTimeout);
    tooltipTimeouts.hideTimeout = setTimeout(() => setIsVisible(false), delayHide);
  };

  return (
    <button
      className="relative inline-flex items-center gap-2"
      aria-label={tooltip}
      onMouseOver={showTooltip}
      onMouseOut={hideTooltip}
      onFocus={showTooltip}
      onBlur={hideTooltip}
    >
      {children}

      {isVisible && (
        <div
          className="absolute bottom-full left-1/2 -translate-x-1/2 mt-2 w-max max-w-xs rounded-md bg-popover border border-border px-2 py-1.5 text-sm text-ink shadow-sm ring-1 ring-black/5"
        >
          {tooltip}
        </div>
      )}
    </button>
  );
}

/**
 * Hook: useTooltip — reusable hook for tooltip behavior
 * Extracted for consistency across the app
 */
export function useTooltip({
  tooltip,
  delayShow = 150,
  delayHide = 300,
}: {
  tooltip: string;
  delayShow?: number;
  delayHide?: number;
}) {
  const [isVisible, setIsVisible] = useState(false);
  const [isFocus, setIsFocus] = useState(false);
  const [tooltipTimeouts, setTooltipTimeouts] = useState<{
    showTimeout: NodeJS.Timeout | null;
    hideTimeout: NodeJS.Timeout | null;
  }>({ showTimeout: null, hideTimeout: null });

  const showTooltip = () => {
    if (tooltipTimeouts.showTimeout) clearTimeout(tooltipTimeouts.showTimeout);
    setTooltipTimeouts({ ...tooltipTimeouts, showTimeout: setTimeout(() => setIsVisible(true), delayShow) });
  };

  const hideTooltip = () => {
    if (tooltipTimeouts.hideTimeout) clearTimeout(tooltipTimeouts.hideTimeout);
    setTooltipTimeouts({ ...tooltipTimeouts, hideTimeout: setTimeout(() => setIsVisible(false), delayHide) });
  };

  return { isVisible, isFocus, showTooltip, hideTooltip };
}