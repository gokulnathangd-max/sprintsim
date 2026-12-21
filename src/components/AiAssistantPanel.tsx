import { useEffect, useState, type FormEvent } from 'react';
import { Bot, ChevronDown, ChevronUp, Clock, Send, ShieldAlert } from 'lucide-react';
import { api } from '../api';
import { getWaveDefinition, type AiAgentMode } from '../constants';

interface AiAssistantPanelProps {
  roomId: string;
  waveNumber?: number;
  ticketId?: string;
  ticketKey?: string;
  filePath?: string;
  codeSnippet?: string;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

interface ChatItem {
  role: 'user' | 'assistant';
  text: string;
  meta?: string;
}

const MODE_LABELS: Record<AiAgentMode, { title: string; subtitle: string; badgeClass: string }> = {
  SOCRATIC_MENTOR: {
    title: 'Mode A — Socratic Mentor',
    subtitle: 'Coding Waves: explains concepts & tracebacks without copy-paste solutions.',
    badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  SIMULATED_TECH_LEAD: {
    title: 'Mode B — Simulated Tech Lead',
    subtitle: 'Code Review Wave: flags ward_id<=0, legacy routes, leakage & missing fallbacks.',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  CHAOS_QA_USER: {
    title: 'Mode C — Chaos QA User',
    subtitle: 'QA Wave: generates English adversarial payloads & expected HTTP 400/201 checks.',
    badgeClass: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]',
  },
};

const QUICK_PROMPTS: Record<AiAgentMode, string[]> = {
  SOCRATIC_MENTOR: [
    'Why should I avoid mutating raw_df directly in pandas?',
    'What edge cases should POST /api/v2/grievances reject with HTTP 400?',
    'How do I avoid TF-IDF train/validation data leakage?',
  ],
  SIMULATED_TECH_LEAD: [
    'Audit my attached code for missing edge cases or dead routes.',
    'What review checklist should I verify before approving a peer PR?',
  ],
  CHAOS_QA_USER: [
    'Generate 5 English adversarial payloads for POST /api/v2/grievances.',
    'How should empty text vs English slang behave (400 vs 201)?',
  ],
};

export function AiAssistantPanel({
  roomId,
  waveNumber = 1,
  ticketId,
  ticketKey,
  filePath,
  codeSnippet,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
}: AiAssistantPanelProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(open) : next;
    if (controlledOpen === undefined) setInternalOpen(resolved);
    onOpenChange?.(resolved);
  };
  const [prompt, setPrompt] = useState('');
  const [attachCode, setAttachCode] = useState(Boolean(codeSnippet));
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  const wave = getWaveDefinition(waveNumber);
  const modeInfo = MODE_LABELS[wave.aiMode];

  useEffect(() => {
    if (codeSnippet) setAttachCode(true);
  }, [filePath]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  async function sendMessage(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || sending || cooldownSec > 0) return;
    setError(null);
    setSending(true);
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setPrompt('');

    try {
      const res = await api.ai.chat(roomId, {
        message: clean,
        ticketId,
        filePath: attachCode ? filePath : undefined,
        codeSnippet: attachCode ? codeSnippet : undefined,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          meta: `${res.waveDays} • ${res.provider}`,
        },
      ]);
      setCooldownSec(10);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach SprintSim AI Assistant.';
      setError(msg);
      const match = msg.match(/wait (\d+)s/i);
      if (match) setCooldownSec(Number(match[1]));
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendMessage(prompt);
  }

  return (
    <div className="bg-surface border border-hairline rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-inset transition-colors"
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </span>
          <div className="text-left min-w-0">
            <div className="text-xs font-semibold text-ink">SprintSim AI Assistant</div>
            <div className="text-[11px] text-ink-muted truncate">{modeInfo.subtitle}</div>
          </div>
          <span className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${modeInfo.badgeClass}`}>
            {modeInfo.title}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs text-ink-muted">
          {cooldownSec > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums text-[11px]">
              <Clock className="w-3 h-3" />
              {cooldownSec}s
            </span>
          )}
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-hairline p-4 space-y-3">
          {/* Guardrail Bar */}
          <div className="px-3 py-2 rounded-lg bg-inset border border-hairline flex items-start gap-2 text-[11px] text-ink-muted">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B45309]" />
            <span>
              <strong>Advisory Only:</strong> Auto-switched to <strong>{modeInfo.title}</strong> ({wave.daysLabel}).
              AI can never Approve PR, Pass QA, or Move to Done — only human peers or your Mentor can clear gates.
            </span>
          </div>

          {/* Quick Starter Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS[wave.aiMode].map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending || cooldownSec > 0}
                onClick={() => sendMessage(q)}
                className="px-2.5 py-1 rounded-md border border-hairline bg-inset hover:bg-subtle text-[11px] text-ink-secondary disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          {messages.length > 0 && (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-lg border text-xs ${
                    m.role === 'user'
                      ? 'bg-inset border-hairline text-ink ml-8'
                      : 'bg-surface border-strong text-ink-secondary mr-4'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    <span>{m.role === 'user' ? 'You' : modeInfo.title}</span>
                    {m.meta && <span>{m.meta}</span>}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed">{m.text}</pre>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-2">
            {codeSnippet && (
              <label className="inline-flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={attachCode}
                  onChange={(e) => setAttachCode(e.target.checked)}
                  className="rounded"
                />
                <span>
                  Attach active code snapshot ({filePath || ticketKey || 'workspace'}) for inspection
                </span>
              </label>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  ticketKey
                    ? `Ask ${modeInfo.title} about ${ticketKey} in English...`
                    : `Ask ${modeInfo.title} in English (10s student cooldown)...`
                }
                className="flex-1 px-3 py-2 text-xs border rounded-lg"
              />
              <button
                type="submit"
                disabled={sending || cooldownSec > 0 || prompt.trim().length < 2}
                className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium disabled:opacity-50 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {sending ? 'Thinking...' : cooldownSec > 0 ? `Wait ${cooldownSec}s` : 'Ask AI'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
