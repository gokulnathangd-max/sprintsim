import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  ExternalLink,
  FolderCode,
  Lock,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Check,
  Edit3,
} from 'lucide-react';
import { ROLE_META, formatAgeHours, formatDateTime } from '../constants';
import { CrimsonPill, PriorityBadge, StagePill } from './StatusPill';
import { TooltipButton } from './TooltipButton';
import type { RoomMember, Ticket, TransitionAction, User } from '../types';

interface TicketDrawerProps {
  ticket: Ticket | null;
  user: User;
  members: RoomMember[];
  onClose: () => void;
  onAction: (ticket: Ticket, action: TransitionAction) => void;
  onUpdateTicket: (
    ticketId: string,
    payload: Partial<{
      title: string;
      userStory: string;
      acceptanceCriteria: string;
      priority: 'HIGH' | 'MEDIUM' | 'LOW';
      assigneeId: string | null;
    }>
  ) => Promise<void>;
}

export function TicketDrawer({
  ticket,
  user,
  members,
  onClose,
  onAction,
  onUpdateTicket,
}: TicketDrawerProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState('');
  const [userStory, setUserStory] = useState('');
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('');
  const [priority, setPriority] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('MEDIUM');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (ticket) {
      setTitle(ticket.title);
      setUserStory(ticket.userStory);
      setAcceptanceCriteria(ticket.acceptanceCriteria);
      setPriority(ticket.priority);
      setEditing(false);
      setSaveError(null);
    }
  }, [ticket]);

  if (!ticket) return null;

  const isMentor = user.accountType === 'MENTOR';
  const canMentorEdit = isMentor && !ticket.isLocked;

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onUpdateTicket(ticket.id, { title, userStory, acceptanceCriteria, priority });
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAssigneeChange(newAssigneeId: string) {
    if (!ticket) return;
    await onUpdateTicket(ticket.id, { assigneeId: newAssigneeId || null });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#0F172A]/30">
      <div className="w-full max-w-2xl bg-white h-full border-l border-[#E2E8F0] shadow-lg flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="text-xs font-semibold text-[#475569] tabular-nums">{ticket.ticketKey}</span>
              <StagePill stage={ticket.stage} />
              <PriorityBadge priority={ticket.priority} />
              {ticket.isChangeRequest && (
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                  Change Request
                </span>
              )}
              {ticket.isStuck && <CrimsonPill label={`Stuck > 24h (${formatAgeHours(ticket.stageEnteredAt)})`} />}
              {ticket.isLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#ECFDF5] text-[#047857]">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-[#0F172A] leading-snug">{ticket.title}</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/rooms/${ticket.roomId}/tickets/${ticket.id}/workspace`}
              onClick={onClose}
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium"
            >
              <FolderCode className="w-3.5 h-3.5" />
              Open Workspace
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
            <div>
              <div className="text-[#64748B] mb-1">Assigned Owner</div>
              {canMentorEdit ? (
                <select
                  value={ticket.assigneeId || ''}
                  onChange={(e) => handleAssigneeChange(e.target.value)}
                  className="w-full px-2 py-1 text-xs border border-[#E2E8F0] rounded bg-white text-[#0F172A] font-medium"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name} ({m.currentRole ? ROLE_META[m.currentRole].shortLabel : 'No role'})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="font-medium text-[#0F172A]">{ticket.assigneeName || 'Unassigned'}</div>
              )}
              {isMentor && ticket.needsReassignment && (
                <div className="mt-1.5">
                  <CrimsonPill label="Needs Reassignment" />
                </div>
              )}
            </div>

            <div>
              <div className="text-[#64748B] mb-1">Original Author</div>
              <div className="font-medium text-[#0F172A]">{ticket.originalAuthorName || 'Not started yet'}</div>
            </div>

            <div>
              <div className="text-[#64748B] mb-1">Time in Stage</div>
              <div className="font-medium text-[#0F172A] inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#64748B]" />
                {formatAgeHours(ticket.stageEnteredAt)}
              </div>
            </div>
          </div>

          {/* Last Rejection Callout */}
          {ticket.wasRejected && ticket.lastRejectionNote && (
            <div className="p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA]">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] mb-1">
                <AlertTriangle className="w-4 h-4" />
                {ticket.lastRejectionType === 'QA_TESTING'
                  ? `Rejected by QA (${ticket.rejectionCount}x)`
                  : `Changes Requested in Code Review (${ticket.rejectionCount}x)`}
              </div>
              <p className="text-xs text-[#7F1D1D] leading-relaxed whitespace-pre-line">
                {ticket.lastRejectionNote}
              </p>
            </div>
          )}

          {/* User Story & Acceptance Criteria */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                User Story & Acceptance Criteria
              </h3>
              {canMentorEdit && !editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Story / AC
                </button>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-3 p-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
                {saveError && (
                  <div className="text-xs text-[#B91C1C] bg-[#FEF2F2] px-2.5 py-1.5 rounded">{saveError}</div>
                )}
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-[#E2E8F0] rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}
                    className="px-3 py-1.5 text-xs border border-[#E2E8F0] rounded bg-white"
                  >
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">User Story</label>
                  <textarea
                    rows={3}
                    required
                    value={userStory}
                    onChange={(e) => setUserStory(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Acceptance Criteria</label>
                  <textarea
                    rows={4}
                    required
                    value={acceptanceCriteria}
                    onChange={(e) => setAcceptanceCriteria(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded bg-white font-mono"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 text-xs rounded border border-[#E2E8F0] bg-white text-[#475569]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded bg-[#0F172A] text-white font-medium"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3 border border-[#E2E8F0] rounded-lg p-4">
                <p className="text-sm text-[#0F172A] leading-relaxed">{ticket.userStory}</p>
                <div className="pt-3 border-t border-[#F1F5F9]">
                  <div className="text-xs font-medium text-[#475569] mb-1.5">Acceptance Criteria</div>
                  <ul className="space-y-1 pl-4 list-disc text-xs text-[#334155] leading-relaxed">
                    {ticket.acceptanceCriteria
                      .split(/\r?\n/)
                      .map((l) => l.replace(/^[-*]\s*/, '').trim())
                      .filter(Boolean)
                      .map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                  </ul>
                  {ticket.targetFiles && ticket.targetFiles.length > 0 && (
                    <div className="pt-2.5 mt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#64748B]">Target files:</span>
                      {ticket.targetFiles.map((tf) => (
                        <span
                          key={tf}
                          className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] text-[#0F172A]"
                        >
                          {tf}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* PR & Release Details */}
          {(ticket.prLink || ticket.prSummary || ticket.releaseNotes) && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                Pull Request & Release Artifacts
              </h3>
              <div className="border border-[#E2E8F0] rounded-lg p-4 space-y-3 text-xs">
                {ticket.prLink && (
                  <div>
                    <div className="text-[#64748B] mb-1">Pull Request</div>
                    <a
                      href={ticket.prLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-[#2563EB] hover:underline break-all"
                    >
                      {ticket.prLink}
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                )}
                {ticket.prSummary && (
                  <div>
                    <div className="text-[#64748B] mb-1">2-Line Change Summary</div>
                    <p className="text-[#0F172A] whitespace-pre-line leading-relaxed">{ticket.prSummary}</p>
                  </div>
                )}
                {ticket.releaseNotes && (
                  <div className="pt-2 border-t border-[#F1F5F9]">
                    <div className="text-[#64748B] mb-1">DevOps Release Notes</div>
                    <p className="text-[#047857] font-medium whitespace-pre-line">{ticket.releaseNotes}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Stage Gate Controls */}
          {!ticket.isLocked && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
                Stage Gate Actions
              </h3>
              <div className="flex flex-wrap items-center gap-2 p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                {ticket.stage === 'TODO' && (
                  <TooltipButton
                    onClick={() => onAction(ticket, 'START_WORK')}
                    disabled={!ticket.permissions.START_WORK.allowed}
                    disabledReason={ticket.permissions.START_WORK.reason}
                  >
                    Start Work
                  </TooltipButton>
                )}

                {ticket.stage === 'IN_PROGRESS' && (
                  <TooltipButton
                    onClick={() => onAction(ticket, 'SUBMIT_FOR_REVIEW')}
                    disabled={!ticket.permissions.SUBMIT_FOR_REVIEW.allowed}
                    disabledReason={ticket.permissions.SUBMIT_FOR_REVIEW.reason}
                  >
                    Submit for Review
                  </TooltipButton>
                )}

                {ticket.stage === 'CODE_REVIEW' && (
                  <>
                    <TooltipButton
                      onClick={() => onAction(ticket, 'APPROVE_PR')}
                      disabled={!ticket.permissions.APPROVE_PR.allowed}
                      disabledReason={ticket.permissions.APPROVE_PR.reason}
                    >
                      Approve PR
                    </TooltipButton>
                    <TooltipButton
                      variant="danger"
                      onClick={() => onAction(ticket, 'REQUEST_CHANGES')}
                      disabled={!ticket.permissions.REQUEST_CHANGES.allowed}
                      disabledReason={ticket.permissions.REQUEST_CHANGES.reason}
                    >
                      Request Changes
                    </TooltipButton>
                  </>
                )}

                {ticket.stage === 'QA_TESTING' && (
                  <>
                    <TooltipButton
                      onClick={() => onAction(ticket, 'PASS_QA')}
                      disabled={!ticket.permissions.PASS_QA.allowed}
                      disabledReason={ticket.permissions.PASS_QA.reason}
                    >
                      Pass QA
                    </TooltipButton>
                    <TooltipButton
                      variant="danger"
                      onClick={() => onAction(ticket, 'REJECT_QA')}
                      disabled={!ticket.permissions.REJECT_QA.allowed}
                      disabledReason={ticket.permissions.REJECT_QA.reason}
                    >
                      Reject / File Bug
                    </TooltipButton>
                  </>
                )}

                {ticket.stage === 'READY_FOR_RELEASE' && (
                  <TooltipButton
                    onClick={() => onAction(ticket, 'DEPLOY_CLOSE')}
                    disabled={!ticket.permissions.DEPLOY_CLOSE.allowed}
                    disabledReason={ticket.permissions.DEPLOY_CLOSE.reason}
                  >
                    Deploy &amp; Close
                  </TooltipButton>
                )}

                {isMentor && (
                  <TooltipButton
                    variant="secondary"
                    onClick={() => onAction(ticket, 'FORCE_OVERRIDE')}
                    disabled={!ticket.permissions.FORCE_OVERRIDE.allowed}
                    disabledReason={ticket.permissions.FORCE_OVERRIDE.reason}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-[#B91C1C]" />
                    Force Override
                  </TooltipButton>
                )}
              </div>
            </div>
          )}

          {/* Chronological Audit Log */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2">
              Chronological Audit Log ({ticket.auditLogs.length})
            </h3>
            <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9]">
              {ticket.auditLogs.length === 0 ? (
                <div className="p-4 text-xs text-[#64748B]">No events logged yet for this ticket.</div>
              ) : (
                ticket.auditLogs.map((log) => (
                  <div key={log.id} className="p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#0F172A]">{log.actorName}</span>
                        {log.actorRole && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] text-[10px] font-medium">
                            {log.actorRole === 'MENTOR'
                              ? 'Mentor'
                              : ROLE_META[log.actorRole as keyof typeof ROLE_META]?.label || log.actorRole}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#64748B] tabular-nums">{formatDateTime(log.createdAt)}</span>
                    </div>
                    <p className="text-[#334155] leading-relaxed">{log.summary}</p>
                    {log.metadata && typeof log.metadata.stepsToReproduce === 'string' && (
                      <div className="mt-2 p-2.5 rounded bg-[#FEF2F2] text-[#7F1D1D] space-y-1">
                        <div>
                          <strong>Steps:</strong> {log.metadata.stepsToReproduce}
                        </div>
                        {typeof log.metadata.expectedVsActual === 'string' && (
                          <div>
                            <strong>Expected vs. Actual:</strong> {log.metadata.expectedVsActual}
                          </div>
                        )}
                      </div>
                    )}
                    {log.metadata && typeof log.metadata.overrideReason === 'string' && (
                      <div className="mt-1.5 text-[11px] text-[#B91C1C] font-medium">
                        Override Reason: {log.metadata.overrideReason}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
