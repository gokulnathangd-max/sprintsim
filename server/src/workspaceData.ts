import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { ROLES, type EngineeringRole } from './constants.ts';

export interface PlaybookStep {
  id: string;
  title: string;
  instruction: string;
  hint?: string;
  verifyType?: 'CHECK' | 'QUICK_CHECK' | 'PR_DIFF' | 'BUG_REPORT' | 'FLAG';
  expectedFlag?: string;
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
  _acceptanceCriteria: string,
  custom?: Partial<Record<EngineeringRole, Partial<PlaybookSpec>>>
): PlaybookSpec[] {
  const isCivicFlow = /^(CFG|DATA|ML|AI|QA)-/i.test(ticketKey) || /grievance|pandas|tf-idf|summarizer/i.test(title);
  const defaults: Record<EngineeringRole, PlaybookSpec> = isCivicFlow
    ? {
        BACKEND_DEV: {
          roleType: 'BACKEND_DEV',
          description: `${title}: ${userStory} Work in the shared CivicFlow AI Python repository and read GUIDELINES.md before modifying code.`,
          steps: [
            {
              id: 'step_1',
              title: 'Read GUIDELINES.md & locate the verification flag',
              instruction: 'Open `GUIDELINES.md` and `app/routes.py` in the shared repository tree on the right. Review the Python API rules and submit the backend verification flag.',
              hint: 'Find `SPR{civicflow_api_validated}` in `GUIDELINES.md` or `app/routes.py`.',
              verifyType: 'FLAG',
              expectedFlag: 'SPR{civicflow_api_validated}',
            },
            {
              id: 'step_2',
              title: 'Implement the Python validation / pipeline fix',
              instruction: 'Update the target Python file (`app/routes.py`, `app/cleaning.py`, or `app/classifier.py`) to satisfy all Acceptance Criteria in English without mutating `data/sample_grievances.csv`.',
              hint: 'Check `# BUG:` and `# TODO` markers inside your target `.py` file.',
              verifyType: 'CHECK',
            },
            {
              id: 'step_3',
              title: 'Run Real Quick Check on Python files',
              instruction: 'Click "Run Quick Check" to validate parentheses, dead route removal, HTTP 400 guards, pandas `.copy()`, or TF-IDF leakage checks.',
              hint: 'Fix any line-level hint returned by Quick Check before submitting your PR.',
              verifyType: 'QUICK_CHECK',
            },
            {
              id: 'step_4',
              title: 'Submit 2-Line PR Snapshot for Peer Code Review',
              instruction: 'Summarize what changed (Line 1) and how you verified it (Line 2), then submit to enter Code Review.',
              hint: 'Your assigned peer reviewer in the S1→S2→S3→S4→S5→S1 ring will inspect your diff.',
              verifyType: 'PR_DIFF',
            },
          ],
          definitionOfDone:
            'Python Quick Checks pass without raw CSV mutation and a 2-line PR snapshot is submitted for peer review.',
        },
        FRONTEND_DEV: {
          roleType: 'FRONTEND_DEV',
          description: `${title}: ${userStory} Implement and verify the AI integration / shared service contracts cleanly in English.`,
          steps: [
            {
              id: 'step_1',
              title: 'Read GUIDELINES.md & inspect app/summarizer.py',
              instruction: 'Review schema and timeout rules in `GUIDELINES.md` and open your target file in the shared repository.',
              hint: 'Look at `REQUIRED_KEYS`, `validate_summary_schema()`, and `deterministic_fallback()`.',
              verifyType: 'CHECK',
            },
            {
              id: 'step_2',
              title: 'Implement timeout guard & deterministic fallback',
              instruction: 'Wrap LLM calls in `try/except`, validate the strict JSON schema, and return `deterministic_fallback()` on timeout or invalid output.',
              hint: 'Never let malformed model output crash triage.',
              verifyType: 'CHECK',
            },
            {
              id: 'step_3',
              title: 'Run Quick Check',
              instruction: 'Run the automated Quick Check to verify timeout handling, schema checks, and fallback wiring.',
              hint: 'Ensure `try:`, `except`, `validate_summary_schema(`, and `deterministic_fallback(` are all present.',
              verifyType: 'QUICK_CHECK',
            },
            {
              id: 'step_4',
              title: 'Submit PR Snapshot for Peer Code Review',
              instruction: 'Write a 2-line PR summary and submit your snapshot to Code Review.',
              hint: 'Your peer reviewer cannot be yourself.',
              verifyType: 'PR_DIFF',
            },
          ],
          definitionOfDone:
            'Timeout guard, JSON schema check, and deterministic English fallback pass Quick Check and enter peer review.',
        },
        TECH_LEAD: {
          roleType: 'TECH_LEAD',
          description: `Review ${ticketKey} (${title}) at Code Review. Verify zero self-approval, edge-case coverage, and clean diffs.`,
          steps: [
            {
              id: 'step_1',
              title: 'Audit diff for edge cases & dead routes',
              instruction: 'Check for `ward_id <= 0`, blank text, dead `/api/v1/legacy-tickets`, raw CSV mutation, or TF-IDF train/val leakage.',
              hint: 'Click any line number in the diff viewer to post an inline review comment.',
              verifyType: 'CHECK',
            },
            {
              id: 'step_2',
              title: 'Approve PR or Request Changes with non-empty note',
              instruction: 'Click "Approve PR" if all Acceptance Criteria pass, or "Request Changes" with actionable line-level feedback.',
              hint: 'Self-approval is strictly blocked in multi-student and Wave Mode rooms.',
              verifyType: 'PR_DIFF',
            },
          ],
          definitionOfDone:
            'Peer diff audited in English and either promoted to QA Testing or returned with a documented review note.',
        },
        QA_ENGINEER: {
          roleType: 'QA_ENGINEER',
          description: `Execute the 10-case English negative & boundary suite in ` + '`tests/test_grievances.py`' + ` for ${ticketKey}.`,
          steps: [
            {
              id: 'step_1',
              title: 'Inspect 10 English adversarial & boundary cases',
              instruction: 'Review empty text, whitespace, emojis, typos/slang, ward_id=0/-3/"four", invalid severity, oversized string, and SLA overflow in `tests/test_grievances.py`.',
              hint: 'You can also use the Chaos QA Assistant mode to generate additional adversarial payloads.',
              verifyType: 'CHECK',
            },
            {
              id: 'step_2',
              title: 'Run Staging Check & record Pass or Bug Rejection',
              instruction: 'Run the Staging Check and either Pass QA or Reject / File Bug with exact Steps to Reproduce and Expected vs. Actual Behavior.',
              hint: 'Every documented rejection builds your QA verification record.',
              verifyType: 'BUG_REPORT',
            },
          ],
          definitionOfDone:
            'All 10 English negative/boundary test cases verified and ticket passed to Ready for Release or rejected with reproduction steps.',
        },
        DEVOPS_ENGINEER: {
          roleType: 'DEVOPS_ENGINEER',
          description: `Verify production release readiness for ${ticketKey} using ` + '`deploy/release.yml`' + `.`,
          steps: [
            {
              id: 'step_1',
              title: 'Verify CivicFlow release smoke flag',
              instruction: 'Inspect `deploy/release.yml` and enter the `smoke_flag` value below.',
              hint: 'Find `SPR{civicflow_release_ready}` in `deploy/release.yml` or `GUIDELINES.md`.',
              verifyType: 'FLAG',
              expectedFlag: 'SPR{civicflow_release_ready}',
            },
            {
              id: 'step_2',
              title: 'Complete 3-item DevOps checklist & Deploy & Close',
              instruction: 'Verify pytest status, `/api/v1/legacy-tickets` removal, and raw CSV immutability, then click "Deploy & Close".',
              hint: 'Done tickets are permanently locked.',
              verifyType: 'CHECK',
            },
          ],
          definitionOfDone:
            'Smoke flag verified, all 3 release checklist gates checked, and ticket deployed & locked in Done.',
        },
      }
    : {
    BACKEND_DEV: {
      roleType: 'BACKEND_DEV',
      description: `${title}: ${userStory} Work directly inside the shared room repository and verify every backend contract before submitting your PR diff.`,
      steps: [
        {
          id: 'step_1',
          title: 'Inspect shared repo & API contract',
          instruction: 'Open `docs/api-spec.md` and the target backend files in the shared repository tree on the right. Locate the validation bug and any deprecated route.',
          hint: 'Look at `server/routes/payments.ts` and `server/services/currency.ts` for inline BUG comments and `SPR{...}` flags.',
          verifyType: 'FLAG',
          expectedFlag: 'SPR{payments_v2_validated}',
        },
        {
          id: 'step_2',
          title: 'Implement core backend fix & remove dead code',
          instruction: 'Edit the backend files in the Code Editor to enforce positive amount guards (HTTP 400), zero-decimal rounding, and clean error returns.',
          hint: 'Ensure `amount <= 0` returns HTTP 400 and remove unused `/api/v1/legacy-status` if targeted.',
          verifyType: 'CHECK',
        },
        {
          id: 'step_3',
          title: 'Run Real Quick Check & verify assertions',
          instruction: 'Run the automated Quick Check engine on the shared repo to verify syntax balance and file-specific assertions.',
          hint: 'Click "Verify & Run Quick Check" to validate your code against the server-side assertions.',
          verifyType: 'QUICK_CHECK',
        },
        {
          id: 'step_4',
          title: 'Submit PR Diff Snapshot for Code Review',
          instruction: 'Provide a 2-line summary (Line 1: what changed, Line 2: how tested) and click "Submit for Review".',
          hint: 'Your edits across the shared room files are captured into an internal PR diff for the Tech Lead.',
          verifyType: 'PR_DIFF',
        },
      ],
      definitionOfDone:
        'All quick checks pass against the shared repo and a PR Snapshot with a 2-line summary is submitted to Code Review.',
    },
    FRONTEND_DEV: {
      roleType: 'FRONTEND_DEV',
      description: `${title}: ${userStory} Work in the shared repository UI components to fix accessible error banners and in-flight submit locking.`,
      steps: [
        {
          id: 'step_1',
          title: 'Inspect API contract & UI component',
          instruction: 'Read `docs/api-spec.md` and open `src/components/CheckoutForm.tsx` in the shared file tree.',
          hint: 'Look for missing `role="alert"` error rendering and unguarded `<button type="submit">` elements.',
          verifyType: 'CHECK',
        },
        {
          id: 'step_2',
          title: 'Implement accessible error alert & submit lock',
          instruction: 'Update the component code so error states render inside `role="alert"` and the submit button is disabled while `submitting` is true.',
          hint: 'Add `{error && <div role="alert">{error}</div>}` and `disabled={submitting}`.',
          verifyType: 'CHECK',
        },
        {
          id: 'step_3',
          title: 'Run Quick Check on component files',
          instruction: 'Run the Quick Check engine to confirm balanced JSX syntax, error alert rendering, and submit button locking.',
          hint: 'Click "Verify & Run Quick Check" to test your component edits.',
          verifyType: 'QUICK_CHECK',
        },
        {
          id: 'step_4',
          title: 'Submit PR Diff Snapshot for Code Review',
          instruction: 'Enter a 2-line change summary and click "Submit for Review" to freeze your diff for Tech Lead inspection.',
          hint: 'Summarize both the error banner and double-click lock.',
          verifyType: 'PR_DIFF',
        },
      ],
      definitionOfDone:
        'UI renders accessible error alerts, disables duplicate submits, passes Quick Check, and is submitted to Code Review.',
    },
    TECH_LEAD: {
      roleType: 'TECH_LEAD',
      description: `Review ${ticketKey} (${title}) at the Code Review gate. Inspect modified files across the shared repo before advancing to QA.`,
      steps: [
        {
          id: 'step_1',
          title: 'Inspect full PR Diff across shared repo',
          instruction: 'Review every changed line in the Diff Viewer and confirm all Acceptance Criteria are satisfied without regressions.',
          hint: 'Check negative numbers, zero-decimal currencies, and error boundaries.',
          verifyType: 'CHECK',
        },
        {
          id: 'step_2',
          title: 'Post an inline review comment',
          instruction: 'Click any line number in the diff viewer to attach constructive feedback or verify an invariant.',
          hint: 'Self-approval is blocked if you are the original author of this ticket.',
          verifyType: 'CHECK',
        },
        {
          id: 'step_3',
          title: 'Approve PR or Request Changes',
          instruction: 'Click "Approve PR" to promote to QA Testing, or click "Request Changes" with specific action items.',
          hint: 'Requesting changes returns the ticket to In Progress with your review comment.',
          verifyType: 'PR_DIFF',
        },
      ],
      definitionOfDone:
        'Full repo diff reviewed, separation of duties respected, and PR either approved to QA or returned with actionable feedback.',
    },
    QA_ENGINEER: {
      roleType: 'QA_ENGINEER',
      description: `Validate ${ticketKey} (${title}) against the shared repo and ` + '`tests/payments.test.ts`' + `. Catch edge-case defects before release.`,
      steps: [
        {
          id: 'step_1',
          title: 'Inspect test suite & Acceptance Criteria',
          instruction: 'Open `tests/payments.test.ts` and review each Acceptance Criterion bullet in the QA Staging panel.',
          hint: 'Check boundary values like amount=0, amount=-10, and currency=JPY.',
          verifyType: 'CHECK',
        },
        {
          id: 'step_2',
          title: 'Run Staging Regression Check',
          instruction: 'Execute the Staging Test Runner on the right panel against the live shared repo files.',
          hint: 'Any failing edge case should be rejected back to In Progress with Steps to Reproduce.',
          verifyType: 'QUICK_CHECK',
        },
        {
          id: 'step_3',
          title: 'Pass QA or Reject / File Bug',
          instruction: 'Click "Pass QA" if every check passes, or click "Reject / File Bug" with Steps to Reproduce and Expected vs. Actual Behavior.',
          hint: 'Structured bug reports ensure developers fix the exact failure on the next pass.',
          verifyType: 'BUG_REPORT',
        },
      ],
      definitionOfDone:
        'All Acceptance Criteria verified in staging and ticket promoted to Ready for Release (or rejected with reproducible bug steps).',
    },
    DEVOPS_ENGINEER: {
      roleType: 'DEVOPS_ENGINEER',
      description: `Own final production release readiness for ${ticketKey} (${title}). Inspect ` + '`deploy/release.yml`' + ` and verify the smoke-test flag before shipping.`,
      steps: [
        {
          id: 'step_1',
          title: 'Inspect deploy/release.yml & verify smoke flag',
          instruction: 'Open `deploy/release.yml` in the shared file tree and submit the release smoke flag below.',
          hint: 'Find `smoke_flag: SPR{...}` in `deploy/release.yml` or `docs/api-spec.md`.',
          verifyType: 'FLAG',
          expectedFlag: 'SPR{billing_v2_release_ready}',
        },
        {
          id: 'step_2',
          title: 'Verify CI build & environment parity',
          instruction: 'Run Quick Check / inspect CI and QA sign-off status in the Release Console.',
          hint: 'Confirm `GET /api/v1/legacy-status` is cleaned up before production release.',
          verifyType: 'CHECK',
        },
        {
          id: 'step_3',
          title: 'Execute 3-item checklist & Deploy & Close',
          instruction: 'Check all 3 release gate items, enter release notes, and click "Deploy & Close" to lock the ticket.',
          hint: 'Once Done, the ticket is permanently locked.',
          verifyType: 'CHECK',
        },
      ],
      definitionOfDone:
        'Smoke flag verified, 3-item DevOps checklist completed, and ticket shipped to Done (permanently locked).',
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
