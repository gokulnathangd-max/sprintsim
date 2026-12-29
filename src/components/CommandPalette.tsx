import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Compass, CornerDownLeft, FolderKanban, Search, Terminal, X } from 'lucide-react';
import { api } from '../api';
import { EASE_APPLE } from './MotionPrimitives';
import type { RoomSummary } from '../types';

interface PaletteItem {
  id: string;
  group: 'Navigation' | 'Project Rooms' | 'Virtual Lab Days';
  title: string;
  subtitle: string;
  path: string;
  kind: 'nav' | 'room' | 'lab';
}

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIdx(0);
    api.rooms
      .list()
      .then((res) => setRooms(res.rooms || []))
      .catch(() => {});
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: 'nav_rooms',
        group: 'Navigation',
        title: 'Project Rooms Dashboard',
        subtitle: 'Overview, cohorts, and live sprint pulse',
        path: '/',
        kind: 'nav',
      },
      {
        id: 'nav_paths',
        group: 'Navigation',
        title: 'Role Mastery Paths',
        subtitle: 'Solo engineering rooms & proof-of-work flags',
        path: '/paths',
        kind: 'nav',
      },
    ];

    for (const r of rooms) {
      list.push({
        id: `room_${r.id}`,
        group: 'Project Rooms',
        title: r.name,
        subtitle: `${r.inviteCode} • Day ${r.sprintDay}/${r.durationDays} • ${r.studentCount} members`,
        path: `/rooms/${r.id}`,
        kind: 'room',
      });
    }

    const defaultRoomId = rooms[0]?.id || 'room_acme_billing';
    for (let d = 1; d <= 10; d++) {
      list.push({
        id: `lab_day_${d}`,
        group: 'Virtual Lab Days',
        title: `Day ${d} Virtual Lab`,
        subtitle: `Open Day ${String(d).padStart(2, '0')} in ${rooms[0]?.name || 'Active Room'}`,
        path: `/rooms/${defaultRoomId}/lab/${d}`,
        kind: 'lab',
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [rooms, query]);

  useEffect(() => {
    if (selectedIdx >= items.length) {
      setSelectedIdx(Math.max(0, items.length - 1));
    }
  }, [items.length, selectedIdx]);

  if (!open) return null;

  function selectItem(item: PaletteItem) {
    onClose();
    navigate(item.path);
  }

  return (
    <motion.div
      initial={reduced ? undefined : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-start justify-center pt-[14vh] px-4"
      onClick={onClose}
    >
      <motion.div
        initial={reduced ? undefined : { opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: EASE_APPLE }}
        className="w-full max-w-xl bg-surface border border-strong rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-12 px-3.5 border-b border-hairline flex items-center gap-2.5">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && items[selectedIdx]) {
                e.preventDefault();
                selectItem(items[selectedIdx]);
              }
            }}
            placeholder="Jump to room, Day 1..Day 10 lab, or path..."
            className="flex-1 bg-transparent border-0 text-xs text-ink focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-ink-muted hover:text-ink"
            aria-label="Close command palette"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5 divide-y divide-hairline/40">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs font-mono text-ink-muted">
              No matching rooms, days, or views.
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIdx;
              const Icon =
                item.kind === 'lab' ? Terminal : item.kind === 'room' ? FolderKanban : Compass;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => selectItem(item)}
                  className={`w-full px-3 py-2 rounded flex items-center justify-between gap-3 text-left spring-transition ${
                    active ? 'bg-subtle text-ink' : 'text-ink-secondary hover:bg-subtle/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-ink truncate">{item.title}</div>
                      <div className="text-[11px] font-mono text-ink-muted truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono uppercase text-ink-faint">
                      {item.group}
                    </span>
                    {active && <CornerDownLeft className="w-3 h-3 text-ink-muted" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-hairline bg-inset flex items-center justify-between text-[10px] font-mono text-ink-muted">
          <span>Arrows to navigate • Enter to open</span>
          <span>ESC to close</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
