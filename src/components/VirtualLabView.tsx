import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { AlertTriangle, CheckCircle2, Code2, HelpCircle, Lightbulb, Play, RefreshCw, Sparkles, Terminal, X, FolderOpen, FileCode, ChevronRight, ChevronDown, Maximize2, Minimize2, Copy, Save, Zap } from 'lucide-react';
import { api } from '../api';
import type { LabProgressEntry, User } from '../types';

interface VirtualLabViewProps {
  roomId: string;
  activeWaveNumber: number;
  user: User;
  onOpenAiWithQuestion?: (question: string) => void;
}

const MODULE_KEYS = ['concept_block', 'guided_stub', 'auto_check_gate', 'quick_review'] as const;
const MODULE_LABELS: Record<string, string> = {
  concept_block: 'Concept Block',
  guided_stub: 'Guided Stub',
  auto_check_gate: 'Auto-Check Gate',
  quick_review: 'Quick Review',
};
const MODULE_ICONS: Record<string, React.ReactNode> = {
  concept_block: <Lightbulb className="w-3.5 h-3.5" />,
  guided_stub: <Code2 className="w-3.5 h-3.5" />,
  auto_check_gate: <Terminal className="w-3.5 h-3.5" />,
  quick_review: <HelpCircle className="w-3.5 h-3.5" />,
};

const MODULE_DESCRIPTIONS: Record<string, string> = {
  concept_block: 'Read the zero-jargon analogy. Understand the mental model before coding.',
  guided_stub: 'Open starter.py. Replace every # TODO with real code. Save the file.',
  auto_check_gate: 'Run the gate. Read plain-English pass/fail. Fix failures, re-run.',
  quick_review: 'Confirm you understand why it works. Mark complete to unlock next module.',
};

interface LabFile {
  name: string;
  path: string;
  content: string;
  isEditable: boolean;
  language: string;
}

interface TerminalLine {
  type: 'command' | 'output' | 'error' | 'system';
  text: string;
}

export function VirtualLabView({ roomId, activeWaveNumber, user, onOpenAiWithQuestion }: VirtualLabViewProps) {
  const [dayNumber, setDayNumber] = useState(activeWaveNumber);
  const [labContent, setLabContent] = useState<{
    readme: string;
    starterCode: string;
    testGateOutput: string | null;
    fixtures: Record<string, string>;
  } | null>(null);
  const [progress, setProgress] = useState<Record<string, LabProgressEntry>>({});
  const [loading, setLoading] = useState(true);
  const [runningGate, setRunningGate] = useState(false);
  const [gateResult, setGateResult] = useState<{ passed: boolean; output: string; score: number } | null>(null);
  const [activeModule, setActiveModule] = useState<'concept_block' | 'guided_stub' | 'auto_check_gate' | 'quick_review'>('concept_block');
  
  // Virtual Lab Environment State
  const [labFiles, setLabFiles] = useState<LabFile[]>([]);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([]);
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalHistory, setTerminalHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isTerminalFocused, setIsTerminalFocused] = useState(false);
  const [terminalHeight, setTerminalHeight] = useState(200);
  const [showFileExplorer, setShowFileExplorer] = useState(true);
  const [editorHeight, setEditorHeight] = useState(400);
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminalInputRef = useRef<HTMLInputElement>(null);

  async function loadLabContent() {
    setLoading(true);
    try {
      const res = await api.rooms.getLabContent(roomId, dayNumber);
      setLabContent(res);
      
      // Build virtual file system
      const files: LabFile[] = [
        {
          name: 'README.md',
          path: '/README.md',
          content: res.readme,
          isEditable: false,
          language: 'markdown',
        },
        {
          name: 'starter.py',
          path: '/starter.py',
          content: res.starterCode,
          isEditable: true,
          language: 'python',
        },
        {
          name: 'test_gate.py',
          path: '/test_gate.py',
          content: res.testGateOutput || '# Auto-check gate script (read-only)',
          isEditable: false,
          language: 'python',
        },
      ];
      
      // Add fixture files
      Object.entries(res.fixtures).forEach(([name, content]) => {
        files.push({
          name,
          path: `/fixtures/${name}`,
          content,
          isEditable: false,
          language: name.endsWith('.json') ? 'json' : 'text',
        });
      });
      
      setLabFiles(files);
      setActiveFile('/starter.py');
      setFileContent(res.starterCode);
      
      // Initialize terminal with welcome message
      setTerminalLines([
        { type: 'system', text: `╔══════════════════════════════════════════════════════════════╗` },
        { type: 'system', text: `║         SprintSim Virtual Lab — Day ${dayNumber} Environment         ║` },
        { type: 'system', text: `╠══════════════════════════════════════════════════════════════╣` },
        { type: 'system', text: `║  Welcome to your isolated lab environment.                    ║` },
        { type: 'system', text: `║  Type 'help' for available commands.                          ║` },
        { type: 'system', text: `╚══════════════════════════════════════════════════════════════╝` },
        { type: 'system', text: '' },
        { type: 'system', text: `$ ` },
      ]);
    } catch (err) {
      console.error('Failed to load lab content:', err);
    } finally {
      setLoading(false);
    }
  }

  async function loadProgress() {
    try {
      const res = await api.rooms.labProgressMy(roomId);
      const map: Record<string, LabProgressEntry> = {};
      res.labProgress.forEach((p) => { map[p.moduleKey] = p; });
      setProgress(map);
    } catch (err) {
      console.error('Failed to load progress:', err);
    }
  }

  useEffect(() => {
    loadLabContent();
    loadProgress();
  }, [roomId, dayNumber]);

  function getModuleStatus(moduleKey: string): 'LOCKED' | 'IN_PROGRESS' | 'CLEARED' {
    return progress[moduleKey]?.status ?? 'LOCKED';
  }

  function canAccessModule(moduleKey: string): boolean {
    const idx = MODULE_KEYS.indexOf(moduleKey as any);
    if (idx === 0) return true;
    const prevKey = MODULE_KEYS[idx - 1];
    return getModuleStatus(prevKey) === 'CLEARED';
  }

  async function startModule(moduleKey: string) {
    if (!canAccessModule(moduleKey)) return;
    setActiveModule(moduleKey as any);
    if (getModuleStatus(moduleKey) === 'LOCKED') {
      await api.rooms.updateLabProgress(roomId, dayNumber, moduleKey, { status: 'IN_PROGRESS', attempts: 1 });
      loadProgress();
    }
  }

  function addTerminalLine(line: TerminalLine) {
    setTerminalLines(prev => [...prev, line]);
  }

  function clearTerminal() {
    setTerminalLines([
      { type: 'system', text: `╔══════════════════════════════════════════════════════════════╗` },
      { type: 'system', text: `║         SprintSim Virtual Lab — Day ${dayNumber} Environment         ║` },
      { type: 'system', text: `╠══════════════════════════════════════════════════════════════╣` },
      { type: 'system', text: `║  Terminal cleared. Type 'help' for commands.                  ║` },
      { type: 'system', text: `╚══════════════════════════════════════════════════════════════╝` },
      { type: 'system', text: '' },
      { type: 'system', text: `$ ` },
    ]);
  }

  async function executeCommand(cmd: string) {
    const trimmed = cmd.trim();
    if (!trimmed) return;
    
    addTerminalLine({ type: 'command', text: `$ ${trimmed}` });
    setTerminalHistory(prev => [...prev.slice(-50), trimmed]);
    setHistoryIndex(-1);
    
    const parts = trimmed.split(' ');
    const command = parts[0].toLowerCase();
    const args = parts.slice(1);
    
    switch (command) {
      case 'help':
        addTerminalLine({ type: 'output', text: `Available commands:` });
        addTerminalLine({ type: 'output', text: `  help              - Show this help` });
        addTerminalLine({ type: 'output', text: `  ls [path]         - List files (default: /)` });
        addTerminalLine({ type: 'output', text: `  cat <file>        - View file contents` });
        addTerminalLine({ type: 'output', text: `  run               - Run the auto-check gate (test_gate.py)` });
        addTerminalLine({ type: 'output', text: `  python <file>     - Run a Python file` });
        addTerminalLine({ type: 'output', text: `  clear             - Clear terminal` });
        addTerminalLine({ type: 'output', text: `  status            - Show module progress` });
        addTerminalLine({ type: 'output', text: `  hint              - Get Socratic AI hint for current module` });
        addTerminalLine({ type: 'output', text: `  next              - Advance to next module (if cleared)` });
        break;
        
      case 'ls':
        const targetPath = args[0] || '/';
        const filesInPath = labFiles.filter(f => {
          if (targetPath === '/') return !f.path.includes('/fixtures/');
          return f.path.startsWith(targetPath.replace(/\/$/, '') + '/');
        });
        addTerminalLine({ type: 'output', text: filesInPath.map(f => {
          const icon = f.isEditable ? '📝' : '📄';
          const size = `${f.content.length} bytes`;
          return `  ${icon} ${f.name.padEnd(20)} ${size}`;
        }).join('\n') });
        break;
        
      case 'cat':
        if (!args[0]) {
          addTerminalLine({ type: 'error', text: `Usage: cat <file>` });
          break;
        }
        const file = labFiles.find(f => f.name === args[0] || f.path === args[0] || f.path.endsWith('/' + args[0]));
        if (file) {
          addTerminalLine({ type: 'output', text: `--- ${file.path} ---` });
          addTerminalLine({ type: 'output', text: file.content });
          addTerminalLine({ type: 'output', text: `--- EOF ---` });
        } else {
          addTerminalLine({ type: 'error', text: `File not found: ${args[0]}` });
        }
        break;
        
      case 'run':
        await runAutoCheckGateFromTerminal();
        break;
        
      case 'python':
        if (!args[0]) {
          addTerminalLine({ type: 'error', text: `Usage: python <file>` });
          break;
        }
        addTerminalLine({ type: 'output', text: `[Simulated] Running python ${args[0]}...` });
        addTerminalLine({ type: 'output', text: `Use 'run' command to execute the auto-check gate against your starter.py` });
        break;
        
      case 'clear':
        clearTerminal();
        break;
        
      case 'status':
        addTerminalLine({ type: 'output', text: `Module Status:` });
        MODULE_KEYS.forEach((key, i) => {
          const status = getModuleStatus(key);
          const icon = status === 'CLEARED' ? '✓' : status === 'IN_PROGRESS' ? '▶' : '○';
          const label = MODULE_LABELS[key];
          addTerminalLine({ type: 'output', text: `  ${icon} ${i + 1}. ${label} — ${status}` });
        });
        break;
        
      case 'hint':
        askSocraticHint();
        addTerminalLine({ type: 'system', text: `💡 Socratic AI hint requested. Check the AI Assistant panel.` });
        break;
        
      case 'next':
        const currentIdx = MODULE_KEYS.indexOf(activeModule);
        if (currentIdx < MODULE_KEYS.length - 1 && getModuleStatus(activeModule) === 'CLEARED') {
          startModule(MODULE_KEYS[currentIdx + 1]);
          addTerminalLine({ type: 'system', text: `➡️  Advanced to ${MODULE_LABELS[MODULE_KEYS[currentIdx + 1]]}` });
        } else {
          addTerminalLine({ type: 'error', text: `Cannot advance. Complete current module first.` });
        }
        break;
        
      default:
        addTerminalLine({ type: 'error', text: `Unknown command: ${command}. Type 'help' for available commands.` });
    }
    
    addTerminalLine({ type: 'system', text: `$ ` });
    setTerminalInput('');
    
    // Scroll to bottom
    setTimeout(() => {
      if (terminalRef.current) {
        terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
      }
    }, 0);
  }

  async function runAutoCheckGateFromTerminal() {
    if (!labContent || runningGate) return;
    setRunningGate(true);
    setGateResult(null);
    
    addTerminalLine({ type: 'system', text: `🔄 Running auto-check gate...` });
    addTerminalLine({ type: 'system', text: `   Executing test_gate.py against your starter.py...` });
    addTerminalLine({ type: 'system', text: '' });
    
    try {
      const res = await api.rooms.runLabGate(roomId, dayNumber, fileContent);
      setGateResult({ passed: res.passed, output: res.output, score: res.score });
      
      // Stream output line by line for effect
      const lines = res.output.split('\n');
      for (const line of lines) {
        if (line.trim()) {
          const type = line.includes('FAIL') ? 'error' : line.includes('PASS') || line.includes('CLEARED') ? 'output' : 'output';
          addTerminalLine({ type, text: `   ${line}` });
          await new Promise(r => setTimeout(r, 50)); // Simulate streaming
        }
      }
      
      if (res.passed) {
        addTerminalLine({ type: 'output', text: '' });
        addTerminalLine({ type: 'output', text: `✅ GATE CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   You may now proceed to Quick Review module.` });
        
        await api.rooms.updateLabProgress(roomId, dayNumber, 'auto_check_gate', { 
          status: 'CLEARED', 
          bestScore: res.score, 
          clearedAt: new Date().toISOString() 
        });
        await api.rooms.updateLabProgress(roomId, dayNumber, 'quick_review', { status: 'IN_PROGRESS' });
        loadProgress();
      } else {
        addTerminalLine({ type: 'error', text: '' });
        addTerminalLine({ type: 'error', text: `❌ GATE NOT CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Fix the failures above, edit starter.py, then run 'run' again.` });
        
        await api.rooms.updateLabProgress(roomId, dayNumber, 'auto_check_gate', { 
          status: 'IN_PROGRESS', 
          attempts: (progress.auto_check_gate?.attempts ?? 0) + 1, 
          bestScore: Math.max(progress.auto_check_gate?.bestScore ?? 0, res.score) 
        });
        loadProgress();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gate execution failed';
      addTerminalLine({ type: 'error', text: `❌ Gate execution error: ${msg}` });
      setGateResult({ passed: false, output: msg, score: 0 });
    } finally {
      setRunningGate(false);
      addTerminalLine({ type: 'system', text: `$ ` });
    }
  }

  async function completeQuickReview() {
    await api.rooms.updateLabProgress(roomId, dayNumber, 'quick_review', { status: 'CLEARED', clearedAt: new Date().toISOString() });
    loadProgress();
    if (dayNumber < 15) {
      setDayNumber(d => d + 1);
    }
  }

  function handleFileContentChange(e: FormEvent<HTMLTextAreaElement>) {
    const newContent = e.currentTarget.value;
    setFileContent(newContent);
    setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: newContent } : f));
  }

  function askSocraticHint() {
    if (!onOpenAiWithQuestion) return;
    const moduleHints: Record<string, string> = {
      concept_block: `Explain the kitchen metaphor for Frontend/Backend/Data in simple terms. Why does the order ticket (API) matter?`,
      guided_stub: `I'm stuck on the validate_grievance function in starter.py. What should I check first for empty text? For invalid severity? For ward_id? Give me a hint, not the answer.`,
      auto_check_gate: `The auto-check gate failed. How do I read the plain-English output to know what to fix? What does a typical FAIL message look like?`,
      quick_review: `How do I know I really understand this? What questions should I ask myself before marking Quick Review complete?`,
    };
    onOpenAiWithQuestion(moduleHints[activeModule] || 'Give me a Socratic hint for this module.');
  }

  function handleTerminalKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      executeCommand(terminalInput);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (terminalHistory.length > 0 && historyIndex < terminalHistory.length - 1) {
        const newIndex = historyIndex + 1;
        setHistoryIndex(newIndex);
        setTerminalInput(terminalHistory[terminalHistory.length - 1 - newIndex]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex > 0) {
        const newIndex = historyIndex - 1;
        setHistoryIndex(newIndex);
        setTerminalInput(terminalHistory[terminalHistory.length - 1 - newIndex]);
      } else if (historyIndex === 0) {
        setHistoryIndex(-1);
        setTerminalInput('');
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      // Simple tab completion for commands
      const commands = ['help', 'ls', 'cat', 'run', 'python', 'clear', 'status', 'hint', 'next'];
      const matches = commands.filter(c => c.startsWith(terminalInput.toLowerCase()));
      if (matches.length === 1) {
        setTerminalInput(matches[0]);
      } else if (matches.length > 1) {
        addTerminalLine({ type: 'output', text: matches.join('  ') });
        addTerminalLine({ type: 'system', text: `$ ${terminalInput}` });
      }
    }
  }

  function handleTerminalBlur() {
    setIsTerminalFocused(false);
  }

  function handleTerminalFocus() {
    setIsTerminalFocused(true);
    terminalInputRef.current?.focus();
  }

  function saveFile() {
    if (!activeFile) return;
    const file = labFiles.find(f => f.path === activeFile);
    if (file && file.isEditable) {
      addTerminalLine({ type: 'system', text: `💾 Saved ${file.name}` });
      addTerminalLine({ type: 'system', text: `$ ` });
    }
  }

  if (loading) {
    return (
      <div className="h-full bg-surface border border-hairline rounded-xl flex items-center justify-center">
        <div className="text-center p-8">
          <div className="w-8 h-8 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-medium text-ink">Loading Virtual Lab Day {dayNumber}...</p>
          <p className="text-xs text-ink-muted mt-1">Initializing isolated environment</p>
        </div>
      </div>
    );
  }

  if (!labContent) {
    return (
      <div className="h-full bg-surface border border-hairline rounded-xl flex flex-col items-center justify-center p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-[#FEF2F2] flex items-center justify-center mb-4">
          <AlertTriangle className="w-8 h-8 text-[#B91C1C]" />
        </div>
        <p className="text-sm font-medium text-ink">Lab Environment Not Available</p>
        <p className="text-xs text-ink-muted mt-1 max-w-xs">
          Day {dayNumber} lab files not found. Contact your mentor to set up the virtual lab environment.
        </p>
      </div>
    );
  }

  const currentStatus = getModuleStatus(activeModule);
  const isModuleCleared = currentStatus === 'CLEARED';
  const isModuleActive = currentStatus === 'IN_PROGRESS';

  return (
    <div className="h-full flex flex-col bg-surface border border-hairline rounded-xl overflow-hidden">
      {/* Lab Header */}
      <div className="px-4 py-3 border-b border-hairline bg-inset flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#2563EB]/10 flex items-center justify-center">
            <Terminal className="w-5 h-5 text-[#2563EB]" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-ink">Virtual Lab — Day {dayNumber}</h1>
            <p className="text-[11px] text-ink-muted">Isolated environment • {labFiles.length} files • Auto-check gate ready</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFileExplorer(!showFileExplorer)}
            className="px-3 py-1.5 rounded-lg border border-hairline bg-surface hover:bg-inset text-xs font-medium text-ink transition-colors flex items-center gap-1.5"
            title="Toggle file explorer"
          >
            {showFileExplorer ? <ChevronRight /> : <ChevronDown />} Files
          </button>
          <div className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold uppercase tracking-wider ${isModuleCleared ? 'bg-[#ECFDF5] text-[#047857]' : isModuleActive ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'bg-[#F3F4F6] text-[#6B7280]'}`}>
            {currentStatus}
          </div>
        </div>
      </div>

      {/* Main Lab Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* File Explorer Sidebar */}
        {showFileExplorer && (
          <aside className="w-64 border-r border-hairline bg-surface flex flex-col overflow-hidden">
            <div className="px-3 py-2.5 border-b border-hairline bg-inset flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Lab Files</span>
              <FolderOpen className="w-3.5 h-3.5 text-ink-muted" />
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              <div className="space-y-1">
                {labFiles.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => {
                      setActiveFile(file.path);
                      setFileContent(file.content);
                    }}
                    className={`w-full px-2.5 py-2 rounded-lg text-left text-xs transition-all flex items-center gap-2 ${
                      activeFile === file.path
                        ? 'bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/20'
                        : 'text-ink-secondary hover:bg-inset'
                    }`}
                  >
                    {file.isEditable ? <FileCode className="w-3.5 h-3.5" /> : <FolderOpen className="w-3.5 h-3.5" />}
                    <span className="truncate flex-1">{file.name}</span>
                    {!file.isEditable && <span className="text-[9px] px-1.5 py-0.5 rounded bg-surface border border-hairline text-ink-muted">RO</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-2 pb-2">
              <div className="text-[10px] font-medium text-ink-muted uppercase tracking-wider mb-2">Module Tracker</div>
              <div className="space-y-1.5">
                {MODULE_KEYS.map((moduleKey) => {
                  const status = getModuleStatus(moduleKey);
                  const accessible = canAccessModule(moduleKey);
                  const isDone = status === 'CLEARED';
                  return (
                    <button
                      key={moduleKey}
                      type="button"
                      onClick={() => accessible && startModule(moduleKey)}
                      disabled={!accessible}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-[11px] transition-all ${
                        activeModule === moduleKey
                          ? 'bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/20'
                          : isDone
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : status === 'IN_PROGRESS'
                          ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                          : accessible
                          ? 'text-ink-secondary hover:bg-inset'
                          : 'opacity-40 text-ink-muted cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-medium ${isDone ? 'bg-[#047857] text-white' : status === 'IN_PROGRESS' ? 'bg-[#1D4ED8] text-white' : 'bg-surface border border-hairline text-ink-muted'}`}>
                          {isDone ? <CheckCircle2 className="w-3 h-3" /> : MODULE_KEYS.indexOf(moduleKey) + 1}
                        </span>
                        <span className="truncate">{MODULE_LABELS[moduleKey]}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* Editor + Terminal */}
        <div className="flex-1 flex flex-col overflow-hidden relative">
          {/* Editor Pane */}
          <div className="flex-1 border-b border-hairline bg-surface relative" style={{ height: `${editorHeight}px`, minHeight: '200px', maxHeight: 'calc(100% - 120px)' }}>
            <div className="px-3 py-2 border-b border-hairline bg-inset flex items-center justify-between">
              <div className="flex items-center gap-2">
                {activeFile && labFiles.find(f => f.path === activeFile) && (
                  <>
                    {(labFiles.find(f => f.path === activeFile)!.isEditable ? <FileCode /> : <FolderOpen />) as React.ReactNode}
                    <span className="text-xs font-medium text-ink truncate max-w-[200px]">
                      {labFiles.find(f => f.path === activeFile)!.name}
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-inset border border-hairline text-ink-muted font-mono uppercase">
                      {labFiles.find(f => f.path === activeFile)!.language}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {activeFile && labFiles.find(f => f.path === activeFile)?.isEditable && (
                  <button
                    type="button"
                    onClick={saveFile}
                    className="px-2.5 py-1 rounded-lg border border-hairline bg-surface hover:bg-inset text-[10px] font-medium text-ink transition-colors flex items-center gap-1"
                    title="Save (Ctrl+S)"
                  >
                    <Save className="w-3 h-3" />
                    Save
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditorHeight(h => Math.min(h + 100, 600))}
                  className="p-1.5 rounded-lg border border-hairline bg-surface hover:bg-inset text-ink-muted transition-colors"
                  title="Increase editor height"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditorHeight(h => Math.max(h - 100, 150))}
                  className="p-1.5 rounded-lg border border-hairline bg-surface hover:bg-inset text-ink-muted transition-colors"
                  title="Decrease editor height"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            
            <div className="absolute inset-0 p-2" style={{ top: '38px' }}>
              {activeFile ? (
                <textarea
                  value={fileContent}
                  onChange={handleFileContentChange}
                  className="w-full h-full font-mono text-xs bg-surface text-ink border border-hairline rounded-lg resize-none focus:outline-none focus:ring-1 focus:ring-[#2563EB] p-3"
                  spellCheck={false}
                  placeholder={labFiles.find(f => f.path === activeFile)?.isEditable 
                    ? '# Replace every # TODO with real code...' 
                    : '# Read-only file — use terminal to view other files'}
                  readOnly={!labFiles.find(f => f.path === activeFile)?.isEditable}
                  onKeyDown={(e) => {
                    if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      saveFile();
                    }
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-ink-muted text-xs">
                  Select a file from the explorer
                </div>
              )}
            </div>
            
            {/* Resize handle */}
            <div 
              className="absolute bottom-0 left-0 right-0 h-1 cursor-row-resize bg-transparent hover:bg-[#2563EB]/20 transition-colors"
              onMouseDown={(e) => {
                e.preventDefault();
                const startY = e.clientY;
                const startHeight = editorHeight;
                const onMouseMove = (moveEvent: MouseEvent) => {
                  const delta = startY - moveEvent.clientY;
                  setEditorHeight(Math.max(150, Math.min(600, startHeight + delta)));
                };
                const onMouseUp = () => {
                  document.removeEventListener('mousemove', onMouseMove);
                  document.removeEventListener('mouseup', onMouseUp);
                };
                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
              }}
            />
          </div>

          {/* Terminal Pane */}
          <div className="flex-1 min-h-[180px] max-h-[400px] bg-[#0D1117] relative flex flex-col">
            <div className="px-3 py-2 border-b border-[#30363D] bg-[#161B22] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#28CA42]" />
                <span className="text-[10px] font-mono text-[#8B949E] ml-2">terminal — Day {dayNumber} Lab</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`text-[9px] px-1.5 py-0.5 rounded ${runningGate ? 'bg-[#FFBD2E]/20 text-[#FFBD2E]' : 'bg-[#28CA42]/20 text-[#28CA42]'}`}>
                  {runningGate ? <Zap className="w-2.5 h-2.5 inline-block animate-pulse" /> : '●'} {runningGate ? 'Running...' : 'Ready'}
                </span>
                <button
                  type="button"
                  onClick={clearTerminal}
                  className="p-1.5 rounded-lg border border-[#30363D] bg-[#161B22] hover:bg-[#21262D] text-[#8B949E] transition-colors"
                  title="Clear terminal"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            
            <div 
              ref={terminalRef}
              className="flex-1 overflow-y-auto p-3 font-mono text-xs text-[#E6EDF3]"
              onClick={handleTerminalFocus}
            >
              {terminalLines.map((line, i) => (
                <div key={i} className="whitespace-pre-wrap break-all leading-relaxed">
                  <span className={`
                    ${line.type === 'command' && 'text-[#7EE787]'}
                    ${line.type === 'output' && 'text-[#E6EDF3]'}
                    ${line.type === 'error' && 'text-[#F85149]'}
                    ${line.type === 'system' && 'text-[#8B949E]'}
                  `}>
                    {line.text}
                  </span>
                </div>
              ))}
            </div>
            
            {/* Terminal Input */}
            <div className="px-3 py-2 border-t border-[#30363D] bg-[#161B22] flex items-center gap-2">
              <span className="text-[#7EE787] font-mono text-xs shrink-0">$</span>
              <input
                ref={terminalInputRef}
                type="text"
                value={terminalInput}
                onChange={(e) => setTerminalInput(e.target.value)}
                onKeyDown={handleTerminalKeyDown}
                onFocus={handleTerminalFocus}
                onBlur={handleTerminalBlur}
                className="flex-1 bg-transparent border-none text-[#E6EDF3] text-xs font-mono focus:outline-none"
                placeholder="Type 'help' for commands..."
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Day Selector Bar */}
      <div className="px-4 py-3 border-t border-hairline bg-inset">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-ink-muted">Switch Day:</span>
          <div className="flex flex-wrap gap-1.5 flex-1">
            {Array.from({ length: 15 }, (_, i) => i + 1).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => { setDayNumber(d); setTerminalInput(''); }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium tabular-nums transition-all ${d === dayNumber ? 'bg-[#2563EB] text-white shadow-sm' : d <= activeWaveNumber ? 'bg-surface border border-hairline text-ink hover:bg-inset' : 'bg-surface border border-hairline text-ink-muted cursor-not-allowed opacity-50'}`}
                disabled={d > activeWaveNumber}
                title={d > activeWaveNumber ? `Unlocks at Wave ${d}` : ''}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}