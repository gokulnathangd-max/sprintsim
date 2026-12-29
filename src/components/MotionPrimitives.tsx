import { useEffect, useRef, useState, type MouseEventHandler, type ReactNode } from 'react';
import {
  animate,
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
  spotlightColor = 'rgba(59, 130, 246, 0.08)',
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

/**
 * Smooth numeric count-up (tabular-nums) respecting prefers-reduced-motion.
 */
export function AnimatedCounter({
  value,
  suffix = '',
  duration = 0.45,
  className = '',
}: {
  value: number;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const controls = animate(prevRef.current, value, {
      duration,
      ease: EASE_APPLE,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    prevRef.current = value;
    return () => controls.stop();
  }, [value, duration, reduced]);

  return (
    <span className={`tabular-nums font-mono ${className}`}>
      {display}
      {suffix}
    </span>
  );
}

/**
 * Crisp 180ms fade + 8px vertical slide transition on route changes.
 */
export function PageTransitionWrapper({
  children,
  routeKey,
  className = '',
}: {
  children: ReactNode;
  routeKey: string;
  className?: string;
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: EASE_APPLE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface PipelineNode {
  id: string;
  label: string;
  status: 'done' | 'active' | 'locked';
  href?: string;
}

/**
 * Animated SVG node-and-track visualizer for peer-review loops and sequential stages.
 */
export function InteractivePipelineSvg({
  nodes,
  onSelectNode,
  className = '',
}: {
  nodes: PipelineNode[];
  onSelectNode?: (node: PipelineNode) => void;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (nodes.length === 0) return null;

  const width = Math.max(320, nodes.length * 140);
  const height = 74;
  const stepX = nodes.length > 1 ? (width - 80) / (nodes.length - 1) : 0;

  return (
    <div className={`w-full overflow-x-auto ${className}`}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[320px] h-[74px] select-none"
        role="img"
        aria-label="Engineering pipeline stage progression"
      >
        {/* Base connector track */}
        {nodes.length > 1 && (
          <line
            x1={40}
            y1={28}
            x2={width - 40}
            y2={28}
            stroke="currentColor"
            strokeOpacity={0.18}
            strokeWidth={2}
          />
        )}

        {/* Active animated progress track */}
        {nodes.map((node, idx) => {
          if (idx === nodes.length - 1) return null;
          const x1 = 40 + idx * stepX;
          const x2 = 40 + (idx + 1) * stepX;
          const isLit = node.status === 'done';
          if (!isLit) return null;
          return (
            <motion.line
              key={`track-${node.id}`}
              x1={x1}
              y1={28}
              x2={x2}
              y2={28}
              stroke="#16A34A"
              strokeWidth={2.5}
              initial={reduced ? undefined : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.35, delay: idx * 0.06, ease: EASE_APPLE }}
            />
          );
        })}

        {/* Stage Nodes */}
        {nodes.map((node, idx) => {
          const cx = nodes.length === 1 ? width / 2 : 40 + idx * stepX;
          const cy = 28;
          const fill =
            node.status === 'done'
              ? '#16A34A'
              : node.status === 'active'
              ? '#2563EB'
              : '#334155';

          return (
            <g
              key={node.id}
              onClick={onSelectNode ? () => onSelectNode(node) : undefined}
              className={onSelectNode ? 'cursor-pointer' : undefined}
            >
              {node.status === 'active' && !reduced && (
                <motion.circle
                  cx={cx}
                  cy={cy}
                  r={14}
                  fill="none"
                  stroke="#3B82F6"
                  strokeWidth={1.5}
                  initial={{ opacity: 0.65, scale: 0.85 }}
                  animate={{ opacity: 0, scale: 1.35 }}
                  transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
                  style={{ transformOrigin: `${cx}px ${cy}px` }}
                />
              )}
              <circle cx={cx} cy={cy} r={10} fill={fill} />
              <text
                x={cx}
                y={cy + 3.5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                {idx + 1}
              </text>
              <text
                x={cx}
                y={56}
                textAnchor="middle"
                fill="currentColor"
                fillOpacity={node.status === 'locked' ? 0.45 : 0.85}
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {node.label.length > 16 ? `${node.label.slice(0, 15)}…` : node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
