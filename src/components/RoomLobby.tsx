import { useState } from 'react';
import { Copy, Check, Play, Plus, Users, Lock } from 'lucide-react';
import { ROLES, ROLE_META } from '../constants';
import { RolePill } from './StatusPill';
import { WorkflowGuide } from './WorkflowGuide';
import type { EngineeringRole, RoomDetail, User } from '../types';

interface RoomLobbyProps {
  detail: RoomDetail;
  user: User;
  onAssignRole: (userId: string, role: EngineeringRole) => Promise<void>;
  onStartWorkflow: () => Promise<void>;
  onOpenCreateTicket: () => void;
}

export function RoomLobby({
  detail,
  user,
  onAssignRole,
  onStartWorkflow,
  onOpenCreateTicket,
}: RoomLobbyProps) {
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMentor = user.accountType === 'MENTOR';
  const { room, members, myMembership, tickets } = detail;

  function copyCode() {
    navigator.clipboard?.writeText(room.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleStart() {
    setError(null);
    setStarting(true);
    try {
      await onStartWorkflow();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start workflow.');
    } finally {
      setStarting(false);
    }
  }

  const allAssigned = members.length > 0 && members.every((m) => m.currentRole !== null);

  return (
    <div className="space-y-8">
      {/* Lobby Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] text-xs font-semibold">
                Room Lobby Open
              </span>
              <span className="text-xs text-[#64748B] tabular-nums">
                {room.durationDays}-Day Internship Sprint
              </span>
            </div>
            <h2 className="text-lg font-semibold text-[#0F172A]">Pre-Sprint Team Briefing &amp; Role Assignment</h2>
            <p className="text-xs text-[#475569] mt-1 max-w-2xl leading-relaxed">{room.scope}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
              <span className="text-xs text-[#64748B]">Invite Code:</span>
              <span className="text-sm font-bold tracking-widest text-[#0F172A] tabular-nums">
                {room.inviteCode}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="p-1 rounded hover:bg-[#E2E8F0] text-[#475569]"
                title="Copy invite code"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            {isMentor && (
              <>
                <button
                  type="button"
                  onClick={onOpenCreateTicket}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Backlog Ticket ({tickets.length})
                </button>
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={starting || !allAssigned}
                  title={!allAssigned ? 'Assign starting roles to all joined students first.' : undefined}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {starting ? 'Starting...' : 'Start Workflow'}
                </button>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="mt-4 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        {!isMentor && (
          <div className="mt-4 pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#475569]">
              <Lock className="w-3.5 h-3.5 text-[#64748B]" />
              <span>
                Waiting for Mentor <strong className="text-[#0F172A]">{room.mentorName}</strong> to lock the lobby and launch the 6-column board.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[#64748B]">Your Assigned Role:</span>
              <RolePill role={myMembership?.currentRole} />
            </div>
          </div>
        )}
      </div>

      {/* Team Roster */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#475569]" />
            Joined Cohort Roster ({members.length})
          </h3>
          {isMentor && !allAssigned && members.length > 0 && (
            <span className="text-xs text-[#B45309] font-medium">
              Assign a starting role to every student to enable Start Workflow.
            </span>
          )}
        </div>

        {members.length === 0 ? (
          <div className="p-6 text-center rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
            No students have joined yet. Share invite code <strong className="text-[#0F172A]">{room.inviteCode}</strong> so students can join from their dashboard.
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-md">
            {members.map((m) => (
              <div key={m.userId} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[#0F172A]">
                    {m.name}{' '}
                    {m.userId === user.id && (
                      <span className="text-xs font-normal text-[#64748B]">(You)</span>
                    )}
                  </div>
                  <div className="text-xs text-[#64748B]">{m.email}</div>
                </div>

                <div>
                  {isMentor ? (
                    <select
                      value={m.currentRole || ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          onAssignRole(m.userId, e.target.value as EngineeringRole);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] rounded-md bg-white text-[#0F172A]"
                    >
                      <option value="" disabled>
                        Select Starting Role...
                      </option>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_META[r].label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <RolePill role={m.currentRole} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Built-In Workflow Guide */}
      <WorkflowGuide activeRole={myMembership?.currentRole} isMentor={isMentor} />
    </div>
  );
}
