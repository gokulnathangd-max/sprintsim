import { useEffect, useRef, useState, useCallback } from 'react';
import { FileCode, Play, Save, Terminal, X, RefreshCw, Download } from 'lucide-react';
import { EditorView, basicSetup } from 'codemirror';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import { api } from '../api';
import type { User } from '../types';

interface VirtualLabViewProps {
  roomId: string;
  activeWaveNumber: number;
  user: User;
  onOpenAiWithQuestion?: (question: string) => void;
}

const MODULE_ID = 'DAY_01_PROJECT_INIT';
const MODULE_TITLE = 'Day 01: Project Init';
const MARKS_TOTAL = 20;
const START_DATE = '23 Dec, 26';
const END_DATE = '05 Jan, 27';

// Dark IDE palette
const IDE_BG = '#0d1117';
const IDE_SIDEBAR = '#111827';
const IDE_PANE = '#111827';
const IDE_BORDER = '#1f2937';
const IDE_TEXT = '#e5e7eb';
const IDE_TEXT_MUTED = '#9ca3af';
const EDITOR_BG = '#0d1117';
const CONSOLE_BG = '#090d16';
const GREEN = '#10b981';
const RED = '#ef4444';
const BLUE = '#3b82f6';
const AMBER = '#f59e0b';

const RED_TEXT = '#b91c1c';

const DEFAULT_STARTER_CODE = `def init_project_spec():
    """
    Returns a project specification dictionary for the civic flow project.

    Required keys and constraints:
    - name: str, lowercase, hyphens only, no spaces, >= 3 chars (e.g., "civicflow-lab")
    - version: str, must be exactly "0.1.0"
    - folders: list[str], must include "src", "data", "tests" (lowercase, no spaces)
    - read_only: list[str], must include "README.md" and "sample_grievances.csv"

    Forbidden names (must NOT appear in folders or read_only):
    - "passwords.txt", "temp.tmp", ".env"
    """
    # TODO 1: project_name (lowercase, hyphens only, >= 3 chars, e.g., "civicflow-lab")
    project_name = ""

    # TODO 2: version ("0.1.0")
    version = ""

    # TODO 3: folders (["src", "data", "tests"])
    folders = []

    # TODO 4: read_only (["README.md", "sample_grievances.csv"])
    read_only = []

    return {
        "name": project_name,
        "version": version,
        "folders": folders,
        "read_only": read_only
    }


# DO NOT MODIFY BELOW THIS LINE
# The auto-check gate imports this module and calls init_project_spec()
if __name__ == "__main__":
    spec = init_project_spec()
    import json
    print(json.dumps(spec, indent=2))
`;

const DEFAULT_README = `# Day 01: Project Init

## Objective
Implement the \`init_project_spec()\` function in starter.py to define the project scaffold specification.

## Requirements
1. Set \`name\` to \`"civicflow-lab"\` (lowercase, hyphens only).
2. Set \`version\` to \`"0.1.0"\`.
3. Set \`folders\` to \`["src", "data", "tests"]\`.
4. Set \`read_only\` to \`["README.md", "sample_grievances.csv"]\`.
5. Do NOT include forbidden names: \`passwords.txt\`, \`temp.tmp\`, \`.env\`.

## Submission
Edit starter.py in the editor, then select **Run Tests** to validate your implementation against the checks above. A score of 20/20 clears the module.
`;

// Editor extensions by file extension
function editorExtensions(language: string) {
  const extensions = [basicSetup, oneDark, EditorView.lineWrapping];
  if (language === 'python' || language === 'py') {
    extensions.push(python());
  } else if (language === 'markdown' || language === 'md') {
    extensions.push(markdown());
  }
  return extensions;
}

export function VirtualLabView({ roomId, activeWaveNumber: dayNumberProp, user }: VirtualLabViewProps) {
  const [screen, setScreen] = useState<'portal' | 'workspace'>('portal');
  const [status, setStatus] = useState<'not-started' | 'in-progress' | 'cleared'>('not-started');
  const [score, setScore] = useState(0);
  const [unsaved, setUnsaved] = useState(false);
  const [running, setRunning] = useState(false);
  const [files, setFiles] = useState<{ name: string; path: string; type: 'file' | 'directory'; size: number }[]>([]);
  const [activeFile, setActiveFile] = useState('starter.py');
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [checkResults, setCheckResults] = useState<Array<{ name: string; passed: boolean; detail: string }>>([]);
  const [workspacePath, setWorkspacePath] = useState<string | null>(null);
  const [terminalOutput, setTerminalOutput] = useState<string>('');
  const [terminalConnected, setTerminalConnected] = useState(false);

  const editorRef = useRef<any>(null);
  const consoleRef = useRef<HTMLDivElement>(null);
  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<any>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsUrlRef = useRef<string>('');

  // Detect protocol (ws:// vs wss://) based on current page location
  const getWsUrl = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    return `${protocol}//${host}/api/lab/terminal/${encodeURIComponent(roomId)}/${encodeURIComponent(user.id)}/${encodeURIComponent(String(dayNumberProp))}`;
  }, [roomId, user.id, dayNumberProp]);

  // Load lab content from API
  async function loadLabContent() {
    try {
      const res = await api.rooms.getLabContent(roomId, dayNumberProp);
      if (res.starterCode) {
        setFileContents((prev) => ({ ...prev, 'starter.py': res.starterCode }));
      }
      if (res.readme) {
        setFileContents((prev) => ({ ...prev, 'README.md': res.readme }));
      }
      if (res.testGateOutput) {
        setFileContents((prev) => ({ ...prev, 'test_gate.py': res.testGateOutput }));
      }
      if (res.fixtures) {
        Object.entries(res.fixtures).forEach(([name, content]) => {
          setFileContents((prev) => ({ ...prev, [`fixtures/${name}`]: content }));
        });
      }
      if (res.workspacePath) {
        setWorkspacePath(res.workspacePath);
      }
      // Ensure starter.py has a default if empty
      if (!fileContents['starter.py']) {
        setFileContents((prev) => ({ ...prev, 'starter.py': DEFAULT_STARTER_CODE }));
      }
      if (!fileContents['README.md']) {
        setFileContents((prev) => ({ ...prev, 'README.md': DEFAULT_README }));
      }
    } catch (err) {
      // Fall back to default starter code if API unavailable
      setFileContents((prev) => ({
        ...prev,
        'starter.py': prev['starter.py'] || DEFAULT_STARTER_CODE,
        'README.md': prev['README.md'] || DEFAULT_README,
      }));
    }
  }

  // Load workspace file list
  async function loadWorkspaceFiles() {
    try {
      const res = await api.rooms.getLabWorkspaceFiles ? await (api.rooms as any).getLabWorkspaceFiles(roomId, { dayNumber: dayNumberProp }) : null;
      if (res?.files) {
        setFiles(res.files);
        // Auto-select starter.py if present
        const starter = res.files.find((f: any) => f.name === 'starter.py');
        if (starter) setActiveFile(starter.path);
      }
    } catch {
      // Workspace files endpoint may not exist yet on older deployments
    }
  }

  useEffect(() => {
    loadLabContent();
    loadWorkspaceFiles();
  }, [roomId, dayNumberProp]);

  // Initialize terminal WebSocket
  useEffect(() => {
    if (screen !== 'workspace') return;

    const url = getWsUrl();
    wsUrlRef.current = url;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setTerminalConnected(true);
      addTerminalLine('Terminal connected. Working directory: workspace', 'system');
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'init') {
          addTerminalLine(`$ Terminal ready at ${msg.cwd}`, 'system');
        } else if (msg.type === 'output') {
          addTerminalOutput(msg.data);
        } else if (msg.type === 'exit') {
          addTerminalLine('\r\n[Shell exited]', 'system');
          setTerminalConnected(false);
        } else if (msg.type === 'error') {
          addTerminalOutput(msg.data);
        }
      } catch {
        // Ignore parse errors
      }
    };

    ws.onclose = () => {
      setTerminalConnected(false);
      addTerminalLine('[Terminal disconnected]', 'system');
    };

    ws.onerror = () => {
      setTerminalConnected(false);
      addTerminalLine('[Terminal connection error]', 'system');
    };

    return () => {
      if (ws) ws.close();
      wsRef.current = null;
    };
  }, [screen, getWsUrl]);

  function addTerminalLine(text: string, type: 'system' | 'input' | 'output' | 'pass' | 'fail' = 'system') {
    if (!consoleRef.current) return;
    const line = document.createElement('div');
    line.className = 'console-line mb-0.5';
    line.textContent = text;
    if (type === 'pass') line.style.color = GREEN;
    if (type === 'fail') line.style.color = RED;
    if (type === 'input') line.style.color = BLUE;
    consoleRef.current.appendChild(line);
    consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
  }

  function addTerminalOutput(text: string) {
    setTerminalOutput((prev) => prev + text);
    if (!terminalContainerRef.current) return;
    terminalContainerRef.current.scrollTop = terminalContainerRef.current.scrollHeight;
  }

  function sendTerminalInput(data: string) {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'input', data }));
    }
  }

  function getLanguageForFile(fileName: string): string {
    if (fileName.endsWith('.py')) return 'python';
    if (fileName.endsWith('.md')) return 'markdown';
    if (fileName.endsWith('.json')) return 'json';
    return 'text';
  }

  function handleFileSelect(filePath: string) {
    setActiveFile(filePath);
    // Ensure content loaded
    if (!fileContents[filePath]) {
      setFileContents((prev) => ({ ...prev, [filePath]: '' }));
    }
  }

  function handleSave() {
    const content = fileContents[activeFile] || '';
    setUnsaved(false);
    addTerminalLine(`$ file saved: ${activeFile}`, 'system');

    // Save to student's isolated workspace
    (async () => {
      try {
        await api.rooms.labWorkspaceSave
          ? await (api.rooms as any).labWorkspaceSave(roomId, {
              dayNumber: dayNumberProp,
              filePath: activeFile,
              content,
            })
          : await fetch(`/api/rooms/${roomId}/lab-workspace/save`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ dayNumber: dayNumberProp, filePath: activeFile, content }),
            });
      } catch (err) {
        console.error('Failed to save to workspace:', err);
        addTerminalLine(`$ save failed: ${activeFile}`, 'system');
      }
    })();
  }

  function handleAutoSave() {
    setUnsaved(true);
  }

  function handleRunTests() {
    const starterCode = fileContents['starter.py'] || DEFAULT_STARTER_CODE;
    if (!starterCode.trim()) {
      addTerminalLine('FAIL — starter.py is empty', 'fail');
      return;
    }

    setRunning(true);
    setCheckResults([]);
    addTerminalLine(`$ python -m pytest test_gate.py starter.py`, 'input');

    (async () => {
      try {
        const res = await api.rooms.runLabGate(roomId, dayNumberProp, starterCode);
        setCheckResults([]);
        const passed = res.passed;
        const scoreVal = res.score ?? 0;
        setScore(scoreVal);

        // Parse output into check lines
        const outputLines = String(res.output || '').split('\n');
        outputLines.forEach((line) => {
          if (line.trim()) {
            const isPass = line.includes('PASS') || line.includes('[PASS]');
            addTerminalLine(line, isPass ? 'pass' : 'fail');
          }
        });

        if (passed) {
          setStatus('cleared');
          addTerminalLine(`All checks passed. Module cleared. Score: ${scoreVal}/${MARKS_TOTAL}`, 'system');
        } else {
          setStatus('in-progress');
          addTerminalLine(`Score: ${scoreVal}/${MARKS_TOTAL}. Fix failing checks and run again.`, 'system');
        }
      } catch (err) {
        addTerminalLine(`Gate execution failed: ${err}`, 'fail');
      } finally {
        setRunning(false);
      }
    })();
  }

  function handleBack() {
    setScreen('portal');
    setUnsaved(false);
    setCheckResults([]);
    setScore(0);
    setStatus('not-started');
    setFileContents({});
    setActiveFile('starter.py');
    setWorkspacePath(null);
    setFiles([]);
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }

  // Portal screen
  const portal = (
    <div style={{ ...{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }, minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <div style={{ padding: '24px 32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: 16 }}>INTERNSHIP SYNOVERS</span>
          <span style={{ color: '#94a3b8', fontSize: 12, fontFamily: 'monospace' }}>|</span>
          <span style={{ color: '#475569', fontSize: 14 }}>{MODULE_TITLE}</span>
        </div>

        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <div
            style={{
              backgroundColor: '#ffffff',
              padding: '32px 40px',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
              <div>
                <div style={{ color: '#94a3b8', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Module ID
                </div>
                <div style={{ color: '#0f172a', fontSize: 16, fontWeight: 600, fontFamily: 'monospace' }}>
                  {MODULE_ID}
                </div>
              </div>
              <div
                style={{
                  padding: '6px 12px',
                  borderRadius: '4px',
                  fontSize: 12,
                  fontWeight: 600,
                  backgroundColor: status === 'cleared' ? '#ecfdf5' : '#fef2f2',
                  color: status === 'cleared' ? '#047857' : '#b91c1c',
                  border: `1px solid ${status === 'cleared' ? '#047857' : '#b91c1c'}`,
                }}
              >
                {status === 'cleared' ? 'Cleared' : 'Not Started'}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 24, marginBottom: 24 }}>
              <div style={{ flex: 1 }}>
                <div style={{ color: '#94a3b8', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Score
                </div>
                <div style={{ color: '#0f172a', fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {score} / {MARKS_TOTAL}
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ color: '#94a3b8', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Dates
                </div>
                <div style={{ color: '#0f172a', fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>
                  {START_DATE} – {END_DATE}
                </div>
              </div>
            </div>

            <button
              onClick={() => setScreen('workspace')}
              disabled={running}
              style={{
                width: '100%',
                padding: '12px 24px',
                backgroundColor: '#0b4f5c',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontSize: 14,
                fontWeight: 600,
                cursor: running ? 'not-allowed' : 'pointer',
                opacity: running ? 0.6 : 1,
                transition: 'background-color 0.15s ease',
              }}
            >
              Open Lab
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  // Editor view hook
  const [editorView, setEditorView] = useState<EditorView | null>(null);
  const currentContent = fileContents[activeFile] || '';
  const currentLanguage = getLanguageForFile(activeFile);

  useEffect(() => {
    if (!editorRef.current) return;
    const view = new EditorView({
      doc: currentContent,
      extensions: editorExtensions(currentLanguage),
      parent: editorRef.current,
    });
    setEditorView(view);

    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: currentContent },
      selection: { anchor: 0, head: 0 },
    });

    return () => {
      view.destroy();
      setEditorView(null);
    };
    // Re-create when active file or language changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFile, currentLanguage]);

  // Sync editor content to state when user types
  useEffect(() => {
    if (!editorView) return;
    const update = editorView.dispatch({
      changes: { from: 0, to: editorView.state.doc.length, insert: currentContent },
      selection: { anchor: editorView.state.selection.main.head, head: editorView.state.selection.main.head },
    });
    // We don't auto-sync to avoid loops; user edits update via onChange below
  }, [currentContent, editorView, activeFile]);

  function handleEditorChange(updates: any) {
    const newContent = updates.state.doc.toString();
    setFileContents((prev) => ({ ...prev, [activeFile]: newContent }));
    setUnsaved(true);
  }

  // Workspace screen
  const workspace = (
    <div style={{ ...{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }, backgroundColor: IDE_BG, color: IDE_TEXT, minHeight: '100vh', height: '100vh', overflow: 'hidden' }}>
      {/* Top bar */}
      <div style={{ backgroundColor: IDE_SIDEBAR, borderBottom: `1px solid ${IDE_BORDER}`, padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
        <button
          onClick={handleBack}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: 'none',
            border: 'none',
            color: IDE_TEXT_MUTED,
            fontSize: 13,
            cursor: 'pointer',
            padding: '6px 10px',
            borderRadius: '4px',
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = IDE_TEXT; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = IDE_TEXT_MUTED; }}
        >
          <X size={14} /> Back
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: IDE_TEXT, fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {MODULE_ID} — {MODULE_TITLE}
          </div>
          <div style={{ color: IDE_TEXT_MUTED, fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>
            {activeFile} · {unsaved ? 'Unsaved' : 'Saved'} · Day {dayNumberProp}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 600,
              color: terminalConnected ? GREEN : RED_TEXT,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: terminalConnected ? GREEN : RED, display: 'inline-block' }} />
            {terminalConnected ? 'Terminal Live' : 'Terminal Offline'}
          </span>
          <button
            onClick={handleSave}
            disabled={!unsaved || running}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: IDE_SIDEBAR,
              border: `1px solid ${IDE_BORDER}`,
              color: IDE_TEXT,
              fontSize: 12,
              padding: '6px 12px',
              borderRadius: '4px',
              cursor: (!unsaved || running) ? 'not-allowed' : 'pointer',
              opacity: (!unsaved || running) ? 0.5 : 1,
            }}
          >
            <Save size={14} /> Save
          </button>
          <button
            onClick={handleRunTests}
            disabled={running}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: '#0b4f5c',
              border: 'none',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 600,
              padding: '6px 16px',
              borderRadius: '4px',
              cursor: running ? 'not-allowed' : 'pointer',
              opacity: running ? 0.6 : 1,
            }}
          >
            <Play size={14} /> Run Tests
          </button>
        </div>
      </div>

      {/* Split panes: File tree | Editor + Terminal */}
      <div style={{ display: 'flex', flex: 1, height: 'calc(100vh - 44px)' }}>
        {/* Left pane: File explorer */}
        <div style={{ width: '260px', borderRight: `1px solid ${IDE_BORDER}`, backgroundColor: IDE_SIDEBAR, display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
          <div style={{ padding: '10px 16px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#0a0b10', display: 'flex', alignItems: 'center', gap: 8, color: IDE_TEXT_MUTED, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            <FileCode size={14} /> Workspace
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '8px' }}>
            {files.length > 0 ? (
              files.map((f) => (
                <div
                  key={f.path}
                  onClick={() => handleFileSelect(f.path)}
                  style={{
                    padding: '6px 12px',
                    fontSize: 12,
                    color: f.path === activeFile ? '#ffffff' : IDE_TEXT_MUTED,
                    backgroundColor: f.path === activeFile ? '#1f2937' : 'transparent',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    borderLeft: f.type === 'directory' ? '2px solid #3b82f6' : '2px solid transparent',
                    marginBottom: 4,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  {f.type === 'directory' ? '📁' : '📄'} {f.name}
                </div>
              ))
            ) : (
              <div style={{ padding: '16px 12px', fontSize: 11, color: IDE_TEXT_MUTED }}>
                Loading workspace files...
              </div>
            )}
          </div>
        </div>

        {/* Right pane: Editor + Terminal */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: IDE_BG }}>
          {/* Editor header */}
          <div style={{ padding: '8px 16px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#0a0b10', display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: IDE_TEXT_MUTED, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <Terminal size={14} /> {activeFile}
            </div>
            <div style={{ color: IDE_TEXT_MUTED, fontSize: 10 }}>{getLanguageForFile(activeFile)} · read-write</div>
          </div>

          {/* Editor */}
          <div ref={editorRef} style={{ flex: 1, minHeight: 0, backgroundColor: EDITOR_BG }} />

          {/* Results banner */}
          {checkResults.length > 0 && (
            <div style={{ padding: '8px 16px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#0a0b10', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
              {checkResults.map((r, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10 }}>
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      backgroundColor: r.passed ? GREEN : RED,
                      display: 'inline-block',
                    }}
                  />
                  <span style={{ color: r.passed ? GREEN : RED, fontVariantNumeric: 'tabular-nums' }}>
                    {r.passed ? '✓' : '✗'} {r.name}
                  </span>
                </div>
              ))}
              <div style={{ marginLeft: 'auto', color: IDE_TEXT_MUTED, fontSize: 10 }}>
                Score: {score} / {MARKS_TOTAL}
              </div>
            </div>
          )}

          {/* Terminal */}
          <div style={{ height: '40%', borderTop: `1px solid ${IDE_BORDER}`, backgroundColor: CONSOLE_BG, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div style={{ padding: '6px 16px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#07080c', display: 'flex', alignItems: 'center', gap: 8, color: IDE_TEXT_MUTED, fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', flexShrink: 0 }}>
              <Terminal size={12} /> Interactive Terminal
              <div style={{ marginLeft: 'auto', fontSize: 9, color: '#6b7280' }}>
                {terminalConnected ? 'bash · ws connected' : 'bash · disconnected'}
              </div>
            </div>
            <div
              ref={terminalContainerRef}
              style={{
                flex: 1,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div ref={consoleRef} style={{ flex: 1, overflowY: 'auto', padding: '10px 16px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', fontSize: 12, color: IDE_TEXT, outline: 'none' }}>
                <div style={{ color: IDE_TEXT_MUTED }}>$ terminal initializing...</div>
              </div>
              <div style={{ padding: '6px 16px', borderTop: `1px solid ${IDE_BORDER}`, backgroundColor: '#07080c', display: 'flex', gap: 8, flexShrink: 0 }}>
                <input
                  type="text"
                  autoFocus
                  readOnly={!terminalConnected}
                  placeholder={terminalConnected ? 'Type a command...' : 'Terminal not connected'}
                  style={{
                    flex: 1,
                    backgroundColor: '#03050a',
                    border: `1px solid ${IDE_BORDER}`,
                    color: IDE_TEXT,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    fontSize: 12,
                    padding: '6px 10px',
                    borderRadius: '4px',
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const val = (e.target as HTMLInputElement).value;
                      if (val.trim()) {
                        sendTerminalInput(val + '\r');
                        addTerminalLine(`$ ${val}`, 'input');
                        (e.target as HTMLInputElement).value = '';
                      }
                    }
                  }}
                />
                {!terminalConnected && (
                  <button
                    onClick={() => {
                      // Terminal reconnect attempted by remounting workspace
                      addTerminalLine('Attempting to reconnect terminal...', 'system');
                    }}
                    style={{
                      padding: '6px 12px',
                      fontSize: 11,
                      backgroundColor: '#1f2937',
                      border: `1px solid ${IDE_BORDER}`,
                      color: IDE_TEXT,
                      borderRadius: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    Reconnect
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return screen === 'portal' ? portal : workspace;
}
