import { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Plus, RefreshCw, ShieldAlert, Trash2, UserCheck, Users, UserPlus, X } from 'lucide-react';
import { ROLE_META, ROLES, formatAgeHours, formatDateTime } from '../constants';
import { CrimsonPill, RolePill, StagePill } from './StatusPill';
import type { AuditLogEntry, RoomMember, Ticket, TransitionAction, EngineeringRole } from '../types';

interface OversightViewProps {
  tickets: Ticket[];
  members: RoomMember[];
  auditLogs: AuditLogEntry[];
  roomStatus: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
  roomId: string;
  onSelectTicket: (ticket: Ticket) => void;
  onAction: (ticket: Ticket, action: TransitionAction) => void;
  onReassignTicket: (ticketId: string, assigneeId: string | null) => Promise<void>;
  onRemoveStudent: (member: RoomMember) => void;
  onAssignRole: (userId: string, role: EngineeringRole) => Promise<void>;
  onOpenCreateTicket: () => void;
  onAddStudent: (userId: string, role?: EngineeringRole) => Promise<{ ok: boolean; userId: string; role: string | null }>;
}

export function OversightView({
  tickets,
  members,
  auditLogs,
  roomStatus,
  roomId,
  onSelectTicket,
  onAction,
  onReassignTicket,
  onRemoveStudent,
  onAssignRole,
  onOpenCreateTicket,
  onAddStudent,
}: OversightViewProps) {
  const [eventFilter, setEventFilter] = useState<'ALL' | 'REJECTIONS' | 'ROTATIONS' | 'OVERRIDES'>('ALL');
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [addStudentUserId, setAddStudentUserId] = useState('');
  const [addStudentRole, setAddStudentRole] = useState<EngineeringRole | ''>('');
  const [addStudentBusy, setAddStudentBusy] = useState(false);
  const [addStudentError, setAddStudentError] = useState<string | null>(null);

  async function handleAddStudent() {
    if (!addStudentUserId) return;
    setAddStudentBusy(true);
    setAddStudentError(null);
    try {
      await onAddStudent(addStudentUserId, addStudentRole || undefined);
      setAddStudentOpen(false);
      setAddStudentUserId('');
      setAddStudentRole('');
    } catch (err) {
      setAddStudentError(err instanceof Error ? err.message : 'Failed to add student.');
    } finally {
      setAddStudentBusy(false);
    }
  }

  const stuckTickets = tickets.filter((t) => t.isStuck);
  const reassignTickets = tickets.filter((t) => t.needsReassignment && !t.isLocked);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (eventFilter === 'REJECTIONS') {
        return log.actionType === 'PR_REJECTED' || log.actionType === 'QA_REJECTED';
      }
      if (eventFilter === 'ROTATIONS') {
        return log.actionType === 'ROLE_ROTATED' || log.actionType === 'ROLE_ASSIGNED';
      }
      if (eventFilter === 'OVERRIDES') {
        return log.actionType === 'FORCE_OVERRIDE';
      }
      return true;
    });
  }, [auditLogs, eventFilter]);

  return (
    <div className="space-y-6">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Mentor Oversight &amp; Safety Net</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Monitor SLA bottlenecks, resolve in-flight reassignments after rotations, and review the immutable audit trail.
          </p>
        </div>
        {roomStatus !== 'COMPLETED' && (
          <>
            <button
              type="button"
              onClick={onOpenCreateTicket}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B]"
            >
              <Plus className="w-3.5 h-3.5" />
              New Ticket / Change Request
            </button>
            {roomStatus === 'ACTIVE' && (
              <button
                type="button"
                onClick={() => setAddStudentOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add Student
              </button>
            )}
          </>
        )}
      </div>

      {/* Bottlenecks & Reassignment Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Stuck > 24h */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#B91C1C]" />
              Stuck &gt; 24h in Review / QA ({stuckTickets.length})
            </h3>
          </div>

          {stuckTickets.length === 0 ? (
            <div className="p-4 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
              No tickets are currently exceeding the 24-hour Review/QA SLA.
            </div>
          ) : (
            <div className="space-y-2.5">
              {stuckTickets.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-md border border-[#FECACA] bg-[#FEF2F2]/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-[#0F172A] tabular-nums">{t.ticketKey}</span>
                      <StagePill stage={t.stage} />
                      <CrimsonPill label={`Idle ${formatAgeHours(t.stageEnteredAt)}`} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectTicket(t)}
                      className="text-xs font-medium text-[#0F172A] hover:text-[#2563EB] text-left truncate block max-w-full"
                    >
                      {t.title}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectTicket(t)}
                      className="px-2.5 py-1.5 rounded border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
                    >
                      Inspect
                    </button>
                    {roomStatus === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => onAction(t, 'FORCE_OVERRIDE')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#B91C1C] text-white text-xs font-medium hover:bg-[#991B1B]"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Force Override
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Needs Reassignment */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#B45309]" />
              In-Flight Tickets Needing Reassignment ({reassignTickets.length})
            </h3>
          </div>

          {reassignTickets.length === 0 ? (
            <div className="p-4 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
              All unfinished tickets are aligned with current role assignments.
            </div>
          ) : (
            <div className="space-y-2.5">
              {reassignTickets.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB]/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-[#0F172A] tabular-nums">{t.ticketKey}</span>
                      <StagePill stage={t.stage} />
                    </div>
                    <div className="text-xs font-medium text-[#0F172A] truncate">{t.title}</div>
                    <div className="text-[11px] text-[#64748B] mt-0.5">
                      Previous owner: {t.assigneeName || 'Unassigned'}
                    </div>
                  </div>
                  <select
                    value={t.assigneeId || ''}
                    onChange={(e) => onReassignTicket(t.id, e.target.value || null)}
                    className="px-2.5 py-1.5 text-xs border border-[#E2E8F0] rounded bg-white text-[#0F172A] font-medium shrink-0"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.name} ({m.currentRole ? ROLE_META[m.currentRole].shortLabel : 'No role'})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Room Student Roster Management */}
      <div className="bg-surface border border-hairline rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Users className="w-4 h-4 text-ink-muted" />
            Students in Room ({members.length})
          </h3>
        </div>
        {members.length === 0 ? (
          <div className="p-4 rounded bg-inset border border-hairline text-xs text-ink-muted">
            No students are currently enrolled in this room.
          </div>
        ) : (
          <div className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden">
            {members.map((m) => (
              <div key={m.userId} className="px-4 py-2.5 flex items-center justify-between gap-3 bg-surface">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink truncate">{m.name}</div>
                  <div className="text-[11px] text-ink-muted truncate">{m.email}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <RolePill role={m.currentRole} />
                  <select
                    aria-label={`Assign role for ${m.name}`}
                    value={m.currentRole || ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        onAssignRole(m.userId, e.target.value as EngineeringRole);
                      }
                    }}
                    className="px-2.5 py-1 rounded border border-hairline bg-inset text-[11px] font-medium text-ink cursor-pointer"
                  >
                    <option value="" disabled>
                      Assign role...
                    </option>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onRemoveStudent(m)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[11px] font-medium text-[#B91C1C]"
                    title={`Remove ${m.name} from room`}
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Audit Timeline */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Live Room Audit Timeline ({filteredLogs.length})
          </h3>
          <div className="flex items-center gap-1.5">
            {(
              [
                ['ALL', 'All Events'],
                ['REJECTIONS', 'Rejections'],
                ['ROTATIONS', 'Role Rotations'],
                ['OVERRIDES', 'Force Overrides'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEventFilter(key)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  eventFilter === key
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#F1F5F9] max-h-[520px] overflow-y-auto">
          {filteredLogs.length === 0 ? (
            <div className="p-6 text-xs text-[#64748B]">No matching audit events found.</div>
          ) : (
            filteredLogs.map((log) => {
              const isRejection = log.actionType === 'PR_REJECTED' || log.actionType === 'QA_REJECTED';
              const isOverride = log.actionType === 'FORCE_OVERRIDE';
              const isRotation = log.actionType === 'ROLE_ROTATED' || log.actionType === 'ROLE_ASSIGNED';

              return (
                <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-4 text-xs">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 p-1.5 rounded ${
                        isOverride
                          ? 'bg-[#FEF2F2] text-[#B91C1C]'
                          : isRejection
                          ? 'bg-[#FFFBEB] text-[#B45309]'
                          : isRotation
                          ? 'bg-[#EEF2FF] text-[#4338CA]'
                          : 'bg-[#F1F5F9] text-[#475569]'
                      }`}
                    >
                      {isOverride ? (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      ) : isRejection ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-0.5">
                        <span className="font-semibold text-[#0F172A]">{log.actorName}</span>
                        {log.actorRole && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] text-[10px] font-medium">
                            {log.actorRole === 'MENTOR'
                              ? 'Mentor'
                              : ROLE_META[log.actorRole as keyof typeof ROLE_META]?.label || log.actorRole}
                          </span>
                        )}
                        <span className="text-[11px] font-mono text-[#64748B]">{log.actionType}</span>
                      </div>
                      <p className="text-[#334155] leading-relaxed">{log.summary}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add Student Modal */}
      {addStudentOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-lg max-w-md w-full p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">Add Student to Room</h3>
                <p className="text-xs text-[#64748B] mt-0.5">Enter the user ID of an existing student account and optionally assign a role.</p>
              </div>
              <button
                type="button"
                onClick={() => setAddStudentOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addStudentError && (
              <div className="mb-4 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {addStudentError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">Student User ID (required)</label>
                <input
                  type="text"
                  value={addStudentUserId}
                  onChange={(e) => setAddStudentUserId(e.target.value)}
                  placeholder="e.g., usr_student_new"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">Initial Role (optional)</label>
                <select
                  value={addStudentRole}
                  onChange={(e) => setAddStudentRole(e.target.value as EngineeringRole | '')}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                >
                  <option value="">— No role —</option>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{ROLE_META[r].label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-6 pt-4 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={() => setAddStudentOpen(false)}
                className="px-3.5 py-2 rounded-md border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={addStudentBusy || !addStudentUserId}
                onClick={handleAddStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-50"
              >
                {addStudentBusy ? 'Adding...' : 'Add Student'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
