import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Command,
  Compass,
  FolderKanban,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';
import { ThemeToggle } from '../theme';
import { BrandLogo } from './BrandLogo';
import { SPRING_TACTILE } from './MotionPrimitives';
import type { User } from '../types';

interface NavbarProps {
  user: User;
  onLogout: () => void;
  onOpenCommandPalette?: () => void;
}

export function Navbar({ user, onLogout, onOpenCommandPalette }: NavbarProps) {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const isPaths = pathname.startsWith('/paths') || pathname.startsWith('/guided-rooms');
  const isRooms = !isPaths;

  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');

  const navContent = (isCollapsed: boolean) => (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="h-12 px-3 border-b border-hairline flex items-center justify-between">
          {!isCollapsed && (
            <Link to="/" onClick={() => setMobileOpen(false)}>
              <BrandLogo size="sm" />
            </Link>
          )}
          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex p-1.5 rounded text-ink-muted hover:text-ink hover:bg-subtle spring-transition"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1 rounded text-ink-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Cmd+K Quick Switcher Trigger */}
        {onOpenCommandPalette && (
          <div className="px-2.5 pt-2.5">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenCommandPalette();
              }}
              title="Quick Switcher (Ctrl+K / Cmd+K)"
              className={`w-full flex items-center ${
                isCollapsed ? 'justify-center px-1.5' : 'justify-between px-2.5'
              } py-1.5 rounded border border-hairline bg-inset hover:border-strong text-[11px] text-ink-muted hover:text-ink spring-transition`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Search className="w-3.5 h-3.5 shrink-0" />
                {!isCollapsed && <span className="truncate">Quick Jump...</span>}
              </span>
              {!isCollapsed && (
                <kbd className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-subtle border border-hairline text-[9px] font-mono">
                  <Command className="w-2.5 h-2.5" />K
                </kbd>
              )}
            </button>
          </div>
        )}

        <div className="p-2.5 space-y-1">
          {!isCollapsed && (
            <div className="px-2 pb-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-ink-faint">
              Workspace
            </div>
          )}
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            title="Project Rooms"
            className={`relative flex items-center ${
              isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
            } py-2 rounded text-xs font-medium spring-transition ${
              isRooms
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-inset'
            }`}
          >
            {isRooms && (
              <motion.span
                layoutId="sidebar-active-pill"
                transition={SPRING_TACTILE}
                className="absolute inset-0 rounded bg-subtle border border-hairline"
              />
            )}
            {isRooms && (
              <span className="relative z-10 w-0.5 h-4 rounded-r bg-[#2563EB] -ml-1" />
            )}
            <FolderKanban className="relative z-10 w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="relative z-10">Project Rooms</span>}
          </Link>

          <Link
            to="/paths"
            onClick={() => setMobileOpen(false)}
            title="Role Mastery Paths"
            className={`relative flex items-center ${
              isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
            } py-2 rounded text-xs font-medium spring-transition ${
              isPaths
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-inset'
            }`}
          >
            {isPaths && (
              <motion.span
                layoutId="sidebar-active-pill"
                transition={SPRING_TACTILE}
                className="absolute inset-0 rounded bg-subtle border border-hairline"
              />
            )}
            {isPaths && (
              <span className="relative z-10 w-0.5 h-4 rounded-r bg-[#2563EB] -ml-1" />
            )}
            <Compass className="relative z-10 w-4 h-4 shrink-0" />
            {!isCollapsed && <span className="relative z-10">Role Mastery Paths</span>}
          </Link>
        </div>
      </div>

      <div className="p-2.5 border-t border-hairline space-y-2">
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between px-1'}`}>
          {!isCollapsed && (
            <span className="text-[11px] font-mono text-ink-muted">Theme</span>
          )}
          <ThemeToggle />
        </div>

        <div
          className={`p-2 rounded bg-inset border border-hairline flex items-center ${
            isCollapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded bg-[#2563EB] text-white text-[10px] font-mono font-semibold flex items-center justify-center shrink-0">
              {initials || 'U'}
            </span>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">{user.name}</div>
                <div className="text-[10px] font-mono text-ink-muted">
                  {user.accountType === 'MENTOR' ? 'MENTOR' : 'STUDENT'}
                </div>
              </div>
            )}
          </div>

          {!isCollapsed && (
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="p-1.5 rounded text-ink-muted hover:text-[#DC2626] hover:bg-surface spring-transition shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Compact 48px Header */}
      <header className="lg:hidden bg-surface border-b border-hairline h-12 px-4 flex items-center justify-between sticky top-0 z-30">
        <Link to="/">
          <BrandLogo size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="p-1.5 rounded border border-hairline bg-inset text-ink-muted"
              aria-label="Open command palette"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          )}
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded border border-hairline bg-inset text-ink"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex">
          <aside className="w-64 bg-surface border-r border-hairline h-full">{navContent(false)}</aside>
          <div className="flex-1" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Desktop Collapsible Left Rail */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 bg-surface border-r border-hairline sticky top-0 h-screen spring-transition ${
          collapsed ? 'lg:w-14' : 'lg:w-[224px]'
        }`}
      >
        {navContent(collapsed)}
      </aside>
    </>
  );
}
