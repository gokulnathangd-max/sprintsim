import { useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Code2,
  GitBranch,
  GitPullRequest,
  Lock,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { api } from '../api';
import { ThemeToggle } from '../theme';
import { BrandLogo } from './BrandLogo';
import { AnimatedCounter } from './EngineeringPrimitives';
import {
  EASE_APPLE,
  MagneticButton,
  RevealBlock,
  SPRING_TACTILE,
  ScrollProgressBar,
  SpotlightCard,
} from './MotionPrimitives';
import type { AccountType, User } from '../types';

interface AuthPageProps {
  onAuthenticated: (user: User) => void;
}

const KANBAN_STAGES = [
  { key: 'TODO', label: 'To Do', owner: 'Backend Dev', gate: 'Claim Ticket' },
  { key: 'IN_PROGRESS', label: 'In Progress', owner: 'feat/hello', gate: 'Local pytest' },
  { key: 'CODE_REVIEW', label: 'Code Review', owner: 'Tech Lead (S2)', gate: 'Anti-Self-Approval' },
  { key: 'QA_TESTING', label: 'QA Testing', owner: 'QA Engineer (S3)', gate: 'Edge-Case Matrix' },
  { key: 'READY', label: 'Ready', owner: 'DevOps (S4)', gate: 'Release Check' },
  { key: 'DONE', label: 'Done', owner: 'Verified', gate: 'Credential Issued' },
] as const;

const SUBLAB_PREVIEWS = [
  {
    id: '1.1',
    title: 'Virtual Environment & Manifest',
    cmd: '$ python3 -m venv venv && pip install -r requirements.txt',
    out: 'PASS  venv/bin/python detected · pytest declared in requirements.txt',
  },
  {
    id: '1.2',
    title: 'Project Scaffolding & Gitignore',
    cmd: '$ ls app/ tests/ .gitignore',
    out: 'PASS  app/__init__.py · app/main.py · tests/test_main.py · .gitignore',
  },
  {
    id: '1.3',
    title: 'Git Init & Clean Commit',
    cmd: '$ git log -n 1 --oneline && git ls-files venv',
    out: 'PASS  main (initial commit) · 0 venv files tracked',
  },
] as const;

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('STUDENT');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [activeNav, setActiveNav] = useState<'hero' | 'workflow' | 'verification'>('hero');
  const [activeStageIdx, setActiveStageIdx] = useState(2);
  const [activeSublabIdx, setActiveSublabIdx] = useState(0);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end end'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 24,
    restDelta: 0.001,
  });

  const stageRotateX = useTransform(smoothProgress, [0, 0.55, 1], [16, 0, -4]);
  const stageScale = useTransform(smoothProgress, [0, 0.55, 1], [0.88, 1, 1.03]);
  const stageY = useTransform(smoothProgress, [0, 0.55, 1], [32, 0, -18]);
  const headlineY = useTransform(smoothProgress, [0, 1], [0, -24]);
  const headlineOpacity = useTransform(smoothProgress, [0, 0.85, 1], [1, 1, 0.72]);

  function scrollToSection(id: 'hero' | 'workflow' | 'verification') {
    setActiveNav(id);
    document.getElementById(id)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  }

  function scrollToAuth(targetMode?: 'login' | 'signup') {
    if (targetMode) {
      setMode(targetMode);
      setError(null);
    }
    const el = document.getElementById('auth');
    if (el) {
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    }
    emailInputRef.current?.focus({ preventScroll: true });
    window.setTimeout(() => {
      emailInputRef.current?.focus({ preventScroll: true });
    }, 380);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.auth.login(email, password)
          : await api.auth.signup({ name, email, password, accountType });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  const activeStage = KANBAN_STAGES[activeStageIdx];
  const activeSublab = SUBLAB_PREVIEWS[activeSublabIdx];

  return (
    <div
      className="min-h-screen text-white relative overflow-x-clip selection:bg-[#2563EB] selection:text-white"
      style={{
        backgroundColor: '#070C1B',
        backgroundImage:
          'radial-gradient(circle at 18% 12%, rgba(37, 99, 235, 0.22) 0%, transparent 42%), radial-gradient(circle at 82% 24%, rgba(14, 165, 233, 0.14) 0%, transparent 45%), radial-gradient(circle at 50% 85%, rgba(37, 99, 235, 0.16) 0%, transparent 46%)',
      }}
    >
      <ScrollProgressBar />

      {/* Subtle architectural grid overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Floating Liquid Glass Pill Navbar */}
      <header className="fixed top-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-5xl">
        <div className="rounded-full border border-white/15 bg-[#09090B]/75 backdrop-blur-xl shadow-2xl px-4 py-2 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => scrollToSection('hero')}
            className="shrink-0 text-left focus:outline-none"
          >
            <BrandLogo size="sm" variant="light-on-dark" />
          </button>

          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full bg-white/[0.04] border border-white/10">
            {(
              [
                { id: 'hero', label: 'Simulation' },
                { id: 'workflow', label: 'Workflow' },
                { id: 'verification', label: 'Verification' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={`relative px-3.5 py-1 rounded-full text-xs font-medium transition-colors ${
                  activeNav === item.id ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {activeNav === item.id && (
                  <motion.span
                    layoutId="landing-nav-pill"
                    transition={SPRING_TACTILE}
                    className="absolute inset-0 rounded-full bg-white/12 border border-white/15"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => scrollToAuth('login')}
              className="px-3 py-1.5 rounded-full text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <MagneticButton
              type="button"
              onClick={() => scrollToAuth('login')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-lg shadow-blue-600/25 cursor-pointer"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </MagneticButton>
          </div>
        </div>
      </header>

      {/* 1. Apple-Style Scroll-Driven 3D Hero */}
      <section
        id="hero"
        ref={heroRef}
        className={reduced ? 'relative pt-24 pb-16 px-4 sm:px-6' : 'relative h-[240vh]'}
      >
        <div
          className={
            reduced
              ? 'max-w-6xl mx-auto flex flex-col items-center justify-center gap-8'
              : 'sticky top-0 h-screen flex flex-col items-center justify-center px-4 sm:px-6 pt-16 overflow-hidden'
          }
        >
          <motion.div
            style={reduced ? undefined : { y: headlineY, opacity: headlineOpacity }}
            className="max-w-3xl mx-auto text-center space-y-4"
          >
            <motion.div
              initial={reduced ? undefined : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_APPLE }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-blue-400/30 bg-blue-500/10 text-[11px] font-mono font-semibold tracking-wider text-blue-300 uppercase"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
              15-Day Synchronized Engineering Simulation
            </motion.div>

            <motion.h1
              initial={reduced ? undefined : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08, ease: EASE_APPLE }}
              className="text-3xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight leading-[1.08] text-white"
            >
              Stop practicing toy tutorials.{' '}
              <span className="bg-gradient-to-r from-[#60A5FA] via-[#93C5FD] to-white bg-clip-text text-transparent">
                Ship like a real engineering squad.
              </span>
            </motion.h1>

            <motion.p
              initial={reduced ? undefined : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.16, ease: EASE_APPLE }}
              className="text-sm sm:text-base text-slate-300/85 max-w-2xl mx-auto leading-relaxed"
            >
              Every student gets a persistent browser VS Code workspace, automated{' '}
              <code className="font-mono text-blue-300">pytest</code> gates, circular peer code reviews, and a
              verifiable proof-of-work portfolio.
            </motion.p>

            <motion.div
              initial={reduced ? undefined : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.24, ease: EASE_APPLE }}
              className="flex flex-wrap items-center justify-center gap-3 pt-1"
            >
              <MagneticButton
                type="button"
                onClick={() => scrollToAuth('login')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold shadow-xl shadow-blue-600/30 cursor-pointer"
              >
                <span>Sign In to Your Cohort</span>
                <ArrowRight className="w-4 h-4" />
              </MagneticButton>
              <button
                type="button"
                onClick={() => scrollToAuth('signup')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 text-xs sm:text-sm font-medium backdrop-blur-md transition-colors cursor-pointer"
              >
                <span>Create Student / Mentor Account</span>
              </button>
            </motion.div>
          </motion.div>

          {/* 3D Perspective Scroll-Scrubbed Workstation Stage */}
          <div className="w-full max-w-5xl mx-auto mt-6 sm:mt-8" style={{ perspective: '1200px' }}>
            <motion.div
              style={
                reduced
                  ? undefined
                  : {
                      rotateX: stageRotateX,
                      scale: stageScale,
                      y: stageY,
                      transformStyle: 'preserve-3d',
                    }
              }
              className="rounded-2xl border border-white/15 bg-[#0F172A]/85 backdrop-blur-2xl shadow-[0_32px_90px_-15px_rgba(37,99,235,0.35)] overflow-hidden"
            >
              {/* Mock VS Code + SprintSim Top Bar */}
              <div className="px-4 py-2.5 bg-[#090D16] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]/80" />
                  <span className="ml-2 text-[11px] font-mono text-slate-300 flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                    workspaces/room_SNK7EL/project · Day 2 (feat/hello)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-[#16A34A]/20 text-[#86EFAC] border border-[#16A34A]/40">
                    2.1 PASS
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#16A34A]/20 text-[#86EFAC] border border-[#16A34A]/40">
                    2.2 PASS
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#2563EB]/25 text-[#93C5FD] border border-[#3B82F6]/40">
                    2.3 ACTIVE
                  </span>
                </div>
              </div>

              {/* Split IDE + Terminal + Peer Gate */}
              <div className="grid grid-cols-1 md:grid-cols-12 text-left">
                <div className="md:col-span-7 p-4 sm:p-5 border-b md:border-b-0 md:border-r border-white/10 font-mono text-xs space-y-2 bg-[#111827]/70">
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>app/hello.py</span>
                    <span className="text-[#60A5FA]">Python 3.12 · venv</span>
                  </div>
                  <pre className="text-[11px] sm:text-xs leading-relaxed text-slate-200 overflow-x-auto">
{`def greet(name: str) -> str:
    """Return a clean corporate greeting."""
    return f"Hello, {name}"`}
                  </pre>
                  <div className="pt-2 border-t border-white/10 text-[11px] text-emerald-300 flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5 shrink-0" />
                    <span>$ pytest tests/test_hello.py → 2 passed in 0.14s</span>
                  </div>
                </div>

                <div className="md:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-3 bg-[#0B1120]/80">
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                      Circular Peer Review Ring
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-mono text-slate-200 flex-wrap">
                      {['S1', 'S2', 'S3', 'S4', 'S5'].map((s, idx) => (
                        <span key={s} className="inline-flex items-center gap-1">
                          <span className="px-2 py-0.5 rounded bg-white/10 border border-white/15">{s}</span>
                          {idx < 4 && <span className="text-blue-400">→</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>Anti-self-approval enforced · Snapshot synced to SQLite</span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Bento Grid & Workflow Showcase */}
      <section id="workflow" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-10">
        <RevealBlock className="max-w-2xl space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-blue-400">
            Engineering Architecture
          </div>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-white">
            Built for live classroom delivery, not passive video watching.
          </h2>
          <p className="text-sm text-slate-300/80">
            Hover or click any module below to inspect how SprintSim orchestrates real development workflows.
          </p>
        </RevealBlock>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Bento 1: Real VS Code Sub-Lab Switcher */}
          <SpotlightCard className="lg:col-span-7 rounded-2xl border border-white/12 bg-white/[0.04] backdrop-blur-xl p-6">
            <div className="flex flex-col h-full justify-between gap-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-blue-300">
                    <Code2 className="w-4 h-4" />
                    Persistent 10-Day VS Code Workspace
                  </span>
                  <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/10">
                    {SUBLAB_PREVIEWS.map((sub, idx) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setActiveSublabIdx(idx)}
                        className={`relative px-2.5 py-0.5 rounded-full text-[11px] font-mono transition-colors cursor-pointer ${
                          activeSublabIdx === idx ? 'text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {activeSublabIdx === idx && (
                          <motion.span
                            layoutId="bento-sublab-pill"
                            transition={SPRING_TACTILE}
                            className="absolute inset-0 rounded-full bg-[#2563EB]"
                          />
                        )}
                        <span className="relative z-10">{sub.id}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-white">{activeSublab.title}</h3>
                <p className="text-xs text-slate-300/85 leading-relaxed">
                  Students build inside one continuous <code className="font-mono text-blue-300">project/</code> repo
                  backed by SQLite snapshots—carrying their real <code className="font-mono text-blue-300">venv/</code>{' '}
                  and <code className="font-mono text-blue-300">.git</code> history from Day 1 through Day 10.
                </p>
              </div>

              <div className="rounded-xl bg-[#090D16] border border-white/10 p-3.5 font-mono text-xs space-y-1.5">
                <div className="text-blue-300">{activeSublab.cmd}</div>
                <div className="text-emerald-300">{activeSublab.out}</div>
              </div>
            </div>
          </SpotlightCard>

          {/* Bento 2: Circular Peer Review Ring */}
          <SpotlightCard className="lg:col-span-5 rounded-2xl border border-white/12 bg-white/[0.04] backdrop-blur-xl p-6">
            <div className="flex flex-col h-full justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-blue-300">
                  <GitPullRequest className="w-4 h-4" />
                  Circular Peer Review Ring
                </span>
                <h3 className="text-lg font-semibold text-white">Strict Anti-Self-Approval</h3>
                <p className="text-xs text-slate-300/85 leading-relaxed">
                  Even across role rotations, authors can never approve their own PRs or QA their own code.
                </p>
              </div>

              <div className="rounded-xl bg-[#090D16] border border-white/10 p-3.5 space-y-2 font-mono text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span>S1 → S2 → S3 → S4 → S5 → S1</span>
                  <Lock className="w-3.5 h-3.5 text-[#F59E0B]" />
                </div>
                <div className="text-[11px] text-slate-400">
                  Blocked if <code className="text-rose-300">reviewerId === authorId</code>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Bento 3: Interactive 6-Stage Kanban Pipeline */}
          <SpotlightCard className="lg:col-span-7 rounded-2xl border border-white/12 bg-white/[0.04] backdrop-blur-xl p-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-blue-300">
                  <GitBranch className="w-4 h-4" />
                  6-Stage Role-Gated Pipeline
                </span>
                <span className="text-[11px] font-mono text-slate-400">Ticket SPR-104</span>
              </div>

              <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[#090D16] border border-white/10">
                {KANBAN_STAGES.map((st, idx) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setActiveStageIdx(idx)}
                    className={`relative px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      activeStageIdx === idx ? 'text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {activeStageIdx === idx && (
                      <motion.span
                        layoutId="bento-kanban-pill"
                        transition={SPRING_TACTILE}
                        className="absolute inset-0 rounded-lg bg-[#2563EB]/90"
                      />
                    )}
                    <span className="relative z-10">{st.label}</span>
                  </button>
                ))}
              </div>

              <div className="rounded-xl bg-[#090D16] border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <div>
                  <div className="text-slate-400 text-[10px] uppercase">Active Owner / Branch</div>
                  <div className="text-white font-semibold mt-0.5">{activeStage.owner}</div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px] uppercase">Gate Requirement</div>
                  <div className="text-emerald-300 font-semibold mt-0.5">{activeStage.gate}</div>
                </div>
              </div>
            </div>
          </SpotlightCard>

          {/* Bento 4: Verifiable Proof-of-Work */}
          <SpotlightCard className="lg:col-span-5 rounded-2xl border border-white/12 bg-white/[0.04] backdrop-blur-xl p-6">
            <div id="verification" className="flex flex-col h-full justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  Verifiable Credential
                </span>
                <h3 className="text-lg font-semibold text-white">Public Proof-of-Work</h3>
                <p className="text-xs text-slate-300/85 leading-relaxed">
                  Every cleared wave & PR ships into a tamper-evident verification URL for resumes.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 font-mono">
                <div className="p-3 rounded-xl bg-[#090D16] border border-white/10">
                  <div className="text-[10px] text-slate-400 uppercase">Track</div>
                  <div className="text-xl font-bold text-white mt-0.5">
                    <AnimatedCounter value={15} suffix="d" />
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#090D16] border border-white/10">
                  <div className="text-[10px] text-slate-400 uppercase">Gate Score</div>
                  <div className="text-xl font-bold text-emerald-400 mt-0.5 flex items-center gap-1">
                    <Award className="w-4 h-4" />
                    <AnimatedCounter value={100} suffix="%" />
                  </div>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </div>
      </section>

      {/* 3. Integrated Liquid Glass Auth Portal (#auth) */}
      <section id="auth" className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pb-20 pt-4">
        <RevealBlock>
          <div className="rounded-2xl border border-white/15 bg-[#0B1120]/85 backdrop-blur-2xl shadow-2xl grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* Left summary strip */}
            <div className="lg:col-span-5 p-7 sm:p-9 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col justify-between gap-6 bg-white/[0.02]">
              <div className="space-y-4">
                <BrandLogo size="md" variant="light-on-dark" showTagline />
                <h2 className="text-2xl font-semibold tracking-tight text-white">
                  Enter your engineering room.
                </h2>
                <p className="text-xs text-slate-300/85 leading-relaxed">
                  Students join with their Mentor&apos;s 6-character invite code. Mentors create synchronized cohort
                  waves and track live lab progress.
                </p>
              </div>
              <div className="space-y-2.5 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Instant browser VS Code &amp; Python 3.12 terminal</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span>Auto-restored workspace snapshots across sessions</span>
                </div>
              </div>
            </div>

            {/* Right Auth Form */}
            <div className="lg:col-span-7 p-7 sm:p-9">
              {/* Sliding Login / Signup Pill */}
              <div className="inline-flex p-1 rounded-full bg-white/[0.05] border border-white/10 mb-6">
                {(['login', 'signup'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setError(null);
                    }}
                    className={`relative px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      mode === m ? 'text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {mode === m && (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={SPRING_TACTILE}
                        className="absolute inset-0 rounded-full bg-[#2563EB]"
                      />
                    )}
                    <span className="relative z-10">{m === 'login' ? 'Sign In' : 'Create Account'}</span>
                  </button>
                ))}
              </div>

              {error && (
                <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">Account role</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['STUDENT', 'MENTOR'] as const).map((type) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setAccountType(type)}
                            className={`relative px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                              accountType === type
                                ? 'border-[#3B82F6] bg-[#2563EB]/15 text-white'
                                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                            }`}
                          >
                            <div className="text-xs font-semibold">
                              {type === 'MENTOR' ? 'Mentor' : 'Student'}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {type === 'MENTOR' ? 'Lead squads & waves' : 'Join room & ship tasks'}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Full name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Jordan Taylor"
                        className="w-full px-3.5 py-2.5 text-sm border border-white/15 rounded-lg bg-[#070C1B]/80 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Work email
                  </label>
                  <input
                    ref={emailInputRef}
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-white/15 rounded-lg bg-[#070C1B]/80 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm border border-white/15 rounded-lg bg-[#070C1B]/80 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>

                <MagneticButton
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60 mt-2 cursor-pointer"
                >
                  <span>{loading ? 'Signing in...' : mode === 'login' ? 'Sign in' : 'Create account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </MagneticButton>
              </form>
            </div>
          </div>
        </RevealBlock>
      </section>
    </div>
  );
}
