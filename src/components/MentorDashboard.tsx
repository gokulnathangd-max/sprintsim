import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Users, AlertTriangle, Calendar, ArrowRight, X, CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import type { RoomSummary, User } from '../types';

export function MentorDashboard({ user }: { user: User }) {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [scope, setScope] = useState('');
  const [durationDays, setDurationDays] = useState(15);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function loadRooms() {
    try {
      const res = await api.rooms.list();
      setRooms(res.rooms);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRooms();
  }, []);

  async function handleCreateRoom(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await api.rooms.create({ name, scope, durationDays });
      setShowCreate(false);
      setName('');
      setScope('');
      setDurationDays(15);
      navigate(`/rooms/${res.room.id}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setCreating(false);
    }
  }

  const activeRooms = rooms.filter((r) => r.status !== 'COMPLETED');
  const completedRooms = rooms.filter((r) => r.status === 'COMPLETED');

  return (
    <div className="min-h-full">
      {/* Architectural Header Strip */}
      <div className="border-b border-hairline bg-surface swiss-grid-bg px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-ink-faint mb-1">
              01 // Mentor Command Desk
            </div>
            <h1 className="text-xl font-bold text-ink tracking-tight">Live Squad Cohorts</h1>
            <p className="text-xs text-ink-muted mt-1">
              Engineering Manager: {user.name}. Launch rooms, rotate squad roles, and sign off proof-of-work badges.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[4px] text-xs font-mono uppercase tracking-wider font-semibold shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create New Room
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 lg:px-8 py-8 space-y-10">
        {/* Active & Lobby Rooms */}
        <section>
          <div className="flex items-center justify-between border-b border-hairline pb-2.5 mb-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Active &amp; Lobby Cohorts ({activeRooms.length})
            </h2>
          </div>

          {loading ? (
            <div className="bg-surface border border-hairline rounded-[4px] p-8 text-xs font-mono text-ink-muted">
              Loading simulation rooms...
            </div>
          ) : activeRooms.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-[4px] p-8 text-center">
              <p className="text-sm text-ink font-medium">No active sprint rooms yet.</p>
              <p className="text-xs text-ink-muted mt-1">
                Create a room to generate a 6-character invite code for your cohort.
              </p>
            </div>
          ) : (
            <div className="border border-hairline rounded-[4px] bg-surface divide-y divide-hairline overflow-hidden">
              {activeRooms.map((room) => (
                <Link
                  key={room.id}
                  to={`/rooms/${room.id}`}
                  className="p-5 hover:bg-inset transition-colors flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-[3px] text-[10px] font-mono uppercase tracking-wider font-semibold ${
                          room.status === 'ACTIVE'
                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {room.status === 'ACTIVE' ? 'Active Sprint' : 'Lobby Open'}
                      </span>
                      <span className="px-2 py-0.5 rounded-[3px] bg-subtle border border-hairline text-ink text-[11px] font-mono font-semibold tracking-wider tabular-nums">
                        CODE: {room.inviteCode}
                      </span>
                      {room.stuckCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] text-[10px] font-mono font-semibold uppercase">
                          <AlertTriangle className="w-3 h-3" />
                          {room.stuckCount} Stuck &gt; 24h
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-ink">{room.name}</h3>
                    <p className="text-xs text-ink-muted mt-1 line-clamp-1">{room.scope}</p>
                  </div>

                  <div className="flex items-center gap-5 text-xs font-mono text-ink-secondary tabular-nums shrink-0">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-ink-faint" />
                      {room.studentCount} Seats
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-ink-faint" />
                      {room.status === 'LOBBY'
                        ? `${room.durationDays}D`
                        : `DAY ${String(room.sprintDay).padStart(2, '0')}/${room.durationDays}`}
                    </span>
                    <span className="font-semibold text-ink">
                      {room.doneCount}/{room.ticketCount} SHIPPED
                    </span>
                    <ArrowRight className="w-4 h-4 text-ink-faint" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Completed Rooms */}
        <section>
          <div className="flex items-center justify-between border-b border-hairline pb-2.5 mb-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Archived Cohorts ({completedRooms.length})
            </h2>
          </div>

          {completedRooms.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-[4px] p-6 text-xs font-mono text-ink-muted">
              Completed sprint cohorts and archived release boards appear here once closed.
            </div>
          ) : (
            <div className="border border-hairline rounded-[4px] bg-surface divide-y divide-hairline overflow-hidden">
              {completedRooms.map((room) => (
                <Link
                  key={room.id}
                  to={`/rooms/${room.id}`}
                  className="p-4 hover:bg-inset transition-colors flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-mono uppercase bg-[#ECFDF5] text-[#047857]">
                        <CheckCircle2 className="w-3 h-3" />
                        Completed
                      </span>
                      <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                        {room.inviteCode}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-ink">{room.name}</h3>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono text-ink-muted tabular-nums">
                    <span>
                      {room.studentCount} Seats • {room.doneCount}/{room.ticketCount} Shipped
                    </span>
                    <ArrowRight className="w-4 h-4 text-ink-faint" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Create Room Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface border border-hairline rounded-[4px] shadow-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-hairline">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">
                  New Squad Cohort
                </div>
                <h2 className="text-base font-semibold text-ink">Create Simulation Room</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-ink-muted hover:text-ink rounded-[4px]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 px-3 py-2 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label htmlFor="room-name" className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1.5">
                  Room / Project Name
                </label>
                <input
                  id="room-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Enterprise Checkout & Ledger Service"
                  className="w-full px-3 py-2 text-sm border rounded-[4px]"
                />
              </div>

              <div>
                <label htmlFor="room-scope" className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1.5">
                  Project Scope / Engineering Brief
                </label>
                <textarea
                  id="room-scope"
                  required
                  rows={3}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  placeholder="Describe the system goals, deliverables, and quality bar for this 15-day sprint..."
                  className="w-full px-3 py-2 text-sm border rounded-[4px]"
                />
              </div>

              <div>
                <label htmlFor="room-duration" className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1.5">
                  Sprint Duration (Days)
                </label>
                <input
                  id="room-duration"
                  type="number"
                  min={1}
                  max={60}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-32 px-3 py-2 text-sm font-mono border rounded-[4px] tabular-nums"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-3.5 py-2 rounded-[4px] border border-hairline text-xs font-medium text-ink-secondary hover:bg-subtle"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary px-4 py-2 rounded-[4px] text-xs font-mono uppercase tracking-wider font-semibold disabled:opacity-60"
                >
                  {creating ? 'Provisioning...' : 'Create Room & Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
