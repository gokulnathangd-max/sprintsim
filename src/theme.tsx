import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('sprintsim_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('sprintsim_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  function toggleTheme() {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle({ fullWidth = false }: { fullWidth?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Switch to Light Paper Mode' : 'Switch to Obsidian Night Mode'}
      title={theme === 'dark' ? 'Switch to Light Paper Mode' : 'Switch to Obsidian Night Mode'}
      className={`inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-hairline bg-surface text-xs font-medium text-ink-secondary hover:bg-subtle transition-colors ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider">
        {theme === 'dark' ? (
          <>
            <Sun className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>Paper</span>
          </>
        ) : (
          <>
            <Moon className="w-3.5 h-3.5" />
            <span>Obsidian</span>
          </>
        )}
      </span>
      <span className="text-[10px] font-mono text-ink-faint">
        {theme === 'dark' ? 'NIGHT' : 'DAY'}
      </span>
    </button>
  );
}
