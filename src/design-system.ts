/**
 * SprintSim Design System — cohesive aesthetic inspired by Stripe, Linear, Vercel
 * Features: clean typography, proper spacing, consistent color palette, polished interactions
 * Light/Dark mode support throughout
 */

/* ============================================================================
   Color Palette
   ============================================================================ */

export const COLOR = {
  /* Neutrals */
  ink: '#0F172A',        /* 900 - primary text */
  inkSecondary: '#64748B', /* 500 - muted text */
  inkFaint: '#94A3B8',     /* 400 - subtle text */
  
  surface: '#F1F5F9',    /* 100 - page bg (light) */
  surfaceDark: '#1E293B', /* 900 - page bg (dark) */
  surfaceSubtle: '#F8FAFC', /* lightest surface */
  
  accent: '#38BDF8',     /* 400 - primary accent */
  accentHover: '#28A3E0',
  
  success: '#10B981',    /* 500 - success */
  successDark: '#059669',
  
  warning: '#F59E0B',    /* 500 - warning */
  warningDark: '#D97706',
  
  danger: '#EF4444',     /* 500 - danger */
  dangerDark: '#DC2626',
  
  /* Status colors from constants.ts — preserved */
  /* These override the above where stage/role colors are needed */
} as const

/* ============================================================================
   Typography
   ============================================================================ */

export const TYPOGRAPHY = {
  fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol'",
  
  fontSize: {
    xs: ['0.75rem', { lineHeight: '1rem' }],
    sm: ['0.875rem', { lineHeight: '1.25rem' }],
    base: ['1rem', { lineHeight: '1.5rem' }],
    lg: ['1.125rem', { lineHeight: '1.75rem' }],
    xl: ['1.25rem', { lineHeight: '1.75rem' }],
    '2xl': ['1.5rem', { lineHeight: '2rem' }],
    '3xl': ['1.875rem', { lineHeight: '2.25rem' }],
  },
  
  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  
  lineHeight: {
    none: 1,
    tight: 1.25,
    normal: 1.5,
    relaxed: 1.625,
  },
} as const

/* ============================================================================
   Spacing Scale
   ============================================================================ */

export const SPACING = {
  px: '1px',
  0: '0px',
  0.5: '0.125rem',
  1: '0.25rem',
  2: '0.5rem',
  3: '0.75rem',
  4: '1rem',
  6: '1.5rem',
  8: '2rem',
  10: '2.5rem',
  12: '3rem',
  16: '4rem',
  20: '5rem',
  24: '6rem',
  32: '8rem',
} as const

/* ============================================================================
   Border Radius
   ============================================================================ */

export const RADIUS = {
  none: '0',
  sm: '0.375rem',
  md: '0.5rem',
  lg: '0.75rem',
  full: '9999px',
} as const

/* ============================================================================  
   Shadows
   ============================================================================ */

export const SHADOW = {
  sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  md: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
  lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
  xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
} as const

/* ============================================================================
   Transitions
   ============================================================================ */

export const TRANSITION = {
  DEFAULT: 'all 150ms ease',
  fast: '150ms ease',
  medium: '200ms ease-out',
  slow: '300ms ease-in-out',
} as const

/* ============================================================================
   Z-Index Scale
   ============================================================================ */

export const ZINDEX = {
  base: 0,
  sublayer: 10,
  sticky: 40,
  overlay: 50,
  modal: 100,
  popover: 150,
  toast: 200,
  drawer: 250,
} as const

/* ============================================================================
   Breakpoints
   ============================================================================ */

export const BREAKPOINTS = {
  sm: '@media (min-width: 640px)',
  md: '@media (min-width: 768px)',
  lg: '@media (min-width: 1024px)',
  xl: '@media (min-width: 1280px)',
} as const