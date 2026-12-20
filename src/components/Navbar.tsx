import { Link, useLocation } from 'react-router-dom';
import { Compass, Flame, Layers, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { ThemeToggle } from '../theme';
import type { User } from '../types';

interface NavbarProps {
  user: User;
  onLogout: () => void;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  const location = useLocation();
  const isPaths = location.pathname.startsWith('/paths') || location.pathname.startsWith('/guided-rooms');

  return (
    <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <Link to="/" className="flex items-center gap-2.5 text-[#0F172A] font-semibold tracking-tight shrink-0">
            <span className="w-7 h-7 rounded-md bg-[#0F172A] text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            <span className="text-[15px]">SprintSim</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 ml-2 shrink-0">
            <Link
              to="/"
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                !isPaths && !location.pathname.startsWith('/profile')
                  ? 'bg-[#F1F5F9] text-[#0F172A]'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {user.accountType === 'MENTOR' ? 'Live Squad Rooms' : 'Workspace'}
            </Link>
            <Link
              to="/paths"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                isPaths ? 'bg-[#F1F5F9] text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              Guided Paths
            </Link>
            {user.accountType === 'STUDENT' && (
              <Link
                to={`/profile/${user.id}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  location.pathname.startsWith('/profile')
                    ? 'bg-[#F1F5F9] text-[#0F172A]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5 shrink-0" />
                Public Profile
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {user.accountType === 'STUDENT' && user.rank && (
            <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs tabular-nums">
              <span className="font-semibold text-[#0F172A]">{user.rank.rank}</span>
              <span className="text-[#CBD5E1]">•</span>
              <span className="text-[#475569] font-medium">{user.xpTotal ?? 0} XP</span>
              <span className="text-[#CBD5E1]">•</span>
              <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                <Flame className="w-3.5 h-3.5" />
                {user.streakDays ?? 0}d
              </span>
            </div>
          )}

          <ThemeToggle />

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5 text-[#475569]" />
            <span className="text-xs font-medium text-[#0F172A]">{user.name}</span>
            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#475569]">
              {user.accountType === 'MENTOR' ? 'Mentor' : 'Student'}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
