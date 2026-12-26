import { useState, useTheme } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  FolderKanban, Compass, LogOut, Menu, X 
} from 'lucide-react';
import { ThemeToggle } from '../theme';
import { BrandLogo } from './BrandLogo';
import type { User } from '../types';

/**
 * Navbar — redesigned with design system tokens
 * Clean hierarchy, consistent spacing, focus-visible states,
 * light/dark adaptive colors from the new palette
 */
export function Navbar({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme } = useTheme();
  
  const isPaths = pathname.startsWith('/paths') || pathname.startsWith('/guided-rooms');
  const isRooms = !isPaths;

  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  /* Nav links — unified styling with active variant */
  const navLinks = [
    {
      href: '/',
      icon: FolderKanban,
      label: 'Project Rooms',
      active: isRooms,
    },
    {
      href: '/paths',
      icon: Compass,
      label: 'Role Mastery Paths',
      active: isPaths,
    },
  ];

  /* Avatar initials initials ring — design system: rounded bg with ink text */
  const avatarBg = theme === 'dark' ? 'bg-[#1E293B]' : 'bg-[#F1F5F9]';
  const avatarColor = theme === 'dark' ? 'text-[#CBD5E1]' : 'text-[#0F172A]';

  const navContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="pb-4">
        <div className="h-12 px-4 flex items-center justify-between">
          <Link to="/" onClick={() => setMobileOpen(false)}>
            <BrandLogo size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-ink-muted hover:text-primary hover:bg-subtle transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-2 space-y-0.5">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
            Workspace
          </div>
          {navLinks.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs font-medium transition-colors ${link.active ? 'bg-primary text-primary-foreground' : 'text-ink-muted hover:text-primary hover:bg-subtle'}`}
            >
              <link.icon className="w-4 h-4 shrink-0" />
              <span>{link.label}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="pt-4 border-t border-border rounded-t-md px-2">
        <div className="px-2.5 flex items-center justify-between">
          <span className="text-[10px] font-medium text-ink-secondary">Appearance</span>
          <ThemeToggle />
        </div>

        <div className="px-2.5 py-3 rounded-md bg-card border border-border flex items-center gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-muted text-primary text-[11px] font-semibold flex items-center justify-center shrink-0">
              {initials || 'U'}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink truncate">{user.name}</div>
              <div className="text-[10px] text-ink-secondary">
                {user.accountType === 'MENTOR' ? 'Mentor' : 'Student'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="p-1.5 rounded-md text-ink-muted hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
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
      <header className="lg:hidden bg-surface border-b border-border h-12 px-4 flex items-center justify-between sticky top-0 z-30">
        <Link to="/">
          <BrandLogo size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-md border border-border bg-inset text-ink"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/40 flex">
          <aside className="w-64 bg-surface border-r border-r-border h-full">{navContent}</aside>
          <div className="flex-1" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Desktop Fixed Left App Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[220px] lg:shrink-0 bg-surface border-r border-r-border sticky top-0 h-screen">
        {navContent}
      </aside>
    </>
  );
}