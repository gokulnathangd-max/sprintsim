import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Code2,
  Copy,
  ExternalLink,
  FolderOpen,
  Hash,
  HelpCircle,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Save,
  Search,
  Settings,
  Sparkles,
  Terminal,
  TrendingUp,
  X,
  Zap,
  Clock,
  Target,
  Flag,
  BadgeCheck,
  Users,
} from 'lucide-react';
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

interface LabFile {
  name: string;
  path: string;
  content: string;
  isEditable: boolean;
  language: string;
  isReadOnly: boolean;
}

interface TerminalLine {
  type: 'command' | 'output' | 'error' | 'system' | 'success';
  text: string;
}

const DAY1_LAB = {
  id: 'day_01',
  title: 'DAY_01_PROJECT_INIT',
  description: 'Implement init_project_spec() to define the project scaffold specification.',
  duration: 30,
  marks: 20,
  tasks: 1,
  startDate: '2026-01-15',
  endDate: '2026-01-22',
  badge: 'Project Initializer',
  unlocked: true,
  taskName: 'Project Init (init_project_spec)',
};

export function VirtualLabView({ roomId, activeWaveNumber, user, onOpenAiWithQuestion }: VirtualLabViewProps) {
  const [view, setView] = useState<'landing' | 'workspace'>('landing');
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
  
  // Workspace state
  const [labFiles, setLabFiles] = useState<LabFile[]>([]);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([]);
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalHistory, setTerminalHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isTerminalFocused, setIsTerminalFocused] = useState(false);
  const [showFileExplorer, setShowFileExplorer] = useState(true);
  const [editorHeight, setEditorHeight] = useState(400);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showReadmeModal, setShowReadmeModal] = useState(false);
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminalInputRef = useRef<HTMLInputElement>(null);

  async function loadLabContent() {
    setLoading(true);
    try {
      const res = await api.rooms.getLabContent(roomId, 1);
      setLabContent(res);
      
      const files: LabFile[] = [
        {
          name: 'README.md',
          path: '/README.md',
          content: res.readme,
          isEditable: false,
          isReadOnly: true,
          language: 'markdown',
        },
        {
          name: 'sample_grievances.csv',
          path: '/sample_grievances.csv',
          content: res.fixtures['sample_grievances.csv'] || '',
          isEditable: false,
          isReadOnly: true,
          language: 'csv',
        },
        {
          name: 'starter.py',
          path: '/starter.py',
          content: res.starterCode,
          isEditable: true,
          isReadOnly: false,
          language: 'python',
        },
        {
          name: 'test_gate.py',
          path: '/test_gate.py',
          content: res.testGateOutput || '# Auto-check gate script (read-only)',
          isEditable: false,
          isReadOnly: true,
          language: 'python',
        },
      ];
      
      setLabFiles(files);
      setActiveFile('/starter.py');
      setFileContent(res.starterCode);
      
      setTerminalLines([
        { type: 'system', text: '╔══════════════════════════════════════════════════════════════╗' },
        { type: 'system', text: '║       INTERNSHIP SYNOVERS 2026 — Virtual Lab Terminal        ║' },
        { type: 'system', text: '╠══════════════════════════════════════════════════════════════╣' },
        { type: 'system', text: '║  Day 01: Project Init                                        ║' },
        { type: 'system', text: '║  Type "help" for commands. "run" executes the gate check.    ║' },
        { type: 'system', text: '╚══════════════════════════════════════════════════════════════╝' },
        { type: 'system', text: '' },
        { type: 'system', text: '$ ' },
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
  }, [roomId]);

  function getModuleStatus(moduleKey: string): 'LOCKED' | 'IN_PROGRESS' | 'CLEARED' {
    return progress[moduleKey]?.status ?? 'LOCKED';
  }

  function addTerminalLine(line: TerminalLine) {
    setTerminalLines(prev => [...prev, line]);
  }

  function clearTerminal() {
    setTerminalLines([
      { type: 'system', text: '╔══════════════════════════════════════════════════════════════╗' },
      { type: 'system', text: '║       INTERNSHIP SYNOVERS 2026 — Virtual Lab Terminal        ║' },
      { type: 'system', text: '╠══════════════════════════════════════════════════════════════╣' },
      { type: 'system', text: '║  Terminal cleared. Type "help" for commands.                 ║' },
      { type: 'system', text: '╚══════════════════════════════════════════════════════════════╝' },
      { type: 'system', text: '' },
      { type: 'system', text: '$ ' },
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
        addTerminalLine({ type: 'output', text: `  ls                - List lab files` });
        addTerminalLine({ type: 'output', text: `  cat <file>        - View file contents` });
        addTerminalLine({ type: 'output', text: `  run               - Run the auto-check gate (test_gate.py)` });
        addTerminalLine({ type: 'output', text: `  clear             - Clear terminal` });
        addTerminalLine({ type: 'output', text: `  status            - Show module progress` });
        addTerminalLine({ type: 'output', text: `  hint              - Get Socratic AI hint` });
        break;
        
      case 'ls':
        addTerminalLine({ type: 'output', text: labFiles.map(f => {
          const icon = f.isEditable ? '📝' : '📄';
          const ro = f.isReadOnly ? ' [RO]' : '';
          return `  ${icon} ${f.name.padEnd(25)} ${ro}`;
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
        await runGateFromTerminal();
        break;
        
      case 'clear':
        clearTerminal();
        break;
        
      case 'status':
        addTerminalLine({ type: 'output', text: `Module Status:` });
        const status = getModuleStatus('auto_check_gate');
        const icon = status === 'CLEARED' ? '✓' : status === 'IN_PROGRESS' ? '▶' : '○';
        addTerminalLine({ type: 'output', text: `  ${icon} Auto-Check Gate — ${status}` });
        break;
        
      case 'hint':
        askSocraticHint();
        addTerminalLine({ type: 'system', text: `💡 Socratic AI hint requested. Check the AI Assistant panel.` });
        break;
        
      default:
        addTerminalLine({ type: 'error', text: `Unknown command: ${command}. Type 'help' for available commands.` });
    }
    
    addTerminalLine({ type: 'system', text: `$ ` });
    setTerminalInput('');
    
    setTimeout(() => {
      if (terminalRef.current) {
        terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
      }
    }, 0);
  }

  async function runGateFromTerminal() {
    if (!labContent || runningGate) return;
    setRunningGate(true);
    setGateResult(null);
    
    addTerminalLine({ type: 'system', text: `🔄 Running auto-check gate...` });
    addTerminalLine({ type: 'system', text: `   Executing test_gate.py against your starter.py...` });
    addTerminalLine({ type: 'system', text: '' });
    
    try {
      const res = await api.rooms.runLabGate(roomId, 1, fileContent);
      setGateResult({ passed: res.passed, output: res.output, score: res.score });
      
      const lines = res.output.split('\n');
      for (const line of lines) {
        if (line.trim()) {
          const type = line.includes('FAIL') ? 'error' : line.includes('PASS') || line.includes('CLEARED') ? 'success' : 'output';
          addTerminalLine({ type, text: `   ${line}` });
          await new Promise(r => setTimeout(r, 50));
        }
      }
      
      if (res.passed) {
        addTerminalLine({ type: 'success', text: '' });
        addTerminalLine({ type: 'success', text: `✅ GATE CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Day 01 Project Init complete!` });
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
          status: 'CLEARED', 
          bestScore: res.score, 
          clearedAt: new Date().toISOString() 
        });
        await api.rooms.updateLabProgress(roomId, 1, 'quick_review', { status: 'IN_PROGRESS' });
        loadProgress();
      } else {
        addTerminalLine({ type: 'error', text: '' });
        addTerminalLine({ type: 'error', text: `❌ GATE NOT CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Fix the failures above, edit starter.py, then run 'run' again.` });
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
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

  function handleFileContentChange(e: FormEvent<HTMLTextAreaElement>) {
    const newContent = e.currentTarget.value;
    setFileContent(newContent);
    setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: newContent } : f));
  }

  function askSocraticHint() {
    if (!onOpenAiWithQuestion) return;
    onOpenAiWithQuestion(
      `I'm working on DAY_01_PROJECT_INIT. The init_project_spec() function needs to return a dict with:
      - name: lowercase, hyphens only, >= 3 chars (e.g., "civicflow-lab")
      - version: exactly "0.1.0"
      - folders: must include "src", "data", "tests"
      - read_only: must include "README.md" and "sample_grievances.csv"
      What should I check first? Give me a hint, not the answer.`
    );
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
      const commands = ['help', 'ls', 'cat', 'run', 'clear', 'status', 'hint'];
      const matches = commands.filter(c => c.startsWith(terminalInput.toLowerCase()));
      if (matches.length === 1) {
        setTerminalInput(matches[0]);
      } else if (matches.length > 1) {
        addTerminalLine({ type: 'output', text: matches.join('  ') });
        addTerminalLine({ type: 'system', text: `$ ${terminalInput}` });
      }
    }
  }

  function saveFile() {
    if (!activeFile) return;
    const file = labFiles.find(f => f.path === activeFile);
    if (file && file.isEditable) {
      addTerminalLine({ type: 'system', text: `💾 Saved ${file.name}` });
      addTerminalLine({ type: 'system', text: `$ ` });
    }
  }

  function goToWorkspace() {
    setView('workspace');
    setTimeout(() => terminalInputRef.current?.focus(), 100);
  }

  function goToLanding() {
    setView('landing');
  }

  if (loading) {
    return (
      <div className="h-full bg-surface border border-hairline rounded-xl flex items-center justify-center">
        <div className="text-center p-8">
          <Loader2 className="w-8 h-8 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm font-medium text-ink">Loading INTERNSHIP SYNOVERS Virtual Lab...</p>
          <p className="text-xs text-ink-muted mt-1">Initializing Day 01 environment</p>
        </div>
      </div>
    );
  }

  if (!labContent) {
    return (
      <div className="h-full bg-surface border border-hairline rounded-xl flex flex-col items-center justify-center p-8 text-center">
        <AlertTriangle className="w-16 h-16 text-[#F85149]/50 mb-4" />
        <p className="text-sm font-medium text-ink">Lab Environment Not Available</p>
        <p className="text-xs text-ink-muted mt-1 max-w-xs">
          Day 01 lab files not found. Contact your mentor to set up the virtual lab.
        </p>
      </div>
    );
  }

  // Calculate progress for landing page
  const gateStatus = getModuleStatus('auto_check_gate');
  const isCleared = gateStatus === 'CLEARED';
  const isInProgress = gateStatus === 'IN_PROGRESS';
  const progressPercent = isCleared ? 100 : isInProgress ? 50 : 0;
  const attempts = progress.auto_check_gate?.attempts ?? 0;
  const labsCompleted = isCleared ? 1 : 0;

  // LANDING PAGE
  if (view === 'landing') {
    return (
      <div className="h-full bg-surface border border-hairline rounded-xl flex flex-col overflow-hidden">
        {/* Top Banner */}
        <div className="px-5 py-4 bg-[#0D1117] border-b border-hairline flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#2563EB]/10 flex items-center justify-center">
                <Terminal className="w-5 h-5 text-[#2563EB]" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-white tracking-wider">INTERNSHIP_SYNOVERS_2026_VIRTUAL_LAB</h1>
                <p className="text-xs text-[#8B949E]">28 Interns · Individual Track · No Peer Queues</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowReadmeModal(true)}
              className="px-4 py-2 rounded-lg border border-[#30363D] bg-[#161B22] hover:bg-[#21262D] text-xs font-medium text-white transition-colors flex items-center gap-2"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Lab Guide
            </button>
          </div>

          {/* Overall Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#8B949E]">Overall Progress — Day 01</span>
              <span className="font-mono font-semibold text-white">{progressPercent}% / 100%</span>
            </div>
            <div className="h-2 bg-[#21262D] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-5 gap-3 pt-2">
            <StatCard icon={Calendar} label="Start Date" value="2026-01-15" />
            <StatCard icon={Calendar} label="End Date" value="2026-01-22" />
            <StatCard icon={BadgeCheck} label="Badges" value={isCleared ? "1" : "0"} highlight={isCleared} />
            <StatCard icon={TrendingUp} label="Attempts" value={attempts.toString()} />
            <StatCard icon={Flag} label="Labs Completed" value={`${labsCompleted} / 1`} />
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Sidebar */}
          <aside className={`w-72 border-r border-hairline bg-surface flex flex-col transition-all ${sidebarCollapsed ? 'w-16' : ''}`}>
            {/* Search */}
            <div className="px-3 py-3 border-b border-hairline">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-muted" />
                <input
                  type="text"
                  placeholder={sidebarCollapsed ? '' : 'Search labs...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-9 py-2 rounded-lg bg-inset border border-hairline text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                />
              </div>
            </div>

            {/* Daily Labs Group */}
            <div className="flex-1 overflow-y-auto p-3">
              <div className="mb-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Daily Labs</span>
                  <button
                    type="button"
                    onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                    className="p-1 rounded text-ink-muted hover:text-ink"
                  >
                    {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
                
                {/* Circular Progress Ring */}
                <div className="flex flex-col items-center gap-3">
                  <div className="relative w-24 h-24">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="48"
                        cy="48"
                        r="40"
                        fill="none"
                        stroke="#374151"
                        strokeWidth="6"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r="40"
                        fill="none"
                        stroke={isCleared ? "#047857" : isInProgress ? "#1D4ED8" : "#6B7280"}
                        strokeWidth="6"
                        strokeDasharray={251.2}
                        strokeDashoffset={251.2 * (1 - progressPercent / 100)}
                        strokeLinecap="round"
                        className="transition-all duration-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="font-mono font-bold text-lg text-ink">{progressPercent}%</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-ink-muted uppercase tracking-wider">Day 01</span>
                </div>
              </div>

              {/* Module List - Only Day 01 */}
              <div className="space-y-2">
                <LabModuleCard
                  lab={DAY1_LAB}
                  status={gateStatus}
                  isActive={true}
                  onClick={() => {}}
                  collapsed={sidebarCollapsed}
                />
                
                {/* Placeholder for future days */}
                <div className="mt-4 pt-4 border-t border-hairline">
                  <p className="text-[10px] text-ink-muted text-center">
                    Days 2–13 unlock incrementally
                  </p>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Main Panel */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-5 space-y-4">
              {/* Title Bar */}
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1 block">
                    Module 1 of 1
                  </span>
                  <h2 className="text-2xl font-bold text-ink">{DAY1_LAB.title}</h2>
                  <p className="text-sm text-ink-secondary mt-1">{DAY1_LAB.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <BadgeCheck className="w-5 h-5 text-[#047857]" />
                  <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#047857] text-[10px] font-semibold">
                    Unlocked
                  </span>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowReadmeModal(true)}
                  className="px-4 py-2 rounded-lg border border-hairline bg-surface hover:bg-inset text-sm font-medium text-ink transition-colors flex items-center gap-2"
                >
                  <BookOpen className="w-4 h-4" />
                  View Instructions
                </button>
                <button
                  type="button"
                  onClick={goToWorkspace}
                  className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center gap-2 shadow-sm"
                >
                  <Play className="w-4 h-4" />
                  Start Lab
                </button>
              </div>

              {/* Meta Bar */}
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-hairline">
                <TabButton active>Overview</TabButton>
                <TabButton>Submission</TabButton>
                <TabButton>Discussion</TabButton>
                <span className="ml-auto flex items-center gap-2 text-xs text-ink-muted">
                  <span className="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#047857] font-medium">Unlocked</span>
                  <span className="flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" />
                    Attempts: {attempts}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Deadline: {DAY1_LAB.endDate}
                  </span>
                </span>
              </div>

              {/* Summary Table */}
              <div className="rounded-xl border border-hairline overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-inset border-b border-hairline">
                      <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-ink-muted">SNo</th>
                      <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Name</th>
                      <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Tasks</th>
                      <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Duration (Min)</th>
                      <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Marks</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-hairline hover:bg-inset">
                      <td className="px-4 py-3 text-ink font-mono">1</td>
                      <td className="px-4 py-3 text-ink font-medium">{DAY1_LAB.taskName}</td>
                      <td className="px-4 py-3 text-ink-secondary font-mono">{DAY1_LAB.tasks}</td>
                      <td className="px-4 py-3 text-ink-secondary font-mono">{DAY1_LAB.duration}</td>
                      <td className="px-4 py-3 text-ink font-semibold">{DAY1_LAB.marks}</td>
                    </tr>
                    <tr className="bg-inset/50">
                      <td className="px-4 py-3 text-ink-muted" colSpan={2}>Total</td>
                      <td className="px-4 py-3 text-ink font-mono font-semibold">{DAY1_LAB.tasks}</td>
                      <td className="px-4 py-3 text-ink font-mono font-semibold">{DAY1_LAB.duration}</td>
                      <td className="px-4 py-3 text-ink font-bold">{DAY1_LAB.marks}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Badge Preview */}
              {isCleared && (
                <div className="p-4 rounded-xl bg-gradient-to-r from-[#ECFDF5] to-[#D1FAE5] border border-[#A7F3D0] flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white/50 flex items-center justify-center">
                    <BadgeCheck className="w-6 h-6 text-[#047857]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#047857]">Badge Earned!</p>
                    <p className="text-xs text-[#065F46]">{DAY1_LAB.badge} — Project Initializer</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // WORKSPACE VIEW
  return (
    <div className="h-full bg-surface border border-hairline rounded-xl flex flex-col overflow-hidden">
      {/* Workspace Header */}
      <div className="px-4 py-3 bg-[#0D1117] border-b border-hairline flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goToLanding}
            className="p-2 rounded-lg border border-[#30363D] bg-[#161B22] hover:bg-[#21262D] text-[#8B949E] transition-colors"
            title="Back to Course Overview"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-lg bg-[#2563EB]/10 flex items-center justify-center">
            <Code2 className="w-5 h-5 text-[#2563EB]" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-white">{DAY1_LAB.title}</h1>
            <p className="text-[11px] text-[#8B949E]">Isolated environment · 4 files · Auto-check gate ready</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFileExplorer(!showFileExplorer)}
            className="px-3 py-1.5 rounded-lg border border-[#30363D] bg-[#161B22] hover:bg-[#21262D] text-xs font-medium text-white transition-colors flex items-center gap-1.5"
          >
            {showFileExplorer ? <ChevronRight /> : <ChevronDown />} Files
          </button>
          <button
            type="button"
            onClick={saveFile}
            disabled={!activeFile || !labFiles.find(f => f.path === activeFile)?.isEditable}
            className="px-3 py-1.5 rounded-lg border border-[#30363D] bg-[#161B22] hover:bg-[#21262D] text-xs font-medium text-white transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={runGateFromTerminal}
            disabled={runningGate}
            className="px-4 py-1.5 rounded-lg bg-[#28CA42] hover:bg-[#23A63A] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <Zap className="w-3.5 h-3.5" />
            Run Gate Check
          </button>
        </div>
      </div>

      {/* Main Workspace Area */}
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
                    {file.isReadOnly && <span className="text-[9px] px-1.5 py-0.5 rounded bg-surface border border-hairline text-ink-muted">RO</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-2 pb-2 border-t border-hairline">
              <div className="text-[10px] font-medium text-ink-muted uppercase tracking-wider mb-2">AI Helper</div>
              <button
                type="button"
                onClick={askSocraticHint}
                className="w-full px-3 py-2 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink transition-colors flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Ask Socratic AI</span>
              </button>
              <p className="text-[10px] text-ink-muted mt-2">Hints only • No solutions • Cannot bypass gates</p>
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
                    {labFiles.find(f => f.path === activeFile)!.isReadOnly && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">Read-Only</span>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {activeFile && labFiles.find(f => f.path === activeFile)?.isEditable && (
                  <button
                    type="button"
                    onClick={saveFile}
                    className="px-2.5 py-1 rounded-lg border border-hairline bg-surface hover:bg-inset text-[10px] font-medium text-ink transition-colors flex items-center gap-1"
                  >
                    <Save className="w-3 h-3" />
                    Save
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditorHeight(h => Math.min(h + 100, 600))}
                  className="p-1.5 rounded-lg border border-hairline bg-surface hover:bg-inset text-ink-muted transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditorHeight(h => Math.max(h - 100, 150))}
                  className="p-1.5 rounded-lg border border-hairline bg-surface hover:bg-inset text-ink-muted transition-colors"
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
                    ? '# TODO: Implement init_project_spec()' 
                    : '# Read-only file — select starter.py to edit'}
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
                <span className="text-[10px] font-mono text-[#8B949E] ml-2">terminal — Day 01 Lab</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`text-[9px] px-1.5 py-0.5 rounded ${runningGate ? 'bg-[#FFBD2E]/20 text-[#FFBD2E]' : 'bg-[#28CA42]/20 text-[#28CA42]'}`}>
                  {runningGate ? <Zap className="w-2.5 h-2.5 inline-block animate-pulse" /> : '●'} {runningGate ? 'Running...' : 'Ready'}
                </span>
                <button
                  type="button"
                  onClick={clearTerminal}
                  className="p-1.5 rounded-lg border border-[#30363D] bg-[#161B22] hover:bg-[#21262D] text-[#8B949E] transition-colors"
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
                    ${line.type === 'success' && 'text-[#3FB950] font-medium'}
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
    </div>
  );
}

// Helper Components
function StatCard({ icon: Icon, label, value, highlight }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; highlight?: boolean }) {
  return (
    <div className="p-3 rounded-lg bg-[#161B22] border border-[#30363D] text-center">
      <Icon className="w-4 h-4 mx-auto mb-1 text-[#8B949E]" />
      <p className={`font-mono font-bold text-lg ${highlight ? 'text-[#3FB950]' : 'text-white'}`}>{value}</p>
      <p className="text-[10px] text-[#8B949E] uppercase tracking-wider">{label}</p>
    </div>
  );
}

function TabButton({ children, active = false }: { children: React.ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
        active
          ? 'bg-[#2563EB] text-white'
          : 'text-ink-muted hover:text-ink hover:bg-inset'
      }`}
    >
      {children}
    </button>
  );
}

function LabModuleCard({ 
  lab, 
  status, 
  isActive, 
  onClick, 
  collapsed 
}: { 
  lab: typeof DAY1_LAB; 
  status: 'LOCKED' | 'IN_PROGRESS' | 'CLEARED'; 
  isActive: boolean; 
  onClick: () => void; 
  collapsed: boolean;
}) {
  const isDone = status === 'CLEARED';
  const isCurrent = status === 'IN_PROGRESS';
  
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full px-3 py-3 rounded-lg text-left transition-all flex items-start justify-between gap-2 ${
        isActive ? 'bg-[#EFF6FF]/60 border border-[#BFDBFE]' : 'hover:bg-inset'
      }`}
    >
      <div className="min-w-0 flex items-start gap-3">
        <div className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
          isDone ? 'bg-[#ECFDF5] text-[#047857]' :
          isCurrent ? 'bg-[#EFF6FF] text-[#1D4ED8]' :
          'bg-[#F3F4F6] text-[#6B7280]'
        }`}>
          {isDone ? <CheckCircle2 className="w-4 h-4" /> : <Hash className="w-4 h-4" />}
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                1. {lab.title}
              </span>
              {isCurrent && (
                <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[9px] font-semibold">
                  IN PROGRESS
                </span>
              )}
              {isDone && (
                <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#047857] text-[9px] font-medium">
                  CLEARED
                </span>
              )}
            </div>
            <div className="text-[11px] text-ink-muted truncate">{lab.description}</div>
            <div className="flex items-center gap-3 mt-1.5 text-[10px] text-ink-muted">
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {lab.duration} min</span>
              <span className="flex items-center gap-1"><Target className="w-3 h-3" /> {lab.marks} marks</span>
              <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {lab.startDate} → {lab.endDate}</span>
            </div>
          </div>
        )}
      </div>
      {isDone && <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />}
    </button>
  );
}