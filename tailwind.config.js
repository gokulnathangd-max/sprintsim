/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class', 'selector'],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        /* Design system color palette */
        ink: '#0F172A',
        inkSecondary: '#64748B',
        inkFaint: '#94A3B8',
        surface: '#F1F5F9',
        surfaceDark: '#1E293B',
        surfaceSubtle: '#F8FAFC',
        accent: '#38BDF8',
        accentHover: '#28A3E0',
        success: '#10B981',
        successDark: '#059669',
        warning: '#F59E0B',
        warningDark: '#D97706',
        danger: '#EF4444',
        dangerDark: '#DC2626',
      },
      fontFamily: {
        sans: ["'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif"],
      },
      borderRadius: {
        sm: '0.375rem',
        md: '0.5rem',
        lg: '0.75rem',
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        md: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
        lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
      },
      transitionProperty: {
        DEFAULT: 'all 150ms ease',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
}