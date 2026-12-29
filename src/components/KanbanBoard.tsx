import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ExternalLink,
  Filter,
  FolderCode,
  GitBranch,
  Lock,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { STAGES, STAGE_META, formatAgeHours } from '../constants';
import { useTheme } from '../theme';
import { CrimsonPill, PriorityBadge } from './StatusPill';
import { SPRING_TACTILE } from './MotionPrimitives';
import { TooltipButton } from './TooltipButton';
import type { EngineeringRole, Ticket, TransitionAction, User } from '../types';

interface KanbanBoardProps {
  tickets: Ticket[];
  user: User;
  myRole: EngineeringRole | null;
  roomStatus: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
  onSelectTicket: (ticket: Ticket) => void;
  onAction: (ticket: Ticket, action: TransitionAction) => void;
  onOpenCreateTicket: () => void;
}

export function KanbanBoard({
  tickets,
  user,
  roomStatus: _roomStatus,
  onSelectTicket,
  onAction,
}: KanbanBoardProps) {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [onlyMine, setOnlyMine] = useState(false);
  const { theme } = useTheme();

  const isMentor = user.accountType === 'MENTOR';

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (q && !t.ticketKey.toLowerCase().includes(q) && !t.title.toLowerCase().includes(q)) {
        return false;
      }
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) {
        return false;
      }
      if (onlyMine && t.assigneeId !== user.id) {
        return false;
      }
      return true;
    });
  }, [tickets, search, priorityFilter, onlyMine, user.id]);

  return (
    <div className="space-y-4">
      {/* Clean Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="pl-8 pr-3 py-1.5 text-xs border rounded-lg w-52"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-hairline bg-surface text-xs">
          <Filter className="w-3.5 h-3.5 text-ink-faint" />
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW')}
            className="bg-transparent text-xs font-medium text-ink focus:outline-none border-0"
          >
            <option value="ALL">All Priorities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        {!isMentor && (
          <button
            type="button"
            onClick={() => setOnlyMine((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              onlyMine ? 'btn-primary' : 'bg-surface text-ink-secondary border-hairline hover:bg-subtle'
            }`}
          >
            My Tasks
          </button>
        )}
      </div>

      {/* 6-Column Gated Pipeline with Hairline Connector Tracks */}
      <div className="overflow-x-auto xl:overflow-visible pb-4">
        <div className="relative grid grid-cols-6 gap-3 min-w-[1160px] xl:min-w-0">
          <div
            aria-hidden="true"
            className="hidden xl:block absolute left-4 right-4 top-6 h-px bg-hairline pointer-events-none"
          />
          {STAGES.map((stage, idx) => {
            const meta = STAGE_META[stage];
            const columnTickets = filteredTickets.filter((t) => t.stage === stage);

            return (
              <div
                key={stage}
                className="relative bg-subtle/70 border border-hairline rounded-md flex flex-col min-h-[500px]"
              >
                <div className="p-3 border-b border-hairline bg-surface rounded-t-md">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold"
                      style={{
                        color: theme === 'dark' ? meta.darkColor : meta.color,
                        backgroundColor: theme === 'dark' ? meta.darkBg : meta.bg,
                      }}
                    >
                      {idx + 1}. {meta.label}
                    </span>
                    <span className="text-xs font-mono font-semibold text-ink-muted tabular-nums">
                      {columnTickets.length}
                    </span>
                  </div>
                  <div className="text-[11px] text-ink-muted mt-1">{meta.subtitle}</div>
                </div>

                <div className="p-2.5 space-y-2.5 flex-1">
                  {columnTickets.length === 0 ? (
                    <div className="py-10 px-3 text-center text-xs font-mono text-ink-faint">
                      No tasks
                    </div>
                  ) : (
                    columnTickets.map((ticket) => {
                      const branchSlug = `feat/${ticket.ticketKey.toLowerCase()}`;
                      const assigneeInitials = (ticket.assigneeName || 'U')
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p[0]?.toUpperCase() || '')
                        .join('');
                      const gateLabel =
                        ticket.stage === 'CODE_REVIEW'
                          ? 'Tech Lead Gate'
                          : ticket.stage === 'QA_TESTING'
                          ? 'QA Gate Required'
                          : ticket.stage === 'READY_FOR_RELEASE'
                          ? 'Release Gate'
                          : null;

                      return (
                      <motion.div
                        key={ticket.id}
                        layout
                        transition={SPRING_TACTILE}
                        whileHover={{ y: -2 }}
                        className="tactile-card rounded-md p-3 flex flex-col gap-2.5"
                      >
                        <div onClick={() => onSelectTicket(ticket)} className="cursor-pointer space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-mono font-semibold text-ink-muted tabular-nums">
                              {ticket.ticketKey}
                            </span>
                            <div className="flex items-center gap-1">
                              <PriorityBadge priority={ticket.priority} />
                              {ticket.isLocked && (
                                <span title="Done & Locked" className="text-[#16A34A] bg-[#16A34A]/10 p-0.5 rounded">
                                  <Lock className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                          </div>

                          <h4 className="text-xs font-semibold text-ink leading-snug hover:text-link">
                            {ticket.title}
                          </h4>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-inset border border-hairline text-[10px] font-mono text-ink-muted">
                              <GitBranch className="w-2.5 h-2.5" />
                              {branchSlug}
                            </span>
                            {gateLabel && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#D97706]/10 border border-[#D97706]/30 text-[10px] font-mono text-[#D97706]">
                                <Lock className="w-2.5 h-2.5" />
                                {gateLabel}
                              </span>
                            )}
                          </div>

                          {(ticket.isChangeRequest ||
                            ticket.isStuck ||
                            ticket.wasRejected ||
                            (isMentor && ticket.needsReassignment)) && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {ticket.isChangeRequest && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#FFFBEB] text-[#B45309]">
                                  Change Request
                                </span>
                              )}
                              {ticket.isStuck && (
                                <CrimsonPill label={`Stuck ${formatAgeHours(ticket.stageEnteredAt)}`} />
                              )}
                              {ticket.wasRejected && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#FEF2F2] text-[#B91C1C]">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  {ticket.lastRejectionType === 'QA_TESTING' ? 'QA Rejected' : 'Changes Req.'}
                                </span>
                              )}
                              {isMentor && ticket.needsReassignment && (
                                <CrimsonPill label="Needs Reassignment" />
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[11px] text-ink-muted pt-1">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <span className="w-4 h-4 rounded-sm bg-subtle border border-hairline text-[9px] font-mono font-semibold flex items-center justify-center shrink-0">
                                {assigneeInitials}
                              </span>
                              <span className="truncate">{ticket.assigneeName || 'Unassigned'}</span>
                            </span>
                            <span className="font-mono tabular-nums shrink-0 ml-2">
                              {formatAgeHours(ticket.stageEnteredAt)}
                            </span>
                          </div>
                        </div>

                        {ticket.prLink && !ticket.prLink.startsWith('workspace://') && (
                          <a
                            href={ticket.prLink}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-link hover:underline truncate"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            View PR
                          </a>
                        )}

                        <div className="pt-2 border-t border-hairline flex flex-wrap gap-1.5">
                          <Link
                            to={`/rooms/${ticket.roomId}/tickets/${ticket.id}/workspace`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink transition-colors"
                          >
                            <FolderCode className="w-3.5 h-3.5" />
                            Open Workspace
                          </Link>

                          {!ticket.isLocked && (
                            <>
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
                                  Submit PR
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
                                    File Bug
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
                                  <ShieldAlert className="w-3 h-3 text-[#B91C1C]" />
                                  Override
                                </TooltipButton>
                              )}
                            </>
                          )}
                        </div>
                      </motion.div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
