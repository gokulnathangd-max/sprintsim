import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Plus, Users, AlertTriangle, Calendar, ArrowRight, X, CheckCircle2, Layers, Download, Trash2 } from 'lucide-react';
import { api } from '../api';
import { COHORT_WAVES } from '../constants';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { SprintPulseHeatmap } from './EngineeringPrimitives';
import { AnimatedCounter, EASE_APPLE, SpotlightCard } from './MotionPrimitives';
import type {
  CohortSummary,
  ProjectBlueprint,
  RoomSummary,
  User,
  LabProgressEntry,
} from '../types';

export function MentorDashboard({ user }: { user: User }) {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [cohorts, setCohorts] = useState<CohortSummary[]>([]);
  const [blueprints, setBlueprints] = useState<ProjectBlueprint[]>([]);
  const [labProgress, setLabProgress] = useState<LabProgressEntry[]>([]);
  const [selectedRoomForLab, setSelectedRoomForLab] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [scope, setScope] = useState('');
  const [durationDays, setDurationDays] = useState(15);
  const [blueprintId, setBlueprintId] = useState<string>('bp_civicflow_ai');
  const [waveMode, setWaveMode] = useState(false);
  const [createCohortBatch, setCreateCohortBatch] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'room'; id: string; name: string; studentCount: number }
    | { kind: 'cohort'; id: string; name: string; roomCount: number; studentCount: number }
    | null
  >(null);

  async function loadRooms() {
    try {
      const [roomRes, bpRes, cohRes] = await Promise.all([
        api.rooms.list(),
        api.rooms.blueprints(),
        api.rooms.cohorts().catch(() => ({ cohorts: [], waves: COHORT_WAVES })),
      ]);
      setRooms(roomRes.rooms);
      setBlueprints(bpRes.blueprints);
      setCohorts(cohRes.cohorts);
      if (bpRes.blueprints.length > 0) {
        setBlueprintId((prev) =>
          bpRes.blueprints.some((b) => b.id === prev) ? prev : bpRes.blueprints[0].id
        );
      }
      if (!selectedRoomForLab && roomRes.rooms.length > 0) {
        setSelectedRoomForLab(roomRes.rooms[0].id);
      }
      if (selectedRoomForLab) {
        try {
          const lp = await api.rooms.labProgress(selectedRoomForLab);
          setLabProgress(lp.labProgress);
        } catch {
          // lab progress endpoint may not exist on older deployments; ignore
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRooms();
  }, []);

  useEffect(() => {
    if (selectedRoomForLab) {
      api.rooms
        .labProgress(selectedRoomForLab)
        .then((lp) => setLabProgress(lp.labProgress))
        .catch(() => {});
    }
  }, [selectedRoomForLab]);

  async function handleCreateRoom(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await api.rooms.create({
        name,
        scope,
        durationDays,
        blueprintId: blueprintId || null,
        waveMode: waveMode || createCohortBatch,
        createCohortBatch,
        roomCount: createCohortBatch ? 5 : 1,
      });
      setShowCreate(false);
      setName('');
      setScope('');
      setDurationDays(15);
      setWaveMode(false);
      setCreateCohortBatch(false);
      if (createCohortBatch) {
        await loadRooms();
      } else {
        navigate(`/rooms/${res.room.id}`);
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setCreating(false);
    }
  }

  async function handleCohortWaveChange(cohortId: string, waveNumber: number) {
    await api.rooms.setCohortWave(cohortId, waveNumber);
    await loadRooms();
  }

  const activeRooms = rooms.filter((r) => r.status !== 'COMPLETED');
  const completedRooms = rooms.filter((r) => r.status === 'COMPLETED');

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-hairline">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Project Rooms</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Welcome, {user.name}. Manage cohorts, synchronize sprint waves, assign roles, and verify 15-task certification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          New Project Room
        </button>
      </div>

      {/* Swiss-Grid Cohort Telemetry + Sprint Pulse */}
      {!loading && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <SpotlightCard className="p-4 rounded-md border border-hairline bg-surface">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Active Rooms
              </div>
              <div className="text-xl font-bold text-ink mt-1">
                <AnimatedCounter value={activeRooms.length} />
              </div>
            </SpotlightCard>
            <SpotlightCard className="p-4 rounded-md border border-hairline bg-surface">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Total Enrolled
              </div>
              <div className="text-xl font-bold text-ink mt-1">
                <AnimatedCounter value={rooms.reduce((sum, r) => sum + (r.studentCount || 0), 0)} />
              </div>
            </SpotlightCard>
            <SpotlightCard className="p-4 rounded-md border border-hairline bg-surface">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Lab Modules Cleared
              </div>
              <div className="text-xl font-bold text-[#16A34A] mt-1">
                <AnimatedCounter value={labProgress.filter((l) => l.status === 'CLEARED').length} />
              </div>
            </SpotlightCard>
            <SpotlightCard className="p-4 rounded-md border border-hairline bg-surface">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Cohort Pass Rate
              </div>
              <div className="text-xl font-bold text-ink mt-1">
                <AnimatedCounter
                  value={
                    labProgress.length > 0
                      ? Math.round(
                          (labProgress.filter((l) => l.status === 'CLEARED').length / labProgress.length) *
                            100
                        )
                      : 0
                  }
                  suffix="%"
                />
              </div>
            </SpotlightCard>
          </div>

          <SprintPulseHeatmap
            title="Cohort Sprint Pulse"
            subtitle="Live 15-Day Squad Delivery & Lab Gate Activity"
            activeDays={Math.max(1, ...rooms.map((r) => r.sprintDay || 1))}
            velocityValue={
              labProgress.length > 0
                ? Math.round(
                    (labProgress.filter((l) => l.status === 'CLEARED').length / labProgress.length) *
                      100
                  )
                : Math.min(100, activeRooms.length * 20)
            }
            velocityLabel="Cohort Pass Rate"
          />
        </div>
      )}

      {/* Synchronized Cohort Wave Dashboards */}
      {cohorts.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Synchronized Cohort Waves ({cohorts.length})
          </h2>
          <div className="space-y-4">
            {cohorts.map((cohort) => (
              <div key={cohort.id} className="bg-surface border border-hairline rounded-xl p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-xs font-medium">
                        <Layers className="w-3.5 h-3.5" />
                        Wave Mode ({cohort.rooms.length} Rooms • {cohort.studentCount} Students)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-inset border border-hairline text-xs font-medium text-ink">
                        {cohort.activeWave.daysLabel}: {cohort.activeWave.title}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-ink">{cohort.name}</h3>
                    <p className="text-xs text-ink-muted mt-0.5">{cohort.activeWave.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Active wave for ${cohort.name}`}
                      value={cohort.activeWaveNumber}
                      onChange={(e) => handleCohortWaveChange(cohort.id, Number(e.target.value))}
                      className="px-3 py-2 text-xs font-medium border rounded-lg"
                    >
                      {COHORT_WAVES.map((w) => (
                        <option key={w.waveNumber} value={w.waveNumber}>
                          {w.daysLabel} — {w.title} ({w.quotaLabel})
                        </option>
                      ))}
                    </select>
                    <a
                      href={api.badges.cohortCsvUrl(cohort.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Cohort CSV
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          kind: 'cohort',
                          id: cohort.id,
                          name: cohort.name,
                          roomCount: cohort.rooms.length,
                          studentCount: cohort.studentCount,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-medium text-[#B91C1C]"
                      title="Delete batch and all rooms inside it"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Batch
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {cohort.rooms.map((cr) => (
                    <div
                      key={cr.id}
                      className="p-2.5 rounded-lg border border-hairline bg-inset hover:border-strong text-xs flex flex-col justify-between gap-1 relative group"
                    >
                      <Link to={`/rooms/${cr.id}`} className="block pr-6">
                        <div className="font-semibold text-ink truncate">{cr.name}</div>
                        <div className="flex items-center justify-between text-[11px] text-ink-muted tabular-nums mt-1">
                          <span>Code: {cr.inviteCode}</span>
                          <span>{cr.status}</span>
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: 'room',
                            id: cr.id,
                            name: cr.name,
                            studentCount:
                              rooms.find((r) => r.id === cr.id)?.studentCount ?? 0,
                          })
                        }
                        className="absolute top-2 right-2 p-1 rounded text-ink-faint hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                        title={`Delete ${cr.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active & Lobby Rooms */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Active Rooms ({activeRooms.length})
        </h2>

        {loading ? (
          <div className="bg-surface border border-hairline rounded-xl p-8 text-sm text-ink-muted">
            Loading rooms...
          </div>
        ) : activeRooms.length === 0 ? (
          <div className="bg-surface border border-hairline rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-ink">No active rooms yet</p>
            <p className="text-xs text-ink-muted mt-1">
              Click “New Project Room” to create a room and share the 6-character invite code with your students.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {activeRooms.map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="bg-surface border border-hairline hover:border-strong rounded-xl p-5 transition-colors flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                          room.status === 'ACTIVE'
                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {room.status === 'ACTIVE' ? 'In Progress' : 'Lobby Setup'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-subtle text-ink text-xs font-medium tabular-nums">
                        Code: {room.inviteCode}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDeleteTarget({
                            kind: 'room',
                            id: room.id,
                            name: room.name,
                            studentCount: room.studentCount,
                          });
                        }}
                        className="p-1.5 rounded-lg text-ink-faint hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                        title={`Delete ${room.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <ArrowRight className="w-4 h-4 text-ink-faint mt-0.5" />
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-ink">{room.name}</h3>
                  <p className="text-xs text-ink-muted mt-1.5 line-clamp-2 leading-relaxed">{room.scope}</p>
                </div>

                <div className="pt-3 border-t border-hairline flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    {room.studentCount} {room.studentCount === 1 ? 'Student' : 'Students'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {room.status === 'LOBBY'
                      ? `${room.durationDays} days`
                      : `Day ${room.sprintDay} of ${room.durationDays}`}
                  </span>
                  <span>
                    {room.doneCount}/{room.ticketCount} Done
                  </span>
                  {room.stuckCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#B91C1C] font-medium">
                      <AlertTriangle className="w-3 h-3" />
                      {room.stuckCount} Stuck
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Completed Rooms */}
      {completedRooms.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Completed Rooms ({completedRooms.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {completedRooms.map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="bg-surface border border-hairline hover:border-strong rounded-xl p-5 transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[#ECFDF5] text-[#047857]">
                      <CheckCircle2 className="w-3 h-3" />
                      Completed
                    </span>
                    <span className="text-xs text-ink-muted tabular-nums">Code: {room.inviteCode}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-ink">{room.name}</h3>
                  <p className="text-xs text-ink-muted mt-1 tabular-nums">
                    {room.studentCount} Students • {room.doneCount}/{room.ticketCount} Tasks Done
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDeleteTarget({
                        kind: 'room',
                        id: room.id,
                        name: room.name,
                        studentCount: room.studentCount,
                      });
                    }}
                    className="p-1.5 rounded-lg text-ink-faint hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                    title={`Delete ${room.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <ArrowRight className="w-4 h-4 text-ink-faint" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Virtual Lab Progress */}
      {activeRooms.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Virtual Lab Progress
          </h2>
          <div className="bg-surface border border-hairline rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <label className="text-xs font-medium text-ink-muted">Room</label>
              <select
                value={selectedRoomForLab}
                onChange={(e) => setSelectedRoomForLab(e.target.value)}
                className="px-3 py-2 text-xs font-medium border rounded-lg bg-surface"
              >
                {activeRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} ({room.inviteCode})
                  </option>
                ))}
              </select>
              <span className="text-xs text-ink-muted">
                Day 1: Concept → Stub → Gate → Review
              </span>
            </div>

            {labProgress.length === 0 ? (
              <div className="text-sm text-ink-muted text-center py-8">
                No lab progress recorded yet. Students complete Day 1 modules in the
                Virtual Lab to appear here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-hairline text-[10px] uppercase text-ink-muted">
                      <th className="text-left pb-2 pr-4">Student</th>
                      {['concept_block', 'guided_stub', 'auto_check_gate', 'quick_review'].map((m) => (
                        <th key={m} className="text-left pb-2 pr-4 w-16">
                          {m.replace(/_/g, ' ')}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <motion.tbody
                    initial={reduced ? undefined : 'hidden'}
                    animate="show"
                    variants={{
                      hidden: {},
                      show: { transition: { staggerChildren: 0.04 } },
                    }}
                  >
                    {Array.from(
                      new Set(labProgress.map((l) => `${l.userId}|${l.name}|${l.email}`))
                    ).map((key) => {
                      const [userId, name, email] = key.split('|');
                      const studentRows = labProgress.filter((l) => l.userId === userId);
                      const getStatus = (moduleKey: string) => {
                        const row = studentRows.find((l) => l.moduleKey === moduleKey);
                        return row ? row.status : 'LOCKED';
                      };
                      return (
                        <motion.tr
                          key={userId}
                          variants={
                            reduced
                              ? undefined
                              : {
                                  hidden: { opacity: 0, y: 6 },
                                  show: { opacity: 1, y: 0, transition: { duration: 0.2, ease: EASE_APPLE } },
                                }
                          }
                          className="border-b border-hairline hover:bg-subtle"
                        >
                          <td className="py-3 pr-4 text-xs text-ink">
                            <div className="font-medium">{name}</div>
                            <div className="text-[10px] text-ink-muted">{email}</div>
                          </td>
                          {['concept_block', 'guided_stub', 'auto_check_gate', 'quick_review'].map(
                            (m) => {
                              const status = getStatus(m);
                              const color =
                                status === 'CLEARED'
                                  ? 'bg-[#ECFDF5] text-[#047857]'
                                : status === 'IN_PROGRESS'
                                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                  : 'bg-[#F3F4F6] text-[#6B7280]';
                              return (
                                <td key={m} className="py-3 pr-4">
                                  <span className={`px-2 py-1 rounded text-[10px] font-medium ${color}`}>
                                    {status === 'CLEARED' ? '✓ Cleared' : status === 'IN_PROGRESS' ? 'In Progress' : 'Locked'}
                                  </span>
                                </td>
                              );
                            }
                          )}
                        </motion.tr>
                      );
                    })}
                  </motion.tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Create Room Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-surface border border-hairline rounded-xl shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-ink">Create Project Room</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-ink-muted hover:text-ink rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label htmlFor="room-name" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Project Name
                </label>
                <input
                  id="room-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., E-Commerce Checkout Service"
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="room-scope" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Project Description / Scope
                </label>
                <textarea
                  id="room-scope"
                  required
                  rows={3}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  placeholder="Briefly describe what the student team will build and ship together..."
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>

              <div>
                <label htmlFor="room-blueprint" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Shared Project Blueprint
                </label>
                <select
                  id="room-blueprint"
                  value={blueprintId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setBlueprintId(nextId);
                    const bp = blueprints.find((b) => b.id === nextId);
                    if (bp && !scope.trim()) {
                      setScope(bp.description);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs border rounded-lg"
                >
                  {blueprints.map((bp) => (
                    <option key={bp.id} value={bp.id}>
                      {bp.title} ({bp.difficulty} • {bp.fileCount} files • {bp.ticketCount} starter tasks)
                    </option>
                  ))}
                  <option value="">Blank Room (No starter blueprint)</option>
                </select>
                {blueprints.find((b) => b.id === blueprintId) && (
                  <p className="text-[11px] text-ink-muted mt-1">
                    <span className="font-medium text-ink">
                      {blueprints.find((b) => b.id === blueprintId)!.difficulty} •{' '}
                      {blueprints.find((b) => b.id === blueprintId)!.techStack}
                    </span>
                    <br />
                    {blueprints.find((b) => b.id === blueprintId)!.description}
                  </p>
                )}
              </div>

              {/* Wave Mode & 5-Room Batch Toggle */}
              <div className="p-3 rounded-lg border border-hairline bg-inset space-y-2.5">
                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waveMode}
                    onChange={(e) => {
                      setWaveMode(e.target.checked);
                      if (!e.target.checked) setCreateCohortBatch(false);
                    }}
                    className="mt-0.5 rounded"
                  />
                  <div>
                    <div className="font-semibold text-ink">Enable Synchronized Wave Mode</div>
                    <div className="text-[11px] text-ink-muted">
                      Displays Current Active Wave banner, activates S1→S2→S3→S4→S5→S1 peer-review ring, and auto-switches SprintSim AI Assistant modes.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createCohortBatch}
                    onChange={(e) => {
                      setCreateCohortBatch(e.target.checked);
                      if (e.target.checked) setWaveMode(true);
                    }}
                    className="mt-0.5 rounded"
                  />
                  <div>
                    <div className="font-semibold text-ink">Create 5-Room Synchronized Batch (25 Students)</div>
                    <div className="text-[11px] text-ink-muted">
                      Generates Room 1: Team Chrono, Room 2: Team Stratos, Room 3: Team Cipher, Room 4: Team Zenith, and Room 5: Team Quanta sharing one 15-day Wave timeline and Cohort CSV export.
                    </div>
                  </div>
                </label>
              </div>

              <div>
                <label htmlFor="room-duration" className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Duration (Days)
                </label>
                <input
                  id="room-duration"
                  type="number"
                  min={1}
                  max={60}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-28 px-3 py-2 text-sm border rounded-lg tabular-nums"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-3.5 py-2 rounded-lg border border-hairline text-xs font-medium text-ink-secondary hover:bg-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={
          deleteTarget?.kind === 'cohort'
            ? `Delete Cohort Batch "${deleteTarget.name}"?`
            : `Delete Room "${deleteTarget?.name || ''}"?`
        }
        description={
          deleteTarget?.kind === 'cohort'
            ? `This permanently deletes all ${deleteTarget.roomCount} rooms in this batch, including their tasks, shared repo files, day theory progress, and audit history.`
            : 'This permanently deletes the room, its tasks, shared repository files, day theory progress, and audit history.'
        }
        confirmLabel={deleteTarget?.kind === 'cohort' ? 'Delete Batch' : 'Delete Room'}
        checkboxLabel={
          deleteTarget && deleteTarget.studentCount > 0
            ? `Also delete student accounts exclusive to ${
                deleteTarget.kind === 'cohort' ? 'this batch' : 'this room'
              }`
            : undefined
        }
        checkboxHelp="Students who belong to other active rooms are kept and only removed from this room."
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (deleteStudents) => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'cohort') {
            await api.rooms.deleteCohort(deleteTarget.id, deleteStudents);
          } else {
            await api.rooms.delete(deleteTarget.id, deleteStudents);
          }
          await loadRooms();
        }}
      />
    </div>
  );
}
