import { useState } from 'react';
import { Check, CheckCircle2, Copy, Play, Plus, Trash2, Users } from 'lucide-react';
import { ROLES, ROLE_META, STAGES, STAGE_META } from '../constants';
import { RolePill } from './StatusPill';
import type { EngineeringRole, RoomDetail, RoomMember, User } from '../types';

interface RoomLobbyProps {
  detail: RoomDetail;
  user: User;
  onAssignRole: (userId: string, role: EngineeringRole) => Promise<void>;
  onRemoveStudent: (member: RoomMember) => void;
  onStartWorkflow: () => Promise<void>;
  onOpenCreateTicket: () => void;
}

export function RoomLobby({
  detail,
  user,
  onAssignRole,
  onRemoveStudent,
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
      setError(err instanceof Error ? err.message : 'Unable to start project.');
    } finally {
      setStarting(false);
    }
  }

  const hasMembers = members.length > 0;
  const allAssigned = hasMembers && members.every((m) => m.currentRole !== null);

  return (
    <div className="space-y-6">
      {/* 3-Step Room Setup Guide */}
      <div className="bg-surface border border-hairline rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-hairline">
          <div>
            <span className="inline-block px-2 py-0.5 rounded-md bg-[#FFFBEB] text-[#B45309] text-xs font-medium mb-2">
              Room Lobby
            </span>
            <h2 className="text-lg font-semibold text-ink">Set Up Team &amp; Start Project</h2>
            <p className="text-xs text-ink-muted mt-1 max-w-2xl leading-relaxed">{room.scope}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-inset border border-hairline">
              <span className="text-xs text-ink-muted">Room Code:</span>
              <span className="text-sm font-semibold tracking-widest text-ink tabular-nums">
                {room.inviteCode}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="p-1 rounded hover:bg-subtle text-ink-muted"
                title="Copy room code"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            {isMentor && (
              <>
                <button
                  type="button"
                  onClick={onOpenCreateTicket}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-surface text-xs font-medium text-ink hover:bg-subtle"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Task ({tickets.length})
                </button>
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={starting || !allAssigned}
                  title={!allAssigned ? 'Assign a role to every student first.' : undefined}
                  className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5" />
                  {starting ? 'Starting...' : 'Start Project'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* 3 Setup Steps */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5">
          {[
            {
              step: 'Step 1',
              title: 'Students Join Room',
              desc: `Share code ${room.inviteCode} with students`,
              done: hasMembers,
            },
            {
              step: 'Step 2',
              title: 'Assign Team Roles',
              desc: 'Pick a role for each student below',
              done: allAssigned,
            },
            {
              step: 'Step 3',
              title: 'Start Project',
              desc: 'Lock lobby and open the 6-step board',
              done: false,
            },
          ].map((item) => (
            <div
              key={item.step}
              className={`p-3.5 rounded-lg border ${
                item.done ? 'border-[#A7F3D0] bg-[#ECFDF5]/50' : 'border-hairline bg-inset'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-ink">{item.step}</span>
                {item.done && <CheckCircle2 className="w-4 h-4 text-[#047857]" />}
              </div>
              <div className="text-xs font-medium text-ink">{item.title}</div>
              <div className="text-[11px] text-ink-muted mt-0.5">{item.desc}</div>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {error}
          </div>
        )}
      </div>

      {/* Team Members & Role Assignment */}
      <div className="bg-surface border border-hairline rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
            <Users className="w-4 h-4 text-ink-muted" />
            Team Members ({members.length})
          </h3>
          {!isMentor && myMembership && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-muted">Your Assigned Role:</span>
              <RolePill role={myMembership.currentRole} />
            </div>
          )}
        </div>

        {members.length === 0 ? (
          <div className="p-6 text-center rounded-lg bg-inset border border-hairline text-xs text-ink-muted">
            Waiting for students to join using room code <strong className="text-ink">{room.inviteCode}</strong>.
          </div>
        ) : (
          <div className="divide-y divide-hairline border border-hairline rounded-lg overflow-hidden">
            {members.map((m) => (
              <div
                key={m.userId}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-surface"
              >
                <div>
                  <div className="text-sm font-medium text-ink">
                    {m.name} {m.userId === user.id && <span className="text-xs text-ink-muted">(You)</span>}
                  </div>
                  <div className="text-xs text-ink-muted">{m.email}</div>
                </div>

                <div className="flex items-center gap-2">
                  {isMentor ? (
                    <>
                      <select
                        value={m.currentRole || ''}
                        onChange={(e) => {
                          if (e.target.value) {
                            onAssignRole(m.userId, e.target.value as EngineeringRole);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-medium border rounded-lg"
                      >
                        <option value="" disabled>
                          Assign Role...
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-medium text-[#B91C1C]"
                        title={`Remove ${m.name} from room`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </>
                  ) : (
                    <RolePill role={m.currentRole} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* How the Project Steps Work */}
      <div className="bg-surface border border-hairline rounded-xl p-6">
        <h3 className="text-sm font-semibold text-ink mb-1">How This Project Works (6 Steps)</h3>
        <p className="text-xs text-ink-muted mb-4">
          Every task moves through these 6 steps in order. Each role handles its own gate before handing off.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {STAGES.map((stage, idx) => {
            const meta = STAGE_META[stage];
            return (
              <div key={stage} className="p-3.5 rounded-lg border border-hairline bg-inset">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-xs font-semibold text-ink">
                    Step {idx + 1}: {meta.label}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-link mb-1">{meta.ownerRole}</div>
                <p className="text-xs text-ink-muted leading-relaxed">{meta.rule}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
