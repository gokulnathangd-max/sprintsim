import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Edit3,
  FileCode2,
  GitPullRequest,
  HelpCircle,
  Lock,
  MessageSquarePlus,
  Play,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  TestTube2,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { ROLE_META, ROLES, formatDateTime } from '../constants';
import { useTheme } from '../theme';
import { AiAssistantPanel } from './AiAssistantPanel';
import { PriorityBadge, RolePill, StagePill } from './StatusPill';
import { TooltipButton } from './TooltipButton';
import type {
  EngineeringRole,
  PlaybookStep,
  ReactiveWorkflowState,
  TicketWorkspaceData,
  TransitionAction,
  User,
} from '../types';

type RightPanelTab = 'editor' | 'review' | 'qa' | 'devops' | 'preview';

const CAREER_STAGES: { key: string; label: string; roleKey?: EngineeringRole }[] = [
  { key: 'PLANNING', label: 'Planning' },
  { key: 'BACKEND_DEV', label: 'Backend', roleKey: 'BACKEND_DEV' },
  { key: 'FRONTEND_DEV', label: 'Frontend', roleKey: 'FRONTEND_DEV' },
  { key: 'TECH_LEAD', label: 'Tech Lead', roleKey: 'TECH_LEAD' },
  { key: 'QA_ENGINEER', label: 'QA', roleKey: 'QA_ENGINEER' },
  { key: 'DEVOPS_ENGINEER', label: 'DevOps', roleKey: 'DEVOPS_ENGINEER' },
  { key: 'SHIPPED', label: 'Shipped' },
];

const SCOPE_BADGE_MAP: Record<string, string> = {
  PLANNING: 'DOCS',
  BACKEND_DEV: 'BACKEND',
  FRONTEND_DEV: 'FRONTEND',
  QA_ENGINEER: 'QA',
  DEVOPS_ENGINEER: 'DEVOPS',
  SHARED: 'SHARED',
};

function defaultTabForRole(role: EngineeringRole | 'MENTOR' | null, stage?: string): RightPanelTab {
  if (role === 'TECH_LEAD') return 'review';
  if (role === 'QA_ENGINEER') return 'qa';
  if (role === 'DEVOPS_ENGINEER') return 'devops';
  if (role === 'BACKEND_DEV' || role === 'FRONTEND_DEV') return 'editor';
  if (stage === 'CODE_REVIEW') return 'review';
  if (stage === 'QA_TESTING') return 'qa';
  if (stage === 'READY_FOR_RELEASE' || stage === 'DONE') return 'devops';
  return 'editor';
}

interface DiffLine {
  type: 'context' | 'add' | 'del';
  lineNumber: number;
  text: string;
}

function buildLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const beforeLines = beforeText.split(/\r?\n/);
  const afterLines = afterText.split(/\r?\n/);
  const result: DiffLine[] = [];

  // Simple LCS-free line alignment that preserves clean additions/deletions for readable diffs
  let i = 0;
  let j = 0;
  while (i < beforeLines.length || j < afterLines.length) {
    const b = beforeLines[i];
    const a = afterLines[j];
    if (b === a) {
      result.push({ type: 'context', lineNumber: j + 1, text: a });
      i++;
      j++;
    } else if (
      a !== undefined &&
      (b === undefined || (afterLines.slice(j + 1, j + 4).includes(b) && !beforeLines.slice(i + 1, i + 4).includes(a)))
    ) {
      result.push({ type: 'add', lineNumber: j + 1, text: a });
      j++;
    } else if (b !== undefined && (a === undefined || beforeLines.slice(i + 1, i + 4).includes(a))) {
      result.push({ type: 'del', lineNumber: Math.max(1, j + 1), text: b });
      i++;
    } else {
      if (b !== undefined) {
        result.push({ type: 'del', lineNumber: Math.max(1, j + 1), text: b });
        i++;
      }
      if (a !== undefined) {
        result.push({ type: 'add', lineNumber: j + 1, text: a });
        j++;
      }
    }
  }
  return result;
}

export function TicketWorkspacePage({ user }: { user: User }) {
  const { roomId, ticketId } = useParams<{ roomId: string; ticketId: string }>();
  const { theme } = useTheme();

  const [data, setData] = useState<TicketWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [rightTab, setRightTab] = useState<RightPanelTab>('editor');
  const [showAiAssistant, setShowAiAssistant] = useState(false);
  const [reactiveState, setReactiveState] = useState<ReactiveWorkflowState | null>(null);
  const [simText, setSimText] = useState('Broken water main on Oak Street');
  const [simWardId, setSimWardId] = useState<number>(-1);
  const [simSeverity, setSimSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
  const [simResult, setSimResult] = useState<{ status: number; label: string; ok: boolean } | null>(null);
  const initializedTab = useRef(false);

  // Playbook hints, flag verification & Mentor editor
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [flagInputs, setFlagInputs] = useState<Record<string, string>>({});
  const [flagFeedback, setFlagFeedback] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [verifyingFlag, setVerifyingFlag] = useState<string | null>(null);
  const [editingPlaybook, setEditingPlaybook] = useState(false);
  const [editPbRole, setEditPbRole] = useState<EngineeringRole>('BACKEND_DEV');
  const [editPbDesc, setEditPbDesc] = useState('');
  const [editPbDod, setEditPbDod] = useState('');
  const [editPbSteps, setEditPbSteps] = useState<PlaybookStep[]>([]);
  const [savingPb, setSavingPb] = useState(false);

  // Code Editor state
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveTimerRef = useRef<number | null>(null);

  // Quick Check state
  const [quickChecks, setQuickChecks] = useState<{
    allPassed: boolean;
    checks: { name: string; filePath?: string; line?: number; passed: boolean; detail: string; hint?: string }[];
  } | null>(null);
  const [runningChecks, setRunningChecks] = useState(false);

  // Dev Submit PR state
  const [showSubmitPr, setShowSubmitPr] = useState(false);
  const [prSummary, setPrSummary] = useState('');
  const [externalPrUrl, setExternalPrUrl] = useState('');
  const [submittingTransition, setSubmittingTransition] = useState(false);

  // Tech Lead inline comment & Request Changes
  const [activeCommentLine, setActiveCommentLine] = useState<{ filePath: string; lineNumber: number } | null>(null);
  const [inlineCommentText, setInlineCommentText] = useState('');
  const [postingInline, setPostingInline] = useState(false);
  const [showRequestChanges, setShowRequestChanges] = useState(false);
  const [rejectReviewComment, setRejectReviewComment] = useState('');

  // QA Staging Runner & Bug Report
  const [checkedAc, setCheckedAc] = useState<Record<number, boolean>>({});
  const [qaScenarioInput, setQaScenarioInput] = useState('currency=JPY, amount=1000');
  const [qaScenarioResult, setQaScenarioResult] = useState<{ ok: boolean; output: string } | null>(null);
  const [showBugModal, setShowBugModal] = useState(false);
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedVsActual, setExpectedVsActual] = useState('');

  // DevOps Release Console
  const [ciPassing, setCiPassing] = useState(false);
  const [envVerified, setEnvVerified] = useState(false);
  const [rollbackReady, setRollbackReady] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState('');

  const loadWorkspace = useCallback(async () => {
    if (!ticketId) return;
    try {
      const res = await api.workspace.get(ticketId);
      setData(res);
      setReactiveState(res.reactiveState ?? null);
      setError(null);

      if (!initializedTab.current) {
        initializedTab.current = true;
        setRightTab(defaultTabForRole(res.activeRole, res.ticket.stage));
      }

      setSelectedFileId((prev) => {
        if (prev && res.files.some((f) => f.id === prev)) return prev;
        return (
          res.files.find((f) => f.isTargetFile && f.editableByMe)?.id ||
          res.files.find((f) => f.isTargetFile)?.id ||
          res.files[0]?.id ||
          null
        );
      });
      setDrafts((prev) => {
        const next = { ...prev };
        for (const f of res.files) {
          if (next[f.id] === undefined) {
            next[f.id] = f.currentContent;
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace.');
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // If user's role rotates while viewing, keep right tab synced
  useEffect(() => {
    if (data?.activeRole && data.activeRole !== 'MENTOR') {
      setRightTab(defaultTabForRole(data.activeRole, data.ticket.stage));
    }
  }, [data?.activeRole, data?.ticket.stage]);

  const activeFile = useMemo(() => {
    if (!data) return null;
    return data.files.find((f) => f.id === selectedFileId) || data.files[0] || null;
  }, [data, selectedFileId]);

  const editorExtensions = useMemo(() => {
    if (!activeFile) return [javascript({ typescript: true })];
    if (activeFile.filePath.endsWith('.json')) return [json()];
    if (activeFile.filePath.endsWith('.md')) return [markdown()];
    return [javascript({ jsx: true, typescript: true })];
  }, [activeFile]);

  function handleCodeChange(fileId: string, value: string) {
    setDrafts((prev) => ({ ...prev, [fileId]: value }));
    const targetFile = data?.files.find((f) => f.id === fileId);
    const canWrite = targetFile?.editableByMe ?? data?.canEditFiles;
    if (!canWrite || !ticketId) return;

    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await api.workspace.saveFile(ticketId, fileId, value);
        if (res.reactiveState !== undefined) {
          setReactiveState(res.reactiveState);
        }
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 550);
  }

  async function flushActiveFileSave() {
    const canWrite = activeFile?.editableByMe ?? data?.canEditFiles;
    if (!canWrite || !ticketId || !activeFile) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const content = drafts[activeFile.id] ?? activeFile.currentContent;
    setSaveState('saving');
    const res = await api.workspace.saveFile(ticketId, activeFile.id, content);
    if (res.reactiveState !== undefined) {
      setReactiveState(res.reactiveState);
    }
    setSaveState('saved');
  }

  async function handleToggleStep(stepId: string, roleType: string, nextVal: boolean) {
    if (!ticketId || !data) return;
    setData((prev) =>
      prev
        ? {
            ...prev,
            completedSteps: {
              ...prev.completedSteps,
              [`${roleType}:${stepId}`]: nextVal,
            },
          }
        : prev
    );
    await api.workspace.toggleStep(ticketId, roleType, stepId, nextVal);
  }

  async function handleVerifyFlag(stepId: string, roleType: string) {
    if (!ticketId || !data) return;
    const rawFlag = (flagInputs[stepId] || '').trim();
    if (!rawFlag) {
      setFlagFeedback((prev) => ({
        ...prev,
        [stepId]: { ok: false, msg: 'Enter the SPR{...} flag string before verifying.' },
      }));
      return;
    }
    setVerifyingFlag(stepId);
    try {
      await api.workspace.verifyFlag(ticketId, roleType, stepId, rawFlag);
      setData((prev) =>
        prev
          ? {
              ...prev,
              completedSteps: {
                ...prev.completedSteps,
                [`${roleType}:${stepId}`]: true,
              },
            }
          : prev
      );
      setFlagFeedback((prev) => ({
        ...prev,
        [stepId]: { ok: true, msg: 'Proof-of-work flag verified.' },
      }));
    } catch (err) {
      setFlagFeedback((prev) => ({
        ...prev,
        [stepId]: {
          ok: false,
          msg: err instanceof Error ? err.message : 'Incorrect flag.',
        },
      }));
    } finally {
      setVerifyingFlag(null);
    }
  }

  async function handleRunQuickCheck() {
    if (!ticketId) return;
    setRunningChecks(true);
    setActionError(null);
    try {
      await flushActiveFileSave();
      const res = await api.workspace.quickCheck(ticketId);
      setQuickChecks(res);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Quick check failed.');
    } finally {
      setRunningChecks(false);
    }
  }

  async function handleTransition(action: TransitionAction, payload: Record<string, unknown> = {}) {
    if (!data) return;
    setActionError(null);
    setSubmittingTransition(true);
    try {
      if (action === 'SUBMIT_FOR_REVIEW' && data.canEditFiles) {
        await flushActiveFileSave();
      }
      await api.tickets.transition(data.room.id, data.ticket.id, action, payload);
      setShowSubmitPr(false);
      setShowRequestChanges(false);
      setShowBugModal(false);
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Transition failed.');
    } finally {
      setSubmittingTransition(false);
    }
  }

  async function handlePostInlineComment(e: FormEvent) {
    e.preventDefault();
    if (!ticketId || !data?.latestSnapshot || !activeCommentLine) return;
    setPostingInline(true);
    setActionError(null);
    try {
      await api.workspace.addReviewComment(ticketId, {
        snapshotId: data.latestSnapshot.id,
        filePath: activeCommentLine.filePath,
        lineNumber: activeCommentLine.lineNumber,
        comment: inlineCommentText,
      });
      setInlineCommentText('');
      setActiveCommentLine(null);
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to post review comment.');
    } finally {
      setPostingInline(false);
    }
  }

  function startEditPlaybook(roleToEdit: EngineeringRole) {
    if (!data) return;
    const pb =
      data.allPlaybooks?.find((p) => p.roleType === roleToEdit) ||
      (data.playbook?.roleType === roleToEdit ? data.playbook : null);
    setEditPbRole(roleToEdit);
    setEditPbDesc(pb?.description || '');
    setEditPbDod(pb?.definitionOfDone || '');
    setEditPbSteps(pb?.steps.map((s) => ({ ...s })) || []);
    setEditingPlaybook(true);
  }

  async function handleSavePlaybook(e: FormEvent) {
    e.preventDefault();
    if (!ticketId) return;
    setSavingPb(true);
    try {
      await api.workspace.updatePlaybook(ticketId, {
        roleType: editPbRole,
        description: editPbDesc,
        steps: editPbSteps,
        definitionOfDone: editPbDod,
      });
      setEditingPlaybook(false);
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save playbook.');
    } finally {
      setSavingPb(false);
    }
  }

  async function handleRunQaScenario() {
    if (!ticketId) return;
    const res = await api.workspace.quickCheck(ticketId);
    setQaScenarioResult({
      ok: res.allPassed,
      output: res.allPassed
        ? `Staging run for [${qaScenarioInput}] passed all ${res.checks.length} automated checks.`
        : res.checks
            .filter((c) => !c.passed)
            .map((c) => `FAIL (${c.name}): ${c.detail}`)
            .join(' | '),
    });
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-sm text-ink-muted">
        Loading split-screen ticket workspace...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-surface border border-hairline rounded-xl p-8 text-center">
          <h2 className="text-base font-semibold text-ink">Unable to Open Workspace</h2>
          <p className="text-xs text-ink-muted mt-1">{error || 'Workspace not found.'}</p>
          <Link
            to={roomId ? `/rooms/${roomId}` : '/'}
            className="inline-flex items-center gap-1.5 mt-4 text-xs font-medium text-link hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Board
          </Link>
        </div>
      </div>
    );
  }

  const { ticket, room, playbook, completedSteps, files, latestSnapshot, reviewComments } = data;
  const isMentor = user.accountType === 'MENTOR';
  const acLines = ticket.acceptanceCriteria
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*]\s*/, '').trim())
    .filter(Boolean);

  const primaryAction = (() => {
    if (ticket.isLocked) return null;
    if (ticket.stage === 'TODO') {
      return {
        label: 'Start Work',
        perm: ticket.permissions.START_WORK,
        onClick: () => handleTransition('START_WORK'),
      };
    }
    if (ticket.stage === 'IN_PROGRESS') {
      const reactiveBlocked = reactiveState ? !reactiveState.canSubmitForReview : false;
      const basePerm = ticket.permissions.SUBMIT_FOR_REVIEW;
      return {
        label: 'Submit for Review',
        perm:
          basePerm.allowed && reactiveBlocked
            ? {
                allowed: false,
                reason:
                  reactiveState?.regressionWarnings[0] ||
                  'Resolve required code checks & regressions before submitting for review.',
              }
            : basePerm,
        onClick: () => {
          setRightTab('editor');
          setShowSubmitPr(true);
        },
      };
    }
    if (ticket.stage === 'CODE_REVIEW') {
      return {
        label: 'Approve PR',
        perm: ticket.permissions.APPROVE_PR,
        onClick: () => handleTransition('APPROVE_PR'),
      };
    }
    if (ticket.stage === 'QA_TESTING') {
      return {
        label: 'Pass QA',
        perm: ticket.permissions.PASS_QA,
        onClick: () => handleTransition('PASS_QA'),
      };
    }
    if (ticket.stage === 'READY_FOR_RELEASE') {
      return {
        label: 'Deploy & Close',
        perm: ticket.permissions.DEPLOY_CLOSE,
        onClick: () => {
          setRightTab('devops');
          if (ciPassing && envVerified && rollbackReady) {
            handleTransition('DEPLOY_CLOSE', {
              checklist: { ciPassing, envVerified, rollbackReady },
              releaseNotes,
            });
          }
        },
      };
    }
    return null;
  })();

  const diffFiles = latestSnapshot
    ? latestSnapshot.diff
    : files.map((f) => ({
        file_path: f.filePath,
        before: f.initialContent,
        after: drafts[f.id] ?? f.currentContent,
      }));

  return (
    <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-4 space-y-4">
      {/* Top Workspace Bar */}
      <div className="bg-surface border border-hairline rounded-xl px-5 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0 flex flex-wrap items-center gap-2.5">
          <Link
            to={`/rooms/${room.id}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-hairline bg-inset text-xs font-medium text-ink hover:bg-subtle shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Board
          </Link>

          <span className="text-xs font-semibold text-ink-muted tabular-nums">{ticket.ticketKey}</span>
          <h1 className="text-sm sm:text-base font-semibold text-ink truncate max-w-xl">{ticket.title}</h1>
          <StagePill stage={ticket.stage} />
          <PriorityBadge priority={ticket.priority} />
          {ticket.isLocked && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[#ECFDF5] text-[#047857]">
              <Lock className="w-3 h-3" /> Locked
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-inset border border-hairline text-xs">
            <span className="text-ink-muted">Your Role:</span>
            {data.activeRole === 'MENTOR' ? (
              <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0F172A] text-xs font-medium">
                Mentor
              </span>
            ) : (
              <RolePill role={data.activeRole} />
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAiAssistant((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
              showAiAssistant
                ? 'btn-primary'
                : 'border-hairline bg-inset text-ink hover:bg-subtle'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            AI Assistant
          </button>

          {primaryAction && (
            <TooltipButton
              size="md"
              onClick={primaryAction.onClick}
              disabled={!primaryAction.perm.allowed || submittingTransition}
              disabledReason={primaryAction.perm.reason}
            >
              {primaryAction.label}
            </TooltipButton>
          )}
        </div>
      </div>

      {actionError && (
        <div className="px-4 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)}>
            ✕
          </button>
        </div>
      )}

      {/* Role Career Strip */}
      <div className="bg-surface border border-hairline rounded-xl px-4 py-2.5 flex items-center gap-2 overflow-x-auto">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted shrink-0 mr-1">
          SDLC Career Path
        </span>
        {CAREER_STAGES.map((cs, idx) => {
          const completedSet = new Set(data.completedRoles || []);
          const isCurrent = data.activeRole === cs.key || (cs.key === 'SHIPPED' && ticket.stage === 'DONE');
          const isCompleted =
            cs.key === 'PLANNING' ||
            (cs.roleKey ? completedSet.has(cs.roleKey) : false) ||
            (cs.key === 'SHIPPED' && ticket.stage === 'DONE');
          return (
            <div key={cs.key} className="flex items-center gap-2 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                  isCurrent
                    ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-[#F8FAFC] dark:text-[#0F172A] dark:border-[#F8FAFC]'
                    : isCompleted
                    ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                    : 'bg-inset text-ink-muted border-hairline'
                }`}
              >
                {isCompleted && !isCurrent && <Check className="w-3 h-3" />}
                <span>{cs.label}</span>
              </div>
              {idx < CAREER_STAGES.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5 text-ink-faint shrink-0" />
              )}
            </div>
          );
        })}
      </div>

      {/* Expandable SprintSim AI Assistant (opened from Top Bar button) */}
      {showAiAssistant && (
        <AiAssistantPanel
          roomId={room.id}
          waveNumber={room.activeWaveNumber || 1}
          ticketId={ticket.id}
          ticketKey={ticket.ticketKey}
          filePath={activeFile?.filePath}
          codeSnippet={activeFile ? drafts[activeFile.id] ?? activeFile.currentContent : undefined}
          open={showAiAssistant}
          onOpenChange={setShowAiAssistant}
        />
      )}

      {/* Split-Screen Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT PANEL (~38% -> 5/12 cols): Mission Brief & Interactive Playbook */}
        <div className="lg:col-span-5 bg-surface border border-hairline rounded-xl p-5 space-y-5 lg:max-h-[calc(100vh-170px)] lg:overflow-y-auto">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Mission Brief &amp; How to Do the Work
              </div>
              {playbook && (
                <div className="text-xs text-ink-muted mt-0.5">
                  Guide for <strong className="text-ink">{ROLE_META[playbook.roleType].label}</strong>
                </div>
              )}
            </div>

            {isMentor && !editingPlaybook && (
              <button
                type="button"
                onClick={() => startEditPlaybook(playbook?.roleType || 'BACKEND_DEV')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-hairline text-xs font-medium text-link hover:bg-subtle"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Guide
              </button>
            )}
          </div>

          {ticket.wasRejected && ticket.lastRejectionNote && (
            <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA]">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] mb-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                {ticket.lastRejectionType === 'QA_TESTING'
                  ? `Returned by QA (${ticket.rejectionCount}x)`
                  : `Changes Requested in Review (${ticket.rejectionCount}x)`}
              </div>
              <p className="text-xs text-[#7F1D1D] leading-relaxed whitespace-pre-line">
                {ticket.lastRejectionNote}
              </p>
            </div>
          )}

          {editingPlaybook ? (
            <form onSubmit={handleSavePlaybook} className="space-y-4 p-4 rounded-lg bg-inset border border-hairline">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  Role Playbook to Customize
                </label>
                <select
                  value={editPbRole}
                  onChange={(e) => startEditPlaybook(e.target.value as EngineeringRole)}
                  className="w-full px-3 py-1.5 text-xs border rounded-lg"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">Task Description</label>
                <textarea
                  rows={3}
                  required
                  value={editPbDesc}
                  onChange={(e) => setEditPbDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs border rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-ink-secondary">Steps</label>
                {editPbSteps.map((s, idx) => (
                  <div key={s.id} className="p-2.5 rounded-lg border border-hairline bg-surface space-y-2">
                    <input
                      type="text"
                      required
                      value={s.title}
                      onChange={(e) => {
                        const next = [...editPbSteps];
                        next[idx] = { ...s, title: e.target.value };
                        setEditPbSteps(next);
                      }}
                      placeholder={`Step ${idx + 1} title`}
                      className="w-full px-2.5 py-1 text-xs font-medium border rounded"
                    />
                    <textarea
                      rows={2}
                      required
                      value={s.instruction}
                      onChange={(e) => {
                        const next = [...editPbSteps];
                        next[idx] = { ...s, instruction: e.target.value };
                        setEditPbSteps(next);
                      }}
                      placeholder="Step instruction"
                      className="w-full px-2.5 py-1 text-xs border rounded"
                    />
                    <input
                      type="text"
                      value={s.hint || ''}
                      onChange={(e) => {
                        const next = [...editPbSteps];
                        next[idx] = { ...s, hint: e.target.value };
                        setEditPbSteps(next);
                      }}
                      placeholder="Optional beginner hint"
                      className="w-full px-2.5 py-1 text-[11px] border rounded"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">Definition of Done</label>
                <textarea
                  rows={2}
                  required
                  value={editPbDod}
                  onChange={(e) => setEditPbDod(e.target.value)}
                  className="w-full px-3 py-2 text-xs border rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPlaybook(false)}
                  className="px-3 py-1.5 rounded-lg border border-hairline text-xs text-ink-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPb}
                  className="btn-primary px-3 py-1.5 rounded-lg text-xs font-medium"
                >
                  {savingPb ? 'Saving...' : 'Save Guide'}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* 1. Briefing Card & Acceptance Criteria */}
              <div className="space-y-2.5 p-3.5 rounded-lg bg-inset border border-hairline">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  1. Mission Briefing
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {playbook?.description || ticket.userStory}
                </p>

                {acLines.length > 0 && (
                  <div className="pt-2 border-t border-hairline space-y-1.5">
                    <div className="text-[11px] font-semibold text-ink">Acceptance Criteria</div>
                    <ul className="space-y-1 pl-4 list-disc text-xs text-ink-secondary">
                      {acLines.map((line, i) => (
                        <li key={i} className="leading-relaxed">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {ticket.targetFiles && ticket.targetFiles.length > 0 && (
                  <div className="pt-2 border-t border-hairline flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-ink-muted">Target files:</span>
                    {ticket.targetFiles.map((tf) => (
                      <span
                        key={tf}
                        className="px-2 py-0.5 rounded bg-surface border border-hairline font-mono text-[10px] text-ink"
                      >
                        {tf}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Sequential Tasks (How to Do the Work) */}
              {playbook && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-ink">2. Sequential Lab Tasks</h2>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {
                        playbook.steps.filter(
                          (s) => Boolean(completedSteps[`${playbook.roleType}:${s.id}`])
                        ).length
                      }
                      /{playbook.steps.length} done
                    </span>
                  </div>

                  {reactiveState && reactiveState.regressionWarnings.length > 0 && (
                    <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] space-y-1">
                      <div className="text-[11px] font-semibold text-[#B45309] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Regression Detected — Submit Blocked
                      </div>
                      {reactiveState.regressionWarnings.map((w, idx) => (
                        <div key={idx} className="text-[11px] text-[#92400E]">
                          • {w}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {playbook.steps.map((step, idx) => {
                      const isChecked = Boolean(completedSteps[`${playbook.roleType}:${step.id}`]);
                      const reactiveStatus = reactiveState?.stepStatuses[step.id];
                      const hintOpen = Boolean(openHints[step.id]);
                      const fb = flagFeedback[step.id];
                      return (
                        <div
                          key={step.id}
                          className={`p-3 rounded-lg border transition-colors ${
                            reactiveStatus === 'NEEDS_FIX'
                              ? 'border-[#FDE68A] bg-[#FFFBEB]/60'
                              : reactiveStatus === 'PASSED' || isChecked
                              ? 'border-[#A7F3D0] bg-[#ECFDF5]/40'
                              : reactiveStatus === 'ACTIVE'
                              ? 'border-[#BFDBFE] bg-[#EFF6FF]/40'
                              : 'border-hairline bg-inset'
                          }`}
                        >
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => handleToggleStep(step.id, playbook.roleType, e.target.checked)}
                              className="mt-0.5 rounded"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <div
                                  className={`text-xs font-semibold ${
                                    isChecked ? 'line-through text-ink-muted' : 'text-ink'
                                  }`}
                                >
                                  Task {idx + 1}: {step.title}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {reactiveStatus === 'PASSED' && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[10px] font-semibold text-[#047857]">
                                      <CheckCircle2 className="w-2.5 h-2.5" />
                                      PASSED
                                    </span>
                                  )}
                                  {reactiveStatus === 'NEEDS_FIX' && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[10px] font-semibold text-[#B45309]">
                                      <AlertTriangle className="w-2.5 h-2.5" />
                                      NEEDS_FIX
                                    </span>
                                  )}
                                  {reactiveStatus === 'ACTIVE' && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[10px] font-semibold text-[#1D4ED8]">
                                      ACTIVE
                                    </span>
                                  )}
                                  {reactiveStatus === 'LOCKED' && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface border border-hairline text-[10px] font-medium text-ink-muted">
                                      <Lock className="w-2.5 h-2.5" />
                                      LOCKED
                                    </span>
                                  )}
                                  {step.verifyType && !reactiveStatus && (
                                    <span className="px-1.5 py-0.5 rounded bg-surface border border-hairline text-[10px] font-medium text-ink-muted">
                                      {step.verifyType === 'FLAG'
                                        ? 'Flag Proof'
                                        : step.verifyType === 'QUICK_CHECK'
                                        ? 'Code Check'
                                        : step.verifyType === 'PR_DIFF'
                                        ? 'PR Review'
                                        : step.verifyType === 'BUG_REPORT'
                                        ? 'QA Verify'
                                        : 'Task'}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                                {step.instruction}
                              </p>
                              {reactiveStatus === 'NEEDS_FIX' &&
                                reactiveState &&
                                reactiveState.regressionWarnings.length > 0 && (
                                  <div className="mt-1.5 text-[11px] font-medium text-[#B45309]">
                                    Fix required: {reactiveState.regressionWarnings[0]}
                                  </div>
                                )}
                            </div>
                          </label>

                          {step.verifyType === 'FLAG' && !isChecked && (
                            <div className="mt-2.5 pl-6 space-y-1.5">
                              <div className="flex items-center gap-1.5">
                                <div className="relative flex-1">
                                  <Terminal className="w-3 h-3 text-ink-muted absolute left-2.5 top-2" />
                                  <input
                                    type="text"
                                    value={flagInputs[step.id] || ''}
                                    onChange={(e) =>
                                      setFlagInputs((prev) => ({ ...prev, [step.id]: e.target.value }))
                                    }
                                    placeholder="SPR{...}"
                                    className="w-full pl-7 pr-2.5 py-1 text-[11px] font-mono border rounded bg-surface"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={verifyingFlag === step.id}
                                  onClick={() => handleVerifyFlag(step.id, playbook.roleType)}
                                  className="btn-primary px-2.5 py-1 rounded text-[11px] font-medium shrink-0"
                                >
                                  {verifyingFlag === step.id ? 'Checking...' : 'Verify Flag'}
                                </button>
                              </div>
                              {fb && (
                                <div
                                  className={`text-[11px] ${
                                    fb.ok ? 'text-[#047857]' : 'text-[#B91C1C]'
                                  }`}
                                >
                                  {fb.msg}
                                </div>
                              )}
                            </div>
                          )}

                          {step.verifyType === 'QUICK_CHECK' && !isChecked && (
                            <div className="mt-2 pl-6">
                              <button
                                type="button"
                                disabled={runningChecks}
                                onClick={handleRunQuickCheck}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-hairline bg-surface text-[11px] font-medium text-ink hover:bg-subtle"
                              >
                                <Play className="w-3 h-3" />
                                Run Quick Check
                              </button>
                            </div>
                          )}

                          {step.hint && (
                            <div className="mt-2 pl-6">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenHints((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-link hover:underline"
                              >
                                <HelpCircle className="w-3 h-3" />
                                {hintOpen ? 'Hide Hint' : 'Show Hint'}
                                {hintOpen ? (
                                  <ChevronDown className="w-3 h-3" />
                                ) : (
                                  <ChevronRight className="w-3 h-3" />
                                )}
                              </button>
                              {hintOpen && (
                                <div className="mt-1.5 p-2 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#B45309]">
                                  {step.hint}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Definition of Done */}
              {playbook && (
                <div className="p-3.5 rounded-lg bg-[#EFF6FF]/60 border border-[#BFDBFE]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] mb-1">
                    3. Definition of Done
                  </div>
                  <p className="text-xs text-[#1E3A8A] leading-relaxed">{playbook.definitionOfDone}</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* RIGHT PANEL (~62% -> 7/12 cols): Role-Aware Working Area */}
        <div className="lg:col-span-7 bg-surface border border-hairline rounded-xl overflow-hidden flex flex-col">
          {/* Role View Switcher Bar */}
          <div className="px-4 py-2.5 border-b border-hairline bg-inset flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['editor', 'Code Editor', Code2],
                  ['review', 'PR Diff & Review', GitPullRequest],
                  ['qa', 'QA Staging', TestTube2],
                  ['devops', 'Release Console', Rocket],
                  ...(reactiveState ? ([['preview', 'Live Preview', Activity]] as const) : []),
                ] as const
              ).map(([tabKey, label, Icon]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setRightTab(tabKey)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    rightTab === tabKey ? 'btn-primary' : 'text-ink-muted hover:text-ink hover:bg-subtle'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {rightTab === 'editor' && (
              <span className="text-[11px] text-ink-muted">
                {!data.canEditFiles
                  ? ticket.isLocked
                    ? 'Locked (Done)'
                    : 'Read-only (edit in In Progress as assigned Dev)'
                  : activeFile && activeFile.editableByMe === false
                  ? `Read-only (${SCOPE_BADGE_MAP[activeFile.roleScope || 'SHARED'] || activeFile.roleScope} scope)`
                  : saveState === 'saving'
                  ? 'Saving...'
                  : saveState === 'saved'
                  ? 'All changes saved'
                  : saveState === 'error'
                  ? 'Save failed'
                  : 'Auto-save ready'}
              </span>
            )}
          </div>

          {/* VIEW 1: CODE EDITOR (Backend / Frontend Dev) */}
          {rightTab === 'editor' && (
            <div className="flex flex-col">
              <div className="grid grid-cols-1 md:grid-cols-12 border-b border-hairline">
                {/* File Tree Sidebar */}
                <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-hairline bg-inset p-3 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted px-2 pb-1">
                    {room.isSharedRepo ? `Shared Room Repo (${files.length})` : `Project Files (${files.length})`}
                  </div>
                  {files.map((f) => {
                    const scopeLabel = f.roleScope ? SCOPE_BADGE_MAP[f.roleScope] || f.roleScope : null;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFileId(f.id)}
                        className={`w-full px-2.5 py-2 rounded-md text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                          activeFile?.id === f.id
                            ? 'bg-surface border border-hairline font-medium text-ink'
                            : 'text-ink-muted hover:bg-subtle'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate font-mono text-[11px]">{f.filePath}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {f.isTargetFile && (
                            <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[9px] font-semibold">
                              TARGET
                            </span>
                          )}
                          {scopeLabel && (
                            <span className="px-1.5 py-0.5 rounded bg-surface border border-hairline text-[9px] font-medium text-ink-muted">
                              {scopeLabel}
                            </span>
                          )}
                          {f.editableByMe === false && (
                            <Lock className="w-3 h-3 text-ink-faint" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* CodeMirror Editor */}
                <div className="md:col-span-8 min-h-[380px]">
                  {activeFile ? (
                    <CodeMirror
                      value={drafts[activeFile.id] ?? activeFile.currentContent}
                      height="400px"
                      theme={theme === 'dark' ? oneDark : 'light'}
                      extensions={editorExtensions}
                      editable={Boolean(activeFile.editableByMe ?? data.canEditFiles)}
                      onChange={(val) => handleCodeChange(activeFile.id, val)}
                    />
                  ) : (
                    <div className="p-8 text-xs text-ink-muted">No files in this workspace.</div>
                  )}
                </div>
              </div>

              {/* Quick Check & Submit for Review Bar */}
              <div className="p-4 space-y-3 bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={runningChecks}
                      onClick={handleRunQuickCheck}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-inset text-xs font-medium text-ink hover:bg-subtle"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {runningChecks ? 'Checking...' : 'Run Quick Check'}
                    </button>
                  </div>

                  {ticket.stage === 'IN_PROGRESS' && (
                    <TooltipButton
                      size="md"
                      onClick={() => setShowSubmitPr((v) => !v)}
                      disabled={
                        !ticket.permissions.SUBMIT_FOR_REVIEW.allowed ||
                        (reactiveState ? !reactiveState.canSubmitForReview : false)
                      }
                      disabledReason={
                        !ticket.permissions.SUBMIT_FOR_REVIEW.allowed
                          ? ticket.permissions.SUBMIT_FOR_REVIEW.reason
                          : reactiveState && !reactiveState.canSubmitForReview
                          ? reactiveState.regressionWarnings[0] ||
                            'Complete required code checks before submitting for review.'
                          : undefined
                      }
                    >
                      <GitPullRequest className="w-3.5 h-3.5" />
                      Submit for Review
                    </TooltipButton>
                  )}
                </div>

                {quickChecks && (
                  <div className="p-3 rounded-lg border border-hairline bg-inset space-y-2">
                    <div className="text-xs font-semibold text-ink">
                      {quickChecks.allPassed ? 'Quick Check Passed' : 'Quick Check Found Issues'}
                    </div>
                    {quickChecks.checks.map((c, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs">
                        {c.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5">
                          <div>
                            <span className="font-medium text-ink">{c.name}</span>
                            {c.filePath && (
                              <span className="ml-1.5 font-mono text-[10px] text-ink-muted">
                                ({c.filePath}
                                {c.line ? `:${c.line}` : ''})
                              </span>
                            )}
                            <span className="text-ink-muted">: {c.detail}</span>
                          </div>
                          {!c.passed && c.hint && (
                            <div className="text-[11px] text-[#B45309]">Hint: {c.hint}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {showSubmitPr && ticket.permissions.SUBMIT_FOR_REVIEW.allowed && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleTransition('SUBMIT_FOR_REVIEW', {
                        prLink: externalPrUrl.trim() || undefined,
                        useInternalSnapshot: !externalPrUrl.trim(),
                        prSummary,
                      });
                    }}
                    className="p-4 rounded-lg border border-hairline bg-inset space-y-3"
                  >
                    <div className="text-xs font-semibold text-ink">
                      Capture Internal PR Snapshot &amp; Submit for Code Review
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink-secondary mb-1">
                        2-Line Change Summary <span className="text-[#B91C1C]">*</span>
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={prSummary}
                        onChange={(e) => setPrSummary(e.target.value)}
                        placeholder={
                          'Line 1: Implemented the required logic and edge-case validation.\nLine 2: Verified with Run Quick Check and reviewed acceptance criteria.'
                        }
                        className="w-full px-3 py-2 text-xs border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink-secondary mb-1">
                        External GitHub PR URL (Optional — leave blank to capture internal diff snapshot)
                      </label>
                      <input
                        type="url"
                        value={externalPrUrl}
                        onChange={(e) => setExternalPrUrl(e.target.value)}
                        placeholder="https://github.com/..."
                        className="w-full px-3 py-1.5 text-xs border rounded-lg"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSubmitPr(false)}
                        className="px-3 py-1.5 rounded-lg border border-hairline text-xs text-ink-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submittingTransition}
                        className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-medium"
                      >
                        {submittingTransition ? 'Submitting...' : 'Confirm & Submit PR'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: DIFF & INLINE PR REVIEW (Tech Lead) */}
          {rightTab === 'review' && (
            <div className="p-5 space-y-4">
              {ticket.originalAuthorId === user.id && data.activeRole === 'TECH_LEAD' && !room.isSoloStudentRoom && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-2 text-xs text-[#B91C1C]">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Self-approval blocked:</strong> You are the original author of {ticket.ticketKey}. Even after rotating to Tech Lead, you cannot approve or review your own PR.
                  </span>
                </div>
              )}

              {ticket.originalAuthorId === user.id && data.activeRole === 'TECH_LEAD' && room.isSoloStudentRoom && (
                <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-start gap-2 text-xs text-[#1D4ED8]">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Solo Rotation Mode:</strong> You are the sole engineer in this room, so you can review and approve {ticket.ticketKey} after rotating to Tech Lead.
                  </span>
                </div>
              )}

              {latestSnapshot ? (
                <div className="p-3.5 rounded-lg bg-inset border border-hairline text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">
                      PR Snapshot by {latestSnapshot.submittedByName}
                    </span>
                    <span className="text-ink-muted tabular-nums">
                      {formatDateTime(latestSnapshot.createdAt)}
                    </span>
                  </div>
                  <p className="text-ink-secondary whitespace-pre-line">{latestSnapshot.summary}</p>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-inset border border-hairline text-xs text-ink-muted">
                  No frozen PR snapshot submitted yet. Showing live comparison against initial starter code.
                </div>
              )}

              {/* Unified Line-by-Line Diff Viewer */}
              <div className="space-y-4">
                {diffFiles.map((df) => {
                  const diffLines = buildLineDiff(df.before, df.after);
                  return (
                    <div key={df.file_path} className="border border-hairline rounded-lg overflow-hidden">
                      <div className="px-3.5 py-2 bg-inset border-b border-hairline flex items-center justify-between text-xs">
                        <span className="font-mono font-medium text-ink">{df.file_path}</span>
                        {data.canReviewInline && (
                          <span className="text-[11px] text-ink-muted">Click any line number to comment</span>
                        )}
                      </div>

                      <div className="font-mono text-[11px] divide-y divide-hairline/40 max-h-[360px] overflow-y-auto">
                        {diffLines.map((dl, idx) => {
                          const lineComments = reviewComments.filter(
                            (c) => c.filePath === df.file_path && c.lineNumber === dl.lineNumber
                          );
                          const isAddingHere =
                            activeCommentLine?.filePath === df.file_path &&
                            activeCommentLine?.lineNumber === dl.lineNumber;

                          return (
                            <div key={`${df.file_path}-${idx}`}>
                              <div
                                className={`flex items-stretch ${
                                  dl.type === 'add'
                                    ? 'bg-[#ECFDF5] text-[#047857]'
                                    : dl.type === 'del'
                                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                    : 'bg-surface text-ink-secondary'
                                }`}
                              >
                                <button
                                  type="button"
                                  disabled={!data.canReviewInline}
                                  onClick={() => {
                                    if (data.canReviewInline) {
                                      setActiveCommentLine({
                                        filePath: df.file_path,
                                        lineNumber: dl.lineNumber,
                                      });
                                    }
                                  }}
                                  title={
                                    data.canReviewInline ? `Add inline comment on line ${dl.lineNumber}` : undefined
                                  }
                                  className={`w-11 px-2 py-0.5 text-right select-none border-r border-hairline shrink-0 tabular-nums ${
                                    data.canReviewInline ? 'hover:bg-subtle hover:text-link' : 'opacity-70'
                                  }`}
                                >
                                  {dl.lineNumber}
                                </button>
                                <span className="w-5 text-center select-none py-0.5 shrink-0">
                                  {dl.type === 'add' ? '+' : dl.type === 'del' ? '-' : ' '}
                                </span>
                                <pre className="py-0.5 pr-3 whitespace-pre-wrap break-all flex-1">{dl.text}</pre>
                              </div>

                              {/* Inline Review Comments */}
                              {lineComments.map((rc) => (
                                <div
                                  key={rc.id}
                                  className="px-4 py-2.5 bg-[#FFFBEB] border-y border-[#FDE68A] font-sans text-xs flex items-start justify-between gap-3"
                                >
                                  <div>
                                    <span className="font-semibold text-[#B45309]">{rc.authorName}</span>
                                    <span className="text-[11px] text-ink-muted ml-2">
                                      Line {rc.lineNumber}
                                    </span>
                                    <p className="text-ink mt-0.5">{rc.comment}</p>
                                  </div>
                                  <span className="text-[11px] text-ink-muted shrink-0">
                                    {formatDateTime(rc.createdAt)}
                                  </span>
                                </div>
                              ))}

                              {isAddingHere && (
                                <form
                                  onSubmit={handlePostInlineComment}
                                  className="p-3 bg-inset border-y border-hairline font-sans space-y-2"
                                >
                                  <div className="text-xs font-medium text-ink flex items-center gap-1.5">
                                    <MessageSquarePlus className="w-3.5 h-3.5 text-link" />
                                    Comment on {df.file_path} line {dl.lineNumber}
                                  </div>
                                  <textarea
                                    rows={2}
                                    required
                                    value={inlineCommentText}
                                    onChange={(e) => setInlineCommentText(e.target.value)}
                                    placeholder="Leave a specific code review note..."
                                    className="w-full px-3 py-1.5 text-xs border rounded-lg"
                                  />
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setActiveCommentLine(null)}
                                      className="px-2.5 py-1 rounded border border-hairline text-xs text-ink-muted"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="submit"
                                      disabled={postingInline}
                                      className="btn-primary px-3 py-1 rounded text-xs font-medium"
                                    >
                                      {postingInline ? 'Posting...' : 'Post Comment'}
                                    </button>
                                  </div>
                                </form>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tech Lead Gate Buttons */}
              {ticket.stage === 'CODE_REVIEW' && (
                <div className="pt-2 border-t border-hairline space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <TooltipButton
                      size="md"
                      onClick={() => handleTransition('APPROVE_PR')}
                      disabled={!ticket.permissions.APPROVE_PR.allowed || submittingTransition}
                      disabledReason={ticket.permissions.APPROVE_PR.reason}
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve PR
                    </TooltipButton>

                    <TooltipButton
                      size="md"
                      variant="danger"
                      onClick={() => setShowRequestChanges((v) => !v)}
                      disabled={!ticket.permissions.REQUEST_CHANGES.allowed || submittingTransition}
                      disabledReason={ticket.permissions.REQUEST_CHANGES.reason}
                    >
                      Request Changes
                    </TooltipButton>
                  </div>

                  {showRequestChanges && ticket.permissions.REQUEST_CHANGES.allowed && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleTransition('REQUEST_CHANGES', { reviewComment: rejectReviewComment });
                      }}
                      className="p-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2]/60 space-y-3"
                    >
                      <label className="block text-xs font-semibold text-[#B91C1C]">
                        Mandatory Review Comment (returns ticket to In Progress)
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={rejectReviewComment}
                        onChange={(e) => setRejectReviewComment(e.target.value)}
                        placeholder="Specify exact fixes required before re-submission..."
                        className="w-full px-3 py-2 text-xs border rounded-lg"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowRequestChanges(false)}
                          className="px-3 py-1.5 rounded border border-hairline bg-surface text-xs text-ink-muted"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingTransition}
                          className="px-3.5 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-medium"
                        >
                          Confirm Request Changes
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: QA STAGING VERIFICATION & BUG FORM */}
          {rightTab === 'qa' && (
            <div className="p-5 space-y-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
                  Acceptance Criteria Verification Checklist
                </h3>
                <div className="border border-hairline rounded-lg divide-y divide-hairline">
                  {acLines.map((line, idx) => (
                    <label
                      key={idx}
                      className="px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-ink cursor-pointer hover:bg-inset"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(checkedAc[idx])}
                        onChange={(e) => setCheckedAc((p) => ({ ...p, [idx]: e.target.checked }))}
                        className="mt-0.5 rounded"
                      />
                      <span>{line}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Staging Test Case Runner */}
              <div className="p-4 rounded-lg border border-hairline bg-inset space-y-3">
                <div className="text-xs font-semibold text-ink">Sandboxed Staging Test Runner</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={qaScenarioInput}
                    onChange={(e) => setQaScenarioInput(e.target.value)}
                    placeholder="Test scenario input (e.g. currency=JPY, amount=1000)"
                    className="flex-1 px-3 py-1.5 text-xs border rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleRunQaScenario}
                    className="btn-primary px-3.5 py-1.5 rounded-lg text-xs font-medium shrink-0"
                  >
                    Run Staging Check
                  </button>
                </div>
                {qaScenarioResult && (
                  <div
                    className={`p-3 rounded-lg text-xs ${
                      qaScenarioResult.ok
                        ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                        : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                    }`}
                  >
                    {qaScenarioResult.output}
                  </div>
                )}
              </div>

              {ticket.stage === 'QA_TESTING' && (
                <div className="pt-2 border-t border-hairline space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <TooltipButton
                      size="md"
                      onClick={() => handleTransition('PASS_QA')}
                      disabled={!ticket.permissions.PASS_QA.allowed || submittingTransition}
                      disabledReason={ticket.permissions.PASS_QA.reason}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Pass QA
                    </TooltipButton>

                    <TooltipButton
                      size="md"
                      variant="danger"
                      onClick={() => setShowBugModal((v) => !v)}
                      disabled={!ticket.permissions.REJECT_QA.allowed || submittingTransition}
                      disabledReason={ticket.permissions.REJECT_QA.reason}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Reject / File Bug
                    </TooltipButton>
                  </div>

                  {showBugModal && ticket.permissions.REJECT_QA.allowed && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleTransition('REJECT_QA', { stepsToReproduce, expectedVsActual });
                      }}
                      className="p-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2]/60 space-y-3"
                    >
                      <div className="text-xs font-semibold text-[#B91C1C]">
                        File QA Bug Report (returns ticket to In Progress)
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-ink-secondary mb-1">
                          Steps to Reproduce <span className="text-[#B91C1C]">*</span>
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={stepsToReproduce}
                          onChange={(e) => setStepsToReproduce(e.target.value)}
                          placeholder="1. Send request with edge-case input..."
                          className="w-full px-3 py-1.5 text-xs border rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-ink-secondary mb-1">
                          Expected vs. Actual Behavior <span className="text-[#B91C1C]">*</span>
                        </label>
                        <textarea
                          rows={2}
                          required
                          value={expectedVsActual}
                          onChange={(e) => setExpectedVsActual(e.target.value)}
                          placeholder="Expected: ... | Actual: ..."
                          className="w-full px-3 py-1.5 text-xs border rounded-lg"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowBugModal(false)}
                          className="px-3 py-1.5 rounded border border-hairline bg-surface text-xs text-ink-muted"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingTransition}
                          className="px-3.5 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-medium"
                        >
                          Submit Bug Rejection
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VIEW 4: DEVOPS RELEASE CONSOLE */}
          {rightTab === 'devops' && (
            <div className="p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg border border-hairline bg-inset flex items-center gap-3">
                  <ShieldCheck className="w-5 h-5 text-[#047857]" />
                  <div>
                    <div className="text-xs font-semibold text-ink">CI Build Status</div>
                    <div className="text-[11px] text-[#047857]">
                      {files.length} workspace file(s) staged &amp; snapshot verified
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-hairline bg-inset flex items-center gap-3">
                  <CheckCircle2
                    className={`w-5 h-5 ${
                      ticket.stage === 'READY_FOR_RELEASE' || ticket.stage === 'DONE'
                        ? 'text-[#047857]'
                        : 'text-ink-faint'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-semibold text-ink">QA Gate Status</div>
                    <div className="text-[11px] text-ink-muted">
                      {ticket.stage === 'READY_FOR_RELEASE' || ticket.stage === 'DONE'
                        ? 'Passed QA Testing'
                        : `Currently in ${ticket.stage}`}
                    </div>
                  </div>
                </div>
              </div>

              {ticket.isLocked ? (
                <div className="p-4 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#047857] space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Shipped &amp; Permanently Locked
                  </div>
                  <p>{ticket.releaseNotes || 'Deployed and closed in production.'}</p>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleTransition('DEPLOY_CLOSE', {
                      checklist: { ciPassing, envVerified, rollbackReady },
                      releaseNotes,
                    });
                  }}
                  className="space-y-4 p-4 rounded-lg border border-hairline bg-inset"
                >
                  <div className="text-xs font-semibold text-ink">Production Release Checklist (3 Items Required)</div>
                  <label className="flex items-start gap-2.5 text-xs text-ink-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ciPassing}
                      onChange={(e) => setCiPassing(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span>All CI unit &amp; integration tests are green on the PR snapshot.</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-ink-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={envVerified}
                      onChange={(e) => setEnvVerified(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span>Production environment variables, secrets, and database migrations verified.</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-ink-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rollbackReady}
                      onChange={(e) => setRollbackReady(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span>Rollback plan and health monitoring confirmed ready.</span>
                  </label>

                  <div>
                    <label className="block text-xs font-medium text-ink-secondary mb-1">
                      Release Notes
                    </label>
                    <textarea
                      rows={2}
                      value={releaseNotes}
                      onChange={(e) => setReleaseNotes(e.target.value)}
                      placeholder="Deployed release v2.4.1 with zero downtime."
                      className="w-full px-3 py-2 text-xs border rounded-lg"
                    />
                  </div>

                  <TooltipButton
                    size="md"
                    onClick={() =>
                      handleTransition('DEPLOY_CLOSE', {
                        checklist: { ciPassing, envVerified, rollbackReady },
                        releaseNotes,
                      })
                    }
                    disabled={!ticket.permissions.DEPLOY_CLOSE.allowed || submittingTransition}
                    disabledReason={ticket.permissions.DEPLOY_CLOSE.reason}
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    Deploy &amp; Close Ticket
                  </TooltipButton>
                </form>
              )}
            </div>
          )}

          {/* VIEW 5: CIVICFLOW AI LIVE PREVIEW */}
          {rightTab === 'preview' && reactiveState && (
            <div className="p-5 space-y-5">
              {/* Status Header */}
              <div className="p-4 rounded-lg border border-hairline bg-inset flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    CivicFlow AI Runtime Preview (Updated on Auto-Save)
                  </div>
                  <div className="text-xs text-ink-secondary mt-0.5">
                    Evaluated live from your saved room repository without polling.
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                      reactiveState.preview.systemBanner === 'OPERATIONAL'
                        ? 'bg-[#ECFDF5] text-[#047857]'
                        : reactiveState.preview.systemBanner === 'PARTIAL'
                        ? 'bg-[#FFFBEB] text-[#B45309]'
                        : 'bg-[#FEF2F2] text-[#B91C1C]'
                    }`}
                  >
                    {reactiveState.preview.systemBanner}
                  </span>

                  {!reactiveState.preview.legacyRouteRemoved && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[11px] font-medium text-[#B91C1C]">
                      <AlertTriangle className="w-3 h-3" />
                      Deprecated /api/v1/legacy-tickets active
                    </span>
                  )}
                </div>
              </div>

              {/* Citizen Grievance Simulator */}
              <div className="p-4 rounded-lg border border-hairline bg-surface space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-ink">
                    Citizen Grievance Simulator (POST /api/v2/grievances)
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      reactiveState.preview.wardValidationActive
                        ? 'bg-[#ECFDF5] text-[#047857]'
                        : 'bg-[#FEF2F2] text-[#B91C1C]'
                    }`}
                  >
                    {reactiveState.preview.wardValidationActive ? 'Ward Guard Active' : 'Ward Guard Missing'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={simText}
                    onChange={(e) => setSimText(e.target.value)}
                    placeholder="Complaint text"
                    className="sm:col-span-6 px-3 py-1.5 text-xs border rounded-lg"
                  />
                  <input
                    type="number"
                    value={simWardId}
                    onChange={(e) => setSimWardId(Number(e.target.value))}
                    placeholder="ward_id"
                    className="sm:col-span-2 px-3 py-1.5 text-xs border rounded-lg tabular-nums"
                  />
                  <select
                    value={simSeverity}
                    onChange={(e) =>
                      setSimSeverity(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL')
                    }
                    className="sm:col-span-2 px-2 py-1.5 text-xs border rounded-lg"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const badWard = !Number.isInteger(simWardId) || simWardId <= 0;
                      const badText = !simText.trim();
                      if (badWard && !reactiveState.preview.wardValidationActive) {
                        setSimResult({
                          status: 201,
                          label: `201 Created (BUG) — Accepted invalid ward_id=${simWardId} because app/routes.py has no ward_id <= 0 guard yet.`,
                          ok: false,
                        });
                      } else if (badWard || badText) {
                        setSimResult({
                          status: 400,
                          label: `400 Bad Request (Guarded) — Rejected invalid payload (ward_id=${simWardId}).`,
                          ok: true,
                        });
                      } else {
                        setSimResult({
                          status: 201,
                          label: `201 Created — Valid grievance accepted for Ward ${simWardId} (${simSeverity}).`,
                          ok: true,
                        });
                      }
                    }}
                    className="sm:col-span-2 btn-primary px-3 py-1.5 rounded-lg text-xs font-medium"
                  >
                    Simulate
                  </button>
                </div>

                {simResult && (
                  <div
                    className={`p-3 rounded-lg text-xs border ${
                      simResult.ok
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                    }`}
                  >
                    <strong>HTTP {simResult.status}:</strong> {simResult.label}
                  </div>
                )}
              </div>

              {/* CSV Cleaning Preview */}
              <div className="p-4 rounded-lg border border-hairline bg-surface space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <h3 className="font-semibold text-ink">CSV Cleaning Pipeline Preview (app/cleaning.py)</h3>
                  <span className="font-semibold text-ink tabular-nums">
                    {reactiveState.preview.csvCleanScore}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-subtle overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] transition-all"
                    style={{ width: `${reactiveState.preview.csvCleanScore}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {[
                    ['.copy() Safe Frame', reactiveState.preview.csvUsesCopy],
                    ['drop_duplicates()', reactiveState.preview.csvDeduplicated],
                    ['pd.to_datetime()', reactiveState.preview.csvTimestampParsed],
                  ].map(([label, ok]) => (
                    <span
                      key={String(label)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium ${
                        ok
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                          : 'bg-inset border-hairline text-ink-muted'
                      }`}
                    >
                      {ok ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Officer Triage Card */}
              <div className="p-4 rounded-lg border border-hairline bg-surface space-y-3">
                <h3 className="text-xs font-semibold text-ink">
                  Officer Triage &amp; Summarizer Preview (app/classifier.py + app/summarizer.py)
                </h3>
                {reactiveState.preview.classifierReady && reactiveState.preview.summarizerJsonGuarded ? (
                  <div className="p-3.5 rounded-lg bg-[#ECFDF5]/60 border border-[#A7F3D0] space-y-1.5 text-xs">
                    <div className="font-semibold text-[#047857]">
                      TF-IDF + LogisticRegression &amp; JSON Fallback Active
                    </div>
                    <div className="text-ink">
                      <strong>Citizen Line:</strong> Your Water issue in Ward 4 (HIGH) has been logged for municipal dispatch.
                    </div>
                    <div className="text-ink-secondary font-mono text-[11px]">
                      <strong>Officer Line:</strong> [HIGH] Ward 4 / Water: Broken water main on Oak Street (schema-validated)
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309] space-y-1">
                    <div className="font-semibold">Stub Mode Active — Complete ML &amp; AI Modules</div>
                    {!reactiveState.preview.classifierReady && (
                      <div>
                        • <code>app/classifier.py</code>: Fit <code>TfidfVectorizer</code> + <code>LogisticRegression</code> in <code>train_baseline()</code>.
                      </div>
                    )}
                    {!reactiveState.preview.summarizerJsonGuarded && (
                      <div>
                        • <code>app/summarizer.py</code>: Add <code>try/except</code> timeout guard calling <code>validate_summary_schema()</code> and <code>deterministic_fallback()</code>.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
