import { Link, useLocation } from 'react-router-dom';
import { Compass, FolderKanban, LogOut } from 'lucide-react';
import { ThemeToggle } from '../theme';
import { BrandLogo } from './BrandLogo';
import type { User } from '../types';

interface NavbarProps {
  user: User;
  onLogout: () => void;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  const { pathname } = useLocation();
  const isPaths = pathname.startsWith('/paths') || pathname.startsWith('/guided-rooms');

  return (
    <header className="bg-surface/95 backdrop-blur-xs border-b border-hairline sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="hover:opacity-90 transition-opacity">
            <BrandLogo size="sm" />
          </Link>

          <nav className="hidden sm:flex items-center gap-1">
            <Link
              to="/"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                !isPaths
                  ? 'bg-subtle text-ink'
                  : 'text-ink-muted hover:text-ink hover:bg-inset'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              Project Rooms
            </Link>
            <Link
              to="/paths"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isPaths
                  ? 'bg-subtle text-ink'
                  : 'text-ink-muted hover:text-ink hover:bg-inset'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Role Mastery Paths
            </Link>
          </nav>
        </div>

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
