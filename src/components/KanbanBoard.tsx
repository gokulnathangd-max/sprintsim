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
      {/* Filter & Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tickets..."
              className="pl-8 pr-3 py-1.5 text-xs border border-[#E2E8F0] rounded-md bg-white w-52"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-xs text-[#475569]">
            <Filter className="w-3.5 h-3.5 text-[#94A3B8]" />
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW')}
              className="bg-transparent text-xs font-medium text-[#0F172A] focus:outline-none"
            >
              <option value="ALL">All Priorities</option>
              <option value="HIGH">High Priority</option>
              <option value="MEDIUM">Medium Priority</option>
              <option value="LOW">Low Priority</option>
            </select>
          </div>

          {!isMentor && (
            <button
              type="button"
              onClick={() => setOnlyMine((v) => !v)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                onlyMine
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC]'
              }`}
            >
              Assigned to Me
            </button>
          )}
        </div>

        {isMentor && roomStatus !== 'COMPLETED' && (
          <button
            type="button"
            onClick={onOpenCreateTicket}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B]"
          >
            <Plus className="w-3.5 h-3.5" />
            New Ticket / Change Request
          </button>
        )}
      </div>

      {/* 6-Column Gated Kanban Board */}
      <div className="overflow-x-auto xl:overflow-visible pb-4">
        <div className="grid grid-cols-6 gap-2.5 min-w-[1160px] xl:min-w-0">
          {STAGES.map((stage) => {
            const meta = STAGE_META[stage];
            const columnTickets = filteredTickets.filter((t) => t.stage === stage);

            return (
              <div
                key={stage}
                className="bg-[#F1F5F9]/70 border border-[#E2E8F0] rounded-lg flex flex-col min-h-[540px]"
              >
                {/* Column Header */}
                <div className="p-3 border-b border-[#E2E8F0] bg-white rounded-t-lg">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold"
                      style={{
                        color: theme === 'dark' ? meta.darkColor : meta.color,
                        backgroundColor: theme === 'dark' ? meta.darkBg : meta.bg,
                      }}
                    >
                      {meta.label}
                    </span>
                    <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                      {columnTickets.length}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-1.5">{meta.subtitle}</div>
                </div>

                {/* Column Body */}
                <div className="p-2.5 space-y-2.5 flex-1">
                  {columnTickets.length === 0 ? (
                    <div className="py-8 px-3 text-center text-[11px] text-[#94A3B8]">
                      No tickets in {meta.label}
                    </div>
                  ) : (
                    columnTickets.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-md p-3 transition-colors flex flex-col gap-2.5"
                      >
                        {/* Top row */}
                        <div
                          onClick={() => onSelectTicket(ticket)}
                          className="cursor-pointer space-y-2"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                              {ticket.ticketKey}
                            </span>
                            <div className="flex items-center gap-1">
                              <PriorityBadge priority={ticket.priority} />
                              {ticket.isLocked && (
                                <span
                                  title="Shipped & Locked"
                                  className="text-[#047857] bg-[#ECFDF5] p-0.5 rounded"
                                >
                                  <Lock className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                          </div>

                          <h4 className="text-xs font-semibold text-[#0F172A] leading-snug hover:text-[#2563EB]">
                            {ticket.title}
                          </h4>

                          {/* Flags */}
                          <div className="flex flex-wrap gap-1">
                            {ticket.isChangeRequest && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                                Change Request
                              </span>
                            )}
                            {ticket.isStuck && (
                              <CrimsonPill label={`Stuck > 24h (${formatAgeHours(ticket.stageEnteredAt)})`} />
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

                          {/* Owner + PR */}
                          <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-1">
                            <span className="truncate">
                              {ticket.assigneeName ? ticket.assigneeName : 'Unassigned'}
                            </span>
                            <span className="tabular-nums shrink-0 ml-2">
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
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline truncate"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            View PR
                          </a>
                        )}

                        {/* Gated Action Buttons */}
                        {!ticket.isLocked && (
                          <div className="pt-2 border-t border-[#F1F5F9] flex flex-wrap gap-1.5">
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
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle footer hint for current role */}
      {!isMentor && myRole && (
        <div className="mt-2 text-xs text-[#64748B]">
          Active role gates enforced server-side. Hover any disabled button to inspect the exact corporate gate rule.
        </div>
      )}
    </div>
  );
}
