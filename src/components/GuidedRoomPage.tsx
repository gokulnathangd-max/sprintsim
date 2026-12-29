import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ExternalLink,
  Flag,
  HelpCircle,
  Lock,
  Terminal,
} from 'lucide-react';
import { api } from '../api';
import { InteractivePipelineSvg } from './MotionPrimitives';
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
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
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
      setSelectedTaskId((prev) => {
        if (prev && res.tasks.some((t) => t.id === prev && t.unlocked)) return prev;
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
    if (nextTask) setSelectedTaskId(nextTask.id);
  }

  if (loading) {
    return (
      <div className="bg-surface border border-hairline rounded-[4px] p-8 text-xs font-mono text-ink-muted">
        Initializing lab environment...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="bg-surface border border-hairline rounded-[4px] p-8 text-xs font-mono text-[#B91C1C]">
        {error || 'Guided room not found.'}
      </div>
    );
  }

  const { room, tasks } = detail;
  const completedCount = tasks.filter((t) => t.completed).length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
  const activeTask = tasks.find((t) => t.id === selectedTaskId) || tasks[0];

  return (
    <div className="space-y-5">
      {/* Lab Telemetry Header */}
      <div className="bg-surface border border-hairline rounded-[4px] overflow-hidden">
        <div className="p-5 swiss-grid-bg border-b border-hairline flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            {!embedded && (
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono mb-2">
                <Link to="/paths" className="inline-flex items-center gap-1 text-link hover:underline">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  PATHS
                </Link>
                {room.path && (
                  <>
                    <span className="text-ink-faint">/</span>
                    <span className="text-ink-muted uppercase">{room.path.title}</span>
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 rounded-[3px] bg-surface border border-hairline text-ink text-[11px] font-mono font-semibold uppercase">
                {room.companyName}
              </span>
              {room.role !== 'FULLSTACK' && <RolePill role={room.role as EngineeringRole} />}
              <span className="px-2 py-0.5 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-mono font-semibold tabular-nums">
                +{room.xpReward} XP
              </span>
            </div>

            <h1 className="text-lg font-bold text-ink tracking-tight">{room.title}</h1>
            <p className="text-xs text-ink-muted mt-1 max-w-3xl leading-relaxed">{room.scenarioSummary}</p>
          </div>

          <div className="shrink-0 min-w-[200px] p-3.5 rounded-[4px] border border-hairline bg-surface">
            <div className="flex items-center justify-between text-[11px] font-mono mb-1.5 tabular-nums">
              <span className="text-ink-muted">
                {completedCount}/{tasks.length} TASKS VERIFIED
              </span>
              <span className="font-semibold text-ink">{pct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-[2px] bg-subtle overflow-hidden">
              <div className="h-full bg-[#047857] dark:bg-[#34D399] transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>

        {/* Sequential Task Pipeline SVG */}
        {tasks.length > 0 && (
          <div className="px-5 py-3 border-b border-hairline bg-inset/50">
            <InteractivePipelineSvg
              nodes={tasks.map((t, idx) => ({
                id: t.id,
                label: `${idx + 1}. ${t.title}`,
                status: t.completed ? 'done' : t.unlocked ? 'active' : 'locked',
              }))}
              onSelectNode={(node) => {
                const target = tasks.find((t) => t.id === node.id);
                if (target?.unlocked) setSelectedTaskId(target.id);
              }}
            />
          </div>
        )}

        {/* Segmented Task Stepper Rail */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-hairline bg-inset">
          {tasks.map((t) => {
            const isSelected = activeTask?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={!t.unlocked}
                onClick={() => {
                  if (t.unlocked) setSelectedTaskId(t.id);
                }}
                className={`px-3.5 py-3 text-left transition-colors flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-surface border-b-2 border-b-[#111315] dark:border-b-[#F3F4F6]'
                    : t.unlocked
                    ? 'hover:bg-surface/70'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    TASK 0{t.taskNumber}
                  </div>
                  <div className="text-xs font-semibold text-ink truncate mt-0.5">
                    {t.title.replace(/^Task \d+:\s*/i, '')}
                  </div>
                </div>

                {t.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                ) : t.unlocked ? (
                  <span className="w-2 h-2 rounded-[1px] bg-[#1D4ED8] shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-ink-faint shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* XP / Completion Feedback Banner */}
      {completionNotice && (
        <div className="p-4 rounded-[4px] bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#047857]">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#047857] text-white font-mono text-[11px] font-semibold shrink-0"
            >
              <Award className="w-3.5 h-3.5" />
              VIEW CERTIFICATE
              <ExternalLink className="w-3 h-3" />
            </Link>
          )}
        </div>
      )}

      {/* Split-Pane Engineering Lab Workspace */}
      {activeTask && (
        <div className="bg-surface border border-hairline rounded-[4px] grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Pane: Task Briefing & Terminal Artifact */}
          <div className="lg:col-span-7 p-6 border-b lg:border-b-0 lg:border-r border-hairline space-y-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">
                  Task 0{activeTask.taskNumber} // {activeTask.taskType.replace('_', ' ')}
                </div>
                <h2 className="text-base font-bold text-ink mt-0.5">{activeTask.title}</h2>
              </div>
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-[3px] bg-subtle border border-hairline text-ink tabular-nums">
                +{activeTask.xpReward} XP
              </span>
            </div>

            <p className="text-sm text-ink-secondary leading-relaxed">{activeTask.instructions}</p>

            {activeTask.artifactSnippet && (
              <div className="rounded-[4px] border border-[#262B35] bg-[#111315] text-[#E5E7EB] overflow-hidden">
                <div className="px-4 py-2 border-b border-[#262B35] bg-[#181B22] flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-[#9CA3AF]">
                  <span className="inline-flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5" />
                    Scenario Artifact // Read-Only
                  </span>
                  <span>UTF-8</span>
                </div>
                <pre className="p-4 text-xs font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                  {activeTask.artifactSnippet}
                </pre>
              </div>
            )}

            {activeTask.hint && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowHintId(showHintId === activeTask.id ? null : activeTask.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-mono text-link hover:underline"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {showHintId === activeTask.id ? 'HIDE MENTOR HINT' : 'SHOW MENTOR HINT'}
                </button>
                {showHintId === activeTask.id && (
                  <div className="mt-2 p-3 rounded-[4px] bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309]">
                    {activeTask.hint}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Pane: Proof-of-Work Verification Console */}
          <div className="lg:col-span-5 p-6 bg-inset flex flex-col justify-between">
            <div className="space-y-4">
              <div className="pb-3 border-b border-hairline flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted font-semibold inline-flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  Verification Console
                </span>
                <span className="font-mono text-[10px] text-ink-faint">
                  {activeTask.completed ? 'VERIFIED' : 'AWAITING ARTIFACT'}
                </span>
              </div>

              {activeTask.completed ? (
                <div className="p-4 rounded-[4px] bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#047857] space-y-2">
                  <div className="font-mono font-semibold uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Verified Proof-of-Work Submitted
                  </div>
                  <pre className="font-mono text-[11px] whitespace-pre-wrap leading-relaxed">
                    {JSON.stringify(activeTask.submission, null, 2)}
                  </pre>
                </div>
              ) : (
                <TaskSubmissionForm
                  key={activeTask.id}
                  task={activeTask}
                  onSubmit={(payload) => handleTaskSubmit(activeTask, payload)}
                />
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-hairline text-[11px] font-mono text-ink-faint">
              Artifacts are checked server-side before unlocking the next stage.
            </div>
          </div>
        </div>
      )}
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
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="text-xs font-medium text-ink leading-relaxed">{task.promptLabel}</div>

      {error && (
        <div className="px-3 py-2 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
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
          className="w-full px-3 py-2 text-sm border rounded-[4px]"
        />
      )}

      {task.taskType === 'FLAG_CHECK' && (
        <input
          type="text"
          required
          value={flag}
          onChange={(e) => setFlag(e.target.value)}
          placeholder="SPR{...}"
          className="w-full px-3 py-2 text-sm font-mono border rounded-[4px]"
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
            className="w-full px-3 py-2 text-sm border rounded-[4px]"
          />
          <textarea
            rows={4}
            required
            value={prSummary}
            onChange={(e) => setPrSummary(e.target.value)}
            placeholder={'Line 1: Added SHA-256 payload fingerprint validation.\nLine 2: Added unit tests for HTTP 409 conflict responses.'}
            className="w-full px-3 py-2 text-sm border rounded-[4px]"
          />
        </div>
      )}

      {task.taskType === 'REVIEW_COMMENT' && (
        <textarea
          rows={4}
          required
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Write your engineering review / remediation response..."
          className="w-full px-3 py-2 text-sm border rounded-[4px]"
        />
      )}

      {task.taskType === 'BUG_REPORT' && (
        <div className="space-y-3">
          <textarea
            rows={3}
            required
            value={stepsToReproduce}
            onChange={(e) => setStepsToReproduce(e.target.value)}
            placeholder="Steps to Reproduce..."
            className="w-full px-3 py-2 text-sm border rounded-[4px]"
          />
          <textarea
            rows={3}
            required
            value={expectedVsActual}
            onChange={(e) => setExpectedVsActual(e.target.value)}
            placeholder="Expected vs. Actual Behavior..."
            className="w-full px-3 py-2 text-sm border rounded-[4px]"
          />
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full btn-primary px-4 py-2.5 rounded-[4px] text-xs font-mono uppercase tracking-wider font-semibold disabled:opacity-50"
      >
        {submitting ? 'Verifying...' : 'Verify & Unlock Next Task'}
      </button>
    </form>
  );
}

export function GuidedRoomPage({ onProgressUpdated }: { onProgressUpdated?: () => void }) {
  const { guidedRoomId } = useParams<{ guidedRoomId: string }>();
  if (!guidedRoomId) return null;
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <GuidedRoomContent guidedRoomId={guidedRoomId} onProgressUpdated={onProgressUpdated} />
    </div>
  );
}
