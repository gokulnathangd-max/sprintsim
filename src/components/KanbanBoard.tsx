import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Filter,
  Lock,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { STAGES, STAGE_META, formatAgeHours } from '../constants';
import { useTheme } from '../theme';
import { CrimsonPill, PriorityBadge } from './StatusPill';
import { TooltipButton } from './TooltipButton';
import type { EngineeringRole, Stage, Ticket, TransitionAction, User } from '../types';

interface KanbanBoardProps {
  tickets: Ticket[];
  user: User;
  myRole: EngineeringRole | null;
  roomStatus: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
  onSelectTicket: (ticket: Ticket) => void;
  onAction: (ticket: Ticket, action: TransitionAction) => void;
  onOpenCreateTicket: () => void;
}

const STAGE_PROGRESS_INDEX: Record<Stage, number> = {
  TODO: 1,
  IN_PROGRESS: 2,
  CODE_REVIEW: 3,
  QA_TESTING: 4,
  READY_FOR_RELEASE: 5,
  DONE: 6,
};

export function KanbanBoard({
  tickets,
  user,
  myRole,
  roomStatus,
  onSelectTicket,
  onAction,
  onOpenCreateTicket,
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
    <div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-faint absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter key or title..."
              className="pl-8 pr-3 py-1.5 text-xs font-mono border rounded-[4px] w-52"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border border-hairline bg-surface text-xs">
            <Filter className="w-3.5 h-3.5 text-ink-faint" />
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW')}
              className="bg-transparent text-xs font-mono font-medium text-ink focus:outline-none border-0"
            >
              <option value="ALL">PRIORITY: ALL</option>
              <option value="HIGH">PRIORITY: HIGH</option>
              <option value="MEDIUM">PRIORITY: MEDIUM</option>
              <option value="LOW">PRIORITY: LOW</option>
            </select>
          </div>

          {!isMentor && (
            <button
              type="button"
              onClick={() => setOnlyMine((v) => !v)}
              className={`px-2.5 py-1.5 rounded-[4px] text-xs font-mono uppercase tracking-wider font-medium border transition-colors ${
                onlyMine
                  ? 'btn-primary'
                  : 'bg-surface text-ink-secondary border-hairline hover:bg-subtle'
              }`}
            >
              My Tickets
            </button>
          )}
        </div>

        {isMentor && roomStatus !== 'COMPLETED' && (
          <button
            type="button"
            onClick={onOpenCreateTicket}
            className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-mono uppercase tracking-wider font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            New Ticket / CR
          </button>
        )}
      </div>

      {/* Swiss Hairline 6-Stage Pipeline Grid */}
      <div className="overflow-x-auto xl:overflow-visible pb-4">
        <div className="grid grid-cols-6 min-w-[1140px] xl:min-w-0 border border-hairline rounded-[4px] bg-surface divide-x divide-hairline">
          {STAGES.map((stage, colIndex) => {
            const meta = STAGE_META[stage];
            const columnTickets = filteredTickets.filter((t) => t.stage === stage);
            const ledColor = theme === 'dark' ? meta.darkColor : meta.color;

            return (
              <div key={stage} className="flex flex-col min-h-[540px] bg-inset/40">
                {/* Column Header */}
                <div className="p-3 border-b border-hairline bg-surface">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
                      <span className="w-2 h-2 rounded-[1px]" style={{ backgroundColor: ledColor }} />
                      <span className="text-ink-faint">0{colIndex + 1}</span>
                      <span>{meta.label}</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
                      {columnTickets.length}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-ink-faint mt-1 truncate">
                    {meta.subtitle}
                  </div>
                </div>

                {/* Column Body */}
                <div className="p-2 space-y-2.5 flex-1">
                  {columnTickets.length === 0 ? (
                    <div className="py-10 px-2 text-center text-[11px] font-mono text-ink-faint">
                      — EMPTY —
                    </div>
                  ) : (
                    columnTickets.map((ticket) => {
                      const stepPos = STAGE_PROGRESS_INDEX[ticket.stage];
                      return (
                        <div
                          key={ticket.id}
                          className="bg-surface border border-hairline hover:border-strong rounded-[4px] p-2.5 transition-colors flex flex-col gap-2"
                        >
                          <div onClick={() => onSelectTicket(ticket)} className="cursor-pointer space-y-1.5">
                            {/* Top Meta Row */}
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[11px] font-semibold text-ink-muted tabular-nums">
                                {ticket.ticketKey}
                              </span>
                              <div className="flex items-center gap-1">
                                <PriorityBadge priority={ticket.priority} />
                                {ticket.isLocked && (
                                  <span
                                    title="Shipped & Locked"
                                    className="text-[#047857] bg-[#ECFDF5] p-0.5 rounded-[2px]"
                                  >
                                    <Lock className="w-3 h-3" />
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* 6-Stage Gate Progress Bar */}
                            <div className="grid grid-cols-6 gap-0.5" title={`Stage ${stepPos} of 6`}>
                              {[1, 2, 3, 4, 5, 6].map((seg) => (
                                <div
                                  key={seg}
                                  className="h-1 rounded-[1px]"
                                  style={{
                                    backgroundColor:
                                      seg <= stepPos
                                        ? ledColor
                                        : theme === 'dark'
                                        ? '#262B35'
                                        : '#E5E2D9',
                                  }}
                                />
                              ))}
                            </div>

                            <h4 className="text-xs font-semibold text-ink leading-snug hover:text-link pt-0.5">
                              {ticket.title}
                            </h4>

                            {/* Semantic Flags */}
                            {(ticket.isChangeRequest ||
                              ticket.isStuck ||
                              ticket.wasRejected ||
                              (isMentor && ticket.needsReassignment)) && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {ticket.isChangeRequest && (
                                  <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono uppercase bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                                    CR
                                  </span>
                                )}
                                {ticket.isStuck && (
                                  <CrimsonPill label={`STUCK ${formatAgeHours(ticket.stageEnteredAt)}`} />
                                )}
                                {ticket.wasRejected && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono uppercase bg-[#FEF2F2] text-[#B91C1C]">
                                    <AlertTriangle className="w-2.5 h-2.5" />
                                    {ticket.lastRejectionType === 'QA_TESTING' ? 'QA REJECTED' : 'CHANGES REQ'}
                                  </span>
                                )}
                                {isMentor && ticket.needsReassignment && (
                                  <CrimsonPill label="REASSIGN" />
                                )}
                              </div>
                            )}

                            {/* Owner + Age */}
                            <div className="flex items-center justify-between text-[11px] text-ink-muted pt-1">
                              <span className="truncate">
                                {ticket.assigneeName ? ticket.assigneeName : 'Unassigned'}
                              </span>
                              <span className="font-mono text-[10px] tabular-nums shrink-0 ml-1">
                                {formatAgeHours(ticket.stageEnteredAt)}
                              </span>
                            </div>
                          </div>

                          {ticket.prLink && (
                            <a
                              href={ticket.prLink}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-link hover:underline truncate"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              PR LINK
                            </a>
                          )}

                          {/* Gated Actions */}
                          {!ticket.isLocked && (
                            <div className="pt-2 border-t border-hairline flex flex-wrap gap-1">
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
                                    Reject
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
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {!isMentor && myRole && (
        <div className="mt-1 text-[11px] font-mono text-ink-muted">
          SERVER-ENFORCED GATES // Hover any disabled button to inspect separation-of-duties rules.
        </div>
      )}
    </div>
  );
}
