import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CheckCircle2,
  Code2,
  Download,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api';
import { formatDateTime } from '../constants';
import { AnimatedCounter, EASE_APPLE } from './MotionPrimitives';
import { RolePill } from './StatusPill';
import type {
  MentorLabMatrixResponse,
  MentorLabRoomRow,
  MentorLabStudentRow,
} from '../types';

interface MentorLabMatrixProps {
  /** When provided, locks the view to a single room (used inside RoomView) */
  fixedRoomId?: string;
}

export function MentorLabMatrix({ fixedRoomId }: MentorLabMatrixProps) {
  const reduced = useReducedMotion();
  const [data, setData] = useState<MentorLabMatrixResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roomFilter, setRoomFilter] = useState<string>(fixedRoomId || 'ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NEEDS_ATTENTION' | 'CLEARED_ALL'>('ALL');
  const [search, setSearch] = useState('');

  // Inspect student code drawer state
  const [inspectTarget, setInspectTarget] = useState<{
    roomId: string;
    roomName: string;
    student: MentorLabStudentRow;
  } | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotFiles, setSnapshotFiles] = useState<Record<string, string>>({});
  const [snapshotUpdatedAt, setSnapshotUpdatedAt] = useState<string | null>(null);
  const [selectedSnapshotFile, setSelectedSnapshotFile] = useState<string>('');

  const loadMatrix = useCallback(async () => {
    try {
      const res = await api.rooms.mentorLabMatrix();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Virtual Lab matrix.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatrix();
    const timer = window.setInterval(loadMatrix, 15000);
    return () => window.clearInterval(timer);
  }, [loadMatrix]);

  useEffect(() => {
    if (fixedRoomId) setRoomFilter(fixedRoomId);
  }, [fixedRoomId]);

  async function openInspect(room: MentorLabRoomRow, student: MentorLabStudentRow) {
    setInspectTarget({ roomId: room.id, roomName: room.name, student });
    setSnapshotLoading(true);
    setSnapshotFiles({});
    setSelectedSnapshotFile('');
    try {
      const res = await api.rooms.mentorStudentSnapshot(room.id, student.userId);
      setSnapshotFiles(res.files || {});
      setSnapshotUpdatedAt(res.updatedAt);
      const keys = Object.keys(res.files || {}).sort();
      setSelectedSnapshotFile(
        keys.find((k) => k.startsWith('app/')) || keys.find((k) => k.startsWith('tests/')) || keys[0] || ''
      );
    } catch {
      setSnapshotFiles({});
    } finally {
      setSnapshotLoading(false);
    }
  }

  const days = data?.days || [];
  const filteredRooms = useMemo(() => {
    const rooms = data?.rooms || [];
    return rooms
      .filter((r) => (fixedRoomId ? r.id === fixedRoomId : roomFilter === 'ALL' || r.id === roomFilter))
      .map((room) => {
        const q = search.trim().toLowerCase();
        const students = room.students.filter((st) => {
          if (q && !st.name.toLowerCase().includes(q) && !st.email.toLowerCase().includes(q)) {
            return false;
          }
          if (statusFilter === 'NEEDS_ATTENTION') {
            const waveDay = st.days[room.activeWaveNumber] || st.days[1];
            return !waveDay || waveDay.status !== 'CLEARED';
          }
          if (statusFilter === 'CLEARED_ALL') {
            return days.length > 0 && days.every((d) => st.days[d.dayNumber]?.status === 'CLEARED');
          }
          return true;
        });
        return { ...room, students };
      })
      .filter((r) => r.students.length > 0 || !search.trim());
  }, [data, fixedRoomId, roomFilter, search, statusFilter, days]);

  const summary = useMemo(() => {
    let totalStudents = 0;
    let totalDaySlots = 0;
    let clearedDaySlots = 0;
    let inProgressSlots = 0;
    for (const r of filteredRooms) {
      totalStudents += r.students.length;
      for (const st of r.students) {
        for (const d of days) {
          totalDaySlots += 1;
          const dp = st.days[d.dayNumber];
          if (dp?.status === 'CLEARED') clearedDaySlots += 1;
          else if (dp?.status === 'IN_PROGRESS') inProgressSlots += 1;
        }
      }
    }
    const clearRate = totalDaySlots > 0 ? Math.round((clearedDaySlots / totalDaySlots) * 100) : 0;
    return { totalStudents, clearedDaySlots, inProgressSlots, clearRate };
  }, [filteredRooms, days]);

  function exportCsv() {
    const header = [
      'Room',
      'Invite Code',
      'Student Name',
      'Email',
      ...days.map((d) => `Day ${d.dayNumber} (${d.title})`),
      ...days.map((d) => `Day ${d.dayNumber} Score`),
      'Last Active',
    ];
    const rows: string[][] = [header];
    for (const r of filteredRooms) {
      for (const st of r.students) {
        rows.push([
          r.name,
          r.inviteCode,
          st.name,
          st.email,
          ...days.map((d) => {
            const dp = st.days[d.dayNumber];
            if (!dp) return 'NOT_STARTED';
            const passed = dp.steps.filter((s) => s.status === 'CLEARED').length;
            return `${dp.status} (${passed}/${dp.steps.length})`;
          }),
          ...days.map((d) => `${st.days[d.dayNumber]?.score ?? 0}/20`),
          st.lastActiveAt || '',
        ]);
      }
    }
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sprintsim-lab-progress-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="bg-surface border border-hairline rounded-xl p-6 text-xs font-mono text-ink-muted">
        Loading Virtual Lab completion matrix...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-surface border border-[#FECACA] rounded-xl p-5 text-xs text-[#B91C1C]">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls & Summary Bar */}
      <div className="bg-surface border border-hairline rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#16A34A]/10 text-[#16A34A] text-[10px] font-mono font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
              LIVE AUTO-SYNC (15s)
            </span>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              Students: <strong className="text-ink"><AnimatedCounter value={summary.totalStudents} /></strong>
            </span>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              Cleared Labs: <strong className="text-[#16A34A]"><AnimatedCounter value={summary.clearedDaySlots} /></strong>
            </span>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              In Progress: <strong className="text-[#2563EB]"><AnimatedCounter value={summary.inProgressSlots} /></strong>
            </span>
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              Completion Rate: <strong className="text-ink"><AnimatedCounter value={summary.clearRate} suffix="%" /></strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!fixedRoomId && data && data.rooms.length > 1 && (
              <select
                aria-label="Filter by Room"
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-hairline bg-inset text-xs font-medium text-ink"
              >
                <option value="ALL">All Rooms ({data.rooms.length})</option>
                {data.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.inviteCode})
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by Completion Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-2.5 py-1.5 rounded-lg border border-hairline bg-inset text-xs font-medium text-ink"
            >
              <option value="ALL">All Students</option>
              <option value="NEEDS_ATTENTION">Needs Attention (Active Wave Incomplete)</option>
              <option value="CLEARED_ALL">100% Cleared All Days</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-faint absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student..."
                className="pl-8 pr-2.5 py-1.5 w-44 rounded-lg border border-hairline bg-inset text-xs text-ink"
              />
            </div>

            <button
              type="button"
              onClick={loadMatrix}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
              title="Refresh now"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
            >
              <Download className="w-3.5 h-3.5" />
              Export Lab CSV
            </button>
          </div>
        </div>
      </div>

      {/* Per-Room Student Matrix */}
      {filteredRooms.length === 0 ? (
        <div className="bg-surface border border-hairline rounded-xl p-8 text-center text-xs text-ink-muted">
          No rooms or matching students found.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRooms.map((room) => (
            <div key={room.id} className="bg-surface border border-hairline rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-hairline bg-inset/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-ink">{room.name}</h3>
                  <span className="px-2 py-0.5 rounded bg-surface border border-hairline text-[11px] font-mono font-semibold text-ink-muted">
                    {room.inviteCode}
                  </span>
                  <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                    {room.students.length} students • Wave Day {room.activeWaveNumber}
                  </span>
                </div>

                {/* Per-Day Funnel Summary */}
                <div className="flex flex-wrap items-center gap-2">
                  {days.map((d) => {
                    const clearedCount = room.students.filter(
                      (st) => st.days[d.dayNumber]?.status === 'CLEARED'
                    ).length;
                    return (
                      <span
                        key={d.dayNumber}
                        className="px-2 py-0.5 rounded bg-surface border border-hairline text-[10px] font-mono text-ink-muted tabular-nums"
                      >
                        D{d.dayNumber}: <strong className="text-ink">{clearedCount}/{room.students.length}</strong>
                      </span>
                    );
                  })}
                </div>
              </div>

              {room.students.length === 0 ? (
                <div className="p-6 text-xs text-ink-muted text-center">
                  No students enrolled in this room yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-hairline text-[10px] font-mono uppercase tracking-wider text-ink-muted bg-inset/30">
                        <th className="text-left py-2.5 px-4">Student</th>
                        <th className="text-left py-2.5 px-3">Role</th>
                        {days.map((d) => (
                          <th key={d.dayNumber} className="text-left py-2.5 px-3 min-w-[175px]">
                            Day {d.dayNumber}: {d.title}
                          </th>
                        ))}
                        <th className="text-left py-2.5 px-3">Last Active</th>
                        <th className="text-right py-2.5 px-4">Workspace</th>
                      </tr>
                    </thead>
                    <motion.tbody
                      initial={reduced ? undefined : 'hidden'}
                      animate="show"
                      variants={{
                        hidden: {},
                        show: { transition: { staggerChildren: 0.03 } },
                      }}
                    >
                      {room.students.map((st) => (
                        <motion.tr
                          key={st.userId}
                          variants={
                            reduced
                              ? undefined
                              : {
                                  hidden: { opacity: 0, y: 4 },
                                  show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE_APPLE } },
                                }
                          }
                          className="border-b border-hairline last:border-b-0 hover:bg-subtle/50"
                        >
                          <td className="py-3 px-4">
                            <div className="font-medium text-ink">{st.name}</div>
                            <div className="text-[10px] font-mono text-ink-muted">{st.email}</div>
                          </td>
                          <td className="py-3 px-3">
                            <RolePill role={st.currentRole} />
                          </td>
                          {days.map((d) => {
                            const dp = st.days[d.dayNumber];
                            const status = dp?.status || 'NOT_STARTED';
                            return (
                              <td key={d.dayNumber} className="py-3 px-3">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {status === 'CLEARED' ? (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#047857] text-[10px] font-mono font-semibold">
                                        <CheckCircle2 className="w-3 h-3" />
                                        CLEARED ({dp.score}/20)
                                      </span>
                                    ) : status === 'IN_PROGRESS' ? (
                                      <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-mono font-semibold">
                                        IN PROGRESS ({dp.score}/20)
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-inset border border-hairline text-ink-faint text-[10px] font-mono">
                                        NOT STARTED
                                      </span>
                                    )}
                                    {dp && dp.attempts > 0 && (
                                      <span className="text-[10px] font-mono text-ink-faint tabular-nums">
                                        {dp.attempts}x
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {(dp?.steps || d.steps.map((s) => ({ id: s.id, status: 'LOCKED' as const }))).map(
                                      (step) => (
                                        <span
                                          key={step.id}
                                          title={`Sub-lab ${step.id}: ${step.status}`}
                                          className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-semibold border ${
                                            step.status === 'CLEARED'
                                              ? 'bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]/40'
                                              : step.status === 'IN_PROGRESS'
                                              ? 'bg-[#2563EB]/15 text-[#2563EB] border-[#2563EB]/40'
                                              : 'bg-inset text-ink-faint border-hairline'
                                          }`}
                                        >
                                          {step.id}
                                        </span>
                                      )
                                    )}
                                  </div>
                                </div>
                              </td>
                            );
                          })}
                          <td className="py-3 px-3 text-[11px] font-mono text-ink-muted tabular-nums">
                            {st.lastActiveAt ? formatDateTime(st.lastActiveAt) : '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openInspect(room, st)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-hairline bg-inset hover:bg-subtle text-[11px] font-mono font-medium text-ink"
                            >
                              <Code2 className="w-3 h-3" />
                              Inspect Code
                            </button>
                          </td>
                        </motion.tr>
                      ))}
                    </motion.tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Read-Only Student Code Snapshot Modal */}
      {inspectTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectTarget(null)}
        >
          <div
            className="w-full max-w-4xl h-[75vh] bg-surface border border-strong rounded-xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-hairline bg-inset flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-ink">
                  {inspectTarget.student.name} — {inspectTarget.roomName}
                </div>
                <div className="text-[11px] font-mono text-ink-muted">
                  {snapshotUpdatedAt
                    ? `Latest SQLite snapshot: ${formatDateTime(snapshotUpdatedAt)}`
                    : 'No saved workspace snapshot yet'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectTarget(null)}
                className="p-1.5 rounded text-ink-muted hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {snapshotLoading ? (
              <div className="flex-1 flex items-center justify-center text-xs font-mono text-ink-muted">
                Loading student workspace snapshot...
              </div>
            ) : Object.keys(snapshotFiles).length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-ink-muted p-6 text-center">
                No files saved in SQLite snapshot yet. Students generate a snapshot when they open the Virtual Lab or run test evaluations.
              </div>
            ) : (
              <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
                <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-hairline overflow-y-auto p-2 bg-inset/50 space-y-0.5">
                  {Object.keys(snapshotFiles)
                    .sort()
                    .map((filePath) => (
                      <button
                        key={filePath}
                        type="button"
                        onClick={() => setSelectedSnapshotFile(filePath)}
                        className={`w-full text-left px-2.5 py-1.5 rounded text-[11px] font-mono truncate ${
                          selectedSnapshotFile === filePath
                            ? 'bg-[#2563EB] text-white'
                            : 'text-ink hover:bg-subtle'
                        }`}
                      >
                        {filePath}
                      </button>
                    ))}
                </div>
                <div className="md:col-span-8 overflow-auto p-4 bg-[#0D1117] text-[#E6EDF3]">
                  <div className="text-[11px] font-mono text-slate-400 pb-2 mb-2 border-b border-white/10">
                    {selectedSnapshotFile}
                  </div>
                  <pre className="text-xs font-mono whitespace-pre-wrap break-words leading-relaxed">
                    {snapshotFiles[selectedSnapshotFile] ?? ''}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
