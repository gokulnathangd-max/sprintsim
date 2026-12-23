import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  ExternalLink,
  FileCode,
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
  Circle,
  RotateCcw,
  SkipBack,
  SkipForward,
  Wifi,
  Shield,
  Server,
  Monitor,
  Square,
  Maximize,
  Minimize,
  ChevronUp,
  ChevronDown as ChevronDownIcon,
  MoreHorizontal,
  Menu,
  Archive,
  RefreshCw,
  Check,
  AlertCircle,
  Info,
  Eye,
  EyeOff,
  Copy as CopyIcon,
  Download,
  Upload,
  TerminalSquare,
  FileText,
  Database,
  Layers,
  Globe,
  Lock,
  Unlock,
  Key,
  Mail,
  Bell,
  BellOff,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Contrast,
  Layout,
  Grid,
  List,
  Filter,
  SortAsc,
  SortDesc,
  Plus,
  Minus,
  Expand,
  Shrink,
  Move,
  Resize,
  CornerUpLeft,
  CornerDownRight,
  CornerUpRight,
  CornerDownLeft,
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

const DAY1_LAB = {
  id: 'day_01',
  title: 'DAY_01_PROJECT_INIT',
  description: 'Implement init_project_spec() to define the project scaffold specification.',
  duration: 30,
  marks: 20,
  tasks: 1,
  startDate: '23 Dec, 26',
  endDate: '05 Jan, 27',
  badge: 'Project Initializer',
  unlocked: true,
  taskName: 'Project Init (init_project_spec)',
};

// Light-mode landing colors
const PAGE_BG = '#f5f7fa';
const CARD_BG = '#ffffff';
const BORDER = '#e2e8f0';
const BRAND_TEAL = '#084c58';
const BRAND_TEAL_LIGHT = '#12697a';
const PRIMARY_BLUE = '#2563eb';
const TINT_BLUE = '#eef3ff';
const TINT_BLUE_STRONG = '#f1f5f9';
const TEXT_PRIMARY = '#0f172a';
const TEXT_SECONDARY = '#475569';
const TEXT_MUTED = '#94a3b8';
const GREEN_TINT = '#ecfdf5';
const GREEN_TEXT = '#047857';
const RED_TINT = '#fef2f2';
const RED_TEXT = '#b91c1c';
const AMBER_TINT = '#fffbeb';
const AMBER_TEXT = '#d97706';
const SHADOW = '0 2px 6px rgba(15,23,42,0.05)';

// Dark IDE colors
const IDE_BG = '#111827';
const IDE_SURFACE = '#1f2937';
const IDE_BORDER = '#374151';
const IDE_TEXT = '#e5e7eb';
const IDE_TEXT_MUTED = '#9ca3af';
const IDE_ACTIVE = '#1e3a5f';
const IDE_ACTIVE_BORDER = '#3b82f6';
const EDITOR_BG = '#0d1117';
const EDITOR_TEXT = '#f3f4f6';
const CONSOLE_BG = '#090d16';
const CONSOLE_BORDER = '#1f2937';
const GREEN = '#10b981';
const RED = '#ef4444';
const AMBER = '#f59e0b';
const BLUE = '#3b82f6';

const baseStyle: React.CSSProperties = {
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  backgroundColor: PAGE_BG,
  minHeight: '100vh',
};

const cardStyle: React.CSSProperties = {
  backgroundColor: CARD_BG,
  border: `1px solid ${BORDER}`,
  borderRadius: '8px',
  boxShadow: SHADOW,
};

type LaunchStep = 'landing' | 'terms' | 'preflight' | 'countdown' | 'provisioning' | 'workspace';

export function VirtualLabView({ roomId, activeWaveNumber, user, onOpenAiWithQuestion }: VirtualLabViewProps) {
  const [launchStep, setLaunchStep] = useState<LaunchStep>('landing');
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
  const [labFiles, setLabFiles] = useState<Array<{
    name: string;
    path: string;
    content: string;
    isEditable: boolean;
    isReadOnly: boolean;
    language: string;
  }>>([]);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [terminalLines, setTerminalLines] = useState<Array<{ type: string; text: string }>>([]);
  const [terminalInput, setTerminalInput] = useState('');
  const [terminalHistory, setTerminalHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [showFileExplorer, setShowFileExplorer] = useState(true);
  const [editorHeight, setEditorHeight] = useState(420);
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showReadmeModal, setShowReadmeModal] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [gatePhase, setGatePhase] = useState<'idle' | 'scanning' | 'running' | 'complete'>('idle');
  const [currentCheck, setCurrentCheck] = useState(0);
  const [checkResults, setCheckResults] = useState<Array<{ name: string; passed: boolean }>>([]);
  const [preflightResults, setPreflightResults] = useState<Array<{ name: string; status: 'pending' | 'pass' | 'fail'; message: string }>>([]);
  const [countdown, setCountdown] = useState(5);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [attemptNumber, setAttemptNumber] = useState(1);
  const [splitSizes, setSplitSizes] = useState([20, 50, 30]); // left, center, right percentages
  const [consoleHeight, setConsoleHeight] = useState(30); // percentage of right pane
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminalInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const sidebarItemsRef = useRef<HTMLDivElement>(null);
  const countdownRef = useRef<HTMLDivElement>(null);
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  async function loadLabContent() {
    setLoading(true);
    try {
      const res = await api.rooms.getLabContent(roomId, 1);
      setLabContent(res);
      
      const files = [
        { name: 'README.md', path: '/README.md', content: res.readme, isEditable: false, isReadOnly: true, language: 'markdown' },
        { name: 'sample_grievances.csv', path: '/fixtures/sample_grievances.csv', content: res.fixtures['sample_grievances.csv'] || '', isEditable: false, isReadOnly: true, language: 'csv' },
        { name: 'starter.py', path: '/starter.py', content: res.starterCode, isEditable: true, isReadOnly: false, language: 'python' },
        { name: 'test_gate.py', path: '/test_gate.py', content: res.testGateOutput || '# Auto-check gate script (read-only)', isEditable: false, isReadOnly: true, language: 'python' },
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
      const attempts = progress.auto_check_gate?.attempts ?? 0;
      setAttemptNumber(attempts + 1);
    } catch (err) {
      console.error('Failed to load progress:', err);
    }
  }

  useEffect(() => {
    loadLabContent();
    loadProgress();
    
    // Check for lab=workspace URL parameter to auto-launch
    const urlParams = new URLSearchParams(window.location.search);
    console.log('[VirtualLabView] URL params:', urlParams.toString());
    if (urlParams.get('lab') === 'workspace') {
      console.log('[VirtualLabView] Starting launch sequence');
      setLaunchStep('terms');
    }
  }, [roomId]);

  useEffect(() => {
    if (launchStep === 'workspace' && !prefersReducedMotion) {
      sidebarItemsRef.current?.querySelectorAll('button').forEach((el, i) => {
        (el as HTMLElement).style.opacity = '0';
        (el as HTMLElement).style.transform = 'translateX(-8px)';
        setTimeout(() => {
          (el as HTMLElement).style.transition = 'opacity 0.25s ease, transform 0.25s ease';
          (el as HTMLElement).style.opacity = '1';
          (el as HTMLElement).style.transform = 'translateX(0)';
        }, 80 + i * 40);
      });
    }
  }, [launchStep, prefersReducedMotion]);

  function getModuleStatus(moduleKey: string): 'LOCKED' | 'IN_PROGRESS' | 'CLEARED' {
    return progress[moduleKey]?.status ?? 'LOCKED';
  }

  function addTerminalLine(line: { type: string; text: string }) {
    setTerminalLines(prev => [...prev, line]);
  }

  function clearTerminal() {
    setTerminalLines([
      { type: 'system', text: '╔══════════════════════════════════════════════════════════════╗' },
      { type: 'system', text: '║       INTERNSHIP SYNOVERS 2026 — Virtual Lab Terminal        ║' },
      { type: 'system', text: '╠═══════════════════════════════════════════════════════════════╣' },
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
        if (!args[0]) { addTerminalLine({ type: 'error', text: `Usage: cat <file>` }); break; }
        const file = labFiles.find(f => f.name === args[0] || f.path === args[0] || f.path.endsWith('/' + args[0]));
        if (file) {
          addTerminalLine({ type: 'output', text: `--- ${file.path} ---` });
          addTerminalLine({ type: 'output', text: file.content });
          addTerminalLine({ type: 'output', text: `--- EOF ---` });
        } else { addTerminalLine({ type: 'error', text: `File not found: ${args[0]}` }); }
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
    setTimeout(() => { if (terminalRef.current) terminalRef.current.scrollTop = terminalRef.current.scrollHeight; }, 0);
  }

  async function runGateFromTerminal() {
    if (!labContent || runningGate) return;
    setRunningGate(true);
    setGateResult(null);
    setGatePhase('scanning');
    setCheckResults([
      { name: 'Required keys present', passed: false },
      { name: 'Project name slug format', passed: false },
      { name: 'Version == "0.1.0"', passed: false },
      { name: 'Folders include src, data, tests', passed: false },
      { name: 'Read-only includes README.md, sample_grievances.csv', passed: false },
      { name: 'No forbidden names', passed: false },
    ]);
    setCurrentCheck(0);
    
    for (let i = 0; i < 6; i++) {
      if (!prefersReducedMotion) {
        setCurrentCheck(i);
        await new Promise(r => setTimeout(r, 120));
      }
    }
    
    setGatePhase('running');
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
          if (!prefersReducedMotion) await new Promise(r => setTimeout(r, 50));
        }
      }
      
      const allPassed = res.passed;
      setCheckResults(prev => prev.map((c, i) => ({ ...c, passed: allPassed })));
      
      if (res.passed) {
        addTerminalLine({ type: 'success', text: '' });
        addTerminalLine({ type: 'success', text: `✅ GATE CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Day 01 Project Init complete!` });
        setGatePhase('complete');
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
          status: 'CLEARED', bestScore: res.score, clearedAt: new Date().toISOString() 
        });
        await api.rooms.updateLabProgress(roomId, 1, 'quick_review', { status: 'IN_PROGRESS' });
        loadProgress();
      } else {
        addTerminalLine({ type: 'error', text: '' });
        addTerminalLine({ type: 'error', text: `❌ GATE NOT CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Fix the failures above, edit starter.py, then run 'run' again.` });
        setGatePhase('complete');
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
          status: 'IN_PROGRESS', attempts: (progress.auto_check_gate?.attempts ?? 0) + 1, bestScore: Math.max(progress.auto_check_gate?.bestScore ?? 0, res.score) 
        });
        loadProgress();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gate execution failed';
      addTerminalLine({ type: 'error', text: `❌ Gate execution error: ${msg}` });
      setGateResult({ passed: false, output: msg, score: 0 });
      setGatePhase('complete');
    } finally {
      setRunningGate(false);
      addTerminalLine({ type: 'system', text: `$ ` });
    }
  }

  function handleFileContentChange(e: FormEvent<HTMLTextAreaElement>) {
    const newContent = e.currentTarget.value;
    setFileContent(newContent);
    setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: newContent } : f));
    setUnsavedChanges(true);
  }

  function askSocraticHint() {
    if (!onOpenAiWithQuestion) return;
    onOpenAiWithQuestion(
      `I'm working on DAY_01_PROJECT_INIT. The init_project_spec() function needs to return a dict with:\n      - name: lowercase, hyphens only, >= 3 chars (e.g., "civicflow-lab")\n      - version: exactly "0.1.0"\n      - folders: must include "src", "data", "tests"\n      - read_only: must include "README.md" and "sample_grievances.csv"\n      What should I check first? Give me a hint, not the answer.`
    );
  }

  function handleTerminalKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') executeCommand(terminalInput);
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (terminalHistory.length > 0 && historyIndex < terminalHistory.length - 1) { setHistoryIndex(historyIndex + 1); setTerminalInput(terminalHistory[terminalHistory.length - 1 - historyIndex - 1]); } }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (historyIndex > 0) { setHistoryIndex(historyIndex - 1); setTerminalInput(terminalHistory[terminalHistory.length - 1 - historyIndex + 1]); } else if (historyIndex === 0) { setHistoryIndex(-1); setTerminalInput(''); } }
    else if (e.key === 'Tab') { e.preventDefault(); const commands = ['help', 'ls', 'cat', 'run', 'clear', 'status', 'hint']; const matches = commands.filter(c => c.startsWith(terminalInput.toLowerCase())); if (matches.length === 1) setTerminalInput(matches[0]); else if (matches.length > 1) { addTerminalLine({ type: 'output', text: matches.join('  ') }); addTerminalLine({ type: 'system', text: `$ ${terminalInput}` }); } }
  }

  function openWorkspaceInNewTab() {
    const labUrl = `${window.location.origin}/rooms/${roomId}?lab=workspace`;
    const newWindow = window.open(labUrl, '_blank', 'noopener,noreferrer');
    if (newWindow) {
      newWindow.onload = () => {
        newWindow.document.documentElement.requestFullscreen?.().catch(() => {});
      };
    }
  }

  function saveFile() {
    if (!activeFile) return;
    const file = labFiles.find(f => f.path === activeFile);
    if (file && file.isEditable) {
      setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: fileContent } : f));
      setUnsavedChanges(false);
      setLastSaved(new Date());
    }
  }

  function jumpToNextTodo() {
    if (!activeFile || !editorRef.current) return;
    const content = fileContent;
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('# TODO') && !lines[i].includes('DO NOT MODIFY')) {
        const lineHeight = 22;
        editorRef.current.scrollTop = i * lineHeight;
        return;
      }
    }
  }

  async function startPreflight() {
    setLaunchStep('preflight');
    setPreflightResults([
      { name: 'Network & API Reachability', status: 'pending', message: '' },
      { name: 'Active Cohort Window', status: 'pending', message: '' },
      { name: 'Attempt Allowance', status: 'pending', message: '' },
      { name: 'Lab Environment Readiness', status: 'pending', message: '' },
    ]);
    
    // Check 1: Network & API
    setPreflightResults(prev => prev.map((c, i) => i === 0 ? { ...c, status: 'pending', message: 'Checking...' } : c));
    await new Promise(r => setTimeout(r, 500));
    try {
      await api.rooms.getLabContent(roomId, 1);
      setPreflightResults(prev => prev.map((c, i) => i === 0 ? { ...c, status: 'pass', message: 'API reachable' } : c));
    } catch {
      setPreflightResults(prev => prev.map((c, i) => i === 0 ? { ...c, status: 'fail', message: 'Cannot reach lab API' } : c));
      return;
    }
    await new Promise(r => setTimeout(r, 200));
    
    // Check 2: Cohort Window
    setPreflightResults(prev => prev.map((c, i) => i === 1 ? { ...c, status: 'pending', message: 'Validating...' } : c));
    await new Promise(r => setTimeout(r, 400));
    const now = new Date();
    const start = new Date('2026-12-23');
    const end = new Date('2027-01-05');
    if (now >= start && now <= end) {
      setPreflightResults(prev => prev.map((c, i) => i === 1 ? { ...c, status: 'pass', message: 'Cohort window active (23 Dec, 26 – 05 Jan, 27)' } : c));
    } else {
      setPreflightResults(prev => prev.map((c, i) => i === 1 ? { ...c, status: 'fail', message: 'Outside cohort window' } : c));
      return;
    }
    await new Promise(r => setTimeout(r, 200));
    
    // Check 3: Attempt Allowance
    setPreflightResults(prev => prev.map((c, i) => i === 2 ? { ...c, status: 'pending', message: 'Checking attempts...' } : c));
    await new Promise(r => setTimeout(r, 300));
    const attempts = progress.auto_check_gate?.attempts ?? 0;
    if (attempts < 3) {
      setPreflightResults(prev => prev.map((c, i) => i === 2 ? { ...c, status: 'pass', message: `Attempt ${attempts + 1} of 3 allowed` } : c));
    } else {
      setPreflightResults(prev => prev.map((c, i) => i === 2 ? { ...c, status: 'fail', message: 'Max attempts (3) reached' } : c));
      return;
    }
    await new Promise(r => setTimeout(r, 200));
    
    // Check 4: Lab Environment
    setPreflightResults(prev => prev.map((c, i) => i === 3 ? { ...c, status: 'pending', message: 'Verifying lab_env/day_01/...' } : c));
    await new Promise(r => setTimeout(r, 400));
    if (labContent) {
      setPreflightResults(prev => prev.map((c, i) => i === 3 ? { ...c, status: 'pass', message: 'Isolated workspace ready' } : c));
    } else {
      setPreflightResults(prev => prev.map((c, i) => i === 3 ? { ...c, status: 'fail', message: 'Lab environment not loaded' } : c));
      return;
    }
    await new Promise(r => setTimeout(r, 300));
    
    setLaunchStep('countdown');
    setCountdown(5);
  }

  function enterFullscreen() {
    const el = fullscreenRef.current;
    if (el && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
    setIsFullscreen(true);
  }

  function exitFullscreen() {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen();
    }
    setIsFullscreen(false);
  }

  useEffect(() => {
    if (launchStep === 'countdown') {
      const timer = setInterval(() => {
        setCountdown(c => {
          if (c <= 1) {
            clearInterval(timer);
            enterFullscreen();
            setLaunchStep('provisioning');
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [launchStep]);

  useEffect(() => {
    if (launchStep === 'provisioning') {
      (async () => {
        const steps = [
          { name: 'Creating sandbox workspace', delay: 800 },
          { name: 'Getting your workspace ready', delay: 1000 },
          { name: 'Loading your workspace', delay: 800 },
        ];
        for (const step of steps) {
          await new Promise(r => setTimeout(r, step.delay));
        }
        setLaunchStep('workspace');
        setTimeout(() => terminalInputRef.current?.focus(), 100);
      })();
    }
  }, [launchStep]);

  function getModuleStatus(moduleKey: string): 'LOCKED' | 'IN_PROGRESS' | 'CLEARED' {
    return progress[moduleKey]?.status ?? 'LOCKED';
  }

  function addTerminalLine(line: { type: string; text: string }) {
    setTerminalLines(prev => [...prev, line]);
  }

  function clearTerminal() {
    setTerminalLines([
      { type: 'system', text: '╔══════════════════════════════════════════════════════════════╗' },
      { type: 'system', text: '║       INTERNSHIP SYNOVERS 2026 — Virtual Lab Terminal        ║' },
      { type: 'system', text: '╠═══════════════════════════════════════════════════════════════╣' },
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
        if (!args[0]) { addTerminalLine({ type: 'error', text: `Usage: cat <file>` }); break; }
        const file = labFiles.find(f => f.name === args[0] || f.path === args[0] || f.path.endsWith('/' + args[0]));
        if (file) {
          addTerminalLine({ type: 'output', text: `--- ${file.path} ---` });
          addTerminalLine({ type: 'output', text: file.content });
          addTerminalLine({ type: 'output', text: `--- EOF ---` });
        } else { addTerminalLine({ type: 'error', text: `File not found: ${args[0]}` }); }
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
    setTimeout(() => { if (terminalRef.current) terminalRef.current.scrollTop = terminalRef.current.scrollHeight; }, 0);
  }

  async function runGateFromTerminal() {
    if (!labContent || runningGate) return;
    setRunningGate(true);
    setGateResult(null);
    setGatePhase('scanning');
    setCheckResults([
      { name: 'Required keys present', passed: false },
      { name: 'Project name slug format', passed: false },
      { name: 'Version == "0.1.0"', passed: false },
      { name: 'Folders include src, data, tests', passed: false },
      { name: 'Read-only includes README.md, sample_grievances.csv', passed: false },
      { name: 'No forbidden names', passed: false },
    ]);
    setCurrentCheck(0);
    
    for (let i = 0; i < 6; i++) {
      if (!prefersReducedMotion) {
        setCurrentCheck(i);
        await new Promise(r => setTimeout(r, 120));
      }
    }
    
    setGatePhase('running');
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
          if (!prefersReducedMotion) await new Promise(r => setTimeout(r, 50));
        }
      }
      
      const allPassed = res.passed;
      setCheckResults(prev => prev.map((c, i) => ({ ...c, passed: allPassed })));
      
      if (res.passed) {
        addTerminalLine({ type: 'success', text: '' });
        addTerminalLine({ type: 'success', text: `✅ GATE CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Day 01 Project Init complete!` });
        setGatePhase('complete');
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
          status: 'CLEARED', bestScore: res.score, clearedAt: new Date().toISOString() 
        });
        await api.rooms.updateLabProgress(roomId, 1, 'quick_review', { status: 'IN_PROGRESS' });
        loadProgress();
      } else {
        addTerminalLine({ type: 'error', text: '' });
        addTerminalLine({ type: 'error', text: `❌ GATE NOT CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Fix the failures above, edit starter.py, then run 'run' again.` });
        setGatePhase('complete');
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
          status: 'IN_PROGRESS', attempts: (progress.auto_check_gate?.attempts ?? 0) + 1, bestScore: Math.max(progress.auto_check_gate?.bestScore ?? 0, res.score) 
        });
        loadProgress();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gate execution failed';
      addTerminalLine({ type: 'error', text: `❌ Gate execution error: ${msg}` });
      setGateResult({ passed: false, output: msg, score: 0 });
      setGatePhase('complete');
    } finally {
      setRunningGate(false);
      addTerminalLine({ type: 'system', text: `$ ` });
    }
  }

  function handleFileContentChange(e: FormEvent<HTMLTextAreaElement>) {
    const newContent = e.currentTarget.value;
    setFileContent(newContent);
    setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: newContent } : f));
    setUnsavedChanges(true);
  }

  function askSocraticHint() {
    if (!onOpenAiWithQuestion) return;
    onOpenAiWithQuestion(
      `I'm working on DAY_01_PROJECT_INIT. The init_project_spec() function needs to return a dict with:\n      - name: lowercase, hyphens only, >= 3 chars (e.g., "civicflow-lab")\n      - version: exactly "0.1.0"\n      - folders: must include "src", "data", "tests"\n      - read_only: must include "README.md" and "sample_grievances.csv"\n      What should I check first? Give me a hint, not the answer.`
    );
  }

  function handleTerminalKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') executeCommand(terminalInput);
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (terminalHistory.length > 0 && historyIndex < terminalHistory.length - 1) { setHistoryIndex(historyIndex + 1); setTerminalInput(terminalHistory[terminalHistory.length - 1 - historyIndex - 1]); } }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (historyIndex > 0) { setHistoryIndex(historyIndex - 1); setTerminalInput(terminalHistory[terminalHistory.length - 1 - historyIndex + 1]); } else if (historyIndex === 0) { setHistoryIndex(-1); setTerminalInput(''); } }
    else if (e.key === 'Tab') { e.preventDefault(); const commands = ['help', 'ls', 'cat', 'run', 'clear', 'status', 'hint']; const matches = commands.filter(c => c.startsWith(terminalInput.toLowerCase())); if (matches.length === 1) setTerminalInput(matches[0]); else if (matches.length > 1) { addTerminalLine({ type: 'output', text: matches.join('  ') }); addTerminalLine({ type: 'system', text: `$ ${terminalInput}` }); } }
  }

  function openWorkspaceInNewTab() {
    const labUrl = `${window.location.origin}/rooms/${roomId}?lab=workspace`;
    const newWindow = window.open(labUrl, '_blank', 'noopener,noreferrer');
    if (newWindow) {
      newWindow.onload = () => {
        newWindow.document.documentElement.requestFullscreen?.().catch(() => {});
      };
    }
  }

  function saveFile() {
    if (!activeFile) return;
    const file = labFiles.find(f => f.path === activeFile);
    if (file && file.isEditable) {
      setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: fileContent } : f));
      setUnsavedChanges(false);
      setLastSaved(new Date());
    }
  }

  function jumpToNextTodo() {
    if (!activeFile || !editorRef.current) return;
    const content = fileContent;
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('# TODO') && !lines[i].includes('DO NOT MODIFY')) {
        const lineHeight = 22;
        editorRef.current.scrollTop = i * lineHeight;
        return;
      }
    }
  }

  async function loadLabContent() {
    setLoading(true);
    try {
      const res = await api.rooms.getLabContent(roomId, 1);
      setLabContent(res);
      
      const files = [
        { name: 'README.md', path: '/README.md', content: res.readme, isEditable: false, isReadOnly: true, language: 'markdown' },
        { name: 'sample_grievances.csv', path: '/fixtures/sample_grievances.csv', content: res.fixtures['sample_grievances.csv'] || '', isEditable: false, isReadOnly: true, language: 'csv' },
        { name: 'starter.py', path: '/starter.py', content: res.starterCode, isEditable: true, isReadOnly: false, language: 'python' },
        { name: 'test_gate.py', path: '/test_gate.py', content: res.testGateOutput || '# Auto-check gate script (read-only)', isEditable: false, isReadOnly: true, language: 'python' },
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
      const attempts = progress.auto_check_gate?.attempts ?? 0;
      setAttemptNumber(attempts + 1);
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

  function addTerminalLine(line: { type: string; text: string }) {
    setTerminalLines(prev => [...prev, line]);
  }

  function clearTerminal() {
    setTerminalLines([
      { type: 'system', text: '╔══════════════════════════════════════════════════════════════╗' },
      { type: 'system', text: '║       INTERNSHIP SYNOVERS 2026 — Virtual Lab Terminal        ║' },
      { type: 'system', text: '╠═══════════════════════════════════════════════════════════════╣' },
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
        if (!args[0]) { addTerminalLine({ type: 'error', text: `Usage: cat <file>` }); break; }
        const file = labFiles.find(f => f.name === args[0] || f.path === args[0] || f.path.endsWith('/' + args[0]));
        if (file) {
          addTerminalLine({ type: 'output', text: `--- ${file.path} ---` });
          addTerminalLine({ type: 'output', text: file.content });
          addTerminalLine({ type: 'output', text: `--- EOF ---` });
        } else { addTerminalLine({ type: 'error', text: `File not found: ${args[0]}` }); }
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
    setTimeout(() => { if (terminalRef.current) terminalRef.current.scrollTop = terminalRef.current.scrollHeight; }, 0);
  }

  async function runGateFromTerminal() {
    if (!labContent || runningGate) return;
    setRunningGate(true);
    setGateResult(null);
    setGatePhase('scanning');
    setCheckResults([
      { name: 'Required keys present', passed: false },
      { name: 'Project name slug format', passed: false },
      { name: 'Version == "0.1.0"', passed: false },
      { name: 'Folders include src, data, tests', passed: false },
      { name: 'Read-only includes README.md, sample_grievances.csv', passed: false },
      { name: 'No forbidden names', passed: false },
    ]);
    setCurrentCheck(0);
    
    for (let i = 0; i < 6; i++) {
      if (!prefersReducedMotion) {
        setCurrentCheck(i);
        await new Promise(r => setTimeout(r, 120));
      }
    }
    
    setGatePhase('running');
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
          if (!prefersReducedMotion) await new Promise(r => setTimeout(r, 50));
        }
      }
      
      const allPassed = res.passed;
      setCheckResults(prev => prev.map((c, i) => ({ ...c, passed: allPassed })));
      
      if (res.passed) {
        addTerminalLine({ type: 'success', text: '' });
        addTerminalLine({ type: 'success', text: `✅ GATE CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Day 01 Project Init complete!` });
        setGatePhase('complete');
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
          status: 'CLEARED', bestScore: res.score, clearedAt: new Date().toISOString() 
        });
        await api.rooms.updateLabProgress(roomId, 1, 'quick_review', { status: 'IN_PROGRESS' });
        loadProgress();
      } else {
        addTerminalLine({ type: 'error', text: '' });
        addTerminalLine({ type: 'error', text: `❌ GATE NOT CLEARED — Score: ${res.score}%` });
        addTerminalLine({ type: 'system', text: `   Fix the failures above, edit starter.py, then run 'run' again.` });
        setGatePhase('complete');
        
        await api.rooms.updateLabProgress(roomId, 1, 'auto_check_gate', { 
          status: 'IN_PROGRESS', attempts: (progress.auto_check_gate?.attempts ?? 0) + 1, bestScore: Math.max(progress.auto_check_gate?.bestScore ?? 0, res.score) 
        });
        loadProgress();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gate execution failed';
      addTerminalLine({ type: 'error', text: `❌ Gate execution error: ${msg}` });
      setGateResult({ passed: false, output: msg, score: 0 });
      setGatePhase('complete');
    } finally {
      setRunningGate(false);
      addTerminalLine({ type: 'system', text: `$ ` });
    }
  }

  function handleFileContentChange(e: FormEvent<HTMLTextAreaElement>) {
    const newContent = e.currentTarget.value;
    setFileContent(newContent);
    setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: newContent } : f));
    setUnsavedChanges(true);
  }

  function askSocraticHint() {
    if (!onOpenAiWithQuestion) return;
    onOpenAiWithQuestion(
      `I'm working on DAY_01_PROJECT_INIT. The init_project_spec() function needs to return a dict with:\n      - name: lowercase, hyphens only, >= 3 chars (e.g., "civicflow-lab")\n      - version: exactly "0.1.0"\n      - folders: must include "src", "data", "tests"\n      - read_only: must include "README.md" and "sample_grievances.csv"\n      What should I check first? Give me a hint, not the answer.`
    );
  }

  function handleTerminalKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') executeCommand(terminalInput);
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (terminalHistory.length > 0 && historyIndex < terminalHistory.length - 1) { setHistoryIndex(historyIndex + 1); setTerminalInput(terminalHistory[terminalHistory.length - 1 - historyIndex - 1]); } }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (historyIndex > 0) { setHistoryIndex(historyIndex - 1); setTerminalInput(terminalHistory[terminalHistory.length - 1 - historyIndex + 1]); } else if (historyIndex === 0) { setHistoryIndex(-1); setTerminalInput(''); } }
    else if (e.key === 'Tab') { e.preventDefault(); const commands = ['help', 'ls', 'cat', 'run', 'clear', 'status', 'hint']; const matches = commands.filter(c => c.startsWith(terminalInput.toLowerCase())); if (matches.length === 1) setTerminalInput(matches[0]); else if (matches.length > 1) { addTerminalLine({ type: 'output', text: matches.join('  ') }); addTerminalLine({ type: 'system', text: `$ ${terminalInput}` }); } }
  }

  function openWorkspaceInNewTab() {
    const labUrl = `${window.location.origin}/rooms/${roomId}?lab=workspace`;
    const newWindow = window.open(labUrl, '_blank', 'noopener,noreferrer');
    if (newWindow) {
      newWindow.onload = () => {
        newWindow.document.documentElement.requestFullscreen?.().catch(() => {});
      };
    }
  }

  function saveFile() {
    if (!activeFile) return;
    const file = labFiles.find(f => f.path === activeFile);
    if (file && file.isEditable) {
      setLabFiles(prev => prev.map(f => f.path === activeFile ? { ...f, content: fileContent } : f));
      setUnsavedChanges(false);
      setLastSaved(new Date());
    }
  }

  function jumpToNextTodo() {
    if (!activeFile || !editorRef.current) return;
    const content = fileContent;
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('# TODO') && !lines[i].includes('DO NOT MODIFY')) {
        const lineHeight = 22;
        editorRef.current.scrollTop = i * lineHeight;
        return;
      }
    }
  }

  if (loading) {
    return (
      <div style={{ ...baseStyle, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center', padding: '48px' }}>
          <Loader2 style={{ width: 32, height: 32, border: '4px solid #2563eb', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
          <p style={{ fontSize: 14, fontWeight: 500, color: TEXT_PRIMARY }}>Loading INTERNSHIP SYNOVERS Virtual Lab...</p>
          <p style={{ fontSize: 12, color: TEXT_MUTED, marginTop: 8 }}>Initializing Day 01 environment</p>
          <style jsx>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  if (!labContent) {
    return (
      <div style={{ ...baseStyle, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: 32 }}>
        <AlertTriangle style={{ width: 48, height: 48, color: '#f87171', marginBottom: 16 }} />
        <p style={{ fontSize: 14, fontWeight: 500, color: TEXT_PRIMARY }}>Lab Environment Not Available</p>
        <p style={{ fontSize: 12, color: TEXT_MUTED, marginTop: 4, maxWidth: 320, textAlign: 'center' }}>Day 01 lab files not found. Contact your mentor to set up the virtual lab.</p>
      </div>
    );
  }

  const gateStatus = getModuleStatus('auto_check_gate');
  const isCleared = gateStatus === 'CLEARED';
  const isInProgress = gateStatus === 'IN_PROGRESS';
  const progressPercent = isCleared ? 100 : isInProgress ? 50 : 0;
  const attempts = progress.auto_check_gate?.attempts ?? 0;
  const labsCompleted = isCleared ? 1 : 0;

  // LAUNCH SEQUENCE STEPS
  if (launchStep === 'terms') {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ ...cardStyle, maxWidth: 560, width: '100%', maxHeight: '85vh', display: 'flex', flexDirection: 'column', backgroundColor: CARD_BG }}>
          <div style={{ padding: '20px 24px', borderBottom: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1,2,3,4,5].map((n, i) => (
                  <div key={n} style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: i === 0 ? PRIMARY_BLUE : BORDER }} />
                ))}
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: TEXT_PRIMARY }}>Step 1 of 5 — Terms and Instructions</span>
            </div>
            <button type="button" onClick={() => setLaunchStep('landing')} style={{ padding: 6, color: TEXT_MUTED, background: 'none', border: 'none', cursor: 'pointer' }}><X style={{ width: 20, height: 20 }} /></button>
          </div>
          <div style={{ padding: '24px', overflow: 'auto', flex: 1 }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 600, color: TEXT_PRIMARY }}>Laboratory Guidelines</h3>
            <div style={{ fontSize: 13, lineHeight: 1.7, color: TEXT_SECONDARY, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 10, padding: '12px', backgroundColor: TINT_BLUE, borderRadius: 8, border: `1px solid #bfdbfe` }}>
                <Info style={{ width: 20, height: 20, color: PRIMARY_BLUE, flexShrink: 0, marginTop: 1 }} />
                <div><strong style={{ color: TEXT_PRIMARY }}>Supported Platform.</strong> Desktop browser required — Chrome, Edge, or Firefox latest versions. Mobile and tablet devices are not supported.</div>
              </div>
              <div style={{ display: 'flex', gap: 10, padding: '12px', backgroundColor: '#fef3c7', borderRadius: 8, border: `1px solid #fde68a` }}>
                <AlertTriangle style={{ width: 20, height: 20, color: AMBER_TEXT, flexShrink: 0, marginTop: 1 }} />
                <div><strong style={{ color: TEXT_PRIMARY }}>Read-Only File Protection.</strong> README.md, sample_grievances.csv, and test_gate.py are locked. Only starter.py is editable.</div>
              </div>
              <div style={{ display: 'flex', gap: 10, padding: '12px', backgroundColor: '#fef2f2', borderRadius: 8, border: `1px solid #fecaca` }}>
                <AlertCircle style={{ width: 20, height: 20, color: RED_TEXT, flexShrink: 0, marginTop: 1 }} />
                <div><strong style={{ color: TEXT_PRIMARY }}>Browser Session Integrity.</strong> Do not open developer tools console, additional tabs, or external resources during the laboratory session. Violations are logged.</div>
              </div>
              <div style={{ display: 'flex', gap: 10, padding: '12px', backgroundColor: GREEN_TINT, borderRadius: 8, border: `1px solid #a7f3d0` }}>
                <Clock style={{ width: 20, height: 20, color: GREEN_TEXT, flexShrink: 0, marginTop: 1 }} />
                <div><strong style={{ color: TEXT_PRIMARY }}>Cohort Schedule Alignment.</strong> Laboratory window: 23 Dec, 26 – 05 Jan, 27. All interns share the same deadline: 05 Jan, 27 | 11:59 PM (GMT +05:30).</div>
              </div>
              <div style={{ display: 'flex', gap: 10, padding: '12px', backgroundColor: '#f1f5f9', borderRadius: 8, border: `1px solid ${BORDER}` }}>
                <Shield style={{ width: 20, height: 20, color: TEXT_MUTED, flexShrink: 0, marginTop: 1 }} />
                <div><strong style={{ color: TEXT_PRIMARY }}>Attempt Policy.</strong> Maximum 3 attempts per gate. Each failed execution counts toward the limit. Clear the gate within 3 attempts to earn the certification badge.</div>
              </div>
            </div>
          </div>
          <div style={{ padding: '16px 24px', borderTop: `1px solid ${BORDER}`, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" onClick={() => setLaunchStep('landing')} style={{ padding: '10px 20px', border: `1px solid ${BORDER}`, borderRadius: 6, backgroundColor: CARD_BG, color: TEXT_PRIMARY, fontSize: 12, fontWeight: 500, cursor: 'pointer' }}>Close</button>
            <button type="button" onClick={startPreflight} style={{ padding: '10px 20px', border: 'none', borderRadius: 6, backgroundColor: PRIMARY_BLUE, color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Accept and Continue</button>
          </div>
        </div>
      </div>
    );
  }

  if (launchStep === 'preflight') {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: PAGE_BG, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ ...cardStyle, maxWidth: 560, width: '100%', maxHeight: '85vh', display: 'flex', flexDirection: 'column', backgroundColor: CARD_BG }}>
          <div style={{ padding: '20px 24px', borderBottom: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1,2,3,4,5].map((n, i) => (
                  <div key={n} style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: i <= 1 ? PRIMARY_BLUE : BORDER }} />
                ))}
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: TEXT_PRIMARY }}>Step 2 of 5 — Validity and Network Pre-Flight</span>
            </div>
          </div>
          <div style={{ padding: '24px', overflow: 'auto', flex: 1 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {preflightResults.map((check, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '16px', borderRadius: 8, backgroundColor: check.status === 'pass' ? GREEN_TINT : check.status === 'fail' ? RED_TINT : check.status === 'pending' ? AMBER_TINT : '#f1f5f9', border: `1px solid ${check.status === 'pass' ? '#a7f3d0' : check.status === 'fail' ? '#fecaca' : check.status === 'pending' ? '#fde68a' : BORDER}`, transition: 'all 0.3s ease' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 28, height: 28, borderRadius: '50%', flexShrink: 0, backgroundColor: check.status === 'pass' ? GREEN_TEXT : check.status === 'fail' ? RED_TEXT : check.status === 'pending' ? AMBER_TEXT : TEXT_MUTED, color: '#fff' }}>
                    {check.status === 'pass' && <Check style={{ width: 14, height: 14 }} />}
                    {check.status === 'fail' && <X style={{ width: 14, height: 14 }} />}
                    {check.status === 'pending' && <Loader2 style={{ width: 14, height: 14, animation: 'spin 1s linear infinite' }} />}
                    <style jsx>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: TEXT_PRIMARY }}>{check.name}</div>
                    <div style={{ fontSize: 12, color: TEXT_SECONDARY, marginTop: 2 }}>{check.message || (check.status === 'pending' ? 'Waiting...' : '')}</div>
                  </div>
                </div>
              ))}
            </div>
            {preflightResults.every(c => c.status === 'pass') && (
              <div style={{ marginTop: 24, padding: '16px', backgroundColor: GREEN_TINT, border: `1px solid #a7f3d0`, borderRadius: 8, textAlign: 'center' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: GREEN_TEXT }}>All pre-flight checks passed</div>
                <div style={{ fontSize: 12, color: '#065f46', marginTop: 4 }}>Proceeding to countdown...</div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (launchStep === 'countdown') {
    return (
      <div ref={fullscreenRef} style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: 'rgba(15,23,42,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ ...cardStyle, maxWidth: 480, width: '100%', backgroundColor: CARD_BG, textAlign: 'center', padding: '48px 32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 24 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {[1,2,3,4,5].map((n, i) => (
                <div key={n} style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: i <= 2 ? PRIMARY_BLUE : BORDER }} />
              ))}
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, color: TEXT_PRIMARY }}>Step 3 of 5 — Full-Screen Entry</span>
          </div>
          <div style={{ marginBottom: 32 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>DAY_01_PROJECT_INIT</div>
            <h2 style={{ fontSize: 28, fontWeight: 700, color: TEXT_PRIMARY, margin: 0 }}>Project Init (init_project_spec)</h2>
          </div>
          <div style={{ fontSize: 72, fontWeight: 800, color: PRIMARY_BLUE, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui, monospace', lineHeight: 1, marginBottom: 8 }}>{countdown}</div>
          <div style={{ fontSize: 13, color: TEXT_MUTED, marginBottom: 32 }}>Auto-advancing in {countdown}s...</div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr style={{ backgroundColor: PAGE_BG, borderBottom: `1px solid ${BORDER}` }}>
                <th style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Sections</th>
                <th style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Questions</th>
                <th style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Duration (Min)</th>
                <th style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 9, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Marks</th>
              </tr></thead>
              <tbody>
                <tr style={{ borderBottom: `1px solid ${BORDER}` }}>
                  <td style={{ padding: '10px 12px', color: TEXT_PRIMARY }}>1</td>
                  <td style={{ padding: '10px 12px', color: TEXT_PRIMARY }}>init_project_spec</td>
                  <td style={{ padding: '10px 12px', color: TEXT_SECONDARY, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>1</td>
                  <td style={{ padding: '10px 12px', color: TEXT_SECONDARY, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>30</td>
                  <td style={{ padding: '10px 12px', color: TEXT_PRIMARY, fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>20</td>
                </tr>
                <tr style={{ backgroundColor: PAGE_BG }}>
                  <td style={{ padding: '10px 12px', color: TEXT_MUTED }} colSpan={2}>Total</td>
                  <td style={{ padding: '10px 12px', color: TEXT_PRIMARY, fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>1</td>
                  <td style={{ padding: '10px 12px', color: TEXT_PRIMARY, fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>30</td>
                  <td style={{ padding: '10px 12px', color: TEXT_PRIMARY, fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>20</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 24, fontSize: 11, color: TEXT_MUTED }}>Attempt: {attemptNumber} / 03</div>
        </div>
      </div>
    );
  }

  if (launchStep === 'provisioning') {
    return (
      <div ref={fullscreenRef} style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: PAGE_BG, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div style={{ ...cardStyle, maxWidth: 560, width: '100%', backgroundColor: CARD_BG, padding: '48px 32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 32 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {[1,2,3,4,5].map((n, i) => (
                <div key={n} style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: i <= 3 ? PRIMARY_BLUE : BORDER }} />
              ))}
            </div>
            <span style={{ fontSize: 13, fontWeight: 600, color: TEXT_PRIMARY }}>Step 4 of 5 — Workspace Provisioning</span>
          </div>
          <div style={{ textAlign: 'center', marginBottom: 32 }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', border: `4px solid ${BORDER}`, borderTopColor: PRIMARY_BLUE, animation: 'spin 1s linear infinite', margin: '0 auto 24px' }} />
            <h3 style={{ fontSize: 18, fontWeight: 600, color: TEXT_PRIMARY, margin: '0 0 8px' }}>Initializing Workspace</h3>
            <p style={{ fontSize: 13, color: TEXT_MUTED, margin: 0 }}>Creating isolated CivicFlow AI environment for Day 01...</p>
            <style jsx>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { name: 'Creating sandbox workspace', icon: Server },
              { name: 'Preparing workspace environment', icon: Database },
              { name: 'Loading workspace resources', icon: Monitor },
            ].map((step, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 8, backgroundColor: '#f1f5f9', border: `1px solid ${BORDER}` }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: CARD_BG, border: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <step.icon style={{ width: 18, height: 18, color: PRIMARY_BLUE }} />
                </div>
                <div style={{ fontSize: 13, fontWeight: 500, color: TEXT_PRIMARY }}>{step.name}</div>
                <div style={{ flex: 1, height: 4, backgroundColor: BORDER, borderRadius: 2, overflow: 'hidden', marginLeft: 12 }}>
                  <div style={{ width: '100%', height: '100%', backgroundColor: PRIMARY_BLUE, borderRadius: 2, animation: 'progressFill 1.5s ease-out forwards' }} />
                  <style jsx>{`@keyframes progressFill { from { width: 0%; } to { width: 100%; } }`}</style>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (launchStep === 'workspace') {
    // WORKSPACE VIEW — Dark IDE Split-Screen
    return (
      <div ref={fullscreenRef} style={{ ...baseStyle, backgroundColor: IDE_BG, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <style jsx global>{`
          ::-webkit-scrollbar { width: 8px; height: 8px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: #374151; border-radius: 4px; }
          ::-webkit-scrollbar-thumb:hover { background: #4b5563; }
          * { scrollbar-width: thin; scrollbar-color: #374151 transparent; }
        `}</style>

        {/* Top Bar */}
        <div style={{ height: 52, backgroundColor: IDE_SURFACE, borderBottom: `1px solid ${IDE_BORDER}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', flexShrink: 0, zIndex: 50 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: GREEN }} title="Online" />
              <span style={{ fontSize: 10, color: IDE_TEXT_MUTED, fontFamily: 'Inter, system-ui, monospace', fontVariantNumeric: 'tabular-nums' }}>ENV: PROD</span>
            </div>
            <div style={{ width: 32, height: 32, borderRadius: 6, backgroundColor: IDE_ACTIVE, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Code2 style={{ width: 16, height: 16, color: BLUE }} /></div>
            <div>
              <h1 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: IDE_TEXT }}>{DAY1_LAB.title}</h1>
              <p style={{ margin: 0, fontSize: 10, color: IDE_TEXT_MUTED }}>Isolated environment · 4 files · Auto-check gate ready</p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Timer & Attempt */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 10px', backgroundColor: IDE_BG, border: `1px solid ${IDE_BORDER}`, borderRadius: 6 }}>
              <Clock style={{ width: 12, height: 12, color: IDE_TEXT_MUTED }} />
              <span style={{ fontSize: 11, fontWeight: 600, color: IDE_TEXT, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui, monospace' }}>25:00</span>
              <span style={{ color: IDE_BORDER }}>|</span>
              <span style={{ fontSize: 11, color: IDE_TEXT_MUTED }}>Attempt</span>
              <span style={{ fontSize: 11, fontWeight: 700, color: IDE_TEXT, fontVariantNumeric: 'tabular-nums' }}>{attemptNumber} / 03</span>
            </div>
            {/* Dirty/Saved Pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', backgroundColor: unsavedChanges ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)', border: `1px solid ${unsavedChanges ? AMBER : GREEN}`, borderRadius: 6 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: unsavedChanges ? AMBER : GREEN }} />
              <span style={{ fontSize: 10, fontWeight: 600, color: unsavedChanges ? AMBER : GREEN }}>{unsavedChanges ? 'Unsaved Changes' : lastSaved ? `Saved ${lastSaved.toLocaleTimeString()}` : 'Saved'}</span>
            </div>
            <div style={{ width: 1, height: 24, backgroundColor: IDE_BORDER }} />
            <button type="button" onClick={jumpToNextTodo} style={{ padding: '6px 10px', border: `1px solid ${IDE_BORDER}`, borderRadius: 6, backgroundColor: IDE_BG, color: IDE_TEXT_MUTED, fontSize: 10, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }} title="Navigate to Next Task"><SkipForward style={{ width: 12, height: 12 }} /> Next Task</button>
            <button type="button" onClick={() => { setLaunchStep('landing'); exitFullscreen(); }} style={{ padding: 6, color: IDE_TEXT_MUTED, background: 'none', border: 'none', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onMouseEnter={(e) => e.currentTarget.style.color = IDE_TEXT} title="Back to Overview"><ChevronLeft style={{ width: 18, height: 18 }} /></button>
            <div style={{ width: 1, height: 24, backgroundColor: IDE_BORDER }} />
            <button type="button" onClick={saveFile} disabled={!unsavedChanges} style={{ padding: '6px 10px', border: `1px solid ${unsavedChanges ? BLUE : IDE_BORDER}`, borderRadius: 6, backgroundColor: unsavedChanges ? 'rgba(59,130,246,0.15)' : IDE_BG, color: unsavedChanges ? BLUE : IDE_TEXT_MUTED, fontSize: 10, fontWeight: 500, cursor: unsavedChanges ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', gap: 4, opacity: unsavedChanges ? 1 : 0.6 }}><Save style={{ width: 12, height: 12 }} /> Save Changes</button>
            <button type="button" onClick={runGateFromTerminal} disabled={runningGate} style={{ padding: '6px 12px', border: 'none', borderRadius: 6, backgroundColor: GREEN, color: '#fff', fontSize: 10, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, opacity: runningGate ? 0.6 : 1 }}><Zap style={{ width: 12, height: 12 }} /> Execute Gate Check</button>
            <button type="button" style={{ padding: '6px 12px', border: 'none', borderRadius: 6, backgroundColor: BLUE, color: '#fff', fontSize: 10, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}><Flag style={{ width: 12, height: 12 }} /> Submit for Review</button>
          </div>
        </div>

        {/* 3-Pane Shell */}
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `${splitSizes[0]}% ${splitSizes[1]}% ${splitSizes[2]}%`, gridTemplateRows: '1fr', height: 'calc(100vh - 52px)', overflow: 'hidden' }}>
          {/* LEFT PANE: Task Index + File Rail */}
          <div style={{ backgroundColor: IDE_SURFACE, borderRight: `1px solid ${IDE_BORDER}`, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Task Index Header */}
            <div style={{ padding: '12px 14px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: IDE_BG }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: 10, fontWeight: 600, color: IDE_TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Task Index</span>
                <span style={{ fontSize: 10, fontWeight: 600, color: BLUE, fontVariantNumeric: 'tabular-nums' }}>1</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ flex: 1, padding: '8px 10px', backgroundColor: IDE_BG, border: `1px solid ${IDE_BORDER}`, borderRadius: 6, textAlign: 'center' }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: GREEN, fontVariantNumeric: 'tabular-nums' }}>0</div>
                  <div style={{ fontSize: 9, color: IDE_TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.3px' }}>Answered</div>
                </div>
                <div style={{ flex: 1, padding: '8px 10px', backgroundColor: IDE_BG, border: `1px solid ${IDE_BORDER}`, borderRadius: 6, textAlign: 'center' }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: BLUE, fontVariantNumeric: 'tabular-nums' }}>0</div>
                  <div style={{ fontSize: 9, color: IDE_TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.3px' }}>Bookmarked</div>
                </div>
                <div style={{ flex: 1, padding: '8px 10px', backgroundColor: IDE_BG, border: `1px solid ${IDE_BORDER}`, borderRadius: 6, textAlign: 'center' }}>
                  <div style={{ flex: 1, padding: '8px 10px', backgroundColor: IDE_BG, border: `1px solid ${IDE_BORDER}`, borderRadius: 6, textAlign: 'center' }}>
                    <div style={{ fontSize: 16, fontWeight: 700, color: AMBER, fontVariantNumeric: 'tabular-nums' }}>1</div>
                    <div style={{ fontSize: 9, color: IDE_TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.3px' }}>Pending</div>
                  </div>
                </div>
              </div>
            </div>

            {/* File Rail */}
            <div style={{ flex: 1, overflow: 'auto', padding: 8 }} ref={sidebarItemsRef}>
              <div style={{ fontSize: 9, fontWeight: 600, color: IDE_TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6, padding: '0 4px' }}>Lab Files</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {labFiles.map((file, idx) => (
                  <button key={file.path} type="button" onClick={() => { setActiveFile(file.path); setFileContent(file.content); }} style={{
                    width: '100%', padding: '8px 10px', borderRadius: 4,
                    textAlign: 'left', fontSize: 11, border: 'none', backgroundColor: 'transparent',
                    color: activeFile === file.path ? BLUE : IDE_TEXT_MUTED,
                    backgroundColor: activeFile === file.path ? IDE_ACTIVE : 'transparent',
                    display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer',
                    transition: !prefersReducedMotion ? 'opacity 0.2s ease, transform 0.2s ease' : 'none',
                    opacity: prefersReducedMotion ? 1 : (idx > 3 ? 0 : 1),
                    transform: prefersReducedMotion ? 'none' : (idx > 3 ? 'translateX(-8px)' : 'none'),
                  }}>
                    {file.isEditable ? <FileCode style={{ width: 12, height: 12 }} /> : <FolderOpen style={{ width: 12, height: 12 }} />}
                    <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{file.name}</span>
                    {file.isReadOnly && <span style={{ fontSize: 7, padding: '1px 5px', borderRadius: 3, backgroundColor: '#374151', color: IDE_TEXT_MUTED, fontWeight: 600 }}>Read-Only</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* AI Helper Footer */}
            <div style={{ padding: '10px 12px', borderTop: `1px solid ${IDE_BORDER}` }}>
              <div style={{ fontSize: 9, fontWeight: 600, color: IDE_TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 6 }}>AI Helper</div>
              <button type="button" onClick={askSocraticHint} style={{ width: '100%', padding: '8px 10px', border: `1px solid ${IDE_BORDER}`, borderRadius: 6, backgroundColor: IDE_BG, color: IDE_TEXT, fontSize: 11, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><Sparkles style={{ width: 12, height: 12, color: BLUE }} /><span>Request AI Assistance</span></button>
              <p style={{ margin: '6px 0 0', fontSize: 9, color: IDE_TEXT_MUTED }}>Hints only · No solutions · Cannot bypass gates</p>
            </div>
          </div>

          {/* CENTER PANE: README + CSV Preview */}
          <div style={{ backgroundColor: IDE_BG, borderRight: `1px solid ${IDE_BORDER}`, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: IDE_SURFACE, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText style={{ width: 14, height: 14, color: IDE_TEXT_MUTED }} />
                <span style={{ fontSize: 11, fontWeight: 500, color: IDE_TEXT }}>README.md</span>
              </div>
              <button type="button" style={{ padding: '4px 8px', border: `1px solid ${IDE_BORDER}`, borderRadius: 4, backgroundColor: IDE_BG, color: IDE_TEXT_MUTED, fontSize: 9, cursor: 'pointer' }} onClick={() => setShowReadmeModal(true)}>Full Screen</button>
            </div>
            <div style={{ flex: 1, overflow: 'auto', padding: 16, fontSize: 13, lineHeight: 1.7, color: IDE_TEXT }}>
              <div dangerouslySetInnerHTML={{ __html: labContent?.readme || '' }} />
            </div>
            <div style={{ borderTop: `1px solid ${IDE_BORDER}`, padding: '12px 16px', backgroundColor: IDE_SURFACE }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: IDE_TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: 8 }}>Sample Data: fixtures/sample_grievances.csv</div>
              <div style={{ overflowX: 'auto', fontSize: 11, fontFamily: 'ui-monospace, monospace' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                  <thead><tr style={{ borderBottom: `1px solid ${IDE_BORDER}` }}>
                    <th style={{ padding: '6px 10px', textAlign: 'left', fontWeight: 600, color: IDE_TEXT_MUTED, fontSize: 9 }}>text</th>
                    <th style={{ padding: '6px 10px', textAlign: 'left', fontWeight: 600, color: IDE_TEXT_MUTED, fontSize: 9 }}>severity</th>
                    <th style={{ padding: '6px 10px', textAlign: 'left', fontWeight: 600, color: IDE_TEXT_MUTED, fontSize: 9 }}>ward_id</th>
                  </tr></thead>
                  <tbody>
                    {labContent?.fixtures?.['sample_grievances.csv']?.split('\n').slice(1).filter(Boolean).map((row, i) => {
                      const [text, severity, ward_id] = row.split(',');
                      return <tr key={i} style={{ borderBottom: `1px solid ${IDE_BORDER}` }}>
                        <td style={{ padding: '6px 10px', color: IDE_TEXT, fontSize: 11 }}>{text?.replace(/"/g, '')}</td>
                        <td style={{ padding: '6px 10px', color: IDE_TEXT, fontSize: 11 }}>{severity}</td>
                        <td style={{ padding: '6px 10px', color: IDE_TEXT, fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{ward_id}</td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* RIGHT PANE: Editor + Console */}
          <div style={{ backgroundColor: IDE_BG, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Editor Pane */}
            <div style={{ height: `${100 - consoleHeight}%`, borderBottom: `1px solid ${IDE_BORDER}`, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 200 }}>
              <div style={{ padding: '8px 12px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: IDE_SURFACE, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {activeFile && labFiles.find(f => f.path === activeFile) && (
                    <>
                      {(labFiles.find(f => f.path === activeFile)!.isEditable ? <FileCode /> : <FolderOpen />) as React.ReactNode}
                      <span style={{ fontSize: 11, fontWeight: 500, color: IDE_TEXT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 180 }}>{labFiles.find(f => f.path === activeFile)!.name}</span>
                      <span style={{ fontSize: 8, padding: '1px 5px', borderRadius: 3, backgroundColor: '#374151', color: IDE_TEXT_MUTED, fontFamily: 'Inter, system-ui', textTransform: 'uppercase' }}>{labFiles.find(f => f.path === activeFile)!.language}</span>
                      {labFiles.find(f => f.path === activeFile)!.isReadOnly && <span style={{ fontSize: 7, padding: '1px 5px', borderRadius: 3, backgroundColor: '#374151', color: IDE_TEXT_MUTED, fontWeight: 600 }}>Read-Only</span>}
                      {unsavedChanges && activeFile === '/starter.py' && <span style={{ fontSize: 7, padding: '1px 5px', borderRadius: 3, backgroundColor: 'rgba(59,130,246,0.2)', color: BLUE, fontWeight: 600 }}>● UNSAVED</span>}
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {unsavedChanges && <span style={{ fontSize: 9, color: AMBER }}>{lastSaved ? `Last saved ${lastSaved.toLocaleTimeString()}` : 'Unsaved changes'}</span>}
                </div>
              </div>
              <div style={{ flex: 1, padding: 12, overflow: 'auto', minHeight: 0 }}>
                {activeFile ? (
                  <textarea ref={editorRef} value={fileContent} onChange={handleFileContentChange} style={{
                    width: '100%', height: '100%', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    fontSize: 13, lineHeight: 1.6, backgroundColor: EDITOR_BG, color: EDITOR_TEXT,
                    border: `1px solid ${IDE_BORDER}`, borderRadius: 4, resize: 'none', outline: 'none',
                    padding: 12, boxSizing: 'border-box', caretColor: BLUE,
                  }} spellCheck={false} placeholder={labFiles.find(f => f.path === activeFile)?.isEditable ? '# TODO: Implement init_project_spec()' : '# Read-only file — select starter.py to edit'} readOnly={!labFiles.find(f => f.path === activeFile)?.isEditable} onKeyDown={(e) => { if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveFile(); } }} />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: IDE_TEXT_MUTED, fontSize: 13 }}>Select a file from the rail</div>
                )}
              </div>
              <div style={{ height: 4, cursor: 'row-resize', backgroundColor: 'transparent', position: 'relative', flexShrink: 0 }} onMouseDown={(e) => { e.preventDefault(); const startY = e.clientY; const startHeight = 100 - consoleHeight; const onMouseMove = (moveEvent: MouseEvent) => { const delta = (startY - moveEvent.clientY) / window.innerHeight * 100; setConsoleHeight(Math.max(15, Math.min(60, startHeight + delta))); }; const onMouseUp = () => { document.removeEventListener('mousemove', onMouseMove); document.removeEventListener('mouseup', onMouseUp); }; document.addEventListener('mousemove', onMouseMove); document.addEventListener('mouseup', onMouseUp); }} />
            </div>

            {/* Gate Console */}
            <div style={{ height: `${consoleHeight}%`, minHeight: 180, maxHeight: '60%', backgroundColor: CONSOLE_BG, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderTop: `1px solid ${CONSOLE_BORDER}` }}>
              <div style={{ padding: '6px 10px', borderBottom: `1px solid ${CONSOLE_BORDER}`, backgroundColor: IDE_SURFACE, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#ff5f57' }} />
                  <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#ffbd2e' }} />
                  <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: '#28ca42' }} />
                  <span style={{ fontSize: 9, fontFamily: 'ui-monospace, monospace', color: '#8b949e', marginLeft: 6 }}>gate console — Day 01</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {gatePhase === 'scanning' && !prefersReducedMotion && (
                    <div style={{ width: 120, height: 4, backgroundColor: '#374151', borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
                      <div style={{ width: `${(currentCheck + 1) / 6 * 100}%`, height: '100%', backgroundColor: BLUE, borderRadius: 2, transition: 'width 0.3s ease' }} />
                    </div>
                  )}
                  <span style={{ fontSize: 8, padding: '1px 6px', borderRadius: 9999, backgroundColor: runningGate ? 'rgba(245,158,11,0.15)' : gatePhase === 'complete' && gateResult?.passed ? 'rgba(16,185,129,0.15)' : gatePhase === 'complete' && !gateResult?.passed ? 'rgba(239,68,68,0.15)' : '#374151', color: runningGate ? AMBER : gatePhase === 'complete' && gateResult?.passed ? GREEN : gatePhase === 'complete' && !gateResult?.passed ? RED : IDE_TEXT_MUTED, display: 'flex', alignItems: 'center', gap: 4 }}>
                    {runningGate && <Zap style={{ width: 9, height: 9 }} />}
                    {runningGate ? 'Running...' : gatePhase === 'complete' && gateResult?.passed ? '✓ Passed' : gatePhase === 'complete' && !gateResult?.passed ? '✗ Failed' : 'Ready'}
                  </span>
                  <button type="button" onClick={clearTerminal} style={{ padding: 4, color: '#8b949e', background: 'none', border: `1px solid ${CONSOLE_BORDER}`, borderRadius: 4, cursor: 'pointer' }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1f2937'} title="Clear console"><X style={{ width: 12, height: 12 }} /></button>
                </div>
              </div>
              <div ref={terminalRef} style={{ flex: 1, overflowY: 'auto', padding: 10, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 11, lineHeight: 1.6, color: '#e6edf3', minHeight: 0 }} onClick={() => terminalInputRef.current?.focus()}>
                {terminalLines.map((line, i) => (
                  <div key={i} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.6, animation: !prefersReducedMotion && i > terminalLines.length - 10 ? 'fadeIn 0.3s ease' : 'none' }}>
                    <span style={{
                      color: line.type === 'command' ? '#7ee787' :
                             line.type === 'output' ? '#e6edf3' :
                             line.type === 'error' ? '#f87171' :
                             line.type === 'success' ? '#34d399' :
                             '#9ca3af',
                      fontWeight: line.type === 'success' ? 600 : 400,
                    }}>{line.text}</span>
                  </div>
                ))}
                <style jsx>{`@keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }`}</style>
              </div>
              <div style={{ padding: '6px 10px', borderTop: `1px solid ${CONSOLE_BORDER}`, backgroundColor: IDE_SURFACE, display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <span style={{ color: '#7ee787', fontFamily: 'ui-monospace, monospace', fontSize: 10 }}>$</span>
                <input ref={terminalInputRef} type="text" value={terminalInput} onChange={(e) => setTerminalInput(e.target.value)} onKeyDown={handleTerminalKeyDown} style={{ flex: 1, backgroundColor: 'transparent', border: 'none', color: '#e6edf3', fontFamily: 'ui-monospace, monospace', fontSize: 10, outline: 'none' }} placeholder="Type 'help' for commands, 'run' to execute gate..." autoComplete="off" spellCheck={false} />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // LANDING PAGE (Enterprise Light Mode)
  return (
    <div style={baseStyle}>
      <style jsx global>{`* { box-sizing: border-box; } body { margin: 0; }`}</style>

      {/* ROW 1: Top Banner — 68px, deep teal */}
      <div style={{ height: '68px', background: `linear-gradient(90deg, ${BRAND_TEAL} 0%, ${BRAND_TEAL_LIGHT} 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', borderBottom: `1px solid ${BORDER}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Terminal style={{ width: 18, height: 18, color: '#fff' }} /></div>
          <span style={{ fontSize: 14, fontWeight: 600, color: '#fff', letterSpacing: '0.5px', fontFamily: 'Inter, system-ui, monospace' }}>INTERNSHIP_SYNOVERS_2026_VIRTUAL_LAB</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 140, height: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 3, overflow: 'hidden' }}><div style={{ height: '100%', width: `${progressPercent}%`, backgroundColor: '#fff', borderRadius: 3, transition: 'width 0.5s ease' }} /></div>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#fff', fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui', minWidth: '40px', textAlign: 'right' }}>{progressPercent}%</span>
          <button type="button" onClick={() => setShowReadmeModal(true)} style={{ padding: '8px 16px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 6, backgroundColor: 'transparent', color: '#fff', fontSize: 12, fontWeight: 500, cursor: 'pointer', transition: 'all 0.15s ease' }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.1)'} onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}>Lab Documentation</button>
        </div>
      </div>

      {/* ROW 2: Metrics Strip — 5 equal white KPI cards, -10px overlap */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, padding: '20px 24px 10px', marginTop: '-10px', position: 'relative', zIndex: 10 }}>
        <MetricPill icon={Calendar} label="Start Date" value="23 Dec, 26" />
        <MetricPill icon={Calendar} label="End Date" value="05 Jan, 27" />
        <MetricPill icon={BadgeCheck} label="Badges" value={isCleared ? "1" : "0"} highlight={isCleared} />
        <MetricPill icon={TrendingUp} label="Attempts" value={String(attempts).padStart(2, '0')} />
        <MetricPill icon={Flag} label="Labs Completed" value={`${labsCompleted} / 1`} />
      </div>

      {/* ROW 3: Split Workspace — 280px sidebar, 1fr main, 16px gap */}
      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 16, padding: '0 24px 24px', alignItems: 'start' }}>
        {/* LEFT SIDEBAR */}
        <aside style={{ ...cardStyle, display: 'flex', flexDirection: 'column', height: 'fit-content', maxHeight: 'calc(100vh - 160px)' }}>
          <div style={{ padding: '16px', borderBottom: `1px solid ${BORDER}` }}>
            <div style={{ position: 'relative' }}>
              <Search style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, color: TEXT_MUTED }} />
              <input type="text" placeholder="Search labs..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} style={{ width: '100%', padding: '10px 12px 10px 40px', border: `1px solid ${BORDER}`, borderRadius: 6, backgroundColor: PAGE_BG, color: TEXT_PRIMARY, fontSize: 13, outline: 'none' }} onFocus={(e) => e.currentTarget.style.borderColor = PRIMARY_BLUE} onBlur={(e) => e.currentTarget.style.borderColor = BORDER} />
            </div>
          </div>
          <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Daily Labs</span>
              <button type="button" onClick={() => setSidebarCollapsed(!sidebarCollapsed)} style={{ padding: 4, color: TEXT_MUTED, background: 'none', border: 'none', cursor: 'pointer' }}>{sidebarCollapsed ? <ChevronRight style={{ width: 14, height: 14 }} /> : <ChevronDown style={{ width: 14, height: 14 }} />}</button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 9999, backgroundColor: isCleared ? GREEN_TINT : isInProgress ? TINT_BLUE : '#f1f5f9', border: `1px solid ${isCleared ? '#a7f3d0' : isInProgress ? '#bfdbfe' : BORDER}`, marginBottom: 16 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: isCleared ? GREEN_TEXT : isInProgress ? PRIMARY_BLUE : TEXT_MUTED, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>{progressPercent}%</span>
              <span style={{ fontSize: 10, color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.3px' }}>Day 01</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><ModuleRow lab={DAY1_LAB} status={gateStatus} collapsed={sidebarCollapsed} /></div>
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${BORDER}`, textAlign: 'center' }}><p style={{ fontSize: 10, color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.3px' }}>Days 2–13 unlock incrementally</p></div>
          </div>
        </aside>

        {/* RIGHT PANEL — Single unified card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '16px 20px', backgroundColor: TINT_BLUE_STRONG, borderBottom: `1px solid ${BORDER}`, borderRadius: '8px 8px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: 10, fontWeight: 600, color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: 4 }}>Module 1 of 1</span>
                <h2 style={{ fontSize: 18, fontWeight: 600, color: TEXT_PRIMARY, margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{DAY1_LAB.title}</h2>
                <p style={{ fontSize: 13, color: TEXT_SECONDARY, margin: '4px 0 0' }}>{DAY1_LAB.description}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <button type="button" onClick={() => setShowReadmeModal(true)} style={{ padding: '10px 16px', border: `1px solid ${BORDER}`, borderRadius: 6, backgroundColor: CARD_BG, color: TEXT_PRIMARY, fontSize: 12, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, transition: 'all 0.15s ease' }} onMouseEnter={(e) => { e.currentTarget.style.borderColor = PRIMARY_BLUE; e.currentTarget.style.color = PRIMARY_BLUE; }} onMouseLeave={(e) => { e.currentTarget.style.borderColor = BORDER; e.currentTarget.style.color = TEXT_PRIMARY; }}><BookOpen style={{ width: 14, height: 14 }} /> View Instructions</button>
                <button type="button" onClick={openWorkspaceInNewTab} style={{ padding: '10px 20px', border: 'none', borderRadius: 6, backgroundColor: PRIMARY_BLUE, color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 1px 2px rgba(37,99,235,0.2)', transition: 'background-color 0.15s ease' }} onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1d4ed8'} onMouseLeave={(e) => e.currentTarget.style.backgroundColor = PRIMARY_BLUE}><Play style={{ width: 14, height: 14 }} /> Launch Laboratory</button>
              </div>
            </div>
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', paddingBottom: 12, borderBottom: `1px solid ${BORDER}` }}>
                <button type="button" style={{ padding: '6px 12px', border: 'none', borderRadius: 6, backgroundColor: PRIMARY_BLUE, color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'default' }} disabled>Overview</button>
                <span style={{ padding: '4px 10px', borderRadius: 9999, backgroundColor: GREEN_TINT, color: GREEN_TEXT, fontSize: 11, fontWeight: 600 }}>Unlocked</span>
                <span style={{ fontSize: 12, color: TEXT_SECONDARY, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>Attempts: {String(attempts).padStart(2, '0')} / 03</span>
              </div>
              <div style={{ height: 1, backgroundColor: '#fef3c7', border: 'none', margin: '0 -4px' }} />
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead><tr style={{ backgroundColor: PAGE_BG, borderBottom: `1px solid ${BORDER}` }}>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>SNo</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Name</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Tasks</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Duration (Min)</th>
                    <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: 600, color: TEXT_MUTED, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Marks</th>
                  </tr></thead>
                  <tbody>
                    <tr style={{ borderBottom: `1px solid ${BORDER}` }}>
                      <td style={{ padding: '12px 16px', color: TEXT_PRIMARY, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>1</td>
                      <td style={{ padding: '12px 16px', color: TEXT_PRIMARY, fontWeight: 500 }}>{DAY1_LAB.taskName}</td>
                      <td style={{ padding: '12px 16px', color: TEXT_SECONDARY, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>{DAY1_LAB.tasks}</td>
                      <td style={{ padding: '12px 16px', color: TEXT_SECONDARY, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>{DAY1_LAB.duration}</td>
                      <td style={{ padding: '12px 16px', color: TEXT_PRIMARY, fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>{DAY1_LAB.marks}</td>
                    </tr>
                    <tr style={{ backgroundColor: PAGE_BG }}>
                      <td style={{ padding: '12px 16px', color: TEXT_MUTED }} colSpan={2}>Total</td>
                      <td style={{ padding: '12px 16px', color: TEXT_PRIMARY, fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>{DAY1_LAB.tasks}</td>
                      <td style={{ padding: '12px 16px', color: TEXT_PRIMARY, fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>{DAY1_LAB.duration}</td>
                      <td style={{ padding: '12px 16px', color: TEXT_PRIMARY, fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui' }}>{DAY1_LAB.marks}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div style={{ textAlign: 'center', padding: '8px', color: TEXT_MUTED, fontSize: 11 }}>Complete Before: 05 Jan, 27 | 11:59 PM (GMT +05:30)</div>
              {isCleared && (<div style={{ backgroundColor: GREEN_TINT, borderColor: '#a7f3d0', border: `1px solid #a7f3d0`, padding: '16px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 12 }}><div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: SHADOW }}><BadgeCheck style={{ width: 20, height: 20, color: GREEN_TEXT }} /></div><div><p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: GREEN_TEXT }}>Badge Earned!</p><p style={{ margin: '2px 0 0', fontSize: 11, color: '#065f46' }}>{DAY1_LAB.badge} — Project Initializer</p></div></div>)}
            </div>
          </div>
        </div>
      </div>

      {showReadmeModal && (<div style={{ position: 'fixed', inset: 0, zIndex: 1000, backgroundColor: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={() => setShowReadmeModal(false)}><div style={{ ...cardStyle, maxWidth: 720, width: '100%', maxHeight: '85vh', display: 'flex', flexDirection: 'column', backgroundColor: CARD_BG }} onClick={(e) => e.stopPropagation()}><div style={{ padding: '16px 20px', borderBottom: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: TEXT_PRIMARY }}>Lab Guide — Day 01</h3><button type="button" onClick={() => setShowReadmeModal(false)} style={{ padding: 4, color: TEXT_MUTED, background: 'none', border: 'none', cursor: 'pointer' }}><X style={{ width: 20, height: 20 }} /></button></div><div style={{ padding: '20px', overflow: 'auto', fontSize: 13, lineHeight: 1.6, color: TEXT_SECONDARY }}><div dangerouslySetInnerHTML={{ __html: labContent.readme }} /></div></div></div>) }
    </div>
  );
}

function MetricPill({ icon: Icon, label, value, highlight }: { icon: React.ComponentType<{ style?: React.CSSProperties }>; label: string; value: string; highlight?: boolean }) {
  return (
    <div style={{ ...cardStyle, padding: '14px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center', minHeight: 72 }}>
      <Icon style={{ width: 18, height: 18, color: highlight ? GREEN_TEXT : TEXT_MUTED }} />
      <span style={{ fontSize: 18, fontWeight: 700, color: highlight ? GREEN_TEXT : TEXT_PRIMARY, fontVariantNumeric: 'tabular-nums', fontFamily: 'Inter, system-ui', lineHeight: 1 }}>{value}</span>
      <span style={{ fontSize: 10, fontWeight: 500, color: TEXT_MUTED, textTransform: 'uppercase', letterSpacing: '0.3px' }}>{label}</span>
    </div>
  );
}

function ModuleRow({ lab, status, collapsed }: { lab: typeof DAY1_LAB; status: 'LOCKED' | 'IN_PROGRESS' | 'CLEARED'; collapsed: boolean }) {
  const isDone = status === 'CLEARED';
  const isCurrent = status === 'IN_PROGRESS';
  return (
    <button type="button" style={{ width: '100%', padding: '10px 12px', borderRadius: 6, backgroundColor: isCurrent ? TINT_BLUE : isDone ? GREEN_TINT : 'transparent', border: isCurrent ? `1px solid #bfdbfe` : isDone ? `1px solid #a7f3d0` : 'none', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
      <div style={{ width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: isDone ? GREEN_TEXT : isCurrent ? PRIMARY_BLUE : BORDER, color: isDone || isCurrent ? '#fff' : TEXT_MUTED, fontSize: 11, fontWeight: 600 }}>{isDone ? <CheckCircle2 style={{ width: 14, height: 14 }} /> : <Hash style={{ width: 14, height: 14 }} />}</div>
      {!collapsed && (
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: TEXT_PRIMARY, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>1. {lab.title}</span>
            {isCurrent && <span style={{ fontSize: 8, padding: '1px 6px', borderRadius: 9999, backgroundColor: '#dbeafe', color: PRIMARY_BLUE, fontWeight: 600 }}>IN PROGRESS</span>}
            {isDone && <span style={{ fontSize: 8, padding: '1px 6px', borderRadius: 9999, backgroundColor: GREEN_TINT, color: GREEN_TEXT, fontWeight: 600 }}>CLEARED</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 9, color: TEXT_MUTED }}><span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Clock style={{ width: 9, height: 9 }} /> {lab.duration} min</span><span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Target style={{ width: 9, height: 9 }} /> {lab.marks} marks</span><span style={{ display: 'flex', alignItems: 'center', gap: 3 }}><Calendar style={{ width: 9, height: 9 }} /> {lab.startDate} → {lab.endDate}</span></div>
        </div>
      )}
      {isDone && <CheckCircle2 style={{ width: 16, height: 16, color: GREEN_TEXT }} />}
    </button>
  );
}