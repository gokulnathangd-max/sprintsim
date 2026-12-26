import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  FileCode,
  FlaskConical,
  Loader2,
  Play,
  Save,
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

export function VirtualLabView({ roomId, activeWaveNumber }: VirtualLabViewProps) {
  const dayNumber = activeWaveNumber || 1;
  const moduleId = `DAY_${String(dayNumber).padStart(2, '0')}_PROJECT_INIT`;

  const [vscodeStatus, setVscodeStatus] = useState<LabVscodeStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // Fallback local IDE state (only used when code-server is not installed on host OS)
  const [files, setFiles] = useState<{ name: string; path: string; type: 'file' | 'directory'; size: number }[]>([]);
  const [activeFile, setActiveFile] = useState('starter.py');
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [unsaved, setUnsaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [checks, setChecks] = useState<LabGateCheck[]>([]);
  const [score, setScore] = useState(0);
  const [passed, setPassed] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [fallbackTab, setFallbackTab] = useState<'tests' | 'ai'>('tests');

  const editorHostRef = useRef<HTMLDivElement>(null);
  const editorViewRef = useRef<EditorView | null>(null);

  const vscodeIframeUrl = useMemo(
    () => `/api/vscode/${encodeURIComponent(roomId)}/${dayNumber}/`,
    [roomId, dayNumber]
  );

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const status = await api.rooms.getLabVscodeStatus(roomId, dayNumber, true);
      setVscodeStatus(status);

      // If code-server is unavailable locally (e.g. Windows dev), load fallback IDE data
      if (!status.available) {
        const [contentRes, filesRes] = await Promise.all([
          api.rooms.getLabContent(roomId, dayNumber).catch(() => null),
          api.rooms.getLabWorkspaceFiles(roomId, { dayNumber }).catch(() => null),
        ]);
        if (filesRes?.files) {
          setFiles(filesRes.files.filter((f) => f.type === 'file'));
        }
        if (contentRes) {
          setFileContents({
            'starter.py': contentRes.starterCode || '',
            'README.md': contentRes.readmeMarkdown || contentRes.readme || '',
            'test_gate.py': contentRes.testGateOutput || '',
            ...Object.fromEntries(
              Object.entries(contentRes.fixtures || {}).map(([k, v]) => [`fixtures/${k}`, v])
            ),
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
    loadStatus();
  }, [loadStatus]);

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
    // Re-create only when switching active file or entering fallback mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, vscodeStatus?.available, activeFile]);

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

  async function handleFallbackRunTests() {
    setRunning(true);
    setGateError(null);
    setFallbackTab('tests');
    try {
      const res = await api.rooms.runLabGate(
        roomId,
        dayNumber,
        fileContents['starter.py'] ?? ''
      );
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

  // Fallback IDE when code-server is not installed on host OS (e.g., local Windows dev)
  return (
    <div className="w-full h-screen bg-[#0D1117] text-slate-100 flex flex-col overflow-hidden">
      <header className="shrink-0 bg-[#111827] border-b border-slate-800 px-4 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={`/rooms/${roomId}`}
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Room</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-mono font-semibold">
            <Code2 className="w-3.5 h-3.5" />
            {moduleId} (Local Fallback IDE)
          </span>
          <span className="text-[11px] text-amber-300 truncate">
            {vscodeStatus?.error || 'code-server unavailable on host OS'}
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

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="w-56 shrink-0 bg-[#111827] border-r border-slate-800 p-2 overflow-y-auto">
          <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace Files
          </div>
          {files.map((f) => (
            <button
              key={f.path}
              type="button"
              onClick={() => setActiveFile(f.path)}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-xs text-left truncate ${
                activeFile === f.path
                  ? 'bg-slate-800 text-white font-medium'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <FileCode className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{f.path}</span>
            </button>
          ))}
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
          <div ref={editorHostRef} className="flex-1 min-h-0 overflow-auto" />

          <section className="h-56 shrink-0 border-t border-slate-800 bg-[#0F172A] flex flex-col">
            <div className="px-3 py-1.5 border-b border-slate-800 flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setFallbackTab('tests')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded ${
                  fallbackTab === 'tests' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
                <span>Test Cases ({passed ? 'CLEARED' : `${checks.filter((c) => c.passed).length}/${checks.length}`})</span>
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

            <div className="flex-1 overflow-y-auto p-3">
              {fallbackTab === 'tests' ? (
                <div className="space-y-1.5">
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
                <AiAssistantPanel
                  roomId={roomId}
                  waveNumber={dayNumber}
                  filePath={activeFile}
                  codeSnippet={fileContents['starter.py'] || ''}
                  defaultOpen={true}
                  open={true}
                />
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
