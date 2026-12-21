import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export type RoomFileScope =
  | 'PLANNING'
  | 'BACKEND_DEV'
  | 'FRONTEND_DEV'
  | 'QA_ENGINEER'
  | 'DEVOPS_ENGINEER'
  | 'SHARED';

export interface BlueprintFileSpec {
  file_path: string;
  language: string;
  role_scope: RoomFileScope;
  content: string;
}

export interface BlueprintTicketSpec {
  title: string;
  user_story: string;
  acceptance_criteria: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  role_track: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
  target_files: string[];
}

export interface BlueprintSpec {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  tech_stack: string;
  files: BlueprintFileSpec[];
  seed_tickets: BlueprintTicketSpec[];
}

export const BILLING_PORTAL_BLUEPRINT: BlueprintSpec = {
  id: 'bp_billing_portal_v2',
  slug: 'billing-portal-v2',
  title: 'Acme Billing Portal — Payments v2',
  description:
    'Full-stack payments & invoicing repository spanning API contracts, Express charge validation, multi-currency rounding, React checkout UX, QA regression tests, and DevOps release automation.',
  difficulty: 'INTERMEDIATE',
  tech_stack: 'TypeScript • Express 5 • React 19 • SQLite • YAML CI',
  files: [
    {
      file_path: 'docs/api-spec.md',
      language: 'markdown',
      role_scope: 'PLANNING',
      content: `# Acme Billing Portal v2 — API & Release Contract

## 1. Charge Endpoint: POST /api/v2/charges
- Request Body: \`{ amount: number, currency: string, idempotencyKey: string }\`
- Validation Rules:
  - \`amount\` MUST be a positive finite integer in minor units (\`amount > 0\`). Reject \`amount <= 0\` with **HTTP 400**.
  - Zero-decimal currencies (\`JPY\`, \`KRW\`, \`VND\`) MUST NOT be multiplied by \`100\`.
  - Reuse of an \`idempotencyKey\` with a mismatched payload MUST return **HTTP 409**.

## 2. Deprecation Cleanup
- \`GET /api/v1/legacy-status\` in \`server/routes/payments.ts\` is deprecated and unused.
- Remove the legacy route completely before the v2.4.0 production cutover.

## 3. Frontend & Verification Flags
- \`CheckoutForm.tsx\` MUST render inline \`role="alert"\` error messages and lock submit while in flight.
- Staging Smoke Flag: \`SPR{billing_v2_release_ready}\`
`,
    },
    {
      file_path: 'server/routes/payments.ts',
      language: 'typescript',
      role_scope: 'BACKEND_DEV',
      content: `import { Router } from 'express';
import { toMinorUnits, calculateInvoiceTax } from '../services/currency';

const router = Router();

export interface ChargeRequestBody {
  amount: number;
  currency: string;
  idempotencyKey?: string;
}

// DEPRECATED AUDIT TARGET: Unused v1 endpoint — remove GET /api/v1/legacy-status before release
router.get('/api/v1/legacy-status', (_req, res) => {
  res.json({ status: 'ok', version: 'v1-deprecated' });
});

router.post('/api/v2/charges', (req, res) => {
  const body = (req.body || {}) as ChargeRequestBody;

  // BUG: Negative or zero amounts (amount <= 0) currently slip past and charge invalid totals!
  if (typeof body.amount !== 'number' || Number.isNaN(body.amount)) {
    return res.status(400).json({ error: 'Amount must be a valid number' });
  }

  const currency = (body.currency || 'USD').toUpperCase();
  const minorUnits = toMinorUnits(body.amount, currency);
  const summary = calculateInvoiceTax([{ amount: body.amount, taxRate: 0.0825 }], currency);

  return res.status(201).json({
    charged: true,
    currency,
    minorUnits,
    summary,
    verificationFlag: 'SPR{payments_v2_validated}',
  });
});

export default router;
`,
    },
    {
      file_path: 'server/services/currency.ts',
      language: 'typescript',
      role_scope: 'BACKEND_DEV',
      content: `// Shared Currency & Tax Rounding Service
// BUG: Multiplying JPY by 100 inflates zero-decimal totals by 100x!
export function toMinorUnits(amount: number, currency: string): number {
  return Math.round(amount * 100);
}

export function roundHalfEven(value: number): number {
  // TODO: Implement IEEE 754 round-half-to-even for fractional .5 boundaries
  return Math.round(value);
}

export function calculateInvoiceTax(
  lines: { amount: number; taxRate: number }[],
  currency: string
) {
  const subtotalMinor = lines.reduce((sum, l) => sum + toMinorUnits(l.amount, currency), 0);
  const taxMinor = lines.reduce(
    (sum, l) => sum + roundHalfEven(toMinorUnits(l.amount, currency) * l.taxRate),
    0
  );
  return {
    subtotalMinor,
    taxMinor,
    totalMinor: subtotalMinor + taxMinor,
  };
}
`,
    },
    {
      file_path: 'src/components/CheckoutForm.tsx',
      language: 'typescript',
      role_scope: 'FRONTEND_DEV',
      content: `import React, { useState } from 'react';

export interface CheckoutFormProps {
  amount: number;
  currency: string;
  onCharge: (payload: { amount: number; currency: string; coupon?: string }) => Promise<void>;
}

export function CheckoutForm({ amount, currency, onCharge }: CheckoutFormProps) {
  const [coupon, setCoupon] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onCharge({ amount, currency, coupon: coupon || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment declined. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  // BUG: Error banner is not rendered and Submit button is never disabled while submitting!
  return (
    <form onSubmit={handleSubmit} className="space-y-3 p-4 border rounded">
      <input
        type="text"
        value={coupon}
        onChange={(e) => setCoupon(e.target.value)}
        placeholder="Promo code"
      />
      <button type="submit">
        Pay {amount} {currency}
      </button>
    </form>
  );
}
`,
    },
    {
      file_path: 'tests/payments.test.ts',
      language: 'typescript',
      role_scope: 'QA_ENGINEER',
      content: `import assert from 'node:assert/strict';
import { toMinorUnits, roundHalfEven } from '../server/services/currency';

// QA Regression Suite Outline — Edge Cases
export function runPaymentsRegressionAssertions() {
  // 1. Negative & zero amounts MUST fail validation with HTTP 400
  const invalidAmounts = [0, -10, -0.01];
  for (const amt of invalidAmounts) {
    assert.ok(amt <= 0, 'Negative/zero charge should be rejected with HTTP 400');
  }

  // 2. Zero-decimal currency check: JPY 1000 must stay 1000 (currently fails: returns 100000)
  assert.equal(toMinorUnits(1000, 'JPY'), 1000);

  // 3. Round-half-to-even boundary check: 2.5 -> 2, 3.5 -> 4
  assert.equal(roundHalfEven(2.5), 2);
  assert.equal(roundHalfEven(3.5), 4);
}
`,
    },
    {
      file_path: 'deploy/release.yml',
      language: 'yaml',
      role_scope: 'DEVOPS_ENGINEER',
      content: `service: acme-billing-portal
version: v2.4.0
environment: production

pre_deploy_checks:
  - id: ci_green
    description: All unit and QA regression tests pass on PR snapshot
    required: true
  - id: legacy_endpoint_removed
    description: Confirm GET /api/v1/legacy-status is removed from server/routes/payments.ts
    required: true
  - id: env_secrets_verified
    description: STRIPE_WEBHOOK_SECRET and SPRINTSIM_SECRET present in production vault
    required: true

rollback:
  previous_tag: v2.3.9
  smoke_flag: SPR{billing_v2_release_ready}
`,
    },
  ],
  seed_tickets: [
    {
      title: 'Validate Positive Charge Amounts & Remove Legacy Endpoint',
      user_story:
        'As a payments engineer, I need POST /api/v2/charges to reject amount <= 0 with HTTP 400 and remove the deprecated GET /api/v1/legacy-status endpoint.',
      acceptance_criteria:
        '- Reject amount <= 0 with HTTP 400\n- Remove deprecated GET /api/v1/legacy-status route\n- Preserve valid charge 201 JSON response',
      priority: 'HIGH',
      role_track: 'BACKEND_DEV',
      target_files: ['server/routes/payments.ts', 'docs/api-spec.md'],
    },
    {
      title: 'Fix Zero-Decimal JPY Currency Rounding & Half-Even Tax',
      user_story:
        'As a billing engine, I need toMinorUnits() to preserve zero-decimal currencies like JPY and roundHalfEven() to follow IEEE 754 banker rounding.',
      acceptance_criteria:
        '- Keep JPY amounts unscaled (1000 JPY -> 1000)\n- Implement roundHalfEven() for .5 boundaries\n- Pass tests/payments.test.ts assertions',
      priority: 'HIGH',
      role_track: 'BACKEND_DEV',
      target_files: ['server/services/currency.ts', 'tests/payments.test.ts'],
    },
    {
      title: 'Add Error Alert Banner & In-Flight Lock to CheckoutForm',
      user_story:
        'As a customer, I need CheckoutForm to display accessible error messages and disable the Pay button while a charge is processing.',
      acceptance_criteria:
        '- Render inline error banner with role="alert"\n- Disable submit button while submitting is true\n- Preserve promo code across retries',
      priority: 'MEDIUM',
      role_track: 'FRONTEND_DEV',
      target_files: ['src/components/CheckoutForm.tsx'],
    },
  ],
};

export function seedBlueprints(db: DatabaseSync): void {
  const bp = BILLING_PORTAL_BLUEPRINT;
  db.prepare(
    `INSERT OR IGNORE INTO project_blueprints (id, slug, title, description, difficulty, tech_stack, files_json, seed_tickets_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    bp.id,
    bp.slug,
    bp.title,
    bp.description,
    bp.difficulty,
    bp.tech_stack,
    JSON.stringify(bp.files),
    JSON.stringify(bp.seed_tickets)
  );
}

export function seedRoomFilesFromBlueprint(
  db: DatabaseSync,
  roomId: string,
  blueprintIdOrSlug: string,
  actorId?: string | null
): { seeded: boolean; blueprint: BlueprintSpec | null } {
  const row = db
    .prepare('SELECT * FROM project_blueprints WHERE id = ? OR slug = ?')
    .get(blueprintIdOrSlug, blueprintIdOrSlug) as
    | {
        id: string;
        slug: string;
        title: string;
        description: string;
        difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
        tech_stack: string;
        files_json: string;
        seed_tickets_json: string;
      }
    | undefined;

  if (!row) return { seeded: false, blueprint: null };

  const files = JSON.parse(row.files_json) as BlueprintFileSpec[];
  const tickets = JSON.parse(row.seed_tickets_json) as BlueprintTicketSpec[];
  const now = new Date().toISOString();

  const ins = db.prepare(
    `INSERT OR IGNORE INTO room_files (id, room_id, file_path, language, role_scope, baseline_content, current_content, last_edited_by, last_edited_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const f of files) {
    ins.run(
      `rf_${crypto.randomUUID().slice(0, 10)}`,
      roomId,
      f.file_path,
      f.language,
      f.role_scope,
      f.content,
      f.content,
      actorId || null,
      now
    );
  }

  return {
    seeded: true,
    blueprint: {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      difficulty: row.difficulty,
      tech_stack: row.tech_stack,
      files,
      seed_tickets: tickets,
    },
  };
}

export function ensureDemoRoomBlueprintBackfill(db: DatabaseSync): void {
  seedBlueprints(db);
  const demoRoom = db
    .prepare('SELECT id, blueprint_id, mentor_id FROM rooms WHERE id = ?')
    .get('room_acme_billing') as { id: string; blueprint_id: string | null; mentor_id: string } | undefined;

  if (!demoRoom) return;
  if (!demoRoom.blueprint_id) {
    db.prepare('UPDATE rooms SET blueprint_id = ? WHERE id = ?').run(BILLING_PORTAL_BLUEPRINT.id, demoRoom.id);
  }

  const fileCnt = (
    db.prepare('SELECT COUNT(*) as cnt FROM room_files WHERE room_id = ?').get(demoRoom.id) as { cnt: number }
  ).cnt;

  if (fileCnt === 0) {
    seedRoomFilesFromBlueprint(db, demoRoom.id, BILLING_PORTAL_BLUEPRINT.id, demoRoom.mentor_id);
  }

  // Map seeded ACM204 tickets to realistic target_files if not mapped yet
  const targetMap: Record<string, string[]> = {
    tkt_101: ['server/routes/payments.ts', 'docs/api-spec.md'],
    tkt_102: ['deploy/release.yml', 'server/services/currency.ts'],
    tkt_103: ['server/routes/payments.ts', 'tests/payments.test.ts'],
    tkt_104: ['src/components/CheckoutForm.tsx'],
    tkt_105: ['server/services/currency.ts', 'tests/payments.test.ts'],
    tkt_106: ['server/routes/payments.ts', 'docs/api-spec.md'],
  };

  for (const [ticketId, targetFiles] of Object.entries(targetMap)) {
    db.prepare('UPDATE tickets SET target_files_json = ? WHERE id = ? AND target_files_json IS NULL').run(
      JSON.stringify(targetFiles),
      ticketId
    );
  }
}
