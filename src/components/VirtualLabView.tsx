import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  FileCode,
  FilePlus,
  Files,
  FlaskConical,
  Folder,
  FolderPlus,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { EditorView, basicSetup } from 'codemirror';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import { api } from '../api';
import type { LabDayCurriculum, LabDaySummary, LabExerciseStatus, LabGateCheck, LabVscodeStatus, User } from '../types';
import { AiAssistantPanel } from './AiAssistantPanel';
import { AnimatedCounter } from './EngineeringPrimitives';

interface VirtualLabViewProps {
  roomId: string;
  activeWaveNumber: number;
  user: User;
  onBack?: () => void;
  onOpenAiWithQuestion?: (question: string) => void;
}

interface TerminalLine {
  kind: 'cmd' | 'out' | 'err';
  text: string;
}

function buildDefaultExercises(dayNumber: number): LabExerciseStatus[] {
  return [1, 2, 3].map((step) => ({
    id: `${dayNumber}.${step}`,
    key: `step_${dayNumber}_${step}`,
    title: `${dayNumber}.${step} — Engineering Milestone`,
    completed: false,
    unlocked: step === 1,
    detail: `Complete sub-lab ${dayNumber}.${step} for Day ${dayNumber}.`,
  }));
}

export function VirtualLabView({ roomId, activeWaveNumber, onBack }: VirtualLabViewProps) {
  const navigate = useNavigate();
  const [dayNumber, setDayNumber] = useState<number>(activeWaveNumber || 1);
  const [showLiveAiDrawer, setShowLiveAiDrawer] = useState(false);
  const [curriculum, setCurriculum] = useState<LabDayCurriculum | null>(null);
  const [availableDays, setAvailableDays] = useState<LabDaySummary[]>([
    { dayNumber: 1, moduleKey: 'DAY_01_PROJECT_INIT', title: '0-to-1 Python Project Creation' },
    { dayNumber: 2, moduleKey: 'DAY_02_GIT_SCHEMA_VALIDATION', title: 'Git Branching & REST API Schema Validation' },
    { dayNumber: 3, moduleKey: 'DAY_03_LOG_PARSER_TRIAGE', title: 'Bug Triage, Log Parser & Pull Request Readiness' },
  ]);
  const [dayProgressMap, setDayProgressMap] = useState<Record<number, { cleared: boolean; score: number }>>({});

  useEffect(() => {
    setDayNumber(activeWaveNumber || 1);
  }, [activeWaveNumber]);

  const moduleId =
    curriculum?.moduleKey || `DAY_${String(dayNumber).padStart(2, '0')}_PROJECT_INIT`;

  const [vscodeStatus, setVscodeStatus] = useState<LabVscodeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [passed, setPassed] = useState(false);
  const [checks, setChecks] = useState<LabGateCheck[]>([]);
  const [exercises, setExercises] = useState<LabExerciseStatus[]>(() => buildDefaultExercises(dayNumber));
  const [gateError, setGateError] = useState<string | null>(null);
  const [showLiveDrawer, setShowLiveDrawer] = useState(false);

  // Fallback Workbench state (used only when code-server is unavailable on host OS)
  const [sidebarView, setSidebarView] = useState<'explorer' | 'instructions'>('explorer');
  const [files, setFiles] = useState<{ name: string; path: string; type: 'file' | 'directory'; size: number }[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>(['README.md']);
  const [activeFile, setActiveFile] = useState('README.md');
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [dirtyFiles, setDirtyFiles] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [bottomTab, setBottomTab] = useState<'terminal' | 'tests' | 'ai'>('terminal');
  const [activeExerciseIdx, setActiveExerciseIdx] = useState(0);

  const [createMode, setCreateMode] = useState<'file' | 'directory' | null>(null);
  const [createPath, setCreatePath] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState('');

  const [termLines, setTermLines] = useState<TerminalLine[]>([
    { kind: 'out', text: 'SprintSim Terminal ready. Working directory: isolated day_01 workspace.' },
  ]);
  const [termInput, setTermInput] = useState('');
  const [termRunning, setTermRunning] = useState(false);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const editorHostRef = useRef<HTMLDivElement>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  const termScrollRef = useRef<HTMLDivElement>(null);

  const vscodeIframeUrl = useMemo(() => {
    if (vscodeStatus?.iframeUrl) return vscodeStatus.iframeUrl;
    const base = `/api/vscode/${encodeURIComponent(roomId)}/${dayNumber}/`;
    if (vscodeStatus?.workspacePath) {
      return `${base}?folder=${encodeURIComponent(vscodeStatus.workspacePath)}`;
    }
    return base;
  }, [roomId, dayNumber, vscodeStatus?.iframeUrl, vscodeStatus?.workspacePath]);

  const refreshWorkspaceFiles = useCallback(async () => {
    const filesRes = await api.rooms.getLabWorkspaceFiles(roomId, { dayNumber }).catch(() => null);
    if (filesRes?.files) {
      setFiles(filesRes.files);
    }
  }, [roomId, dayNumber]);

  const loadLab = useCallback(async () => {
    setLoading(true);
    setChecks([]);
    setGateError(null);
    setShowLiveDrawer(false);
    setFileContents({});
    setDirtyFiles({});
    setOpenTabs(['README.md']);
    setActiveFile('README.md');
    setActiveExerciseIdx(0);

    try {
      const [status, contentRes, progressRes] = await Promise.all([
        api.rooms.getLabVscodeStatus(roomId, dayNumber, true),
        api.rooms.getLabContent(roomId, dayNumber).catch(() => null),
        api.rooms.labProgressMy(roomId).catch(() => null),
      ]);
      setVscodeStatus(status);

      if (contentRes?.days && contentRes.days.length > 0) {
        setAvailableDays(contentRes.days);
      }
      const loadedCurr = contentRes?.curriculum || null;
      setCurriculum(loadedCurr);

      const baseExercises: LabExerciseStatus[] = loadedCurr?.exercises?.length
        ? loadedCurr.exercises.map((ex, i) => ({
            id: ex.id,
            key: ex.key,
            title: ex.title,
            completed: false,
            unlocked: i === 0,
            detail: ex.objective,
          }))
        : buildDefaultExercises(dayNumber);

      const progList = progressRes?.labProgress || [];
      const dayStr = String(dayNumber).padStart(2, '0');
      const expectedMainKey = loadedCurr?.moduleKey || `DAY_${dayStr}_PROJECT_INIT`;

      // Build completion map for Day Selector dropdown
      const nextDayMap: Record<number, { cleared: boolean; score: number }> = {};
      for (const p of progList as Array<{
        dayNumber?: number;
        day_number?: number;
        moduleKey?: string;
        module_key?: string;
        status: string;
        bestScore?: number;
        best_score?: number;
      }>) {
        const dn = p.dayNumber ?? p.day_number ?? 1;
        const mk = p.moduleKey || p.module_key || '';
        if (!mk.includes('_STEP_')) {
          nextDayMap[dn] = {
            cleared: p.status === 'CLEARED',
            score: p.bestScore ?? p.best_score ?? 0,
          };
        }
      }
      setDayProgressMap(nextDayMap);

      const dayProgList = progList.filter(
        (p: { dayNumber?: number; day_number?: number }) => (p.dayNumber ?? p.day_number) === dayNumber
      );
      const mainProg = dayProgList.find(
        (p: { moduleKey?: string; module_key?: string }) =>
          (p.moduleKey || p.module_key) === expectedMainKey
      ) as { status: string; bestScore?: number; best_score?: number } | undefined;

      setScore(mainProg ? mainProg.bestScore ?? mainProg.best_score ?? 0 : 0);
      setPassed(mainProg?.status === 'CLEARED');

      setExercises(
        baseExercises.map((ex, i) => {
          const stepKey = `DAY_${dayStr}_STEP_${dayNumber}_${i + 1}`;
          const hit = dayProgList.find(
            (p: { moduleKey?: string; module_key?: string }) =>
              (p.moduleKey || p.module_key) === stepKey
          ) as { status: string } | undefined;
          const completed = hit?.status === 'CLEARED' || mainProg?.status === 'CLEARED';
          const prevCompleted =
            i === 0 ||
            dayProgList.some(
              (p: { moduleKey?: string; module_key?: string; status: string }) =>
                (p.moduleKey || p.module_key) === `DAY_${dayStr}_STEP_${dayNumber}_${i}` &&
                p.status === 'CLEARED'
            );
          return { ...ex, completed, unlocked: i === 0 || prevCompleted || mainProg?.status === 'CLEARED' };
        })
      );

      if (!status.available) {
        const filesRes = await api.rooms.getLabWorkspaceFiles(roomId, { dayNumber }).catch(() => null);
        if (filesRes?.files) {
          setFiles(filesRes.files);
          const preferred =
            filesRes.files.find((f) => f.path === 'app/main.py') ||
            filesRes.files.find((f) => f.path === 'app/validator.py') ||
            filesRes.files.find((f) => f.path === 'app/log_parser.py') ||
            filesRes.files.find((f) => f.path === 'README.md') ||
            filesRes.files.find((f) => f.type === 'file');
          if (preferred) {
            setActiveFile(preferred.path);
            setOpenTabs([preferred.path]);
          }
        }
        if (contentRes) {
          setFileContents({
            'README.md': contentRes.readmeMarkdown || contentRes.readme || '',
          });
        }
      }
    } catch (err) {
      setVscodeStatus({
        available: false,
        running: false,
        workspacePath: '',
        iframeUrl: vscodeIframeUrl,
        error: err instanceof Error ? err.message : 'Unable to start VS Code session.',
      });
    } finally {
      setLoading(false);
    }
  }, [roomId, dayNumber, vscodeIframeUrl]);

  useEffect(() => {
    loadLab();
  }, [loadLab]);

  // Keep active code-server session alive while browser tab is visible (5m idle auto-sleep otherwise)
  useEffect(() => {
    if (!vscodeStatus?.available) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        api.rooms.vscodeHeartbeat(roomId, dayNumber).catch(() => {});
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [roomId, dayNumber, vscodeStatus?.available]);

  useEffect(() => {
    if (termScrollRef.current) {
      termScrollRef.current.scrollTop = termScrollRef.current.scrollHeight;
    }
  }, [termLines]);

  const handleSaveFile = useCallback(
    async (targetPath = activeFile) => {
      if (!targetPath) return;
      setSaving(true);
      try {
        await api.rooms.labWorkspaceSave(roomId, {
          dayNumber,
          filePath: targetPath,
          content: fileContents[targetPath] ?? '',
        });
        setDirtyFiles((prev) => ({ ...prev, [targetPath]: false }));
      } catch (err) {
        setGateError(err instanceof Error ? err.message : 'Failed to save file.');
      } finally {
        setSaving(false);
      }
    },
    [roomId, dayNumber, activeFile, fileContents]
  );

  // Ctrl+S / Cmd+S handler in fallback workbench
  useEffect(() => {
    if (vscodeStatus?.available !== false) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveFile(activeFile);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [vscodeStatus?.available, activeFile, handleSaveFile]);

  // Mount CodeMirror in fallback mode
  useEffect(() => {
    if (loading || vscodeStatus?.available !== false || !editorHostRef.current || !activeFile) return;

    const content = fileContents[activeFile] ?? '';
    const langExt = activeFile.endsWith('.py')
      ? [python()]
      : activeFile.endsWith('.md')
      ? [markdown()]
      : [];

    const view = new EditorView({
      doc: content,
      extensions: [
        basicSetup,
        oneDark,
        EditorView.lineWrapping,
        ...langExt,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const next = update.state.doc.toString();
            setFileContents((prev) => ({ ...prev, [activeFile]: next }));
            setDirtyFiles((prev) => ({ ...prev, [activeFile]: true }));
          }
        }),
      ],
      parent: editorHostRef.current,
    });

    editorViewRef.current = view;
    return () => {
      view.destroy();
      editorViewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, vscodeStatus?.available, activeFile, fileContents[activeFile] === undefined]);

  async function handleSelectFile(filePath: string) {
    setActiveFile(filePath);
    setOpenTabs((prev) => (prev.includes(filePath) ? prev : [...prev, filePath]));
    if (fileContents[filePath] === undefined) {
      try {
        const res = await api.rooms.labWorkspaceRead(roomId, { dayNumber, filePath });
        setFileContents((prev) => ({ ...prev, [filePath]: res.content }));
      } catch {
        setFileContents((prev) => ({ ...prev, [filePath]: '' }));
      }
    }
  }

  function handleCloseTab(filePath: string) {
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== filePath);
      if (activeFile === filePath) {
        setActiveFile(next[next.length - 1] || '');
      }
      return next;
    });
  }

  async function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    const clean = createPath.trim();
    if (!clean || !createMode) return;
    try {
      await api.rooms.labWorkspaceCreate(roomId, {
        dayNumber,
        filePath: clean,
        type: createMode,
        content: '',
      });
      await refreshWorkspaceFiles();
      if (createMode === 'file') {
        setFileContents((prev) => ({ ...prev, [clean]: prev[clean] ?? '' }));
        setOpenTabs((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
        setActiveFile(clean);
      }
      setCreateMode(null);
      setCreatePath('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Failed to create entry.');
    }
  }

  async function handleRenameEntry(e: React.FormEvent) {
    e.preventDefault();
    const oldPath = renamingPath;
    const newPath = renameTarget.trim();
    if (!oldPath || !newPath || oldPath === newPath) {
      setRenamingPath(null);
      return;
    }
    try {
      await api.rooms.labWorkspaceRename(roomId, { dayNumber, oldPath, newPath });
      await refreshWorkspaceFiles();
      setFileContents((prev) => {
        if (prev[oldPath] === undefined) return prev;
        const next = { ...prev, [newPath]: prev[oldPath] };
        delete next[oldPath];
        return next;
      });
      setOpenTabs((prev) => prev.map((p) => (p === oldPath ? newPath : p)));
      if (activeFile === oldPath) setActiveFile(newPath);
      setRenamingPath(null);
      setRenameTarget('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Failed to rename entry.');
    }
  }

  async function handleDeleteEntry(filePath: string) {
    try {
      await api.rooms.labWorkspaceDelete(roomId, { dayNumber, filePath });
      await refreshWorkspaceFiles();
      setOpenTabs((prev) => prev.filter((p) => p !== filePath));
      if (activeFile === filePath) {
        setActiveFile('');
      }
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Failed to delete entry.');
    }
  }

  async function runTerminalCommand(cmdText: string) {
    const clean = cmdText.trim();
    if (!clean || termRunning) return;
    setTermRunning(true);
    setCmdHistory((prev) => [clean, ...prev.slice(0, 29)]);
    setHistoryIdx(-1);
    setTermInput('');
    setTermLines((prev) => [...prev, { kind: 'cmd', text: `$ ${clean}` }]);

    try {
      const res = await api.rooms.labWorkspaceExec(roomId, { dayNumber, command: clean });
      if (res.output) {
        setTermLines((prev) => [
          ...prev,
          { kind: res.ok ? 'out' : 'err', text: res.output },
        ]);
      }
      await refreshWorkspaceFiles();
    } catch (err) {
      setTermLines((prev) => [
        ...prev,
        { kind: 'err', text: err instanceof Error ? err.message : 'Command failed.' },
      ]);
    } finally {
      setTermRunning(false);
    }
  }

  async function handleRunEvaluation() {
    setRunning(true);
    setGateError(null);
    if (vscodeStatus?.available) {
      setShowLiveDrawer(true);
    } else {
      setBottomTab('tests');
      for (const [fp, isDirty] of Object.entries(dirtyFiles)) {
        if (isDirty) {
          await api.rooms.labWorkspaceSave(roomId, {
            dayNumber,
            filePath: fp,
            content: fileContents[fp] ?? '',
          });
        }
      }
      setDirtyFiles({});
    }

    try {
      const res = await api.rooms.runLabGate(roomId, dayNumber);
      setPassed(res.passed);
      setScore(res.score ?? 0);
      setChecks(res.checks || []);
      if (res.exercises && res.exercises.length > 0) {
        setExercises(res.exercises);
        const firstIncomplete = res.exercises.findIndex((ex) => !ex.completed && ex.unlocked);
        if (firstIncomplete >= 0) setActiveExerciseIdx(firstIncomplete);
      }
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Gate evaluation failed.');
    } finally {
      setRunning(false);
    }
  }

  const completedCount = exercises.filter((e) => e.completed).length;

  if (loading) {
    return (
      <div className="fixed inset-0 z-40 h-screen w-screen bg-[#1e1e1e] text-[#e4e4e7] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#3b82f6]" />
        <div className="text-xs font-mono text-[#94a3b8]">
          Initializing {moduleId} workspace...
        </div>
      </div>
    );
  }

  const handleBackToRoom = () => {
    if (onBack) {
      onBack();
      return;
    }
    navigate(`/rooms/${encodeURIComponent(roomId)}`);
  };

  // Top 48px slim bar shared across both Production VS Code mode and Local Fallback mode
  const topBar = (
    <header className="relative z-30 h-12 shrink-0 bg-[#0f172a] border-b border-[#27272a] px-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={handleBackToRoom}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-[#cbd5e1] hover:text-white hover:bg-[#1e293b] shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Room</span>
        </button>
        <span className="h-4 w-px bg-[#27272a] shrink-0" />
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#18181b] border border-[#27272a] shrink-0">
          <Code2 className="w-3.5 h-3.5 text-[#93c5fd]" />
          <select
            aria-label="Select Lab Day"
            value={dayNumber}
            onChange={(e) => {
              const nextDay = Number(e.target.value);
              setDayNumber(nextDay);
              navigate(`/rooms/${encodeURIComponent(roomId)}/lab/${nextDay}`);
            }}
            className="bg-[#18181b] text-[#e4e4e7] text-[11px] font-mono font-semibold border-0 focus:outline-none cursor-pointer"
          >
            {availableDays.map((d) => {
              const prog = dayProgressMap[d.dayNumber];
              const isCleared = prog?.cleared;
              const prevCleared = d.dayNumber === 1 || dayProgressMap[d.dayNumber - 1]?.cleared;
              const statusLabel = isCleared
                ? 'Completed'
                : prevCleared || d.dayNumber === dayNumber
                ? 'Active'
                : 'Locked';
              return (
                <option key={d.dayNumber} value={d.dayNumber}>
                  Day {d.dayNumber}: {d.title} ({statusLabel})
                </option>
              );
            })}
          </select>
        </div>
        <div className="hidden md:flex items-center gap-1.5">
          {exercises.map((ex, idx) => {
            const badgeStyle = ex.completed
              ? 'bg-[#16A34A] text-white border-[#16A34A]'
              : ex.unlocked
              ? 'bg-[#1e3a8a] text-white border-[#3b82f6]'
              : 'bg-[#18181b] text-[#64748B] border-[#27272a] opacity-60 cursor-not-allowed';
            return (
              <button
                key={ex.id}
                type="button"
                disabled={!ex.unlocked}
                onClick={() => {
                  setActiveExerciseIdx(idx);
                  if (vscodeStatus?.available) {
                    setShowLiveDrawer(true);
                  } else {
                    setSidebarView('instructions');
                  }
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${badgeStyle}`}
              >
                {ex.id} {ex.completed ? 'PASS' : ex.unlocked ? 'ACTIVE' : 'LOCKED'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <span className="text-[11px] font-mono text-[#94a3b8] tabular-nums hidden sm:inline">
          {completedCount}/{exercises.length} Sub-Labs
        </span>
        <span
          className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold border tabular-nums ${
            passed
              ? 'bg-[#052e16] text-[#86efac] border-[#16A34A]'
              : 'bg-[#18181b] text-[#e4e4e7] border-[#27272a]'
          }`}
        >
          Score: <AnimatedCounter value={score} suffix="/20" />
        </span>
        {!vscodeStatus?.available && (
          <button
            type="button"
            onClick={() => handleSaveFile(activeFile)}
            disabled={!dirtyFiles[activeFile] || saving}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#18181b] hover:bg-[#27272a] border border-[#334155] text-[#e4e4e7] text-xs font-medium disabled:opacity-45"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (vscodeStatus?.available) {
              setShowLiveAiDrawer((v) => !v);
            } else {
              setBottomTab('ai');
            }
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium ${
            showLiveAiDrawer && vscodeStatus?.available
              ? 'bg-[#1e3a8a] border-[#3b82f6] text-white'
              : 'bg-[#18181b] hover:bg-[#27272a] border-[#334155] text-[#e4e4e7]'
          }`}
        >
          <Bot className="w-3.5 h-3.5 text-[#93c5fd]" />
          <span className="hidden sm:inline">AI Mentor</span>
        </button>
        <button
          type="button"
          onClick={handleRunEvaluation}
          disabled={running}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-semibold disabled:opacity-55"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{running ? 'Evaluating...' : 'Run & Evaluate Test Cases'}</span>
        </button>
      </div>
    </header>
  );

  // Production / Docker: 48px Top Bar + Full-Viewport Real VS Code Iframe
  if (vscodeStatus?.available) {
    return (
      <div className="fixed inset-0 z-40 h-screen w-screen bg-[#1e1e1e] text-[#e4e4e7] flex flex-col overflow-hidden">
        {topBar}
        <div className="relative flex-1 min-h-0">
          <iframe
            src={vscodeIframeUrl}
            title={`SprintSim VS Code — ${moduleId}`}
            allow="clipboard-read; clipboard-write"
            className="w-full h-full border-0 block bg-[#1e1e1e]"
          />
          {showLiveAiDrawer && (
            <div className="absolute top-3 right-3 w-[400px] max-w-[calc(100vw-24px)] max-h-[70vh] bg-[#18181b] border border-[#334155] rounded shadow-xl flex flex-col overflow-hidden z-20">
              <div className="px-3 py-2 bg-[#0f172a] border-b border-[#27272a] flex items-center justify-between text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-[#93c5fd]" />
                  Socratic AI Mentor (Day {dayNumber})
                </span>
                <button
                  type="button"
                  onClick={() => setShowLiveAiDrawer(false)}
                  className="text-[#94a3b8] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-2.5 overflow-y-auto bg-[#0f172a]">
                <AiAssistantPanel
                  roomId={roomId}
                  waveNumber={dayNumber}
                  filePath={activeFile || 'app/main.py'}
                  codeSnippet={fileContents['app/main.py'] || ''}
                  defaultOpen={true}
                  open={true}
                />
              </div>
            </div>
          )}
          {showLiveDrawer && (
            <div className="absolute bottom-3 right-3 w-[440px] max-w-[calc(100vw-24px)] max-h-72 bg-[#18181b] border border-[#334155] rounded shadow-xl flex flex-col overflow-hidden z-20">
              <div className="px-3 py-2 bg-[#0f172a] border-b border-[#27272a] flex items-center justify-between text-xs font-semibold">
                <span>Gate Evaluation ({checks.filter((c) => c.passed).length}/{checks.length} PASS)</span>
                <button
                  type="button"
                  onClick={() => setShowLiveDrawer(false)}
                  className="text-[#94a3b8] hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-2.5 overflow-y-auto space-y-1.5 text-xs">
                {gateError && (
                  <div className="px-2.5 py-1.5 rounded bg-[#450a0a] border border-[#DC2626] text-[#fecaca]">
                    {gateError}
                  </div>
                )}
                {checks.map((chk, idx) => (
                  <div
                    key={chk.id}
                    style={{ animationDelay: `${idx * 40}ms` }}
                    className="animate-gate-row p-2 rounded bg-[#1e1e1e] border border-[#27272a]"
                  >
                    <div className="flex items-start gap-2">
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5 animate-check-draw" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0 mt-0.5" />
                      )}
                      <span className="text-[#e4e4e7]">{chk.detail}</span>
                    </div>
                    {!chk.passed && chk.hint && (
                      <div className="mt-1 text-[11px] text-[#fca5a5] font-mono">Hint: {chk.hint}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Local Fallback: VS Code Dark+ (#1e1e1e) Workbench
  const activeEx = exercises[activeExerciseIdx] || exercises[0];

  return (
    <div className="fixed inset-0 z-40 h-screen w-screen bg-[#1e1e1e] text-[#e4e4e7] flex flex-col overflow-hidden">
      {topBar}

      {vscodeStatus?.error && (
        <div className="shrink-0 max-h-24 overflow-y-auto bg-[#18181b] border-b border-[#27272a] px-4 py-1.5 text-[11px] font-mono text-[#fbbf24] whitespace-pre-wrap break-all">
          Local Fallback Workbench active ({vscodeStatus.error.slice(-1000)})
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Activity Bar */}
        <div className="w-12 shrink-0 bg-[#18181b] border-r border-[#27272a] flex flex-col items-center py-2 gap-2">
          <button
            type="button"
            onClick={() => setSidebarView('explorer')}
            title="Explorer"
            className={`w-9 h-9 rounded flex items-center justify-center border ${
              sidebarView === 'explorer'
                ? 'bg-[#1e1e1e] border-[#3b82f6] text-white'
                : 'border-transparent text-[#64748B] hover:text-white'
            }`}
          >
            <Files className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarView('instructions')}
            title="SprintSim Lab Instructions"
            className={`w-9 h-9 rounded flex items-center justify-center border ${
              sidebarView === 'instructions'
                ? 'bg-[#1e1e1e] border-[#3b82f6] text-white'
                : 'border-transparent text-[#64748B] hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
          </button>
        </div>

        {/* Left Sidebar: File Tree or Sub-Lab Instructions */}
        <aside className="w-64 shrink-0 bg-[#18181b] border-r border-[#27272a] flex flex-col overflow-hidden">
          {sidebarView === 'explorer' ? (
            <>
              <div className="px-3 py-2 border-b border-[#27272a] flex items-center justify-between gap-1">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94a3b8]">
                  Explorer
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateMode('file');
                      setCreatePath('');
                    }}
                    title="New File"
                    className="p-1 rounded hover:bg-[#27272a] text-[#cbd5e1]"
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateMode('directory');
                      setCreatePath('');
                    }}
                    title="New Folder"
                    className="p-1 rounded hover:bg-[#27272a] text-[#cbd5e1]"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={refreshWorkspaceFiles}
                    title="Refresh"
                    className="p-1 rounded hover:bg-[#27272a] text-[#cbd5e1]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {createMode && (
                <form onSubmit={handleCreateEntry} className="p-2 border-b border-[#27272a] flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={createPath}
                    onChange={(e) => setCreatePath(e.target.value)}
                    placeholder={createMode === 'directory' ? 'app' : 'app/main.py'}
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0f172a] border border-[#334155] text-[11px] font-mono text-white"
                  />
                  <button type="submit" className="px-2 py-1 rounded bg-[#2563eb] text-white text-[10px] font-semibold">
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateMode(null)}
                    className="px-1.5 py-1 rounded bg-[#27272a] text-[#cbd5e1] text-[10px]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </form>
              )}

              {renamingPath && (
                <form onSubmit={handleRenameEntry} className="p-2 border-b border-[#27272a] flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={renameTarget}
                    onChange={(e) => setRenameTarget(e.target.value)}
                    placeholder="New path..."
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0f172a] border border-[#334155] text-[11px] font-mono text-white"
                  />
                  <button type="submit" className="px-2 py-1 rounded bg-[#2563eb] text-white text-[10px] font-semibold">
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingPath(null)}
                    className="px-1.5 py-1 rounded bg-[#27272a] text-[#cbd5e1] text-[10px]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </form>
              )}

              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {files.map((f) => (
                  <div
                    key={f.path}
                    className={`group flex items-center justify-between gap-1 px-2 py-1 rounded text-xs font-mono ${
                      activeFile === f.path
                        ? 'bg-[#27272a] text-white'
                        : 'text-[#cbd5e1] hover:bg-[#27272a]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => (f.type === 'file' ? handleSelectFile(f.path) : undefined)}
                      className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                    >
                      {f.type === 'directory' ? (
                        <Folder className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
                      ) : (
                        <FileCode className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                      )}
                      <span className="truncate">{f.path}</span>
                    </button>
                    {f.path !== 'README.md' && (
                      <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingPath(f.path);
                            setRenameTarget(f.path);
                          }}
                          title={`Rename ${f.path}`}
                          className="p-0.5 text-[#94a3b8] hover:text-white"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(f.path)}
                          title={`Delete ${f.path}`}
                          className="p-0.5 text-[#94a3b8] hover:text-[#ef4444]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94a3b8]">
                Sequential Sub-Labs
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {exercises.map((ex, idx) => (
                  <button
                    key={ex.id}
                    type="button"
                    disabled={!ex.unlocked}
                    onClick={() => setActiveExerciseIdx(idx)}
                    className={`px-2 py-1.5 rounded border text-left text-[11px] font-mono font-semibold ${
                      idx === activeExerciseIdx
                        ? 'bg-[#1e3a8a] border-[#3b82f6] text-white'
                        : ex.completed
                        ? 'bg-[#052e16] border-[#16A34A] text-[#86efac]'
                        : ex.unlocked
                        ? 'bg-[#1e1e1e] border-[#27272a] text-[#e4e4e7]'
                        : 'bg-[#1e1e1e] border-[#27272a] text-[#64748B] opacity-50 cursor-not-allowed'
                    }`}
                  >
                    {ex.id} {ex.completed ? 'PASS' : ex.unlocked ? 'ACTIVE' : 'LOCKED'}
                  </button>
                ))}
              </div>
              {activeEx && (
                <div className="p-2.5 rounded bg-[#1e1e1e] border border-[#27272a] space-y-2">
                  <div className="font-semibold text-white">{activeEx.title}</div>
                  <p className="text-[#cbd5e1] leading-relaxed">{activeEx.detail}</p>
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Center Multi-Tab Editor + Bottom Terminal / Evaluation Matrix */}
        <div className="flex-1 min-w-0 flex flex-col bg-[#1e1e1e]">
          {/* Editor Tabs */}
          <div className="h-9 shrink-0 bg-[#18181b] border-b border-[#27272a] flex items-center overflow-x-auto">
            {openTabs.map((tabPath) => (
              <div
                key={tabPath}
                className={`h-full flex items-center gap-2 px-3 border-r border-[#27272a] text-xs font-mono shrink-0 ${
                  activeFile === tabPath
                    ? 'bg-[#1e1e1e] text-white border-t-2 border-t-[#3b82f6]'
                    : 'bg-[#18181b] text-[#94a3b8] hover:text-white'
                }`}
              >
                <button type="button" onClick={() => handleSelectFile(tabPath)} className="truncate">
                  {tabPath}
                  {dirtyFiles[tabPath] ? ' *' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => handleCloseTab(tabPath)}
                  className="text-[#64748B] hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          {/* CodeMirror Editor */}
          <div className="flex-1 min-h-0 overflow-auto bg-[#1e1e1e]">
            {activeFile ? (
              <div ref={editorHostRef} className="h-full" />
            ) : (
              <div className="h-full flex items-center justify-center text-xs font-mono text-[#64748B]">
                Select or create a file from the Explorer to begin.
              </div>
            )}
          </div>

          {/* Bottom Integrated Terminal / Test Matrix / Socratic AI */}
          <section className="h-52 shrink-0 border-t border-[#27272a] bg-[#0f172a] flex flex-col">
            <div className="px-3 py-1.5 border-b border-[#27272a] bg-[#18181b] flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBottomTab('terminal')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-[11px] ${
                    bottomTab === 'terminal' ? 'bg-[#1e1e1e] text-white border border-[#334155]' : 'text-[#94a3b8]'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5 text-[#60a5fa]" />
                  <span>Terminal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab('tests')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-[11px] ${
                    bottomTab === 'tests' ? 'bg-[#1e1e1e] text-white border border-[#334155]' : 'text-[#94a3b8]'
                  }`}
                >
                  <FlaskConical className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>Test Matrix ({checks.filter((c) => c.passed).length}/{checks.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab('ai')}
                  className={`px-2.5 py-1 rounded font-mono text-[11px] ${
                    bottomTab === 'ai' ? 'bg-[#1e1e1e] text-white border border-[#334155]' : 'text-[#94a3b8]'
                  }`}
                >
                  Socratic AI
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {bottomTab === 'terminal' ? (
                <>
                  <div
                    ref={termScrollRef}
                    className="flex-1 overflow-y-auto p-3 font-mono text-xs bg-[#090d16] space-y-1"
                  >
                    {termLines.map((line, i) => (
                      <pre
                        key={i}
                        className={`whitespace-pre-wrap break-words ${
                          line.kind === 'cmd'
                            ? 'text-[#60a5fa] font-semibold'
                            : line.kind === 'err'
                            ? 'text-[#fca5a5]'
                            : 'text-[#e2e8f0]'
                        }`}
                      >
                        {line.text}
                      </pre>
                    ))}
                  </div>
                  <div className="shrink-0 px-3 py-1.5 border-t border-[#27272a] bg-[#070b12] flex items-center gap-2">
                    <span className="font-mono text-xs text-[#16A34A]">$</span>
                    <input
                      type="text"
                      value={termInput}
                      disabled={termRunning}
                      onChange={(e) => setTermInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          runTerminalCommand(termInput);
                        } else if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
                          e.preventDefault();
                          const next = Math.min(historyIdx + 1, cmdHistory.length - 1);
                          setHistoryIdx(next);
                          setTermInput(cmdHistory[next]);
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          const next = historyIdx - 1;
                          setHistoryIdx(next);
                          setTermInput(next >= 0 ? cmdHistory[next] : '');
                        }
                      }}
                      placeholder="Type a command (e.g. python3 -m venv venv, git init, pytest tests/test_main.py)..."
                      className="flex-1 bg-transparent border-0 text-xs font-mono text-white focus:outline-none"
                    />
                  </div>
                </>
              ) : bottomTab === 'tests' ? (
                <div className="flex-1 overflow-y-auto p-3 space-y-1.5 bg-[#0f172a]">
                  {gateError && (
                    <div className="text-xs text-[#fecaca] bg-[#450a0a] border border-[#DC2626] px-2.5 py-1.5 rounded font-mono">
                      {gateError}
                    </div>
                  )}
                  {checks.map((chk, idx) => (
                    <div
                      key={chk.id}
                      style={{ animationDelay: `${idx * 40}ms` }}
                      className="animate-gate-row p-2 rounded bg-[#18181b] border border-[#27272a] text-xs space-y-1"
                    >
                      <div className="flex items-start gap-2">
                        {chk.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5 animate-check-draw" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0 mt-0.5" />
                        )}
                        <span className="font-mono text-[#e4e4e7]">{chk.detail}</span>
                      </div>
                      {!chk.passed && chk.hint && (
                        <div className="text-[11px] font-mono text-[#fca5a5] pl-5">Hint: {chk.hint}</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-3 bg-[#0f172a]">
                  <AiAssistantPanel
                    roomId={roomId}
                    waveNumber={dayNumber}
                    filePath={activeFile || 'app/main.py'}
                    codeSnippet={fileContents['app/main.py'] || ''}
                    defaultOpen={true}
                    open={true}
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
