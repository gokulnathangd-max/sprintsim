import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Code2, HelpCircle, Lightbulb, Play, RefreshCw, Sparkles, Terminal, X } from 'lucide-react';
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
  const [editedStarterCode, setEditedStarterCode] = useState('');
  const [showConcept, setShowConcept] = useState(true);
  const [activeModule, setActiveModule] = useState<'concept_block' | 'guided_stub' | 'auto_check_gate' | 'quick_review'>('concept_block');

  async function loadLabContent() {
    setLoading(true);
    try {
      const res = await api.rooms.getLabContent(roomId, dayNumber);
      setLabContent(res);
      if (res.starterCode) setEditedStarterCode(res.starterCode);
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

  async function runAutoCheckGate() {
    if (!labContent) return;
    setRunningGate(true);
    setGateResult(null);
    try {
      const res = await api.rooms.runLabGate(roomId, dayNumber, editedStarterCode);
      setGateResult({ passed: res.passed, output: res.output, score: res.score });
      if (res.passed) {
        await api.rooms.updateLabProgress(roomId, dayNumber, 'auto_check_gate', { status: 'CLEARED', bestScore: res.score, clearedAt: new Date().toISOString() });
        await api.rooms.updateLabProgress(roomId, dayNumber, 'quick_review', { status: 'IN_PROGRESS' });
      } else {
        await api.rooms.updateLabProgress(roomId, dayNumber, 'auto_check_gate', { status: 'IN_PROGRESS', attempts: (progress.auto_check_gate?.attempts ?? 0) + 1, bestScore: Math.max(progress.auto_check_gate?.bestScore ?? 0, res.score) });
      }
      loadProgress();
    } catch (err) {
      setGateResult({ passed: false, output: err instanceof Error ? err.message : 'Gate execution failed', score: 0 });
    } finally {
      setRunningGate(false);
    }
  }

  async function completeQuickReview() {
    await api.rooms.updateLabProgress(roomId, dayNumber, 'quick_review', { status: 'CLEARED', clearedAt: new Date().toISOString() });
    loadProgress();
    if (dayNumber < 15) {
      setDayNumber(d => d + 1);
    }
  }

  function handleStarterCodeChange(e: FormEvent<HTMLTextAreaElement>) {
    setEditedStarterCode(e.currentTarget.value);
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

  if (loading) {
    return (
      <div className="bg-surface border border-hairline rounded-xl p-8 text-sm text-ink-muted">
        Loading Virtual Lab Day {dayNumber}...
      </div>
    );
  }

  if (!labContent) {
    return (
      <div className="bg-surface border border-hairline rounded-xl p-8 text-center">
        <p className="text-sm font-medium text-ink">Lab content not available</p>
        <p className="text-xs text-ink-muted mt-1">Contact your mentor to set up Day {dayNumber} lab.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Module Tracker (Daily Rhythm) */}
      <aside className="lg:col-span-4 bg-surface border border-hairline rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-hairline bg-inset flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-ink">Daily Rhythm — Day {dayNumber}</div>
            <div className="text-[11px] text-ink-muted tabular-nums">
              {MODULE_KEYS.filter(k => getModuleStatus(k) === 'CLEARED').length}/4 modules cleared
            </div>
          </div>
          <Sparkles className="w-4 h-4 text-ink-muted" />
        </div>

        <div className="divide-y divide-hairline p-3 max-h-[680px] overflow-y-auto">
          {MODULE_KEYS.map((moduleKey) => {
            const status = getModuleStatus(moduleKey);
            const accessible = canAccessModule(moduleKey);
            const isActive = activeModule === moduleKey;
            const isDone = status === 'CLEARED';

            return (
              <button
                key={moduleKey}
                type="button"
                onClick={() => accessible && startModule(moduleKey)}
                disabled={!accessible}
                className={`w-full px-3 py-3 text-left transition-colors flex items-start justify-between gap-2.5 ${
                  isActive ? 'bg-[#EFF6FF]/60' : accessible ? 'hover:bg-inset' : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div className="min-w-0 flex items-start gap-3">
                  <div className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
                    isDone ? 'bg-[#ECFDF5] text-[#047857]' :
                    status === 'IN_PROGRESS' ? 'bg-[#EFF6FF] text-[#1D4ED8]' :
                    'bg-[#F3F4F6] text-[#6B7280]'
                  }`}>
                    {isDone ? <CheckCircle2 className="w-4 h-4" /> : MODULE_ICONS[moduleKey]}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        {MODULE_KEYS.indexOf(moduleKey) + 1}. {MODULE_LABELS[moduleKey]}
                      </span>
                      {status === 'IN_PROGRESS' && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[9px] font-semibold">
                          IN PROGRESS
                        </span>
                      )}
                      {isDone && (
                        <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#047857] text-[9px] font-medium">
                          CLEARED
                        </span>
                      )}
                      {!accessible && !isDone && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#6B7280] text-[9px] font-medium">
                          LOCKED
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-ink-muted truncate">{MODULE_DESCRIPTIONS[moduleKey]}</div>
                  </div>
                </div>
                {isDone && <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />}
              </button>
            );
          })}

          {/* Stuck flag indicator */}
          {Object.values(progress).some(p => p.stuckFlags && p.stuckFlags.length > 0) && (
            <div className="px-3 py-2 bg-[#FEF2F2] border border-[#FECACA] rounded-lg mt-3">
              <div className="flex items-center gap-1.5 text-xs text-[#B91C1C]">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Stuck flag raised — mentor notified</span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Right: Module Content */}
      <div className="lg:col-span-8 bg-surface border border-hairline rounded-xl p-6 space-y-6">
        {/* Concept Block */}
        {activeModule === 'concept_block' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  1. Concept Block
                </div>
                <h2 className="text-lg font-semibold text-ink">Understand the Mental Model</h2>
              </div>
              <button
                type="button"
                onClick={askSocraticHint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Ask Socratic AI
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#EFF6FF]/60 border border-[#BFDBFE] space-y-3 prose prose-sm max-w-none">
              <div dangerouslySetInnerHTML={{ __html: labContent.readme }} />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-hairline">
              <span className="text-xs text-ink-muted">Read the analogy. No code yet.</span>
              <button
                type="button"
                onClick={() => startModule('guided_stub')}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Start Guided Stub
              </button>
            </div>
          </div>
        )}

        {/* Guided Stub */}
        {activeModule === 'guided_stub' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  2. Guided Stub
                </div>
                <h2 className="text-lg font-semibold text-ink">Write Your Code</h2>
              </div>
              <button
                type="button"
                onClick={askSocraticHint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Ask Socratic AI
              </button>
            </div>

            <div className="border border-hairline rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-inset border-b border-hairline flex items-center justify-between text-xs">
                <span className="font-semibold text-ink inline-flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  starter.py
                </span>
                <span className="font-mono text-[10px] uppercase text-ink-muted">python</span>
              </div>
              <textarea
                value={editedStarterCode}
                onChange={handleStarterCodeChange}
                className="w-full h-[400px] p-4 font-mono text-xs bg-surface text-ink border-none resize-none focus:outline-none"
                spellCheck={false}
                placeholder="# Replace every # TODO with real code..."
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-hairline">
              <span className="text-xs text-ink-muted">Save your code, then run the gate.</span>
              <button
                type="button"
                onClick={() => startModule('auto_check_gate')}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium"
              >
                <Play className="w-3.5 h-3.5" />
                Run Auto-Check Gate
              </button>
            </div>
          </div>
        )}

        {/* Auto-Check Gate */}
        {activeModule === 'auto_check_gate' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  3. Auto-Check Gate
                </div>
                <h2 className="text-lg font-semibold text-ink">Instant Feedback</h2>
              </div>
              <button
                type="button"
                onClick={askSocraticHint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Ask Socratic AI
              </button>
            </div>

            <div className="border border-hairline rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-inset border-b border-hairline flex items-center justify-between text-xs">
                <span className="font-semibold text-ink inline-flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-[#2563EB]" />
                  test_gate.py output
                </span>
                <button
                  type="button"
                  onClick={runAutoCheckGate}
                  disabled={runningGate}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${runningGate ? 'opacity-50 cursor-not-allowed' : 'btn-primary'}`}
                >
                  {runningGate ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Running...
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      Run Gate
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono bg-surface text-ink overflow-x-auto leading-relaxed min-h-[200px]">
                {gateResult?.output || labContent.testGateOutput || 'Click "Run Gate" to execute test_gate.py against your starter.py.\n\nPlain-English pass/fail messages will appear here.\n\nIf FAIL: read the message, fix starter.py, run again.\n\nIf CLEARED: you may proceed to Quick Review.'}
              </pre>
            </div>

            {gateResult && (
              <div className={`p-4 rounded-xl ${gateResult.passed ? 'bg-[#ECFDF5] border border-[#A7F3D0]' : 'bg-[#FEF2F2] border border-[#FECACA]'}`}>
                <div className="flex items-center gap-2 mb-2">
                  {gateResult.passed ? (
                    <CheckCircle2 className="w-5 h-5 text-[#047857]" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-[#B91C1C]" />
                  )}
                  <span className={`font-semibold ${gateResult.passed ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>
                    {gateResult.passed ? 'GATE CLEARED' : 'GATE NOT CLEARED'}
                  </span>
                  <span className="ml-auto text-xs font-mono tabular-nums text-ink-muted">
                    Score: {gateResult.score}%
                  </span>
                </div>
                <p className="text-xs text-ink-muted">
                  {gateResult.passed
                    ? 'All checks passed. You may proceed to Quick Review.'
                    : 'Read the FAIL messages above. Fix your starter.py, then run the gate again.'}
                </p>
              </div>
            )}

            {gateResult?.passed && (
              <div className="flex items-center justify-between pt-2 border-t border-hairline">
                <span className="text-xs text-ink-muted">Gate cleared. Confirm understanding.</span>
                <button
                  type="button"
                  onClick={() => startModule('quick_review')}
                  className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Quick Review
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick Review */}
        {activeModule === 'quick_review' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  4. Quick Review
                </div>
                <h2 className="text-lg font-semibold text-ink">Confirm Understanding</h2>
              </div>
              <button
                type="button"
                onClick={askSocraticHint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                Ask Socratic AI
              </button>
            </div>

            <div className="p-4 rounded-xl border border-hairline bg-inset space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-ink mb-2">Self-Check Questions</h3>
                <ul className="space-y-2 text-xs text-ink-secondary">
                  <li className="flex items-start gap-2"><Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" /> Can I explain the kitchen metaphor in my own words?</li>
                  <li className="flex items-start gap-2"><Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" /> Do I understand why each validation check matters?</li>
                  <li className="flex items-start gap-2"><Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" /> Can I predict what the gate will say for edge cases?</li>
                  <li className="flex items-start gap-2"><Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" /> Am I ready for Day {dayNumber + 1}?</li>
                </ul>
              </div>

              <div className="p-3 rounded-lg bg-surface border border-hairline">
                <p className="text-xs text-ink-secondary">When you're confident, mark this module complete. This unlocks the next day's lab.</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-hairline">
              <span className="text-xs text-ink-muted">Mark complete to finish Day {dayNumber}.</span>
              <button
                type="button"
                onClick={completeQuickReview}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Complete Day {dayNumber}
              </button>
            </div>
          </div>
        )}

        {/* Day Selector */}
        <div className="pt-4 border-t border-hairline flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-ink-muted">Switch Day:</span>
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 15 }, (_, i) => i + 1).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayNumber(d)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                  d === dayNumber
                    ? 'bg-[#2563EB] text-white'
                    : d <= activeWaveNumber
                    ? 'bg-inset border border-hairline text-ink hover:bg-subtle'
                    : 'bg-surface border border-hairline text-ink-muted cursor-not-allowed opacity-50'
                }`}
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