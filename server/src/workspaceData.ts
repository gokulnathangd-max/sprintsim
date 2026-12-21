import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { ROLES, type EngineeringRole } from './constants.ts';

export interface PlaybookStep {
  id: string;
  title: string;
  instruction: string;
  hint?: string;
}

export interface PlaybookSpec {
  roleType: EngineeringRole;
  description: string;
  steps: PlaybookStep[];
  definitionOfDone: string;
}

export interface WorkspaceFileSeed {
  filePath: string;
  language: string;
  initialContent: string;
  currentContent: string;
  updatedBy?: string | null;
}

function buildRolePlaybooksForTicket(
  ticketKey: string,
  title: string,
  userStory: string,
  acceptanceCriteria: string,
  custom?: Partial<Record<EngineeringRole, Partial<PlaybookSpec>>>
): PlaybookSpec[] {
  const acLines = acceptanceCriteria
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join('; ');

  const defaults: Record<EngineeringRole, PlaybookSpec> = {
    BACKEND_DEV: {
      roleType: 'BACKEND_DEV',
      description: `${title}: ${userStory} Focus on server-side correctness, defensive input validation, and edge-case handling.`,
      steps: [
        {
          id: 'step_1',
          title: 'Inspect existing implementation & acceptance criteria',
          instruction: `Review the starter files in the editor and map each requirement (${acLines || 'see Acceptance Criteria'}) to concrete code changes.`,
          hint: 'Look for TODO comments or missing validation guards in the starter module.',
        },
        {
          id: 'step_2',
          title: 'Implement core backend fix & error guards',
          instruction: 'Update the TypeScript module in the workspace editor with clean early returns, proper HTTP status codes, and safe edge-case handling.',
          hint: 'Ensure invalid inputs fail explicitly rather than silently falling through.',
        },
        {
          id: 'step_3',
          title: 'Run Quick Check & verify tests',
          instruction: 'Click "Run Quick Check" in the right panel to confirm syntax, required guards, and test assertions pass.',
          hint: 'Fix any flagged missing assertions before capturing your PR snapshot.',
        },
        {
          id: 'step_4',
          title: 'Submit PR Snapshot for Code Review',
          instruction: 'Write a 2-line summary (Line 1: what changed, Line 2: how tested) and click "Submit for Review".',
          hint: 'Your current workspace file edits are frozen into an internal diff for the Tech Lead.',
        },
      ],
      definitionOfDone:
        'All quick checks pass, code handles edge cases cleanly, and a PR Snapshot with a 2-line summary is submitted to Code Review.',
    },
    FRONTEND_DEV: {
      roleType: 'FRONTEND_DEV',
      description: `${title}: ${userStory} Focus on accessible UI state, form preservation, and preventing double-submission bugs.`,
      steps: [
        {
          id: 'step_1',
          title: 'Review UI component & state bugs',
          instruction: 'Open the component file in the editor and inspect how loading, error, and keyboard states are handled.',
          hint: 'Check for unguarded submit handlers, missing aria attributes, or state resets on failure.',
        },
        {
          id: 'step_2',
          title: 'Implement accessible UI & error handling',
          instruction: 'Update the component code so errors render clearly, user input is preserved on retry, and buttons lock during requests.',
          hint: 'Add role="alert" for error banners and disable the submit button while submitting.',
        },
        {
          id: 'step_3',
          title: 'Run Quick Check on component code',
          instruction: 'Click "Run Quick Check" to verify required accessibility and state-guard patterns.',
          hint: 'Verify no TypeScript syntax mismatches remain before submitting.',
        },
        {
          id: 'step_4',
          title: 'Submit PR Snapshot for Code Review',
          instruction: 'Provide a 2-line change summary and click "Submit for Review" to freeze your diff for Tech Lead review.',
          hint: 'Mention both the UI fix and accessibility/state checks you verified.',
        },
      ],
      definitionOfDone:
        'UI preserves form state, prevents double submissions, passes Quick Check, and is submitted to Code Review.',
    },
    TECH_LEAD: {
      roleType: 'TECH_LEAD',
      description: `Review ${ticketKey} (${title}) at the Code Review gate. Verify security, edge-case coverage, and maintainability before allowing it into QA.`,
      steps: [
        {
          id: 'step_1',
          title: 'Inspect the PR Diff line-by-line',
          instruction: 'Review the Before vs. After diff in the right panel and confirm every change aligns with the Acceptance Criteria.',
          hint: 'Check boundary values, error status codes, and whether any secrets or unsafe assumptions leaked.',
        },
        {
          id: 'step_2',
          title: 'Add an inline line-level review note',
          instruction: 'Click any line number in the diff viewer to attach constructive feedback or confirm an invariant.',
          hint: 'Note: If you originally authored this ticket, self-approval is blocked by corporate policy.',
        },
        {
          id: 'step_3',
          title: 'Approve PR or Request Changes',
          instruction: 'If standards are met, click "Approve PR" to promote to QA Testing. Otherwise click "Request Changes" with specific action items.',
          hint: 'Requesting changes returns the ticket to In Progress with your comment logged permanently.',
        },
      ],
      definitionOfDone:
        'Diff reviewed for security and edge cases, non-author separation of duties respected, and PR either approved to QA or returned with actionable comments.',
    },
    QA_ENGINEER: {
      roleType: 'QA_ENGINEER',
      description: `Validate ${ticketKey} (${title}) in staging against every Acceptance Criterion. Break edge cases before users see them.`,
      steps: [
        {
          id: 'step_1',
          title: 'Audit Acceptance Criteria one-by-one',
          instruction: 'Check off each criterion in the QA Staging Runner on the right panel after verifying expected behavior.',
          hint: 'Never rubber-stamp—test zero, negative, empty, and malformed inputs.',
        },
        {
          id: 'step_2',
          title: 'Run happy-path & edge-case scenarios',
          instruction: 'Use the staging test runner to simulate valid and invalid inputs and inspect the output.',
          hint: 'Confirm error paths return the exact expected HTTP code or UI message.',
        },
        {
          id: 'step_3',
          title: 'Pass QA or File a Structured Bug',
          instruction: 'If every check passes, click "Pass QA". If any check fails, click "Reject / File Bug" with exact Steps to Reproduce and Expected vs. Actual Behavior.',
          hint: 'Rejections bounce the ticket back to In Progress so the developer fixes the root cause.',
        },
      ],
      definitionOfDone:
        'All acceptance criteria and edge-case scenarios verified in staging, and ticket either promoted to Ready for Release or rejected with reproducible bug steps.',
    },
    DEVOPS_ENGINEER: {
      roleType: 'DEVOPS_ENGINEER',
      description: `Own final release readiness for ${ticketKey} (${title}). Verify CI status, production environment parity, and rollback safety before closing.`,
      steps: [
        {
          id: 'step_1',
          title: 'Verify CI pipeline & QA sign-off',
          instruction: 'Confirm the ticket passed Code Review and QA Testing and that automated checks are green in the Release Console.',
          hint: 'Check the Build & QA status indicators on the right panel.',
        },
        {
          id: 'step_2',
          title: 'Confirm environment & rollback checklist',
          instruction: 'Check all 3 release gate items: CI passing, production env/secrets verified, and rollback tag confirmed.',
          hint: 'All 3 items are enforced server-side before Deploy & Close succeeds.',
        },
        {
          id: 'step_3',
          title: 'Execute Deploy & Close',
          instruction: 'Enter concise release notes and click "Deploy & Close" to ship and permanently lock the ticket and its workspace files.',
          hint: 'Once Done, workspace files become read-only for audit preservation.',
        },
      ],
      definitionOfDone:
        '3-item DevOps checklist verified, release notes recorded, and ticket shipped to Done (permanently locked).',
    },
  };

  return ROLES.map((role) => {
    const base = defaults[role];
    const override = custom?.[role];
    if (!override) return base;
    return {
      roleType: role,
      description: override.description ?? base.description,
      steps: override.steps ?? base.steps,
      definitionOfDone: override.definitionOfDone ?? base.definitionOfDone,
    };
  });
}

export function ensureDefaultTicketWorkspace(
  db: DatabaseSync,
  ticket: {
    id: string;
    ticket_key: string;
    title: string;
    user_story: string;
    acceptance_criteria: string;
    role_track: string;
  },
  actorId?: string | null
): void {
  const existingPlaybookCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM ticket_playbooks WHERE ticket_id = ?').get(ticket.id) as {
      cnt: number;
    }
  ).cnt;

  if (existingPlaybookCount === 0) {
    const playbooks = buildRolePlaybooksForTicket(
      ticket.ticket_key,
      ticket.title,
      ticket.user_story,
      ticket.acceptance_criteria
    );
    const ins = db.prepare(
      `INSERT OR IGNORE INTO ticket_playbooks (id, ticket_id, role_type, description, steps_json, definition_of_done)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const pb of playbooks) {
      ins.run(
        `pb_${ticket.id}_${pb.roleType}`,
        ticket.id,
        pb.roleType,
        pb.description,
        JSON.stringify(pb.steps),
        pb.definitionOfDone
      );
    }
  }

  const existingFileCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM ticket_workspace_files WHERE ticket_id = ?').get(ticket.id) as {
      cnt: number;
    }
  ).cnt;

  if (existingFileCount === 0) {
    const now = new Date().toISOString();
    const isFrontend = ticket.role_track === 'FRONTEND_DEV';
    const filePath = isFrontend
      ? `src/components/${ticket.ticket_key.toLowerCase()}.tsx`
      : `src/services/${ticket.ticket_key.toLowerCase()}.ts`;
    const starter = isFrontend
      ? `import React, { useState } from 'react';\n\n// ${ticket.ticket_key}: ${ticket.title}\nexport function TaskWidget() {\n  const [submitting, setSubmitting] = useState(false);\n  const [error, setError] = useState<string | null>(null);\n\n  // TODO: Implement acceptance criteria\n  return (\n    <div className="p-4 border rounded">\n      {error && <div role="alert">{error}</div>}\n      <button disabled={submitting}>Submit</button>\n    </div>\n  );\n}\n`
      : `// ${ticket.ticket_key}: ${ticket.title}\nexport interface HandlerInput {\n  tenantId: string;\n  payload: Record<string, unknown>;\n}\n\nexport function handleTask(input: HandlerInput) {\n  if (!input.tenantId) {\n    return { status: 400, error: 'Missing tenantId' };\n  }\n  // TODO: Implement acceptance criteria & edge-case guards\n  return { status: 200, ok: true };\n}\n`;

    db.prepare(
      `INSERT OR IGNORE INTO ticket_workspace_files (id, ticket_id, file_path, language, initial_content, current_content, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `wf_${crypto.randomUUID().slice(0, 10)}`,
      ticket.id,
      filePath,
      'typescript',
      starter,
      starter,
      actorId || null,
      now
    );
  }
}

export function seedSeededTicketWorkspaces(db: DatabaseSync): void {
  const tickets = db
    .prepare(
      `SELECT id, ticket_key, title, user_story, acceptance_criteria, role_track, assignee_id, original_author_id, pr_summary
       FROM tickets WHERE room_id = 'room_acme_billing'`
    )
    .all() as {
    id: string;
    ticket_key: string;
    title: string;
    user_story: string;
    acceptance_criteria: string;
    role_track: string;
    assignee_id: string | null;
    original_author_id: string | null;
    pr_summary: string | null;
  }[];

  if (tickets.length === 0) return;

  const customPlaybooks: Record<string, Partial<Record<EngineeringRole, Partial<PlaybookSpec>>>> = {
    tkt_105: {
      BACKEND_DEV: {
        description:
          'QA rejected SPR-105 because zero-decimal currencies like JPY were multiplied by 100, turning ¥1,000 into ¥100,000. Fix src/taxCalculator.ts using integer minor units and banker’s rounding.',
        steps: [
          {
            id: 'step_1',
            title: 'Reproduce the JPY currency bug',
            instruction:
              'Inspect `toMinorUnits()` in `src/taxCalculator.ts`. Notice it multiplies every currency by 100 unconditionally.',
            hint: 'Add a ZERO_DECIMAL_CURRENCIES set containing JPY, KRW, and VND.',
          },
          {
            id: 'step_2',
            title: 'Implement round-half-to-even in integer cents',
            instruction:
              'Update `calculateInvoiceTax()` to keep subtotals in minor units and apply round-half-to-even for `.5` boundaries.',
            hint: 'Check `Math.abs(frac - 0.5) < 1e-9` and pick the even integer.',
          },
          {
            id: 'step_3',
            title: 'Run Quick Check & re-submit PR',
            instruction:
              'Click "Run Quick Check" to validate JPY=1000 and half-even rounding, then submit your updated PR Snapshot for Code Review.',
            hint: 'Include both the JPY fix and unit test check in your 2-line summary.',
          },
        ],
        definitionOfDone:
          'Zero-decimal currencies bypass *100 scaling, half-even rounding passes Quick Check, and updated PR Snapshot is submitted.',
      },
    },
    tkt_104: {
      TECH_LEAD: {
        description:
          'Maya Lin submitted PR #425 for CheckoutRetryModal. Inspect the diff between initial_content and current_content to confirm accessible alerts, preserved billing state, and double-click locking.',
        steps: [
          {
            id: 'step_1',
            title: 'Audit CheckoutRetryModal.tsx diff',
            instruction:
              'Check lines 18–45 in the diff viewer to verify `disabled={submitting}` and gateway error code mapping.',
            hint: 'Click any line number in the diff to leave an inline review note.',
          },
          {
            id: 'step_2',
            title: 'Verify state preservation on HTTP 402',
            instruction:
              'Confirm the billing address and coupon code fields are NOT cleared when a card decline occurs.',
            hint: 'Look for form state mutations inside the catch/decline branch.',
          },
          {
            id: 'step_3',
            title: 'Approve PR or Request Changes',
            instruction:
              'Leave an inline comment if anything is missing, or click "Approve PR" to send SPR-104 to QA Testing.',
            hint: 'Remember: Original authors can never self-approve their own PR.',
          },
        ],
        definitionOfDone:
          'Diff reviewed, inline comment logged if needed, and PR approved to QA Testing (or returned with clear feedback).',
      },
    },
    tkt_103: {
      QA_ENGINEER: {
        description:
          'SPR-103 has been sitting in QA Testing > 24h. Test POST /api/charges idempotency deduplication, HTTP 409 conflict on payload mismatch, and concurrent retries.',
        steps: [
          {
            id: 'step_1',
            title: 'Verify identical retry returns cached 200',
            instruction:
              'Run the Happy Path test in the QA Staging Runner with matching Idempotency-Key and body.',
            hint: 'Verify `deduplicated: true` without charging twice.',
          },
          {
            id: 'step_2',
            title: 'Verify payload mismatch returns HTTP 409',
            instruction:
              'Run the Edge Case test reusing the same Idempotency-Key with a different `amount` and confirm HTTP 409 Conflict.',
            hint: 'If it returns 200 instead of 409, reject the ticket back to In Progress.',
          },
          {
            id: 'step_3',
            title: 'Pass QA or File Bug',
            instruction:
              'Check off all Acceptance Criteria and click "Pass QA" to promote SPR-103 to Ready for Release.',
            hint: 'Only QA Engineers can pass or reject tickets in QA Testing.',
          },
        ],
        definitionOfDone:
          'All 4 Acceptance Criteria verified in staging and ticket promoted to Ready for Release (or rejected with bug steps).',
      },
    },
    tkt_102: {
      DEVOPS_ENGINEER: {
        description:
          'SPR-102 passed Tech Lead review and QA Testing. Verify CI checks, production env config, and rollback safety to ship Role-Based Invoice CSV Export.',
        steps: [
          {
            id: 'step_1',
            title: 'Confirm CI & QA Sign-Off',
            instruction: 'Inspect the green CI build and QA pass status in the DevOps Release Console.',
            hint: 'All automated CSV injection tests must show green.',
          },
          {
            id: 'step_2',
            title: 'Check the 3-item Release Gate',
            instruction: 'Verify CI passing, environment variables verified, and rollback tag ready.',
            hint: 'Write concise release notes documenting the CSV exporter release.',
          },
          {
            id: 'step_3',
            title: 'Deploy & Close',
            instruction: 'Click "Deploy & Close" to ship to Done and permanently lock all ticket files.',
            hint: 'Once Done, workspace files become permanently read-only.',
          },
        ],
        definitionOfDone: '3-item checklist verified, release notes saved, and ticket locked in Done.',
      },
    },
    tkt_106: {
      BACKEND_DEV: {
        description:
          'SPR-106 is waiting in To Do. Click "Start Work" to move it into In Progress, then implement cursor pagination and ISO date validation in src/auditEndpoint.ts.',
        steps: [
          {
            id: 'step_1',
            title: 'Start Work on SPR-106',
            instruction: 'Click "Start Work" in the top bar to assign ownership and unlock the code editor.',
            hint: 'Only the assigned Backend/Frontend Dev can edit files once the ticket is In Progress.',
          },
          {
            id: 'step_2',
            title: 'Clamp limit <= 100 and validate ISO dates',
            instruction: 'Update `parseAuditQuery()` to enforce max limit 100 and return HTTP 400 on invalid dates.',
            hint: 'Use `Number.isNaN(Date.parse(fromDate))` to catch malformed dates.',
          },
          {
            id: 'step_3',
            title: 'Run Quick Check & Submit for Review',
            instruction: 'Validate your code with "Run Quick Check" and submit your PR Snapshot.',
            hint: 'Include a 2-line summary explaining limit clamping and date validation.',
          },
        ],
        definitionOfDone: 'Limit clamped to 100, invalid dates return 400, and PR Snapshot submitted.',
      },
    },
  };

  const fileSeeds: Record<string, WorkspaceFileSeed[]> = {
    tkt_101: [
      {
        filePath: 'src/middleware/verifyWebhook.ts',
        language: 'typescript',
        initialContent: `import crypto from 'node:crypto';\n\nexport function verifyStripeSignature(rawBody: string, sigHeader: string | undefined, secret: string) {\n  if (!sigHeader) return { ok: false, status: 400, error: 'Missing Stripe-Signature' };\n  // TODO: Verify HMAC-SHA256 & 300s tolerance\n  return { ok: true, status: 200 };\n}\n`,
        currentContent: `import crypto from 'node:crypto';\n\nconst TOLERANCE_SECONDS = 300;\n\nexport function verifyStripeSignature(rawBody: string, sigHeader: string | undefined, secret: string, nowSec = Math.floor(Date.now() / 1000)) {\n  if (!sigHeader) return { ok: false, status: 400, error: 'Missing Stripe-Signature header' };\n  const parts = Object.fromEntries(sigHeader.split(',').map((p) => p.split('=')));\n  const timestamp = Number(parts.t);\n  if (!timestamp || Math.abs(nowSec - timestamp) > TOLERANCE_SECONDS) {\n    return { ok: false, status: 400, error: 'Webhook timestamp outside 300s tolerance' };\n  }\n  const expected = crypto.createHmac('sha256', secret).update(\`\${timestamp}.\${rawBody}\`).digest('hex');\n  const valid = parts.v1 && crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected));\n  return valid ? { ok: true, status: 200 } : { ok: false, status: 400, error: 'Invalid signature' };\n}\n`,
        updatedBy: 'usr_student_maya',
      },
    ],
    tkt_102: [
      {
        filePath: 'src/exporters/invoiceCsv.ts',
        language: 'typescript',
        initialContent: `export function escapeCsvCell(value: string): string {\n  return \`"\${value.replace(/"/g, '""')}"\`;\n}\n\nexport function formatCents(cents: number): string {\n  return (cents / 100).toFixed(2);\n}\n`,
        currentContent: `const FORMULA_PREFIXES = ['=', '+', '-', '@'];\n\nexport function escapeCsvCell(value: string): string {\n  const sanitized = FORMULA_PREFIXES.some((p) => value.startsWith(p)) ? \`'\${value}\` : value;\n  return \`"\${sanitized.replace(/"/g, '""')}"\`;\n}\n\nexport function formatCents(cents: number): string {\n  return (cents / 100).toFixed(2);\n}\n`,
        updatedBy: 'usr_student_maya',
      },
    ],
    tkt_103: [
      {
        filePath: 'src/middleware/idempotency.ts',
        language: 'typescript',
        initialContent: `import crypto from 'node:crypto';\n\nexport function processChargeWithKey(store: Map<string, { hash: string; body: unknown }>, key: string | undefined, payload: unknown) {\n  if (!key) return { status: 400, error: 'Idempotency-Key required' };\n  const existing = store.get(key);\n  if (existing) {\n    return { status: 200, body: existing.body, deduplicated: true };\n  }\n  const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');\n  const result = { charged: true, id: key };\n  store.set(key, { hash, body: result });\n  return { status: 201, body: result, deduplicated: false };\n}\n`,
        currentContent: `import crypto from 'node:crypto';\n\nexport function processChargeWithKey(store: Map<string, { hash: string; body: unknown }>, key: string | undefined, payload: unknown) {\n  if (!key) return { status: 400, error: 'Idempotency-Key UUID header required' };\n  const hash = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');\n  const existing = store.get(key);\n  if (existing) {\n    if (existing.hash !== hash) {\n      return { status: 409, error: 'Conflict: Idempotency-Key reused with different payload' };\n    }\n    return { status: 200, body: existing.body, deduplicated: true };\n  }\n  const result = { charged: true, id: key };\n  store.set(key, { hash, body: result });\n  return { status: 201, body: result, deduplicated: false };\n}\n`,
        updatedBy: 'usr_student_aarav',
      },
    ],
    tkt_104: [
      {
        filePath: 'src/components/CheckoutRetryModal.tsx',
        language: 'typescript',
        initialContent: `import React, { useState } from 'react';\n\nexport function CheckoutRetryModal({ onRetry }: { onRetry: () => Promise<void> }) {\n  const [error, setError] = useState<string | null>(null);\n\n  async function handleSubmit() {\n    setError(null);\n    try {\n      await onRetry();\n    } catch {\n      setError('Payment failed');\n    }\n  }\n\n  return (\n    <div>\n      {error && <div>{error}</div>}\n      <button onClick={handleSubmit}>Retry Payment</button>\n    </div>\n  );\n}\n`,
        currentContent: `import React, { useState } from 'react';\n\nconst GATEWAY_ERRORS: Record<string, string> = {\n  insufficient_funds: 'Card declined due to insufficient funds. Try another card.',\n  expired_card: 'This card has expired. Update the expiration date to retry.',\n};\n\nexport function CheckoutRetryModal({ declineCode, coupon, onRetry }: { declineCode: string; coupon: string; onRetry: (c: string) => Promise<void> }) {\n  const [submitting, setSubmitting] = useState(false);\n  const [error, setError] = useState<string | null>(GATEWAY_ERRORS[declineCode] || 'Card was declined.');\n\n  async function handleSubmit() {\n    if (submitting) return;\n    setSubmitting(true);\n    setError(null);\n    try {\n      await onRetry(coupon);\n    } catch {\n      setError(GATEWAY_ERRORS[declineCode] || 'Payment failed. Your cart and coupon are preserved.');\n    } finally {\n      setSubmitting(false);\n    }\n  }\n\n  return (\n    <div role="dialog" aria-modal="true">\n      {error && <div role="alert" className="text-red-700">{error}</div>}\n      <button type="button" disabled={submitting} onClick={handleSubmit}>\n        {submitting ? 'Retrying...' : 'Retry Payment'}\n      </button>\n    </div>\n  );\n}\n`,
        updatedBy: 'usr_student_maya',
      },
      {
        filePath: 'src/components/CheckoutRetryModal.test.ts',
        language: 'typescript',
        initialContent: `// TODO: Add unit tests for double-click locking & preserved coupon state\nexport const testCases = [];\n`,
        currentContent: `export const testCases = [\n  { name: 'disables submit button while retry is in-flight', expectedDisabled: true },\n  { name: 'preserves coupon code across HTTP 402 retry', expectedCouponPreserved: true },\n];\n`,
        updatedBy: 'usr_student_maya',
      },
    ],
    tkt_105: [
      {
        filePath: 'src/billing/taxCalculator.ts',
        language: 'typescript',
        initialContent: `// BUG: Multiplying JPY by 100 inflates zero-decimal totals by 100x!\nexport function toMinorUnits(amount: number, currency: string): number {\n  return Math.round(amount * 100);\n}\n\nexport function roundHalfEven(value: number): number {\n  return Math.round(value);\n}\n\nexport function calculateInvoiceTax(lines: { amount: number; taxRate: number }[], currency: string) {\n  const subtotalMinor = lines.reduce((sum, l) => sum + toMinorUnits(l.amount, currency), 0);\n  const taxMinor = lines.reduce((sum, l) => sum + roundHalfEven(toMinorUnits(l.amount, currency) * l.taxRate), 0);\n  return { subtotalMinor, taxMinor, totalMinor: subtotalMinor + taxMinor };\n}\n`,
        currentContent: `// BUG: Multiplying JPY by 100 inflates zero-decimal totals by 100x!\nexport function toMinorUnits(amount: number, currency: string): number {\n  // TODO: Skip * 100 for ZERO_DECIMAL_CURRENCIES such as JPY\n  return Math.round(amount * 100);\n}\n\nexport function roundHalfEven(value: number): number {\n  // TODO: Implement IEEE 754 round-half-to-even\n  return Math.round(value);\n}\n\nexport function calculateInvoiceTax(lines: { amount: number; taxRate: number }[], currency: string) {\n  const subtotalMinor = lines.reduce((sum, l) => sum + toMinorUnits(l.amount, currency), 0);\n  const taxMinor = lines.reduce((sum, l) => sum + roundHalfEven(toMinorUnits(l.amount, currency) * l.taxRate), 0);\n  return { subtotalMinor, taxMinor, totalMinor: subtotalMinor + taxMinor };\n}\n`,
        updatedBy: 'usr_student_aarav',
      },
    ],
    tkt_106: [
      {
        filePath: 'src/routes/auditEndpoint.ts',
        language: 'typescript',
        initialContent: `export interface AuditQuery {\n  cursor?: string;\n  limit?: number;\n  fromDate?: string;\n  toDate?: string;\n}\n\nexport function parseAuditQuery(q: AuditQuery) {\n  // TODO: Clamp limit between 1 and 100 (default 50)\n  // TODO: Validate fromDate & toDate ISO strings and return 400 on malformed dates\n  const limit = q.limit ?? 50;\n  return { ok: true, status: 200, limit, cursor: q.cursor ?? null };\n}\n`,
        currentContent: `export interface AuditQuery {\n  cursor?: string;\n  limit?: number;\n  fromDate?: string;\n  toDate?: string;\n}\n\nexport function parseAuditQuery(q: AuditQuery) {\n  // TODO: Clamp limit between 1 and 100 (default 50)\n  // TODO: Validate fromDate & toDate ISO strings and return 400 on malformed dates\n  const limit = q.limit ?? 50;\n  return { ok: true, status: 200, limit, cursor: q.cursor ?? null };\n}\n`,
        updatedBy: 'usr_student_aarav',
      },
    ],
  };

  const now = new Date().toISOString();
  const insPlaybook = db.prepare(
    `INSERT OR IGNORE INTO ticket_playbooks (id, ticket_id, role_type, description, steps_json, definition_of_done)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insFile = db.prepare(
    `INSERT OR IGNORE INTO ticket_workspace_files (id, ticket_id, file_path, language, initial_content, current_content, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const t of tickets) {
    const playbooks = buildRolePlaybooksForTicket(
      t.ticket_key,
      t.title,
      t.user_story,
      t.acceptance_criteria,
      customPlaybooks[t.id]
    );
    for (const pb of playbooks) {
      insPlaybook.run(
        `pb_${t.id}_${pb.roleType}`,
        t.id,
        pb.roleType,
        pb.description,
        JSON.stringify(pb.steps),
        pb.definitionOfDone
      );
    }

    const files = fileSeeds[t.id];
    if (files) {
      files.forEach((f, idx) => {
        insFile.run(
          `wf_${t.id}_${idx + 1}`,
          t.id,
          f.filePath,
          f.language,
          f.initialContent,
          f.currentContent,
          f.updatedBy || t.assignee_id || null,
          now
        );
      });
    } else {
      ensureDefaultTicketWorkspace(db, t);
    }
  }

  // Seed PR snapshot + inline review comment on SPR-104 (CODE_REVIEW) and SPR-103 (QA_TESTING)
  const snap104Count = (
    db.prepare('SELECT COUNT(*) as cnt FROM ticket_pr_snapshots WHERE ticket_id = ?').get('tkt_104') as {
      cnt: number;
    }
  ).cnt;

  if (snap104Count === 0 && fileSeeds.tkt_104) {
    const snapId = 'snap_spr104_1';
    db.prepare(
      `INSERT OR IGNORE INTO ticket_pr_snapshots (id, ticket_id, submitted_by, summary, diff_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      snapId,
      'tkt_104',
      'usr_student_maya',
      'Built CheckoutRetryModal with focus trap and gateway error code mapping.\nAdded optimistic button locking and preserved form state on HTTP 402 responses.',
      JSON.stringify(
        fileSeeds.tkt_104.map((f) => ({
          file_path: f.filePath,
          before: f.initialContent,
          after: f.currentContent,
        }))
      ),
      now
    );

    db.prepare(
      `INSERT OR IGNORE INTO ticket_review_comments (id, snapshot_id, author_id, file_path, line_number, comment, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'rc_spr104_1',
      snapId,
      'usr_student_liam',
      'src/components/CheckoutRetryModal.tsx',
      25,
      'Nice job adding role="dialog" and role="alert" for screen readers. Confirm keyboard Escape closes the modal in QA.',
      now
    );
  }

  const snap103Count = (
    db.prepare('SELECT COUNT(*) as cnt FROM ticket_pr_snapshots WHERE ticket_id = ?').get('tkt_103') as {
      cnt: number;
    }
  ).cnt;

  if (snap103Count === 0 && fileSeeds.tkt_103) {
    db.prepare(
      `INSERT OR IGNORE INTO ticket_pr_snapshots (id, ticket_id, submitted_by, summary, diff_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      'snap_spr103_1',
      'tkt_103',
      'usr_student_aarav',
      'Implemented SQLite-backed idempotency key store with SHA-256 request body fingerprinting.\nAdded concurrency lock test verifying duplicate charge retries return original status.',
      JSON.stringify(
        fileSeeds.tkt_103.map((f) => ({
          file_path: f.filePath,
          before: f.initialContent,
          after: f.currentContent,
        }))
      ),
      now
    );
  }
}
