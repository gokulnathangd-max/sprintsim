import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass, FolderKanban, LogOut, Menu, X } from 'lucide-react';
import { ThemeToggle } from '../theme';
import { BrandLogo } from './BrandLogo';
import type { User } from '../types';

interface NavbarProps {
  user: User;
  onLogout: () => void;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isPaths = pathname.startsWith('/paths') || pathname.startsWith('/guided-rooms');
  const isRooms = !isPaths;

  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  const navContent = (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="h-14 px-4 border-b border-hairline flex items-center justify-between">
          <Link to="/" onClick={() => setMobileOpen(false)}>
            <BrandLogo size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 rounded text-ink-muted hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-1">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
            Workspace
          </div>
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              isRooms
                ? 'bg-subtle text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-inset'
            }`}
          >
            <FolderKanban className="w-4 h-4 shrink-0" />
            <span>Project Rooms</span>
          </Link>

          <Link
            to="/paths"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              isPaths
                ? 'bg-subtle text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-inset'
            }`}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span>Role Mastery Paths</span>
          </Link>
        </div>
      </div>

      <div className="p-3 border-t border-hairline space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-medium text-ink-muted">Appearance</span>
          <ThemeToggle />
        </div>

        <div className="p-2.5 rounded-lg bg-inset border border-hairline flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
              {initials || 'U'}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink truncate">{user.name}</div>
              <div className="text-[11px] text-ink-muted">
                {user.accountType === 'MENTOR' ? 'Mentor' : 'Student'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="p-1.5 rounded-md text-ink-muted hover:text-[#B91C1C] hover:bg-surface transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Compact Header */}
      <header className="lg:hidden bg-surface border-b border-hairline h-14 px-4 flex items-center justify-between sticky top-0 z-30">
        <Link to="/">
          <BrandLogo size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg border border-hairline bg-inset text-ink"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex">
          <aside className="w-64 bg-surface border-r border-hairline h-full">{navContent}</aside>
          <div className="flex-1" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Desktop Fixed Left App Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[232px] lg:shrink-0 bg-surface border-r border-hairline sticky top-0 h-screen">
        {navContent}
      </aside>
    </>
  );
}
