import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronRight,
  Code2,
  ExternalLink,
  FileText,
  FlaskConical,
  Loader2,
  PanelBottomClose,
  PanelBottomOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  RefreshCw,
  Terminal,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { LabExerciseStatus, LabGateCheck, LabProgressEntry, LabVscodeStatus, User } from '../types';
import { AiAssistantPanel } from './AiAssistantPanel';

interface VirtualLabViewProps {
  roomId: string;
  activeWaveNumber: number;
  user: User;
  onOpenAiWithQuestion?: (question: string) => void;
}

interface SubExerciseSpec {
  id: string;
  key: string;
  shortLabel: string;
  title: string;
  objective: string;
  rationale: string;
  acceptanceCriteria: string[];
  commands: string[];
}

const DAY_EXERCISES: SubExerciseSpec[] = [
  {
    id: '1.1',
    key: 'env_setup',
    shortLabel: '1.1 Environment Setup',
    title: '1.1 Environment Setup',
    objective:
      'Verify your isolated Python 3 workspace, inspect README.md and fixtures/sample_grievances.csv, and confirm the Python interpreter runs cleanly in the VS Code terminal.',
    rationale:
      'Every production sprint begins with a reproducible local environment. Verifying Python, fixtures, and read-only contracts early prevents "works on my machine" failures.',
    acceptanceCriteria: [
      'Workspace contains starter.py, README.md, and fixtures/sample_grievances.csv.',
      'python3 --version executes cleanly inside the VS Code integrated terminal.',
      'fixtures/sample_grievances.csv is treated as read-only input.',
    ],
    commands: ['python3 --version', 'ls -la', 'cat fixtures/sample_grievances.csv'],
  },
  {
    id: '1.2',
    key: 'project_scaffolding',
    shortLabel: '1.2 Project Scaffolding',
    title: '1.2 Project Scaffolding',
    objective:
      'Open starter.py in the VS Code editor and implement init_project_spec() to return the validated CivicFlow project specification dictionary.',
    rationale:
      'Structured project metadata (slug naming, semantic version 0.1.0, standard src/data/tests folders, and secret exclusions) enforces consistent repo hygiene across the squad.',
    acceptanceCriteria: [
      'Return dict with exact keys: name, version, folders, read_only.',
      'name is a lowercase hyphenated slug >= 3 chars (e.g. "civicflow-lab").',
      'version equals "0.1.0".',
      'folders includes "src", "data", and "tests" (lowercase, no spaces).',
      'read_only includes "README.md" and "sample_grievances.csv".',
      'Forbidden names (passwords.txt, temp.tmp, .env) never appear.',
    ],
    commands: ['python3 starter.py'],
  },
  {
    id: '1.3',
    key: 'git_init',
    shortLabel: '1.3 Git Initialization',
    title: '1.3 Git Initialization',
    objective:
      'Initialize a Git repository in your lab workspace and inspect Source Control in VS Code so your scaffolding changes are tracked cleanly.',
    rationale:
      'SprintSim enforces PR-based peer review and clean commit history. Initializing Git early ensures you can diff changes and avoid committing secrets.',
    acceptanceCriteria: [
      'Run git init in the VS Code integrated terminal.',
      'Verify .git directory exists in the workspace root.',
      'Stage starter.py without committing forbidden files (.env, passwords.txt).',
    ],
    commands: ['git init', 'git status'],
  },
  {
    id: '1.4',
    key: 'core_build_tests',
    shortLabel: '1.4 Core Build & Tests',
    title: '1.4 Core Build & Tests',
    objective:
      'Run the automated Day 01 verification gate against your saved VS Code workspace and confirm all 6 specification checks pass with a 20/20 score.',
    rationale:
      'Automated gate checks simulate CI/CD pipelines: every check must pass deterministically before a ticket can advance to Code Review.',
    acceptanceCriteria: [
      'Save starter.py in VS Code (Ctrl+S or Auto Save).',
      'Click "Run & Evaluate Test Cases" in the evaluation dock.',
      'All 6 checks in test_gate.py report PASS and score reaches 20/20.',
    ],
    commands: ['python3 test_gate.py'],
  },
];

const MARKS_TOTAL = 20;

export function VirtualLabView({ roomId, activeWaveNumber, user }: VirtualLabViewProps) {
  const dayNumber = activeWaveNumber || 1;
  const moduleId = `DAY_${String(dayNumber).padStart(2, '0')}_PROJECT_INIT`;

  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [specOpen, setSpecOpen] = useState(true);
  const [evalOpen, setEvalOpen] = useState(true);
  const [evalTab, setEvalTab] = useState<'tests' | 'ai'>('tests');
  const [showRawOutput, setShowRawOutput] = useState(false);

  const [vscodeStatus, setVscodeStatus] = useState<LabVscodeStatus | null>(null);
  const [vscodeLoading, setVscodeLoading] = useState(true);
  const [iframeNonce, setIframeNonce] = useState(0);

  const [fixtures, setFixtures] = useState<Record<string, string>>({});
  const [starterPreview, setStarterPreview] = useState('');

  const [running, setRunning] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [passed, setPassed] = useState(false);
  const [score, setScore] = useState(0);
  const [checks, setChecks] = useState<LabGateCheck[]>([]);
  const [exercises, setExercises] = useState<LabExerciseStatus[]>([]);
  const [rawOutput, setRawOutput] = useState('');

  const vscodeIframeUrl = useMemo(
    () => `/api/vscode/${encodeURIComponent(roomId)}/${dayNumber}/`,
    [roomId, dayNumber]
  );

  const loadLabState = useCallback(async () => {
    setVscodeLoading(true);
    try {
      const [contentRes, progressRes, vscodeRes] = await Promise.all([
        api.rooms.getLabContent(roomId, dayNumber).catch(() => null),
        api.rooms.labProgressMy(roomId).catch(() => null),
        api.rooms.getLabVscodeStatus(roomId, dayNumber, true).catch(() => null),
      ]);

      if (contentRes) {
        setFixtures(contentRes.fixtures || {});
        setStarterPreview(contentRes.starterCode || '');
      }

      if (progressRes?.labProgress) {
        const entry = progressRes.labProgress.find((p: LabProgressEntry & { day_number?: number; module_key?: string; best_score?: number }) => {
          const dn = p.dayNumber ?? p.day_number;
          const mk = p.moduleKey ?? p.module_key;
          return dn === dayNumber && mk === moduleId;
        });
        if (entry) {
          const e = entry as LabProgressEntry & { best_score?: number };
          setScore(e.bestScore ?? e.best_score ?? 0);
          setPassed(e.status === 'CLEARED');
        }
      }

      if (vscodeRes) {
        setVscodeStatus(vscodeRes);
      }
    } finally {
      setVscodeLoading(false);
    }
  }, [roomId, dayNumber, moduleId]);

  useEffect(() => {
    loadLabState();
  }, [loadLabState]);

  async function handleRunEvaluation() {
    setRunning(true);
    setGateError(null);
    setEvalOpen(true);
    setEvalTab('tests');

    try {
      const res = await api.rooms.runLabGate(roomId, dayNumber);
      setPassed(res.passed);
      setScore(res.score ?? 0);
      setChecks(res.checks || []);
      setExercises(res.exercises || []);
      setRawOutput(res.output || '');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Failed to evaluate workspace.');
    } finally {
      setRunning(false);
    }
  }

  function handleNextExercise() {
    if (activeStepIdx < DAY_EXERCISES.length - 1) {
      setActiveStepIdx((i) => i + 1);
    } else {
      handleRunEvaluation();
    }
  }

  function handleRefreshIde() {
    setIframeNonce((n) => n + 1);
    api.rooms
      .getLabVscodeStatus(roomId, dayNumber, true)
      .then((res) => setVscodeStatus(res))
      .catch(() => {});
  }

  const activeExercise = DAY_EXERCISES[activeStepIdx] || DAY_EXERCISES[0];

  const completedStepsCount = useMemo(() => {
    if (exercises.length > 0) {
      return exercises.filter((e) => e.completed).length;
    }
    return passed ? DAY_EXERCISES.length : 0;
  }, [exercises, passed]);

  const completionPercent = Math.round((completedStepsCount / DAY_EXERCISES.length) * 100);

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] lg:h-screen bg-[#0B1120] text-slate-100 overflow-hidden">
      {/* iamneo / NeoColab Sequential Top Bar */}
      <header className="shrink-0 bg-[#0F172A] border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-mono font-semibold">
            <Code2 className="w-3.5 h-3.5" />
            {moduleId}
          </span>

          {/* Sequential Exercise Stepper */}
          <nav aria-label="Sequential exercises" className="hidden md:flex items-center gap-1">
            {DAY_EXERCISES.map((step, idx) => {
              const statusObj = exercises.find((e) => e.id === step.id);
              const isDone = statusObj?.completed ?? (passed && idx === DAY_EXERCISES.length - 1);
              const isActive = idx === activeStepIdx;
              return (
                <div key={step.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setActiveStepIdx(idx)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : isDone
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-slate-900/60 text-[10px] flex items-center justify-center tabular-nums">
                        {idx + 1}
                      </span>
                    )}
                    <span className="truncate max-w-[140px]">{step.shortLabel}</span>
                  </button>
                  {idx < DAY_EXERCISES.length - 1 && (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-600 mx-0.5 shrink-0" />
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Completion Percentage + Next Exercise */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800">
            <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
            <span className="text-[11px] font-semibold tabular-nums text-slate-300">
              {completionPercent}%
            </span>
          </div>

          <span
            className={`px-2.5 py-1 rounded-md text-xs font-semibold tabular-nums border ${
              passed
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-900 text-slate-200 border-slate-700'
            }`}
          >
            Score: {score}/{MARKS_TOTAL}
          </span>

          <button
            type="button"
            onClick={handleNextExercise}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <span>
              {activeStepIdx < DAY_EXERCISES.length - 1 ? 'Next Exercise' : 'Evaluate Final'}
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Collapsible Drawer: Problem Spec */}
        {specOpen && (
          <aside className="w-80 xl:w-96 shrink-0 bg-[#0F172A] border-r border-slate-800 flex flex-col min-h-0">
            <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                <span>Problem Spec</span>
              </div>
              <button
                type="button"
                onClick={() => setSpecOpen(false)}
                title="Collapse Problem Spec"
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* Mobile Stepper */}
              <div className="flex md:hidden flex-wrap gap-1.5">
                {DAY_EXERCISES.map((step, idx) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setActiveStepIdx(idx)}
                    className={`px-2 py-1 rounded text-[11px] font-medium ${
                      idx === activeStepIdx
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {step.id}
                  </button>
                ))}
              </div>

              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-400 mb-1">
                  Active Exercise
                </div>
                <h2 className="text-sm font-bold text-white">{activeExercise.title}</h2>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-200">Objective</div>
                <p className="text-slate-300 leading-relaxed">{activeExercise.objective}</p>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-200">Engineering Rationale</div>
                <p className="text-slate-400 leading-relaxed">{activeExercise.rationale}</p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-200">Acceptance Criteria</div>
                <ul className="space-y-1.5">
                  {activeExercise.acceptanceCriteria.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-slate-300 bg-slate-900/60 border border-slate-800/80 rounded-md px-2.5 py-2"
                    >
                      <span className="w-4 h-4 rounded-full bg-slate-800 text-slate-300 text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
                  <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Suggested Terminal Commands</span>
                </div>
                <div className="bg-[#090D16] border border-slate-800 rounded-md p-2.5 font-mono text-[11px] text-emerald-300 space-y-1">
                  {activeExercise.commands.map((cmd) => (
                    <div key={cmd}>$ {cmd}</div>
                  ))}
                </div>
              </div>

              {Object.keys(fixtures).length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-200">
                    Read-Only Fixtures
                  </div>
                  {Object.entries(fixtures).map(([fname, fcontent]) => (
                    <details
                      key={fname}
                      className="bg-slate-900/70 border border-slate-800 rounded-md overflow-hidden"
                    >
                      <summary className="px-2.5 py-1.5 text-[11px] font-mono text-slate-300 cursor-pointer hover:bg-slate-800/60">
                        fixtures/{fname}
                      </summary>
                      <pre className="p-2.5 text-[11px] font-mono text-slate-400 overflow-x-auto border-t border-slate-800">
                        {fcontent}
                      </pre>
                    </details>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Center Main Stage (VS Code) + Bottom Test Evaluation Dock */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          {/* Sub-toolbar for IDE controls */}
          <div className="shrink-0 bg-[#111827] border-b border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {!specOpen && (
                <button
                  type="button"
                  onClick={() => setSpecOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium"
                >
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                  <span>Problem Spec</span>
                </button>
              )}

              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    vscodeLoading
                      ? 'bg-amber-400 animate-pulse'
                      : vscodeStatus?.available
                      ? 'bg-emerald-400'
                      : 'bg-rose-400'
                  }`}
                />
                <span className="truncate font-mono">
                  {vscodeStatus?.workspacePath || `workspaces/${roomId}/${user.id}/day_${String(dayNumber).padStart(2, '0')}`}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRefreshIde}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reload IDE</span>
              </button>
              <a
                href={vscodeIframeUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Pop Out</span>
              </a>
              <button
                type="button"
                onClick={() => setEvalOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px]"
              >
                {evalOpen ? (
                  <PanelBottomClose className="w-3.5 h-3.5" />
                ) : (
                  <PanelBottomOpen className="w-3.5 h-3.5" />
                )}
                <span>Evaluation Dock</span>
              </button>
            </div>
          </div>

          {/* Real VS Code Iframe Container */}
          <div className="flex-1 min-h-0 relative bg-[#0D1117]">
            {vscodeLoading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300">
                <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
                <div className="text-xs font-medium">
                  Booting isolated VS Code workspace (code-server)...
                </div>
              </div>
            ) : vscodeStatus && !vscodeStatus.available ? (
              <div className="h-full overflow-y-auto p-6 flex items-center justify-center">
                <div className="max-w-xl w-full bg-[#111827] border border-slate-700 rounded-xl p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-white">
                        VS Code Container Runtime Not Installed Locally
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {vscodeStatus.error ||
                          'code-server is not installed in this local environment. In Docker/Railway production, this pane embeds full VS Code with Python IntelliSense and an integrated bash terminal.'}
                      </p>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#090D16] border border-slate-800 text-[11px] font-mono text-slate-300">
                    Workspace directory: {vscodeStatus.workspacePath}
                  </div>
                  {starterPreview && (
                    <details className="bg-[#090D16] border border-slate-800 rounded-lg overflow-hidden">
                      <summary className="px-3 py-2 text-xs font-mono text-slate-300 cursor-pointer">
                        Preview starter.py in workspace
                      </summary>
                      <pre className="p-3 text-[11px] font-mono text-slate-300 overflow-x-auto border-t border-slate-800">
                        {starterPreview}
                      </pre>
                    </details>
                  )}
                </div>
              </div>
            ) : (
              <iframe
                key={`${vscodeIframeUrl}-${iframeNonce}`}
                src={vscodeIframeUrl}
                title="SprintSim Embedded VS Code Workspace"
                allow="clipboard-read; clipboard-write"
                className="w-full h-full border-0 bg-[#0D1117]"
              />
            )}
          </div>

          {/* Bottom Test Evaluation + Socratic AI Mentor Panel */}
          {evalOpen && (
            <section className="h-64 shrink-0 border-t border-slate-800 bg-[#0F172A] flex flex-col min-h-0">
              <div className="px-3.5 py-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEvalTab('tests')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      evalTab === 'tests'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Test Cases</span>
                    {checks.length > 0 && (
                      <span className="px-1.5 py-0.2 rounded bg-slate-900 text-[10px] tabular-nums">
                        {checks.filter((c) => c.passed).length}/{checks.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setEvalTab('ai')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      evalTab === 'ai'
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5 text-blue-400" />
                    <span>Socratic AI Mentor</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {evalTab === 'tests' && rawOutput && (
                    <button
                      type="button"
                      onClick={() => setShowRawOutput((v) => !v)}
                      className="px-2 py-1 rounded text-[11px] text-slate-300 bg-slate-800 hover:bg-slate-700"
                    >
                      {showRawOutput ? 'Show Table' : 'Raw Output'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleRunEvaluation}
                    disabled={running}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {running ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{running ? 'Evaluating...' : 'Run & Evaluate Test Cases'}</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3">
                {evalTab === 'tests' ? (
                  <div className="space-y-2.5">
                    {gateError && (
                      <div className="px-3 py-2 rounded-md bg-rose-950/60 border border-rose-800 text-xs text-rose-200">
                        {gateError}
                      </div>
                    )}

                    {showRawOutput && rawOutput ? (
                      <pre className="p-3 rounded-lg bg-[#090D16] border border-slate-800 font-mono text-[11px] text-slate-200 whitespace-pre-wrap">
                        {rawOutput}
                      </pre>
                    ) : checks.length > 0 ? (
                      <div className="overflow-x-auto rounded-lg border border-slate-800">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
                            <tr>
                              <th className="px-3 py-2 w-12">#</th>
                              <th className="px-3 py-2 w-24">Status</th>
                              <th className="px-3 py-2">Verification Check</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80 bg-[#090D16]">
                            {checks.map((chk, idx) => (
                              <tr key={chk.id}>
                                <td className="px-3 py-2 font-mono text-slate-400 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-2">
                                  {chk.passed ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">
                                      <CheckCircle2 className="w-3 h-3" />
                                      PASS
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[11px] font-semibold">
                                      <XCircle className="w-3 h-3" />
                                      FAIL
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-slate-200">{chk.detail}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="h-36 flex flex-col items-center justify-center text-center text-xs text-slate-400 gap-1.5">
                        <FlaskConical className="w-5 h-5 text-slate-500" />
                        <span>
                          Edit <code className="text-slate-200">starter.py</code> in VS Code, then click{' '}
                          <strong className="text-slate-200">Run &amp; Evaluate Test Cases</strong>.
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <AiAssistantPanel
                    roomId={roomId}
                    waveNumber={dayNumber}
                    filePath="starter.py"
                    defaultOpen={true}
                    open={true}
                  />
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
