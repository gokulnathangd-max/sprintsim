import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Flag,
  HelpCircle,
  Lock,
  Terminal,
} from 'lucide-react';
import { api } from '../api';
import { RolePill } from './StatusPill';
import type { EngineeringRole, GuidedRoomDetail, GuidedTaskItem } from '../types';

interface GuidedRoomContentProps {
  guidedRoomId: string;
  embedded?: boolean;
  onProgressUpdated?: () => void;
}

export function GuidedRoomContent({
  guidedRoomId,
  embedded = false,
  onProgressUpdated,
}: GuidedRoomContentProps) {
  const [detail, setDetail] = useState<GuidedRoomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [showHintId, setShowHintId] = useState<string | null>(null);
  const [completionNotice, setCompletionNotice] = useState<{
    xpAwarded: number;
    roomCompleted: boolean;
    pathCompleted: boolean;
    verificationId: string | null;
  } | null>(null);

  const loadRoom = useCallback(async () => {
    try {
      const res = await api.paths.roomDetail(guidedRoomId);
      setDetail(res);
      setExpandedTaskId((prev) => {
        if (prev) return prev;
        const firstIncomplete = res.tasks.find((t) => !t.completed && t.unlocked);
        return firstIncomplete ? firstIncomplete.id : res.tasks[0]?.id || null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load guided room.');
    } finally {
      setLoading(false);
    }
  }, [guidedRoomId]);

  useEffect(() => {
    loadRoom();
  }, [loadRoom]);

  async function handleTaskSubmit(task: GuidedTaskItem, payload: Record<string, unknown>) {
    const res = await api.paths.submitTask(guidedRoomId, task.id, payload);
    setCompletionNotice({
      xpAwarded: res.xpAwarded,
      roomCompleted: res.roomCompleted,
      pathCompleted: res.pathCompleted,
      verificationId: res.verificationId,
    });
    await loadRoom();
    onProgressUpdated?.();

    const updated = await api.paths.roomDetail(guidedRoomId);
    const nextTask = updated.tasks.find((t) => !t.completed && t.unlocked);
    if (nextTask) setExpandedTaskId(nextTask.id);
  }

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-sm text-[#64748B]">
        Loading guided tasks...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-sm text-[#B91C1C]">
        {error || 'Guided room not found.'}
      </div>
    );
  }

  const { room, tasks } = detail;
  const completedCount = tasks.filter((t) => t.completed).length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Room Briefing Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        {!embedded && (
          <div className="flex flex-wrap items-center gap-2 text-xs mb-3">
            <Link to="/paths" className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              Role Mastery Paths
            </Link>
            {room.path && (
              <>
                <span className="text-[#CBD5E1]">/</span>
                <span className="text-[#64748B]">{room.path.title}</span>
              </>
            )}
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A] text-[11px] font-semibold">
                {room.companyName}
              </span>
              {room.role !== 'FULLSTACK' && <RolePill role={room.role as EngineeringRole} />}
              <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-semibold tabular-nums">
                +{room.xpReward} Total Room XP
              </span>
            </div>
            <h1 className="text-lg font-semibold text-[#0F172A] tracking-tight">{room.title}</h1>
            <p className="text-xs text-[#64748B] mt-1 max-w-3xl leading-relaxed">{room.scenarioSummary}</p>
          </div>

          <div className="shrink-0 min-w-[200px]">
            <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
              <span className="text-[#64748B]">
                {completedCount}/{tasks.length} Tasks Verified
              </span>
              <span className="font-semibold text-[#0F172A]">{pct}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
              <div className="h-full bg-[#047857] transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* XP / Completion Feedback Banner */}
      {completionNotice && (
        <div className="p-4 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#047857]">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Artifact Verified (+{completionNotice.xpAwarded} XP)</strong>
              {completionNotice.roomCompleted && ' — Guided Room completed (+100 bonus XP)!'}
              {completionNotice.pathCompleted && ' — Entire Learning Path mastered (+200 bonus XP)!'}
            </div>
          </div>
          {completionNotice.verificationId && (
            <Link
              to={`/verify/${completionNotice.verificationId}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#047857] text-white font-medium shrink-0"
            >
              <Award className="w-3.5 h-3.5" />
              View Earned Badge
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
        </div>
      )}

      {/* Sequential Digestible Tasks */}
      <div className="space-y-3">
        {tasks.map((task) => {
          const isExpanded = expandedTaskId === task.id;
          return (
            <div
              key={task.id}
              className={`bg-white border rounded-lg overflow-hidden transition-colors ${
                task.completed
                  ? 'border-[#A7F3D0]'
                  : task.unlocked
                  ? 'border-[#E2E8F0]'
                  : 'border-[#E2E8F0] opacity-75'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (task.unlocked) setExpandedTaskId(isExpanded ? null : task.id);
                }}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {task.completed ? (
                    <span className="w-6 h-6 rounded-full bg-[#ECFDF5] text-[#047857] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                  ) : task.unlocked ? (
                    <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                      {task.taskNumber}
                    </span>
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#F1F5F9] text-[#94A3B8] flex items-center justify-center shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                    </span>
                  )}

                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F172A] truncate">{task.title}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {task.completed
                        ? 'Verified Proof-of-Work Submitted'
                        : task.unlocked
                        ? `Requires ${task.taskType.replace('_', ' ')} • +${task.xpReward} XP`
                        : `Locked — Complete Task ${task.taskNumber - 1} to unlock`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569] tabular-nums">
                    +{task.xpReward} XP
                  </span>
                  {task.unlocked &&
                    (isExpanded ? (
                      <ChevronDown className="w-4 h-4 text-[#64748B]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[#64748B]" />
                    ))}
                </div>
              </button>

              {isExpanded && task.unlocked && (
                <div className="px-5 pb-5 pt-2 border-t border-[#F1F5F9] space-y-4">
                  <p className="text-xs text-[#334155] leading-relaxed">{task.instructions}</p>

                  {task.artifactSnippet && (
                    <div className="rounded-md border border-[#E2E8F0] bg-[#0F172A] text-[#E2E8F0] p-4 overflow-x-auto">
                      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#94A3B8] mb-2">
                        <Terminal className="w-3.5 h-3.5" />
                        Scenario Artifact / Terminal Output
                      </div>
                      <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed">
                        {task.artifactSnippet}
                      </pre>
                    </div>
                  )}

                  {task.hint && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowHintId(showHintId === task.id ? null : task.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        {showHintId === task.id ? 'Hide Hint' : 'Need a Hint?'}
                      </button>
                      {showHintId === task.id && (
                        <div className="mt-2 p-3 rounded bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309]">
                          {task.hint}
                        </div>
                      )}
                    </div>
                  )}

                  {task.completed ? (
                    <div className="p-3.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#047857]">
                      <div className="font-semibold mb-1">Submitted Proof-of-Work Artifact</div>
                      <pre className="font-mono text-[11px] whitespace-pre-wrap">
                        {JSON.stringify(task.submission, null, 2)}
                      </pre>
                    </div>
                  ) : (
                    <TaskSubmissionForm task={task} onSubmit={(payload) => handleTaskSubmit(task, payload)} />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaskSubmissionForm({
  task,
  onSubmit,
}: {
  task: GuidedTaskItem;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [answer, setAnswer] = useState('');
  const [flag, setFlag] = useState('');
  const [prLink, setPrLink] = useState('');
  const [prSummary, setPrSummary] = useState('');
  const [comment, setComment] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedVsActual, setExpectedVsActual] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (task.taskType === 'BRIEFING') {
        await onSubmit({ answer });
      } else if (task.taskType === 'FLAG_CHECK') {
        await onSubmit({ flag });
      } else if (task.taskType === 'PR_SUBMISSION') {
        await onSubmit({ prLink, prSummary });
      } else if (task.taskType === 'REVIEW_COMMENT') {
        await onSubmit({ comment });
      } else if (task.taskType === 'BUG_REPORT') {
        await onSubmit({ stepsToReproduce, expectedVsActual });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="p-4 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
        <Flag className="w-3.5 h-3.5 text-[#1D4ED8]" />
        {task.promptLabel}
      </div>

      {error && (
        <div className="px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
          {error}
        </div>
      )}

      {task.taskType === 'BRIEFING' && (
        <input
          type="text"
          required
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Enter your briefing confirmation..."
          className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
        />
      )}

      {task.taskType === 'FLAG_CHECK' && (
        <input
          type="text"
          required
          value={flag}
          onChange={(e) => setFlag(e.target.value)}
          placeholder="SPR{...}"
          className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md bg-white"
        />
      )}

      {task.taskType === 'PR_SUBMISSION' && (
        <div className="space-y-3">
          <input
            type="url"
            required
            value={prLink}
            onChange={(e) => setPrLink(e.target.value)}
            placeholder="https://github.com/fintech-corp/checkout-api/pull/204"
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
          />
          <textarea
            rows={3}
            required
            value={prSummary}
            onChange={(e) => setPrSummary(e.target.value)}
            placeholder={'Line 1: Added SHA-256 payload fingerprint validation.\nLine 2: Added unit tests for HTTP 409 conflict responses.'}
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
          />
        </div>
      )}

      {task.taskType === 'REVIEW_COMMENT' && (
        <textarea
          rows={3}
          required
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Write your engineering review / remediation response..."
          className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
        />
      )}

      {task.taskType === 'BUG_REPORT' && (
        <div className="space-y-3">
          <textarea
            rows={2}
            required
            value={stepsToReproduce}
            onChange={(e) => setStepsToReproduce(e.target.value)}
            placeholder="Steps to Reproduce..."
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
          />
          <textarea
            rows={2}
            required
            value={expectedVsActual}
            onChange={(e) => setExpectedVsActual(e.target.value)}
            placeholder="Expected vs. Actual Behavior..."
            className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
          />
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-50"
        >
          {submitting ? 'Verifying...' : 'Verify & Unlock Next Task'}
        </button>
      </div>
    </form>
  );
}

export function GuidedRoomPage({ onProgressUpdated }: { onProgressUpdated?: () => void }) {
  const { guidedRoomId } = useParams<{ guidedRoomId: string }>();
  if (!guidedRoomId) return null;
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <GuidedRoomContent guidedRoomId={guidedRoomId} onProgressUpdated={onProgressUpdated} />
    </div>
  );
}
