import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Compass,
  FileBadge2,
  Flame,
  Kanban,
  Layers,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ThemeToggle } from '../theme';
import type { User } from '../types';

interface NavbarProps {
  user: User;
  onLogout: () => void;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isPaths = location.pathname.startsWith('/paths') || location.pathname.startsWith('/guided-rooms');
  const isProfile = location.pathname.startsWith('/profile');
  const isHomeOrRoom = !isPaths && !isProfile;

  const navItems = [
    {
      to: '/',
      label: user.accountType === 'MENTOR' ? 'Live Squads' : 'Squad Desk',
      code: '01',
      active: isHomeOrRoom,
      icon: Kanban,
    },
    {
      to: '/paths',
      label: 'Mastery Paths',
      code: '02',
      active: isPaths,
      icon: Compass,
    },
    ...(user.accountType === 'STUDENT'
      ? [
          {
            to: `/profile/${user.id}`,
            label: 'Public Dossier',
            code: '03',
            active: isProfile,
            icon: FileBadge2,
          },
        ]
      : []),
  ];

  const railContent = (
    <div className="flex flex-col h-full bg-surface border-r border-hairline">
      {/* Brand Header */}
      <div className="px-5 h-14 border-b border-hairline flex items-center justify-between">
        <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-[4px] bg-[#111315] dark:bg-[#F3F4F6] text-white dark:text-[#0E1013] flex items-center justify-center">
            <Layers className="w-3.5 h-3.5" />
          </span>
          <div>
            <div className="text-sm font-bold tracking-tight text-ink leading-none">SprintSim</div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-ink-faint mt-0.5">
              ENG // DESK
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-ink-muted hover:text-ink"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <div className="px-3 py-5 flex-1 space-y-6 overflow-y-auto">
        <div>
          <div className="px-2.5 mb-2 text-[10px] font-mono uppercase tracking-widest text-ink-faint">
            Workspace Tracks
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-[4px] text-xs font-medium transition-colors ${
                    item.active
                      ? 'bg-subtle text-ink border border-hairline'
                      : 'text-ink-muted hover:text-ink hover:bg-inset border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {item.label}
                  </span>
                  <span className="font-mono text-[10px] text-ink-faint">{item.code}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Student Rank & Streak Telemetry */}
        {user.accountType === 'STUDENT' && user.rank && (
          <div className="mx-1 p-3.5 rounded-[4px] border border-hairline bg-inset space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-widest text-ink-faint">
                Rank Telemetry
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#B45309] tabular-nums">
                <Flame className="w-3 h-3" />
                {user.streakDays ?? 0}d
              </span>
            </div>
            <div>
              <div className="text-xs font-semibold text-ink">{user.rank.rank}</div>
              <div className="text-[11px] font-mono text-ink-muted tabular-nums mt-0.5">
                {user.xpTotal ?? 0} XP
                {user.rank.nextThreshold ? ` / ${user.rank.nextThreshold}` : ' (MAX)'}
              </div>
            </div>
            <div className="w-full h-1.5 bg-subtle rounded-[2px] overflow-hidden">
              <div
                className="h-full bg-[#047857] dark:bg-[#34D399] transition-all"
                style={{ width: `${user.rank.progressPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer: Theme + Active Seat */}
      <div className="p-3 border-t border-hairline space-y-2.5 bg-inset">
        <ThemeToggle fullWidth />

        <div className="p-2.5 rounded-[4px] border border-hairline bg-surface">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink truncate">{user.name}</div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-muted flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3" />
                {user.accountType === 'MENTOR' ? 'Mentor Seat' : 'Intern Seat'}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-[4px] text-ink-muted hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Left Rail */}
      <aside className="hidden lg:block lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 z-30">
        {railContent}
      </aside>

      {/* Mobile / Tablet Top Strip */}
      <header className="lg:hidden bg-surface border-b border-hairline sticky top-0 z-30 px-4 h-13 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-[4px] border border-hairline text-ink"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          <Link to="/" className="flex items-center gap-2 font-bold text-sm text-ink">
            <span className="w-6 h-6 rounded-[4px] bg-[#111315] dark:bg-[#F3F4F6] text-white dark:text-[#0E1013] flex items-center justify-center">
              <Layers className="w-3.5 h-3.5" />
            </span>
            SprintSim
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border border-hairline text-xs text-ink-muted hover:text-ink"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 h-full shadow-xl">{railContent}</div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}
    </>
  );
}
