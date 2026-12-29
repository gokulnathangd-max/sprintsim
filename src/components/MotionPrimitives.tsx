import { useRef, type MouseEventHandler, type ReactNode } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  type HTMLMotionProps,
} from 'framer-motion';

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const EASE_APPLE = [0.22, 1, 0.36, 1] as const;

/**
 * GPU-composited top scroll progress bar.
 */
export function ScrollProgressBar({ className = '' }: { className?: string }) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className={`fixed top-0 left-0 right-0 h-[2px] origin-left bg-gradient-to-r from-[#2563EB] via-[#60A5FA] to-[#38BDF8] z-50 pointer-events-none ${className}`}
    />
  );
}

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  spotlightColor?: string;
  hoverLift?: boolean;
}

/**
 * Cursor-tracking radial spotlight card with spring hover physics.
 * Uses CSS variables on DOM element to avoid React re-renders during pointer movement.
 */
export function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(59, 130, 246, 0.16)',
  hoverLift = true,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const handleMouseMove: MouseEventHandler<HTMLDivElement> = (e) => {
    if (reduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    cardRef.current.style.setProperty('--spot-x', `${x}px`);
    cardRef.current.style.setProperty('--spot-y', `${y}px`);
    cardRef.current.style.setProperty('--spot-opacity', '1');
  };

  const handleMouseLeave: MouseEventHandler<HTMLDivElement> = () => {
    if (!cardRef.current) return;
    cardRef.current.style.setProperty('--spot-opacity', '0');
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileHover={reduced || !hoverLift ? undefined : { y: -2 }}
      transition={SPRING_TACTILE}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: 'var(--spot-opacity, 0)',
          background: `radial-gradient(420px circle at var(--spot-x, 50%) var(--spot-y, 50%), ${spotlightColor}, transparent 72%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}

interface MagneticButtonProps extends HTMLMotionProps<'button'> {
  children: ReactNode;
  strength?: number;
}

/**
 * Tactile magnetic button with spring-loaded hover & tap physics.
 */
export function MagneticButton({
  children,
  strength = 0.22,
  className = '',
  onMouseMove,
  onMouseLeave,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 320, damping: 22 });
  const y = useSpring(rawY, { stiffness: 320, damping: 22 });

  const handleMove: MouseEventHandler<HTMLButtonElement> = (e) => {
    if (!reduced && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      rawX.set(dx * strength);
      rawY.set(dy * strength);
    }
    onMouseMove?.(e);
  };

  const handleLeave: MouseEventHandler<HTMLButtonElement> = (e) => {
    rawX.set(0);
    rawY.set(0);
    onMouseLeave?.(e);
  };

  return (
    <motion.button
      ref={ref}
      style={reduced ? undefined : { x, y }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      whileHover={reduced ? undefined : { scale: 1.02 }}
      whileTap={reduced ? undefined : { scale: 0.97 }}
      transition={SPRING_TACTILE}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

/**
 * Staggered viewport reveal container respecting prefers-reduced-motion.
 */
export function RevealBlock({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.48, delay, ease: EASE_APPLE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
