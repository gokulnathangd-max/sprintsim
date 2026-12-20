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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A] tracking-tight">Mentor Command Center</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Welcome back, {user.name}. Manage active internship sprint rooms, role rotations, and sign-offs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#0F172A] text-white text-sm font-medium hover:bg-[#1E293B] transition-colors"
        >
          <Plus className="w-4 h-4" />
          Create New Room
        </button>
      </div>

      {/* Active & Lobby Rooms */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Active & Lobby Rooms ({activeRooms.length})
          </h2>
        </div>

        {loading ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-sm text-[#64748B]">
            Loading simulation rooms...
          </div>
        ) : activeRooms.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center">
            <p className="text-sm text-[#475569] font-medium">No active sprint rooms yet.</p>
            <p className="text-xs text-[#64748B] mt-1">Create a room to generate a 6-character invite code for your cohort.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeRooms.map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-lg p-5 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            room.status === 'ACTIVE'
                              ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                              : 'bg-[#FFFBEB] text-[#B45309]'
                          }`}
                        >
                          {room.status === 'ACTIVE' ? 'Active Sprint' : 'Lobby Open'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A] text-[11px] font-semibold tracking-wider tabular-nums">
                          Code: {room.inviteCode}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-[#0F172A]">{room.name}</h3>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
                  </div>
                  <p className="text-xs text-[#64748B] mt-2 line-clamp-2 leading-relaxed">{room.scope}</p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center gap-4 text-xs text-[#475569] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#64748B]" />
                    {room.studentCount} {room.studentCount === 1 ? 'Student' : 'Students'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                    {room.status === 'LOBBY'
                      ? `${room.durationDays}-Day Plan`
                      : `Day ${room.sprintDay} of ${room.durationDays}`}
                  </span>
                  <span>
                    {room.doneCount}/{room.ticketCount} Done
                  </span>
                  {room.stuckCount > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] font-medium">
                      <AlertTriangle className="w-3 h-3" />
                      {room.stuckCount} Stuck &gt; 24h
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Completed Rooms */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-4">
          Completed Rooms ({completedRooms.length})
        </h2>
        {completedRooms.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 text-xs text-[#64748B]">
            Completed sprint cohorts and archived boards will appear here once closed.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {completedRooms.map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-lg p-5 transition-colors flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#ECFDF5] text-[#047857]">
                      <CheckCircle2 className="w-3 h-3" />
                      Completed
                    </span>
                    <span className="text-[11px] text-[#64748B] tabular-nums">Code: {room.inviteCode}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{room.name}</h3>
                  <p className="text-xs text-[#64748B] mt-1 tabular-nums">
                    {room.studentCount} Students • {room.doneCount}/{room.ticketCount} Shipped
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#94A3B8]" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Create Room Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-lg max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#0F172A]">Create New Simulation Room</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateRoom} className="space-y-4">
              <div>
                <label htmlFor="room-name" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Room / Project Name
                </label>
                <input
                  id="room-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Enterprise Checkout & Ledger Service"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label htmlFor="room-scope" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Project Scope / Engineering Brief
                </label>
                <textarea
                  id="room-scope"
                  required
                  rows={3}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  placeholder="Describe the system goals, deliverables, and quality bar for this 15-day sprint..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div>
                <label htmlFor="room-duration" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Sprint Duration (Days)
                </label>
                <input
                  id="room-duration"
                  type="number"
                  min={1}
                  max={60}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-32 px-3 py-2 text-sm border border-[#E2E8F0] rounded-md tabular-nums"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-3.5 py-2 rounded-md border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create Room & Generate Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
