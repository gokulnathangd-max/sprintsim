import { Link } from 'react-router-dom';
import { Layers, LogOut } from 'lucide-react';
import { ThemeToggle } from '../theme';
import type { User } from '../types';

interface NavbarProps {
  user: User;
  onLogout: () => void;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  return (
    <header className="bg-surface border-b border-hairline sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 text-ink font-semibold tracking-tight">
          <span className="w-7 h-7 rounded-lg bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A] flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </span>
          <span className="text-[15px]">SprintSim</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-inset border border-hairline text-xs">
            <span className="font-medium text-ink">{user.name}</span>
            <span className="px-1.5 py-0.5 rounded bg-surface border border-hairline text-[11px] font-medium text-ink-muted">
              {user.accountType === 'MENTOR' ? 'Mentor' : 'Student'}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-muted hover:text-ink hover:bg-subtle transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
