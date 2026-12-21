import { useState, type FormEvent } from 'react';
import { X, AlertTriangle, ShieldAlert } from 'lucide-react';
import { STAGES, STAGE_META } from '../constants';
import type { Stage, Ticket, TransitionAction } from '../types';

export interface ActiveTransitionModal {
  ticket: Ticket;
  action: TransitionAction;
}

interface TransitionModalsProps {
  modal: ActiveTransitionModal | null;
  onClose: () => void;
  onSubmit: (ticketId: string, action: TransitionAction, payload: Record<string, unknown>) => Promise<void>;
}

export function TransitionModals({ modal, onClose, onSubmit }: TransitionModalsProps) {
  const [prLink, setPrLink] = useState(modal?.ticket.prLink || '');
  const [prSummary, setPrSummary] = useState(modal?.ticket.prSummary || '');
  const [reviewComment, setReviewComment] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedVsActual, setExpectedVsActual] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [ciPassing, setCiPassing] = useState(false);
  const [envVerified, setEnvVerified] = useState(false);
  const [rollbackReady, setRollbackReady] = useState(false);
  const [targetStage, setTargetStage] = useState<Stage>(() => {
    if (!modal) return 'IN_PROGRESS';
    const idx = STAGES.indexOf(modal.ticket.stage);
    return STAGES[Math.min(STAGES.length - 1, idx + 1)] || 'TODO';
  });
  const [overrideReason, setOverrideReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!modal) return null;

  const { ticket, action } = modal;

  const titleMap: Record<TransitionAction, string> = {
    START_WORK: 'Start Work',
    SUBMIT_FOR_REVIEW: `Submit ${ticket.ticketKey} for Code Review`,
    APPROVE_PR: `Approve PR for ${ticket.ticketKey}`,
    REQUEST_CHANGES: `Request Changes on ${ticket.ticketKey}`,
    PASS_QA: `Pass QA for ${ticket.ticketKey}`,
    REJECT_QA: `Reject & File Bug on ${ticket.ticketKey}`,
    DEPLOY_CLOSE: `Deploy & Close ${ticket.ticketKey}`,
    FORCE_OVERRIDE: `Mentor Force Override — ${ticket.ticketKey}`,
  };

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const payload: Record<string, unknown> = {};
    if (action === 'SUBMIT_FOR_REVIEW') {
      if (prLink.trim()) {
        payload.prLink = prLink.trim();
      } else {
        payload.useInternalSnapshot = true;
      }
      payload.prSummary = prSummary;
    } else if (action === 'REQUEST_CHANGES') {
      payload.reviewComment = reviewComment;
    } else if (action === 'REJECT_QA') {
      payload.stepsToReproduce = stepsToReproduce;
      payload.expectedVsActual = expectedVsActual;
    } else if (action === 'DEPLOY_CLOSE') {
      payload.checklist = { ciPassing, envVerified, rollbackReady };
      payload.releaseNotes = releaseNotes;
    } else if (action === 'FORCE_OVERRIDE') {
      payload.targetStage = targetStage;
      payload.reason = overrideReason;
    }

    setSubmitting(true);
    try {
      await onSubmit(ticket.id, action, payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transition failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const lineCount = prSummary
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0).length;

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-lg max-w-lg w-full p-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">{titleMap[action]}</h3>
            <p className="text-xs text-[#64748B] mt-0.5">{ticket.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {error}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {action === 'SUBMIT_FOR_REVIEW' && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Pull Request URL (Optional — leave blank to use Workspace Diff Snapshot)
                </label>
                <input
                  type="url"
                  value={prLink}
                  onChange={(e) => setPrLink(e.target.value)}
                  placeholder="https://github.com/acme-corp/billing-portal/pull/430"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#334155]">
                    2-Line Change Summary <span className="text-[#B91C1C]">*</span>
                  </label>
                  <span className={`text-[11px] tabular-nums ${lineCount >= 2 ? 'text-[#047857]' : 'text-[#64748B]'}`}>
                    {lineCount}/2 lines minimum
                  </span>
                </div>
                <textarea
                  required
                  rows={3}
                  value={prSummary}
                  onChange={(e) => setPrSummary(e.target.value)}
                  placeholder={'Line 1: Implemented server validation and route handler.\nLine 2: Added unit tests covering edge cases and failure modes.'}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
            </>
          )}

          {action === 'REQUEST_CHANGES' && (
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                Mandatory Code Review Comment <span className="text-[#B91C1C]">*</span>
              </label>
              <textarea
                required
                rows={4}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Explain specifically what needs to be fixed before this PR can pass Code Review..."
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
              />
              <p className="text-[11px] text-[#64748B] mt-1.5">
                This will return {ticket.ticketKey} back to In Progress for the assigned developer.
              </p>
            </div>
          )}

          {action === 'REJECT_QA' && (
            <>
              <div className="p-3 rounded-md bg-[#FFFBEB] border border-[#FDE68A] flex items-start gap-2 text-xs text-[#B45309]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Filing a bug returns the ticket to In Progress with reproducible evidence logged permanently.
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Steps to Reproduce <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={stepsToReproduce}
                  onChange={(e) => setStepsToReproduce(e.target.value)}
                  placeholder="1. Send POST /api/charges with duplicate key&#10;2. Observe response code and ledger balance"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Expected vs. Actual Behavior <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={expectedVsActual}
                  onChange={(e) => setExpectedVsActual(e.target.value)}
                  placeholder="Expected: HTTP 409 Conflict when payload differs. Actual: Returned 200 OK with stale record."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
            </>
          )}

          {action === 'DEPLOY_CLOSE' && (
            <>
              <div className="space-y-2.5 p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-xs font-semibold text-[#0F172A]">DevOps Release Gate Checklist</div>
                <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ciPassing}
                    onChange={(e) => setCiPassing(e.target.checked)}
                    className="mt-0.5 rounded border-[#CBD5E1]"
                  />
                  <span>All CI unit/integration checks are green on main merge commit.</span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={envVerified}
                    onChange={(e) => setEnvVerified(e.target.checked)}
                    className="mt-0.5 rounded border-[#CBD5E1]"
                  />
                  <span>Environment variables, migrations, and secrets are verified in staging/prod.</span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rollbackReady}
                    onChange={(e) => setRollbackReady(e.target.checked)}
                    className="mt-0.5 rounded border-[#CBD5E1]"
                  />
                  <span>Rollback strategy and post-deploy monitoring alert checks confirmed.</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Release Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={releaseNotes}
                  onChange={(e) => setReleaseNotes(e.target.value)}
                  placeholder="Deployed release tag v2.4.1 with zero downtime."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
              <p className="text-[11px] text-[#64748B]">
                Once closed in Done, this ticket becomes permanently read-only and locked.
              </p>
            </>
          )}

          {action === 'FORCE_OVERRIDE' && (
            <>
              <div className="p-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2 text-xs text-[#B91C1C]">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Emergency Mentor Override bypasses role gates and logs a permanent audit entry.
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Target Stage <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  value={targetStage}
                  onChange={(e) => setTargetStage(e.target.value as Stage)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                >
                  {STAGES.filter((s) => s !== ticket.stage).map((s) => (
                    <option key={s} value={s}>
                      {STAGE_META[s].label} ({STAGE_META[s].subtitle})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Mandatory Override Reason <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g., QA Engineer unavailable due to illness; Mentor verified test suite locally."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-2 rounded-md text-xs font-medium text-white disabled:opacity-60 ${
                action === 'REQUEST_CHANGES' || action === 'REJECT_QA' || action === 'FORCE_OVERRIDE'
                  ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                  : 'bg-[#0F172A] hover:bg-[#1E293B]'
              }`}
            >
              {submitting
                ? 'Saving...'
                : action === 'SUBMIT_FOR_REVIEW'
                ? 'Submit for Review'
                : action === 'REQUEST_CHANGES'
                ? 'Request Changes'
                : action === 'REJECT_QA'
                ? 'Reject & File Bug'
                : action === 'DEPLOY_CLOSE'
                ? 'Deploy & Close Ticket'
                : 'Execute Force Override'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
