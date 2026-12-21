import { Router } from 'express';
import { getDb } from '../db.ts';
import { requireAuth, type AuthedRequest } from '../auth.ts';
import { getRoomActiveWave } from '../cohorts.ts';
import type { AiAgentMode } from '../constants.ts';
import type { RoomRow, TicketRow } from '../stateMachine.ts';

const router = Router();
router.use(requireAuth);

const COOLDOWN_MS = 10_000;
const studentCooldowns = new Map<string, number>();

export function resetAiCooldownsForTesting(): void {
  studentCooldowns.clear();
}

function buildSystemPrompt(mode: AiAgentMode, waveTitle: string, waveDays: string): string {
  const guardrail =
    'HARD GUARDRAIL: Always respond in English only. You can NEVER approve a PR, pass QA, merge code, or move a ticket to Done — only human peers (S1->S2->S3->S4->S5->S1) or the Mentor can clear gates.';

  if (mode === 'SIMULATED_TECH_LEAD') {
    return [
      `You are SprintSim AI Assistant running in Mode B — Simulated Tech Lead (${waveDays}: ${waveTitle}).`,
      'Inspect submitted code and point out missing edge cases (such as ward_id <= 0, blank grievance text, dead /api/v1/legacy-tickets routes, train/test data leakage, missing JSON schema checks, or missing timeout fallbacks) using concise bulleted review hints.',
      'Never approve a PR or tell the student you are approving their ticket.',
      guardrail,
    ].join('\n');
  }

  if (mode === 'CHAOS_QA_USER') {
    return [
      `You are SprintSim AI Assistant running in Mode C — Chaos QA User (${waveDays}: ${waveTitle}).`,
      'Generate realistic English-only adversarial test payloads (empty text, emoji noise, typos/slang, oversized strings, negative or zero ward_id, invalid severity, null timestamps, SLA overflow) and explain expected HTTP 400 vs HTTP 201 behavior.',
      'Never mark QA as passed — remind the user only a human peer QA reviewer can click Pass QA.',
      guardrail,
    ].join('\n');
  }

  return [
    `You are SprintSim AI Assistant running in Mode A — Socratic Mentor (${waveDays}: ${waveTitle}).`,
    'Explain concepts, Python tracebacks, pandas/scikit-learn behavior, and API edge cases clearly in English.',
    'STRICT RULE: Refuse to write complete copy-paste solutions or full functions. Guide the student with targeted hints, diagnostic questions, or at most a 1–2 line conceptual illustration.',
    guardrail,
  ].join('\n');
}

function generateBuiltInCoachReply(
  mode: AiAgentMode,
  userMessage: string,
  ticket: TicketRow | null,
  codeSnippet: string,
  filePath: string
): string {
  const lower = `${userMessage}\n${codeSnippet}\n${filePath}`.toLowerCase();

  if (mode === 'SIMULATED_TECH_LEAD') {
    const hints: string[] = [];
    if (/legacy-tickets|legacy-status/.test(codeSnippet)) {
      hints.push('• Dead route alert: Deprecated legacy route (`GET /api/v1/legacy-tickets` or `/legacy-status`) is still present in the file and must be removed before approval.');
    }
    if (/routes\.py/.test(lower) && !/ward_id\s*<=\s*0/.test(codeSnippet)) {
      hints.push('• Input validation gap: Verify `ward_id` rejects `<= 0`, non-integers, and booleans with HTTP 400.');
    }
    if (/cleaning\.py/.test(lower) && !/\.copy\(\)/.test(codeSnippet)) {
      hints.push('• Data mutation risk: Ensure you work on `raw_df.copy()` so the original CSV DataFrame is never mutated in place.');
    }
    if (/classifier\.py/.test(lower) && !/train_test_split/.test(codeSnippet)) {
      hints.push('• Data leakage risk: Run `train_test_split(..., stratify=y)` BEFORE fitting `TfidfVectorizer`.');
    }
    if (/summarizer\.py/.test(lower) && !/timeout|except/.test(codeSnippet)) {
      hints.push('• Resilience gap: Wrap external LLM calls in a timeout guard and fall back to `deterministic_fallback()` if JSON schema validation fails.');
    }
    if (hints.length === 0) {
      hints.push(
        '• Check edge-case boundary conditions (empty/whitespace inputs, `ward_id <= 0`, invalid severity enum, and SLA bounds).',
        '• Verify your PR summary includes 2 lines (Line 1: what changed, Line 2: exact verification test run).',
        '• Confirm no dead routes or raw dataset mutations remain in the diff.'
      );
    }
    return [
      `Simulated Tech Lead Review Hints${ticket ? ` for ${ticket.ticket_key}` : ''}:`,
      ...hints,
      '',
      'Reminder: Only your human peer reviewer (S1→S2→S3→S4→S5→S1) or Mentor can click Approve PR.',
    ].join('\n');
  }

  if (mode === 'CHAOS_QA_USER') {
    return [
      `Chaos QA English Adversarial Test Payloads${ticket ? ` (${ticket.ticket_key})` : ''}:`,
      '1. Empty text -> `{"text": "", "severity": "HIGH", "ward_id": 4}` => Expect **HTTP 400**',
      '2. Emoji-only noise -> `{"text": "🚧🔥💧", "severity": "MEDIUM", "ward_id": 3}` => Expect **HTTP 400**',
      '3. English slang & typos (valid!) -> `{"text": "wtr main brst near oak st pls fix", "severity": "HIGH", "ward_id": 5}` => Expect **HTTP 201**',
      '4. Zero/negative ward -> `{"text": "Streetlight out", "severity": "LOW", "ward_id": 0}` and `ward_id: -3` => Expect **HTTP 400**',
      '5. Oversized string -> `{"text": "<5001 chars>", "severity": "HIGH", "ward_id": 1}` => Expect **HTTP 400**',
      '6. SLA overflow -> `{"text": "Broken manhole", "severity": "HIGH", "ward_id": 6, "sla_hours": 99999}` => Expect **HTTP 400**',
      '',
      'Note: If any case fails, click "Reject / File Bug" with exact Steps to Reproduce and Expected vs. Actual Behavior. Only a human peer can pass QA.',
    ].join('\n');
  }

  // Mode A: Socratic Mentor (no full solutions)
  if (/write.*code|full code|give me solution|solve it|complete function|copy.?paste/.test(lower)) {
    return [
      'I cannot write complete copy-paste solutions or full functions — my role as your Socratic Mentor is to guide you so you build real engineering mastery.',
      '',
      'Diagnostic questions to unblock your next step:',
      '• Which edge case in your Acceptance Criteria is currently failing (e.g., blank text, `ward_id <= 0`, missing timestamps, or fallback schema)?',
      '• Conceptual 1-line check: `if not isinstance(ward_id, int) or ward_id <= 0: return jsonify({"error": "..."}), 400`',
      'Try implementing that guard and click "Run Quick Check" to see line-by-line feedback.',
    ].join('\n');
  }

  return [
    `Socratic Mentor Hint${ticket ? ` (${ticket.ticket_key})` : ''}:`,
    '• Start by reading the Acceptance Criteria bullets and any `# BUG:` or `# TODO` comments in your target file.',
    '• Ask yourself: what happens when an input is empty, negative (`ward_id <= 0`), NaN, or times out?',
    '• Make small incremental edits, click "Run Quick Check" after each change, and share what specific line or traceback you want to reason through.',
  ].join('\n');
}

async function callExternalAi(
  systemPrompt: string,
  userPrompt: string
): Promise<{ reply: string; provider: string; model: string } | null> {
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    const groqModels = [
      ...(process.env.GROQ_MODEL ? [process.env.GROQ_MODEL] : []),
      'openai/gpt-oss-120b',
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
      'openai/gpt-oss-20b',
    ];
    for (const model of groqModels) {
      try {
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.3,
            max_tokens: 600,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
          signal: AbortSignal.timeout(12_000),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { choices?: { message?: { content?: string } }[] };
          const text = data.choices?.[0]?.message?.content?.trim();
          if (text) return { reply: text, provider: 'groq', model };
        }
        if (resp.status !== 404 && resp.status !== 400) break;
      } catch {
        break;
      }
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_STUDIO_KEY;
  if (geminiKey) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 600 },
          }),
          signal: AbortSignal.timeout(12_000),
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { reply: text, provider: 'gemini', model: 'gemini-2.0-flash' };
      }
    } catch {
      // Fall through to OpenRouter fallback
    }
  }

  const openRouterKey = process.env.OPENROUTER_API_KEY;
  if (openRouterKey) {
    try {
      const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openRouterKey}`,
        },
        body: JSON.stringify({
          model: 'meta-llama/llama-3.3-70b-instruct:free',
          temperature: 0.3,
          max_tokens: 600,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { choices?: { message?: { content?: string } }[] };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return { reply: text, provider: 'openrouter', model: 'meta-llama/llama-3.3-70b-instruct:free' };
      }
    } catch {
      // Fall through to deterministic English coach fallback
    }
  }

  return null;
}

router.post('/rooms/:roomId/ai/chat', async (req: AuthedRequest, res) => {
  const user = req.user!;
  const roomId = String(req.params.roomId);
  const { message, ticketId, filePath, codeSnippet } = req.body || {};

  const cleanMsg = typeof message === 'string' ? message.trim() : '';
  if (cleanMsg.length < 2) {
    res.status(400).json({ error: 'Please enter a question or prompt for SprintSim AI Assistant.' });
    return;
  }

  const db = getDb();
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId) as RoomRow | undefined;
  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }

  if (user.accountType === 'MENTOR') {
    if (room.mentor_id !== user.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  } else {
    const member = db
      .prepare('SELECT id FROM room_members WHERE room_id = ? AND user_id = ?')
      .get(roomId, user.id);
    if (!member) {
      res.status(403).json({ error: 'You are not a member of this room.' });
      return;
    }

    const nowMs = Date.now();
    const lastMs = studentCooldowns.get(user.id) || 0;
    const elapsed = nowMs - lastMs;
    if (elapsed < COOLDOWN_MS) {
      const retryAfterSeconds = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
      res.status(429).json({
        error: `Please wait ${retryAfterSeconds}s before asking SprintSim AI Assistant again (10s student cooldown).`,
        retryAfterSeconds,
      });
      return;
    }
    studentCooldowns.set(user.id, nowMs);
  }

  const waveInfo = getRoomActiveWave(db, room);
  const mode = waveInfo.wave.aiMode;

  let ticket: TicketRow | null = null;
  if (typeof ticketId === 'string' && ticketId.trim()) {
    ticket =
      (db
        .prepare('SELECT * FROM tickets WHERE id = ? AND room_id = ?')
        .get(ticketId.trim(), roomId) as TicketRow | undefined) || null;
  }

  const cleanFilePath = typeof filePath === 'string' ? filePath.trim() : '';
  const cleanCode = typeof codeSnippet === 'string' ? codeSnippet.slice(0, 4000) : '';

  const systemPrompt = buildSystemPrompt(mode, waveInfo.wave.title, waveInfo.wave.daysLabel);
  const userPrompt = [
    ticket ? `Ticket: ${ticket.ticket_key} — ${ticket.title}\nAcceptance Criteria:\n${ticket.acceptance_criteria}` : null,
    cleanFilePath ? `File: ${cleanFilePath}` : null,
    cleanCode ? `Code Snapshot:\n\`\`\`\n${cleanCode}\n\`\`\`` : null,
    `User Question: ${cleanMsg}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const external = await callExternalAi(systemPrompt, userPrompt);
  const reply =
    external?.reply || generateBuiltInCoachReply(mode, cleanMsg, ticket, cleanCode, cleanFilePath);

  res.json({
    mode,
    waveNumber: waveInfo.waveNumber,
    waveTitle: waveInfo.wave.title,
    waveDays: waveInfo.wave.daysLabel,
    provider: external?.provider || 'built-in-coach',
    model: external?.model || 'sprintsim-english-coach-v1',
    reply,
    guardrail: 'Advisory only: AI Agent can never Approve PR, Pass QA, or Move to Done.',
  });
});

export default router;
