import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  FileCode,
  FilePlus,
  FlaskConical,
  Folder,
  FolderPlus,
  Loader2,
  Play,
  Save,
  Terminal,
  XCircle,
} from 'lucide-react';
import { EditorView, basicSetup } from 'codemirror';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import { api } from '../api';
import type { LabGateCheck, LabVscodeStatus, User } from '../types';
import { AiAssistantPanel } from './AiAssistantPanel';

interface VirtualLabViewProps {
  roomId: string;
  activeWaveNumber: number;
  user: User;
  onOpenAiWithQuestion?: (question: string) => void;
}

interface TerminalLine {
  kind: 'cmd' | 'out' | 'err';
  text: string;
}

export function VirtualLabView({ roomId, activeWaveNumber }: VirtualLabViewProps) {
  const dayNumber = activeWaveNumber || 1;
  const moduleId = `DAY_${String(dayNumber).padStart(2, '0')}_PROJECT_INIT`;

  const [vscodeStatus, setVscodeStatus] = useState<LabVscodeStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // Fallback local IDE state (only used when code-server is not installed on host OS)
  const [files, setFiles] = useState<{ name: string; path: string; type: 'file' | 'directory'; size: number }[]>([]);
  const [activeFile, setActiveFile] = useState('README.md');
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [unsaved, setUnsaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [checks, setChecks] = useState<LabGateCheck[]>([]);
  const [score, setScore] = useState(0);
  const [passed, setPassed] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [fallbackTab, setFallbackTab] = useState<'terminal' | 'tests' | 'ai'>('terminal');

  // + New File / + New Folder state
  const [createMode, setCreateMode] = useState<'file' | 'directory' | null>(null);
  const [createPath, setCreatePath] = useState('');

  // Integrated Fallback Terminal state
  const [termLines, setTermLines] = useState<TerminalLine[]>([
    { kind: 'out', text: 'SprintSim Interactive Terminal ready. Run python3 -m venv venv, git init, etc.' },
  ]);
  const [termInput, setTermInput] = useState('');
  const [termRunning, setTermRunning] = useState(false);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const editorHostRef = useRef<HTMLDivElement>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  const termScrollRef = useRef<HTMLDivElement>(null);

  const vscodeIframeUrl = useMemo(
    () => `/api/vscode/${encodeURIComponent(roomId)}/${dayNumber}/`,
    [roomId, dayNumber]
  );

  const refreshWorkspaceFiles = useCallback(async () => {
    const filesRes = await api.rooms.getLabWorkspaceFiles(roomId, { dayNumber }).catch(() => null);
    if (filesRes?.files) {
      setFiles(filesRes.files);
    }
  }, [roomId, dayNumber]);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const status = await api.rooms.getLabVscodeStatus(roomId, dayNumber, true);
      setVscodeStatus(status);

      if (!status.available) {
        const [contentRes, filesRes] = await Promise.all([
          api.rooms.getLabContent(roomId, dayNumber).catch(() => null),
          api.rooms.getLabWorkspaceFiles(roomId, { dayNumber }).catch(() => null),
        ]);
        if (filesRes?.files) {
          setFiles(filesRes.files);
          const firstEditable =
            filesRes.files.find((f) => f.path === 'app/formatter.py') ||
            filesRes.files.find((f) => f.path === 'README.md') ||
            filesRes.files.find((f) => f.type === 'file');
          if (firstEditable) setActiveFile(firstEditable.path);
        }
        if (contentRes) {
          setFileContents((prev) => ({
            ...prev,
            'README.md': contentRes.readmeMarkdown || contentRes.readme || '',
            'test_gate.py': contentRes.testGateOutput || '',
          }));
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
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (termScrollRef.current) {
      termScrollRef.current.scrollTop = termScrollRef.current.scrollHeight;
    }
  }, [termLines]);

  async function handleSelectFile(filePath: string) {
    setActiveFile(filePath);
    if (fileContents[filePath] === undefined) {
      try {
        const res = await api.rooms.labWorkspaceRead(roomId, { dayNumber, filePath });
        setFileContents((prev) => ({ ...prev, [filePath]: res.content }));
      } catch {
        setFileContents((prev) => ({ ...prev, [filePath]: '' }));
      }
    }
  }

  // Mount CodeMirror in fallback mode when code-server is not installed
  useEffect(() => {
    if (loading || vscodeStatus?.available !== false || !editorHostRef.current) return;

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
            setUnsaved(true);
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

  async function handleFallbackSave() {
    setSaving(true);
    try {
      await api.rooms.labWorkspaceSave(roomId, {
        dayNumber,
        filePath: activeFile,
        content: fileContents[activeFile] ?? '',
      });
      setUnsaved(false);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Failed to save file.');
    } finally {
      setSaving(false);
    }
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
        setActiveFile(clean);
      }
      setCreateMode(null);
      setCreatePath('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Failed to create item.');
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

  async function handleFallbackRunTests() {
    setRunning(true);
    setGateError(null);
    setFallbackTab('tests');
    try {
      if (unsaved && activeFile) {
        await api.rooms.labWorkspaceSave(roomId, {
          dayNumber,
          filePath: activeFile,
          content: fileContents[activeFile] ?? '',
        });
        setUnsaved(false);
      }
      const res = await api.rooms.runLabGate(roomId, dayNumber);
      setPassed(res.passed);
      setScore(res.score ?? 0);
      setChecks(res.checks || []);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Gate evaluation failed.');
    } finally {
      setRunning(false);
    }
  }

  if (loading) {
    return (
      <div className="w-full h-screen bg-[#0D1117] text-slate-200 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
        <div className="text-xs font-medium text-slate-300">
          Launching full-screen VS Code workspace ({moduleId})...
        </div>
      </div>
    );
  }

  // Primary Experience: Full-Viewport (100vw x 100vh) Embedded VS Code with SprintSim Side Panel Extension
  if (vscodeStatus?.available) {
    return (
      <iframe
        src={vscodeIframeUrl}
        title={`SprintSim VS Code — ${moduleId}`}
        allow="clipboard-read; clipboard-write"
        className="w-full h-full min-h-screen border-0 block bg-[#0D1117]"
        style={{ width: '100%', height: '100vh' }}
      />
    );
  }

  // Fallback IDE when code-server is unavailable on host OS (with File Explorer, Editor, Terminal, and Gate)
  return (
    <div className="w-full h-screen bg-[#0D1117] text-slate-100 flex flex-col overflow-hidden">
      <header className="shrink-0 bg-[#111827] border-b border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={`/rooms/${roomId}`}
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Room</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-mono font-semibold shrink-0">
            <Code2 className="w-3.5 h-3.5" />
            {moduleId} (Fallback IDE)
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-semibold tabular-nums">
            Score: {score}/20
          </span>
          <button
            type="button"
            onClick={handleFallbackSave}
            disabled={!unsaved || saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </button>
          <button
            type="button"
            onClick={handleFallbackRunTests}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Evaluating...' : 'Run & Evaluate Test Cases'}</span>
          </button>
        </div>
      </header>

      {vscodeStatus?.error && (
        <div className="shrink-0 bg-amber-950/60 border-b border-amber-800/70 px-4 py-1.5 text-[11px] text-amber-200 font-mono break-all">
          code-server notice: {vscodeStatus.error}
        </div>
      )}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="w-64 shrink-0 bg-[#111827] border-r border-slate-800 p-2 flex flex-col overflow-hidden">
          <div className="px-2 py-1.5 flex items-center justify-between gap-1 border-b border-slate-800 mb-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Workspace Files
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setCreateMode('file');
                  setCreatePath('');
                }}
                title="New File"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200"
              >
                <FilePlus className="w-3 h-3" />
                <span>+ File</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateMode('directory');
                  setCreatePath('');
                }}
                title="New Folder"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200"
              >
                <FolderPlus className="w-3 h-3" />
                <span>+ Folder</span>
              </button>
            </div>
          </div>

          {createMode && (
            <form onSubmit={handleCreateEntry} className="mb-2 flex items-center gap-1 px-1">
              <input
                type="text"
                autoFocus
                value={createPath}
                onChange={(e) => setCreatePath(e.target.value)}
                placeholder={createMode === 'directory' ? 'app' : 'app/formatter.py'}
                className="flex-1 min-w-0 px-2 py-1 rounded bg-[#090D16] border border-slate-700 text-[11px] text-slate-100"
              />
              <button
                type="submit"
                className="px-2 py-1 rounded bg-blue-600 text-white text-[10px] font-semibold"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setCreateMode(null)}
                className="px-1.5 py-1 rounded bg-slate-800 text-slate-300 text-[10px]"
              >
                ×
              </button>
            </form>
          )}

          <div className="flex-1 overflow-y-auto space-y-0.5">
            {files.map((f) =>
              f.type === 'directory' ? (
                <div
                  key={f.path}
                  className="flex items-center gap-2 px-2.5 py-1 text-xs text-slate-400 font-medium"
                >
                  <Folder className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="truncate">{f.path}/</span>
                </div>
              ) : (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => handleSelectFile(f.path)}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left truncate ${
                    activeFile === f.path
                      ? 'bg-slate-800 text-white font-medium'
                      : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{f.path}</span>
                </button>
              )
            )}
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
          <div ref={editorHostRef} className="flex-1 min-h-0 overflow-auto" />

          <section className="h-64 shrink-0 border-t border-slate-800 bg-[#0F172A] flex flex-col">
            <div className="px-3 py-1.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFallbackTab('terminal')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded ${
                    fallbackTab === 'terminal' ? 'bg-slate-800 text-white' : 'text-slate-400'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5 text-blue-400" />
                  <span>Terminal</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFallbackTab('tests')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded ${
                    fallbackTab === 'tests' ? 'bg-slate-800 text-white' : 'text-slate-400'
                  }`}
                >
                  <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    Test Cases ({passed ? 'CLEARED' : `${checks.filter((c) => c.passed).length}/${checks.length}`})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFallbackTab('ai')}
                  className={`px-2.5 py-1 rounded ${
                    fallbackTab === 'ai' ? 'bg-slate-800 text-white' : 'text-slate-400'
                  }`}
                >
                  Socratic AI Mentor
                </button>
              </div>

              {fallbackTab === 'terminal' && (
                <div className="flex items-center gap-1.5">
                  {['python3 -m venv venv', 'git init', 'python3 -m pytest tests -v'].map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      disabled={termRunning}
                      onClick={() => runTerminalCommand(cmd)}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-300 disabled:opacity-50"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {fallbackTab === 'terminal' ? (
                <>
                  <div
                    ref={termScrollRef}
                    className="flex-1 overflow-y-auto p-3 font-mono text-xs bg-[#090D16] space-y-1"
                  >
                    {termLines.map((line, i) => (
                      <pre
                        key={i}
                        className={`whitespace-pre-wrap break-words ${
                          line.kind === 'cmd'
                            ? 'text-blue-400 font-semibold'
                            : line.kind === 'err'
                            ? 'text-rose-300'
                            : 'text-slate-200'
                        }`}
                      >
                        {line.text}
                      </pre>
                    ))}
                  </div>
                  <div className="shrink-0 px-3 py-1.5 border-t border-slate-800 bg-[#070B12] flex items-center gap-2">
                    <span className="font-mono text-xs text-emerald-400">$</span>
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
                      placeholder="Type a shell command (e.g. python3 -m venv venv, git init)..."
                      className="flex-1 bg-transparent border-0 text-xs font-mono text-slate-100 focus:outline-none"
                    />
                  </div>
                </>
              ) : fallbackTab === 'tests' ? (
                <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                  {gateError && (
                    <div className="text-xs text-rose-300 bg-rose-950/60 border border-rose-800 px-2.5 py-1.5 rounded">
                      {gateError}
                    </div>
                  )}
                  {checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-start gap-2 text-xs bg-[#090D16] border border-slate-800 rounded px-2.5 py-1.5"
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <span>{chk.detail}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-3">
                  <AiAssistantPanel
                    roomId={roomId}
                    waveNumber={dayNumber}
                    filePath={activeFile}
                    codeSnippet={fileContents['app/formatter.py'] || ''}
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
