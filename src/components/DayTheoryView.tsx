import { useEffect, useState, useTheme, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  Edit3,
  HelpCircle,
  Lightbulb,
  ListChecks,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';
import type { DayTheoryLesson, TheoryConceptCard } from '../types';

interface DayTheoryViewProps {
  roomId: string;
  activeWaveNumber: number;
  isMentor: boolean;
  onGoToBoard?: () => void;
  onOpenAiWithQuestion?: (question: string) => void;
}

export function DayTheoryView({
  roomId,
  activeWaveNumber,
  isMentor,
  onGoToBoard,
  onOpenAiWithQuestion,
}: DayTheoryViewProps) {
  const [lessons, setLessons] = useState<DayTheoryLesson[]>([]);
  const [completedWaves, setCompletedWaves] = useState<Record<number, boolean>>({});
  const [selectedWave, setSelectedWave] = useState<number>(activeWaveNumber || 1);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);

  // Concept quick check UI state per wave
  const [pickedOption, setPickedOption] = useState<Record<number, number | null>>({});

  // Mentor Edit state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editWhy, setEditWhy] = useState('');
  const [editBasics, setEditBasics] = useState<TheoryConceptCard[]>([]);
  const [editMistakes, setEditMistakes] = useState('');
  const [editChecklist, setEditChecklist] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadTheory() {
    try {
      const res = await api.rooms.theory(roomId);
      setLessons(res.lessons);
      setCompletedWaves(res.completedWaves || {});
      setSelectedWave((prev) => prev || res.activeWaveNumber || 1);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTheory();
  }, [roomId]);

  useEffect(() => {
    setSelectedWave(activeWaveNumber || 1);
  }, [activeWaveNumber]);

  const activeLesson = lessons.find((l) => l.waveNumber === selectedWave) || lessons[0] || null;
  const completedCount = lessons.filter((l) => completedWaves[l.waveNumber]).length;

  const { theme } = useTheme();
  /* Design system: active lesson bg highlight */
  const activeLessonBg = theme === 'dark'
    ? 'bg-[#1E293B]/50 border-[#475569]'
    : 'bg-[#F8FAFC]/50 border-[#CBD5E1]';

  function startEdit() {
    if (!activeLesson) return;
    setEditTitle(activeLesson.title);
    setEditSummary(activeLesson.summary);
    setEditWhy(activeLesson.whyItMatters);
    setEditBasics(activeLesson.basicsFromScratch.map((b) => ({ ...b })));
    setEditMistakes(activeLesson.commonMistakes.join('\n'));
    setEditChecklist(activeLesson.actionChecklist.join('\n'));
    setEditing(true);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!activeLesson) return;
    setSaving(true);
    try {
      await api.rooms.updateTheory(roomId, activeLesson.waveNumber, {
        title: editTitle,
        summary: editSummary,
        whyItMatters: editWhy,
        basicsFromScratch: editBasics,
        commonMistakes: editMistakes
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
        actionChecklist: editChecklist
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setEditing(false);
      await loadTheory();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleComplete(waveNum: number, nextCompleted: boolean) {
    setToggling(true);
    setCompletedWaves((prev) => ({ ...prev, [waveNum]: nextCompleted }));
    try {
      await api.rooms.completeTheory(roomId, waveNum, nextCompleted);
    } finally {
      setToggling(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-surface border border-hairline rounded-xl p-8 text-xs text-ink-muted">
        Loading 15-day engineering curriculum &amp; fundamentals...
      </div>
    );
  }

  if (!activeLesson) {
    return null;
  }

  const isDone = Boolean(completedWaves[activeLesson.waveNumber]);
  const isToday = activeLesson.waveNumber === activeWaveNumber;
  const answerPicked = pickedOption[activeLesson.waveNumber];
  const answerCorrect =
    answerPicked !== undefined &&
    answerPicked !== null &&
    answerPicked === activeLesson.quickCheck.correctIndex;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Curriculum Timeline (Day 1 -> Day 15) */}
      <aside className="lg:col-span-4 bg-surface border border-hairline rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-hairline bg-inset flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-ink">15-Day Topic Curriculum</div>
            <div className="text-[11px] text-ink-muted tabular-nums">
              {completedCount}/{lessons.length} wave lessons completed
            </div>
          </div>
          <BookOpen className="w-4 h-4 text-ink-muted" />
        </div>

        <div className="divide-y divide-hairline max-h-[680px] overflow-y-auto">
          {lessons.map((lesson) => {
            const selected = lesson.waveNumber === activeLesson.waveNumber;
            const currentWave = lesson.waveNumber === activeWaveNumber;
            const done = Boolean(completedWaves[lesson.waveNumber]);
            return (
              <button
                key={lesson.waveNumber}
                type="button"
                onClick={() => {
                  setSelectedWave(lesson.waveNumber);
                  setEditing(false);
                }}
                className={`w-full px-4 py-3 text-left transition-colors flex items-start justify-between gap-2.5 ${
                  selected ? 'bg-[#EFF6FF]/60' : 'hover:bg-inset'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted tabular-nums">
                      {lesson.daysLabel}
                    </span>
                    {currentWave && (
                      <span className="px-1.5 py-0.5 rounded bg-[#2563EB] text-white text-[9px] font-semibold">
                        TODAY&apos;S TOPIC
                      </span>
                    )}
                    {lesson.customizedByMentor && (
                      <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] text-[9px] font-medium">
                        Mentor Note
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-ink truncate">{lesson.title}</div>
                  <div className="text-[11px] text-ink-muted truncate mt-0.5">
                    Focus: {lesson.connectedTicketKey}
                  </div>
                </div>

                {done && <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Full Topic Guide From Basics */}
      <div className="lg:col-span-8 bg-surface border border-hairline rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-hairline">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 rounded bg-subtle text-ink text-xs font-semibold tabular-nums">
                {activeLesson.daysLabel}
              </span>
              {isToday && (
                <span className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold">
                  Current Active Wave
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-inset border border-hairline font-mono text-[11px] text-ink-muted">
                Connected Work: {activeLesson.connectedTicketKey}
              </span>
            </div>
            <h2 className="text-lg font-semibold text-ink tracking-tight">{activeLesson.title}</h2>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">{activeLesson.summary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isMentor && !editing && (
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Theory
              </button>
            )}
            <button
              type="button"
              disabled={toggling}
              onClick={() => handleToggleComplete(activeLesson.waveNumber, !isDone)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isDone
                  ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857]'
                  : 'btn-primary'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isDone ? 'Lesson Completed' : 'Mark Day Complete'}
            </button>
          </div>
        </div>

        {editing ? (
          <form onSubmit={handleSaveEdit} className="space-y-4 p-4 rounded-xl bg-inset border border-hairline">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Topic Title</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Overview Summary</label>
              <textarea
                rows={2}
                required
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                className="w-full px-3 py-2 text-xs border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Why This Matters</label>
              <textarea
                rows={2}
                required
                value={editWhy}
                onChange={(e) => setEditWhy(e.target.value)}
                className="w-full px-3 py-2 text-xs border rounded-lg"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-ink-secondary">
                Core Basics From Scratch ({editBasics.length} cards)
              </label>
              {editBasics.map((card, i) => (
                <div key={i} className="p-3 rounded-lg border border-hairline bg-surface space-y-2">
                  <input
                    type="text"
                    required
                    value={card.heading}
                    onChange={(e) => {
                      const next = [...editBasics];
                      next[i] = { ...card, heading: e.target.value };
                      setEditBasics(next);
                    }}
                    className="w-full px-2.5 py-1 text-xs font-semibold border rounded"
                  />
                  <textarea
                    rows={2}
                    required
                    value={card.explanation}
                    onChange={(e) => {
                      const next = [...editBasics];
                      next[i] = { ...card, explanation: e.target.value };
                      setEditBasics(next);
                    }}
                    className="w-full px-2.5 py-1 text-xs border rounded"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  Common Mistakes (one per line)
                </label>
                <textarea
                  rows={3}
                  value={editMistakes}
                  onChange={(e) => setEditMistakes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">
                  Today&apos;s Action Checklist (one per line)
                </label>
                <textarea
                  rows={3}
                  value={editChecklist}
                  onChange={(e) => setEditChecklist(e.target.value)}
                  className="w-full px-3 py-2 text-xs border rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-3 py-1.5 rounded-lg border border-hairline text-xs text-ink-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-primary px-4 py-1.5 rounded-lg text-xs font-medium"
              >
                {saving ? 'Saving...' : 'Save Day Theory'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {/* 1. Why This Matters */}
            <div className="p-4 rounded-xl bg-[#EFF6FF]/60 border border-[#BFDBFE] space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8] flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5" />
                Why This Matters in Real Companies
              </div>
              <p className="text-xs text-[#1E3A8A] leading-relaxed">{activeLesson.whyItMatters}</p>
            </div>

            {/* 2. Core Basics From Scratch */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Core Basics From Scratch
                </h3>
                {onOpenAiWithQuestion && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAiWithQuestion(
                        `Explain the basics of "${activeLesson.title}" (${activeLesson.daysLabel}) simply with a quick example.`
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-link hover:underline"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Ask Socratic AI Coach to explain more
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeLesson.basicsFromScratch.map((card, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-hairline bg-inset space-y-1.5">
                    <div className="text-xs font-semibold text-ink">{card.heading}</div>
                    <p className="text-xs text-ink-secondary leading-relaxed">{card.explanation}</p>
                    {card.example && (
                      <div className="mt-2 p-2 rounded-lg bg-surface border border-hairline font-mono text-[11px] text-ink">
                        {card.example}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Annotated Pattern Example */}
            {activeLesson.codeExample && (
              <div className="border border-hairline rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-inset border-b border-hairline flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink inline-flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#2563EB]" />
                    {activeLesson.codeExample.title}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-ink-muted">
                    {activeLesson.codeExample.language}
                  </span>
                </div>
                <pre className="p-4 text-xs font-mono bg-surface text-ink overflow-x-auto leading-relaxed">
                  {activeLesson.codeExample.snippet}
                </pre>
                <div className="px-4 py-2.5 bg-inset border-t border-hairline text-xs text-ink-muted">
                  {activeLesson.codeExample.explanation}
                </div>
              </div>
            )}

            {/* 4. Common Beginner Mistakes & Action Checklist */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/50 space-y-2">
                <div className="text-xs font-semibold text-[#B45309] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Common Beginner Mistakes
                </div>
                <ul className="space-y-1.5 pl-4 list-disc text-xs text-[#92400E]">
                  {activeLesson.commonMistakes.map((m, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {m}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-hairline bg-inset space-y-2">
                <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <ListChecks className="w-3.5 h-3.5 text-[#047857]" />
                  What to Work On Today ({activeLesson.connectedTicketKey})
                </div>
                <ul className="space-y-1.5 text-xs text-ink-secondary">
                  {activeLesson.actionChecklist.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                {onGoToBoard && (
                  <button
                    type="button"
                    onClick={onGoToBoard}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-link hover:underline"
                  >
                    Open Project Board to start working →
                  </button>
                )}
              </div>
            </div>

            {/* 5. Quick Concept Check */}
            <div className="p-4 rounded-xl border border-hairline bg-inset space-y-3">
              <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#2563EB]" />
                Concept Self-Check
              </div>
              <p className="text-xs font-medium text-ink">{activeLesson.quickCheck.question}</p>
              <div className="space-y-1.5">
                {activeLesson.quickCheck.options.map((opt, idx) => {
                  const isPicked = answerPicked === idx;
                  const showResult = answerPicked !== undefined && answerPicked !== null;
                  const isRight = idx === activeLesson.quickCheck.correctIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setPickedOption((p) => ({ ...p, [activeLesson.waveNumber]: idx }));
                        if (idx === activeLesson.quickCheck.correctIndex && !isDone) {
                          handleToggleComplete(activeLesson.waveNumber, true);
                        }
                      }}
                      className={`w-full px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                        showResult && isRight
                          ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] font-medium'
                          : showResult && isPicked && !isRight
                          ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                          : isPicked
                          ? 'border-[#2563EB] bg-[#EFF6FF]/60 text-ink'
                          : 'border-hairline bg-surface text-ink-secondary hover:bg-subtle'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {answerPicked !== undefined && answerPicked !== null && (
                <div
                  className={`p-2.5 rounded-lg text-xs ${
                    answerCorrect ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FFFBEB] text-[#B45309]'
                  }`}
                >
                  {answerCorrect ? 'Correct! ' : 'Try again: '}
                  {activeLesson.quickCheck.explanation}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
