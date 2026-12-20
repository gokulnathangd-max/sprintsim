import type { DatabaseSync } from 'node:sqlite';

export interface ValidationRule {
  type: 'BRIEFING_ACK' | 'FLAG' | 'PR_URL' | 'REVIEW_COMMENT' | 'BUG_REPORT';
  acceptedFlags?: string[];
  requiredKeywords?: string[];
  minLines?: number;
  minLength?: number;
}

interface GuidedTaskSeed {
  id: string;
  taskNumber: number;
  title: string;
  taskType: 'BRIEFING' | 'PR_SUBMISSION' | 'BUG_REPORT' | 'REVIEW_COMMENT' | 'FLAG_CHECK';
  instructions: string;
  artifactSnippet: string | null;
  promptLabel: string;
  hint: string;
  validationRule: ValidationRule;
  xpReward: number;
}

interface GuidedRoomSeed {
  id: string;
  title: string;
  companyName: string;
  role: string;
  scenarioSummary: string;
  xpReward: number;
  sortOrder: number;
  tasks: GuidedTaskSeed[];
}

interface LearningPathSeed {
  id: string;
  slug: string;
  title: string;
  role: string;
  description: string;
  difficulty: string;
  estimatedMinutes: number;
  sortOrder: number;
  rooms: GuidedRoomSeed[];
}

export const LEARNING_PATHS_SEED: LearningPathSeed[] = [
  {
    id: 'path_backend',
    slug: 'backend-engineer',
    title: 'Backend Engineer Path',
    role: 'BACKEND_DEV',
    description:
      'Master API contracts, idempotent error handling, PR hygiene, and resolving Code Review & QA rejections without breaking production.',
    difficulty: 'Foundational',
    estimatedMinutes: 45,
    sortOrder: 1,
    rooms: [
      {
        id: 'gr_backend_1',
        title: 'FinTech Corp Checkout Incident: Idempotency & Error Contracts',
        companyName: 'FinTech Corp',
        role: 'BACKEND_DEV',
        scenarioSummary:
          'Production checkout retries are double-charging users during mobile network drops. Stabilize POST /v2/charges using strict API contracts and HTTP semantics.',
        xpReward: 250,
        sortOrder: 1,
        tasks: [
          {
            id: 'gt_be1_1',
            taskNumber: 1,
            title: 'Task 1: Incident Briefing & SLA Context',
            taskType: 'BRIEFING',
            instructions:
              'You just joined FinTech Corp as a Backend Engineer. Last night, 14 customers were charged twice when their mobile app retried POST /v2/charges after a 504 gateway timeout. Your Tech Lead assigned you ticket FIN-204 to enforce idempotency keys and strict HTTP conflict responses.',
            artifactSnippet:
              'INCIDENT BRIEF [SEV-2]\nService: checkout-api\nEndpoint: POST /v2/charges\nSymptom: Client retries with identical payload create duplicate ledger rows.\nContract Requirement: Return HTTP 409 Conflict if an Idempotency-Key is reused with a different request body.',
            promptLabel: 'Acknowledge the incident briefing and state the target HTTP status code required for mismatched payload retries.',
            hint: 'Enter the HTTP status code mentioned in the contract requirement (409).',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['409'] },
            xpReward: 40,
          },
          {
            id: 'gt_be1_2',
            taskNumber: 2,
            title: 'Task 2: Inspect the Broken Handler & Capture the Defect Flag',
            taskType: 'FLAG_CHECK',
            instructions:
              'Inspect the production handler snippet below. Identify the exact bug causing mismatched payloads to silently return the cached response instead of rejecting with HTTP 409.',
            artifactSnippet: `// src/routes/charges.ts
app.post('/v2/charges', async (req, res) => {
  const key = req.header('Idempotency-Key');
  const existing = await db.findByKey(key);
  if (existing) {
    // BUG_FLAG: SPR{missing_payload_hash_check}
    return res.status(200).json(existing.response);
  }
  const charge = await ledger.charge(req.body);
  return res.status(201).json(charge);
});`,
            promptLabel: 'Submit the verification flag found after diagnosing the handler defect.',
            hint: 'Look at the SPR{...} verification flag inside the code comment.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{missing_payload_hash_check}'] },
            xpReward: 50,
          },
          {
            id: 'gt_be1_3',
            taskNumber: 3,
            title: 'Task 3: Submit Pull Request with 2-Line Change Summary',
            taskType: 'PR_SUBMISSION',
            instructions:
              'Prepare your fix for Code Review. Provide a valid Pull Request URL and a crisp 2-line change summary covering both what changed and how edge cases were tested.',
            artifactSnippet:
              'PR Checklist:\n1. Compute SHA-256 hash of canonical request body\n2. Compare against stored payload_hash; return HTTP 409 on mismatch\n3. Add integration test for concurrent duplicate retries',
            promptLabel: 'Submit PR URL + 2-Line Change Summary',
            hint: 'Use a valid https:// PR link and at least 2 separate lines summarizing the fix and tests.',
            validationRule: { type: 'PR_URL', minLines: 2 },
            xpReward: 60,
          },
          {
            id: 'gt_be1_4',
            taskNumber: 4,
            title: 'Task 4: Respond to QA Rejection (Zero-Decimal Currencies)',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'QA rejected your PR: "When currency=JPY and amount=1000, the rounding helper multiplied by 100 and charged ¥100,000." Write your developer response explaining the integer minor-unit fix and regression test you added.',
            artifactSnippet:
              'QA BUG-881:\nSteps: POST /v2/charges { "amount": 1000, "currency": "JPY" }\nExpected: 1000 minor units\nActual: 100000 charged due to unconditional * 100 conversion.',
            promptLabel: 'Submit your remediation summary addressing JPY zero-decimal handling.',
            hint: 'Reference zero-decimal / JPY minor-unit handling and regression testing in your response.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['jpy'], minLength: 20 },
            xpReward: 50,
          },
          {
            id: 'gt_be1_5',
            taskNumber: 5,
            title: 'Task 5: Confirm Staging Release Verification Flag',
            taskType: 'FLAG_CHECK',
            instructions:
              'DevOps staged your fix in `staging-us-east` and ran the smoke suite. Inspect the smoke output below and submit the release confirmation flag to close the room.',
            artifactSnippet:
              '[smoke-suite] POST /v2/charges duplicate same-body -> 200 OK (cached)\n[smoke-suite] POST /v2/charges same-key diff-body -> 409 Conflict\n[smoke-suite] POST /v2/charges JPY=1000 -> 201 Created (1000 minor units)\nRELEASE_VERIFICATION_FLAG=SPR{idempotency_409_verified}',
            promptLabel: 'Enter the Release Verification Flag from the staging smoke output.',
            hint: 'Copy the SPR{...} flag printed on the final line of the smoke output.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{idempotency_409_verified}'] },
            xpReward: 50,
          },
        ],
      },
      {
        id: 'gr_backend_2',
        title: 'Zero-Downtime Schema Migration & Pagination Contract',
        companyName: 'FinTech Corp',
        role: 'BACKEND_DEV',
        scenarioSummary:
          'Enterprise customers time out loading /v2/audit-logs. Replace OFFSET pagination with cursor-based pagination and backward-compatible API fields.',
        xpReward: 250,
        sortOrder: 2,
        tasks: [
          {
            id: 'gt_be2_1',
            taskNumber: 1,
            title: 'Task 1: Briefing — Why OFFSET Fails at 10M Rows',
            taskType: 'BRIEFING',
            instructions:
              'FinTech Corp enterprise tenants have 10M+ audit rows. `OFFSET 500000` causes full index scans taking 4.8 seconds. You must migrate GET /v2/audit-logs to keyset cursor pagination without breaking existing clients.',
            artifactSnippet:
              'API Contract:\nGET /v2/audit-logs?cursor=<id>&limit=50\nResponse: { "items": [...], "nextCursor": "aud_9821" }',
            promptLabel: 'Acknowledge the briefing and name the pagination pattern replacing OFFSET.',
            hint: 'Mention cursor or keyset pagination.',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['cursor'] },
            xpReward: 40,
          },
          {
            id: 'gt_be2_2',
            taskNumber: 2,
            title: 'Task 2: Spot the SQL Performance Trap',
            taskType: 'FLAG_CHECK',
            instructions:
              'Review the query plan output below and extract the verification flag identifying why the query still performs a sequential scan.',
            artifactSnippet:
              'EXPLAIN QUERY PLAN SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50;\n-- SCAN audit_logs (missing composite index on tenant_id, created_at)\n-- DEFECT_FLAG: SPR{missing_composite_index}',
            promptLabel: 'Submit the defect flag from the query plan.',
            hint: 'Submit the SPR{...} flag shown in the EXPLAIN comment.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{missing_composite_index}'] },
            xpReward: 50,
          },
          {
            id: 'gt_be2_3',
            taskNumber: 3,
            title: 'Task 3: Submit Cursor API PR',
            taskType: 'PR_SUBMISSION',
            instructions:
              'Submit your Pull Request implementing the composite index and keyset cursor endpoint with a 2-line change summary.',
            artifactSnippet:
              'Checklist:\n- Added concurrent index idx_audit_tenant_created\n- Clamped limit parameter between 1 and 100',
            promptLabel: 'Submit PR URL + 2-Line Change Summary',
            hint: 'Provide a valid https:// URL and at least 2 lines in the summary.',
            validationRule: { type: 'PR_URL', minLines: 2 },
            xpReward: 60,
          },
          {
            id: 'gt_be2_4',
            taskNumber: 4,
            title: 'Task 4: Address Tech Lead Limit Validation Comment',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'Your Tech Lead asked: "What happens if a client passes limit=999999 or a malformed cursor?" Write your review reply detailing how invalid inputs are clamped or rejected with HTTP 400.',
            artifactSnippet:
              'Tech Lead Comment on src/routes/audit.ts:\n"Unbounded limit allows memory exhaustion. Enforce max=100 and return 400 on malformed cursor."',
            promptLabel: 'Write your reply explaining limit clamping and HTTP 400 validation.',
            hint: 'Mention clamping to 100 and returning HTTP 400.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['100', '400'], minLength: 20 },
            xpReward: 50,
          },
          {
            id: 'gt_be2_5',
            taskNumber: 5,
            title: 'Task 5: Confirm Benchmark Verification Flag',
            taskType: 'FLAG_CHECK',
            instructions:
              'Load testing in staging verified p95 latency dropped from 4,800ms to 18ms. Enter the benchmark flag below.',
            artifactSnippet:
              '[k6] GET /v2/audit-logs?limit=50 p95=18.4ms errors=0%\nVERIFY_FLAG=SPR{cursor_p95_18ms}',
            promptLabel: 'Enter the Benchmark Verification Flag.',
            hint: 'Copy SPR{cursor_p95_18ms} from the k6 report.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{cursor_p95_18ms}'] },
            xpReward: 50,
          },
        ],
      },
    ],
  },
  {
    id: 'path_qa',
    slug: 'qa-testing',
    title: 'QA & Testing Path',
    role: 'QA_ENGINEER',
    description:
      'Learn how corporate QA engineers dissect Acceptance Criteria, reproduce subtle edge cases, and write actionable bug reports that save production.',
    difficulty: 'Foundational',
    estimatedMinutes: 40,
    sortOrder: 2,
    rooms: [
      {
        id: 'gr_qa_1',
        title: 'Payments Regression Audit: Catching Edge-Case Failures',
        companyName: 'PayGrid Labs',
        role: 'QA_ENGINEER',
        scenarioSummary:
          'A developer submitted a multi-currency CSV export and coupon discount fix for QA Testing. Verify acceptance criteria and catch the hidden failure before release.',
        xpReward: 250,
        sortOrder: 1,
        tasks: [
          {
            id: 'gt_qa1_1',
            taskNumber: 1,
            title: 'Task 1: QA Briefing & Acceptance Criteria Review',
            taskType: 'BRIEFING',
            instructions:
              'You are the QA Engineer at PayGrid Labs. Never rubber-stamp "looks good to me." Your mission is to verify every Acceptance Criterion line-by-line against test fixtures before staging.',
            artifactSnippet:
              'TICKET PAY-310 Acceptance Criteria:\n1. CSV exports must neutralize formula injection (=, +, -, @)\n2. Coupons cannot discount an order below $0.00\n3. Expired coupons must return HTTP 422',
            promptLabel: 'Acknowledge the QA briefing and list the prefix characters that must be neutralized in CSV exports.',
            hint: 'Mention formula injection or =, +, -, @.',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['='] },
            xpReward: 40,
          },
          {
            id: 'gt_qa1_2',
            taskNumber: 2,
            title: 'Task 2: Execute Boundary Test & Capture Defect Flag',
            taskType: 'FLAG_CHECK',
            instructions:
              'You ran the test fixture below against the staging build. Inspect the actual API response and capture the defect flag.',
            artifactSnippet:
              'TEST CASE: Apply $50 coupon SAVE50 to a $30 cart\nRequest: POST /api/checkout/preview { "cartTotalCents": 3000, "coupon": "SAVE50" }\nActual Response: { "finalTotalCents": -2000, "status": "READY" }\nQA_DEFECT_FLAG=SPR{negative_cart_total}',
            promptLabel: 'Submit the defect flag revealed by the boundary test.',
            hint: 'Copy the SPR{...} flag from the test output.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{negative_cart_total}'] },
            xpReward: 50,
          },
          {
            id: 'gt_qa1_3',
            taskNumber: 3,
            title: 'Task 3: File a Structured QA Bug Rejection',
            taskType: 'BUG_REPORT',
            instructions:
              'Reject the ticket back to In Progress by filing a crisp bug report with exact Steps to Reproduce and Expected vs. Actual Behavior.',
            artifactSnippet:
              'Good QA bug reports never say "coupons broken." They state exact inputs, expected clamp ($0.00 / 0 cents), and actual (-2000 cents).',
            promptLabel: 'Submit Steps to Reproduce + Expected vs. Actual Behavior',
            hint: 'Include SAVE50 or $30/$50 in Steps to Reproduce, and state Expected 0 vs Actual -2000.',
            validationRule: { type: 'BUG_REPORT', requiredKeywords: ['0', '-2000'] },
            xpReward: 60,
          },
          {
            id: 'gt_qa1_4',
            taskNumber: 4,
            title: 'Task 4: Verify CSV Formula Injection Escape',
            taskType: 'FLAG_CHECK',
            instructions:
              'The developer pushed a fix. Inspect the exported CSV output for a user named `=CMD()` and extract the verification flag.',
            artifactSnippet:
              'Raw customer name: =CMD("calc")\nExported CSV cell: "\'=CMD(""calc"")"\nResult: Neutralized with leading single quote.\nCSV_PASS_FLAG=SPR{csv_injection_escaped}',
            promptLabel: 'Enter the CSV verification flag.',
            hint: 'Copy SPR{csv_injection_escaped}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{csv_injection_escaped}'] },
            xpReward: 50,
          },
          {
            id: 'gt_qa1_5',
            taskNumber: 5,
            title: 'Task 5: Sign Off Regression Suite',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'All 3 Acceptance Criteria now pass. Write your final QA Pass sign-off note summarizing verified edge cases for DevOps.',
            artifactSnippet:
              'Checks Passed:\n- Negative total clamped to 0 cents\n- Expired coupon returns 422\n- Formula injection neutralized',
            promptLabel: 'Submit your QA Pass sign-off note for DevOps.',
            hint: 'Summarize the passed checks (e.g. clamp to 0, 422, CSV).',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['pass'], minLength: 15 },
            xpReward: 50,
          },
        ],
      },
      {
        id: 'gr_qa_2',
        title: 'Auth & Role-Boundary Security Testing',
        companyName: 'PayGrid Labs',
        role: 'QA_ENGINEER',
        scenarioSummary:
          'Verify that privilege boundaries hold under direct API calls—not just hidden frontend buttons.',
        xpReward: 250,
        sortOrder: 2,
        tasks: [
          {
            id: 'gt_qa2_1',
            taskNumber: 1,
            title: 'Task 1: Briefing — Testing Behind the UI',
            taskType: 'BRIEFING',
            instructions:
              'Hidden UI buttons are never real security. As QA Engineer, you test direct HTTP POST requests with unauthorized user cookies to confirm the backend enforces HTTP 403 Forbidden.',
            artifactSnippet:
              'Target Endpoint: POST /api/tickets/104/approve\nExpected for Student Dev cookie: HTTP 403 Forbidden',
            promptLabel: 'Acknowledge the briefing and state the expected HTTP status code for unauthorized API calls.',
            hint: 'Mention 403.',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['403'] },
            xpReward: 40,
          },
          {
            id: 'gt_qa2_2',
            taskNumber: 2,
            title: 'Task 2: Catch the Missing Server Check',
            taskType: 'FLAG_CHECK',
            instructions:
              'You sent a curl request as the PR author after they rotated to Tech Lead. Inspect the response and capture the security defect flag.',
            artifactSnippet:
              'curl -X POST /api/tickets/104/approve -H "Cookie: user=author_turned_lead"\nHTTP/1.1 200 OK { "stage": "QA_TESTING" }\n-- Missing original_author_id !== actor.id check!\nSEC_FLAG=SPR{self_approval_bypass}',
            promptLabel: 'Submit the security defect flag.',
            hint: 'Copy SPR{self_approval_bypass}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{self_approval_bypass}'] },
            xpReward: 50,
          },
          {
            id: 'gt_qa2_3',
            taskNumber: 3,
            title: 'Task 3: File Security Bug Report',
            taskType: 'BUG_REPORT',
            instructions:
              'File a structured bug rejection detailing how an author who rotated to Tech Lead can self-approve via direct API POST.',
            artifactSnippet:
              'Include exact endpoint, actor state (rotated Tech Lead / original author), and Expected 403 vs Actual 200.',
            promptLabel: 'Submit Steps to Reproduce + Expected vs. Actual Behavior',
            hint: 'Mention 403 vs 200 and original author / self-approval.',
            validationRule: { type: 'BUG_REPORT', requiredKeywords: ['403', '200'] },
            xpReward: 60,
          },
          {
            id: 'gt_qa2_4',
            taskNumber: 4,
            title: 'Task 4: Re-Test Patched Gate',
            taskType: 'FLAG_CHECK',
            instructions:
              'After the backend patch landed, re-run the API probe and submit the pass flag.',
            artifactSnippet:
              'curl -X POST /api/tickets/104/approve -H "Cookie: user=author_turned_lead"\nHTTP/1.1 403 Forbidden { "error": "Self-approval blocked" }\nGATE_FLAG=SPR{auth_gate_403_enforced}',
            promptLabel: 'Submit the verified gate flag.',
            hint: 'Copy SPR{auth_gate_403_enforced}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{auth_gate_403_enforced}'] },
            xpReward: 50,
          },
          {
            id: 'gt_qa2_5',
            taskNumber: 5,
            title: 'Task 5: Confirm Release Readiness',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'Write your QA approval note confirming server-side enforcement is verified.',
            artifactSnippet: 'Verified: 403 enforced for non-Tech-Lead and original authors.',
            promptLabel: 'Submit your QA sign-off note.',
            hint: 'Confirm 403 enforcement verified.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['403'], minLength: 15 },
            xpReward: 50,
          },
        ],
      },
    ],
  },
  {
    id: 'path_tech_lead',
    slug: 'tech-lead-reviewer',
    title: 'Tech Lead / Reviewer Path',
    role: 'TECH_LEAD',
    description:
      'Sharpen architectural judgment: spot hidden security vulnerabilities, N+1 queries, and race conditions in Pull Requests and write constructive review feedback.',
    difficulty: 'Intermediate',
    estimatedMinutes: 45,
    sortOrder: 3,
    rooms: [
      {
        id: 'gr_tl_1',
        title: 'Security & Concurrency PR Audit',
        companyName: 'MedVault Cloud',
        role: 'TECH_LEAD',
        scenarioSummary:
          'Two junior engineers submitted PRs before the Friday freeze. Spot the hidden SQL injection and TOCTOU race condition before approving to QA.',
        xpReward: 300,
        sortOrder: 1,
        tasks: [
          {
            id: 'gt_tl1_1',
            taskNumber: 1,
            title: 'Task 1: Tech Lead Briefing — Quality & Security Gate',
            taskType: 'BRIEFING',
            instructions:
              'As Tech Lead at MedVault Cloud, you are the last line of defense before code reaches QA. Never approve a PR just because tests pass if it introduces injection flaws or race conditions.',
            artifactSnippet:
              'Review Standards:\n1. Zero string-interpolated SQL\n2. Atomic state transitions for balance/inventory updates\n3. Constructive, specific Request Changes comments',
            promptLabel: 'Acknowledge the Tech Lead review standard.',
            hint: 'Mention SQL or atomic transactions.',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['sql'] },
            xpReward: 40,
          },
          {
            id: 'gt_tl1_2',
            taskNumber: 2,
            title: 'Task 2: Spot the SQL Injection in PR #118',
            taskType: 'FLAG_CHECK',
            instructions:
              'Inspect the diff in PR #118 below and capture the security flag.',
            artifactSnippet: `// PR #118: Patient Search Endpoint
app.get('/api/patients', (req, res) => {
  const q = req.query.search;
  // VULN_FLAG: SPR{sql_string_interpolation}
  const rows = db.exec(\`SELECT id, name FROM patients WHERE name LIKE '%\${q}%'\`);
  res.json({ rows });
});`,
            promptLabel: 'Submit the vulnerability flag identified in PR #118.',
            hint: 'Copy SPR{sql_string_interpolation} from the diff comment.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{sql_string_interpolation}'] },
            xpReward: 60,
          },
          {
            id: 'gt_tl1_3',
            taskNumber: 3,
            title: 'Task 3: Write Actionable "Request Changes" Review Comment',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'Write a clear, respectful Tech Lead review comment requesting parameterized queries (`?` bindings) instead of template string interpolation.',
            artifactSnippet:
              'Tip: Great review comments explain WHY it is unsafe and show the exact parameterized fix.',
            promptLabel: 'Submit your Code Review comment requesting parameterized SQL.',
            hint: 'Mention parameterized queries or prepared statement bindings.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['parameter'], minLength: 20 },
            xpReward: 60,
          },
          {
            id: 'gt_tl1_4',
            taskNumber: 4,
            title: 'Task 4: Spot the Race Condition in Wallet Debit PR #121',
            taskType: 'FLAG_CHECK',
            instructions:
              'Inspect PR #121 for concurrent request safety and extract the concurrency defect flag.',
            artifactSnippet: `// PR #121: Wallet Debit
const wallet = await db.get('SELECT balance FROM wallets WHERE id = ?', [id]);
if (wallet.balance >= amount) {
  // RACE_FLAG: SPR{toctou_non_atomic_debit}
  await db.run('UPDATE wallets SET balance = ? WHERE id = ?', [wallet.balance - amount, id]);
}`,
            promptLabel: 'Submit the race condition flag in PR #121.',
            hint: 'Copy SPR{toctou_non_atomic_debit}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{toctou_non_atomic_debit}'] },
            xpReward: 70,
          },
          {
            id: 'gt_tl1_5',
            taskNumber: 5,
            title: 'Task 5: Approve Corrected Atomic PR',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'The author updated PR #121 to `UPDATE wallets SET balance = balance - ? WHERE id = ? AND balance >= ?`. Write your brief approval note to advance the PR to QA.',
            artifactSnippet:
              'Updated diff uses single atomic SQL UPDATE with balance >= ? guard.',
            promptLabel: 'Write your Tech Lead approval comment.',
            hint: 'Confirm the atomic update guard looks good to advance to QA.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['atomic'], minLength: 15 },
            xpReward: 70,
          },
        ],
      },
      {
        id: 'gr_tl_2',
        title: 'N+1 Query Elimination & Unblocking Stalled Reviews',
        companyName: 'MedVault Cloud',
        role: 'TECH_LEAD',
        scenarioSummary:
          'Diagnose an N+1 query bottleneck in a dashboard PR and enforce clean separation of concerns.',
        xpReward: 250,
        sortOrder: 2,
        tasks: [
          {
            id: 'gt_tl2_1',
            taskNumber: 1,
            title: 'Task 1: Briefing — Review SLA & Performance',
            taskType: 'BRIEFING',
            instructions:
              'Reviews sitting > 24h stall the whole engineering org. Today you are reviewing a clinic summary endpoint that triggers 201 queries per page load.',
            artifactSnippet: 'Target SLA: < 24h review turnaround; <= 2 SQL queries per list endpoint.',
            promptLabel: 'Acknowledge the review SLA and performance target.',
            hint: 'Mention N+1 or query limit / 24h.',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['query'] },
            xpReward: 40,
          },
          {
            id: 'gt_tl2_2',
            taskNumber: 2,
            title: 'Task 2: Identify the N+1 Loop',
            taskType: 'FLAG_CHECK',
            instructions:
              'Inspect the loop in PR #129 and submit the defect flag.',
            artifactSnippet: `const clinics = await db.all('SELECT * FROM clinics LIMIT 200');
for (const c of clinics) {
  // PERF_FLAG: SPR{n_plus_one_loop}
  c.doctors = await db.all('SELECT * FROM doctors WHERE clinic_id = ?', [c.id]);
}`,
            promptLabel: 'Submit the performance defect flag.',
            hint: 'Copy SPR{n_plus_one_loop}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{n_plus_one_loop}'] },
            xpReward: 50,
          },
          {
            id: 'gt_tl2_3',
            taskNumber: 3,
            title: 'Task 3: Suggest Batching Fix in Review Comment',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'Request changes recommending a SQL `JOIN` or batched `WHERE clinic_id IN (...)` query.',
            artifactSnippet: 'Actionable feedback speeds up junior engineers and avoids back-and-forth.',
            promptLabel: 'Write your review comment suggesting JOIN or IN batching.',
            hint: 'Mention JOIN or IN batching.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['join'], minLength: 15 },
            xpReward: 60,
          },
          {
            id: 'gt_tl2_4',
            taskNumber: 4,
            title: 'Task 4: Verify Query Count Reduced',
            taskType: 'FLAG_CHECK',
            instructions:
              'Inspect the profiler trace after the fix and submit the verification flag.',
            artifactSnippet:
              '[profiler] GET /api/clinics -> 2 queries total (14ms)\nPERF_PASS=SPR{batched_2_queries}',
            promptLabel: 'Enter the profiler verification flag.',
            hint: 'Copy SPR{batched_2_queries}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{batched_2_queries}'] },
            xpReward: 50,
          },
          {
            id: 'gt_tl2_5',
            taskNumber: 5,
            title: 'Task 5: Approve & Unblock for QA',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'Confirm the PR meets performance standards and approve to QA Testing.',
            artifactSnippet: 'Queries reduced from 201 -> 2.',
            promptLabel: 'Submit final Tech Lead approval note.',
            hint: 'Confirm approved for QA.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['qa'], minLength: 12 },
            xpReward: 50,
          },
        ],
      },
    ],
  },
  {
    id: 'path_devops',
    slug: 'devops-release',
    title: 'DevOps & Release Path',
    role: 'DEVOPS_ENGINEER',
    description:
      'Own production reliability: verify CI/CD gates, catch staging/prod config drift, and execute calm hotfix rollbacks under incident pressure.',
    difficulty: 'Intermediate',
    estimatedMinutes: 40,
    sortOrder: 4,
    rooms: [
      {
        id: 'gr_do_1',
        title: 'CI/CD Gates & Staging vs. Prod Parity',
        companyName: 'Atlas Logistics',
        role: 'DEVOPS_ENGINEER',
        scenarioSummary:
          'A QA-passed release is staged in Ready for Release, but CI telemetry reveals a missing environment variable and failing migration dry-run.',
        xpReward: 250,
        sortOrder: 1,
        tasks: [
          {
            id: 'gt_do1_1',
            taskNumber: 1,
            title: 'Task 1: Release Engineering Briefing',
            taskType: 'BRIEFING',
            instructions:
              'Welcome to Atlas Logistics. As DevOps Engineer, you hold the final production lock. Passing QA in staging does not guarantee production environment parity—never deploy with failing CI or missing secrets.',
            artifactSnippet:
              'Release Gate Checklist:\n1. CI suite green on release SHA\n2. Production env vars & secrets verified\n3. Rollback plan tested',
            promptLabel: 'Acknowledge the release briefing and name the 3rd gate requirement.',
            hint: 'Mention rollback.',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['rollback'] },
            xpReward: 40,
          },
          {
            id: 'gt_do1_2',
            taskNumber: 2,
            title: 'Task 2: Diagnose Staging vs. Prod Drift',
            taskType: 'FLAG_CHECK',
            instructions:
              'Inspect the pre-flight deploy log below and submit the configuration drift flag.',
            artifactSnippet:
              '[preflight] Checking prod env manifest...\n[preflight] ERROR: WEBHOOK_SIGNING_SECRET is undefined in prod (present in staging)\nDRIFT_FLAG=SPR{missing_prod_secret}',
            promptLabel: 'Enter the pre-flight drift flag.',
            hint: 'Copy SPR{missing_prod_secret}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{missing_prod_secret}'] },
            xpReward: 50,
          },
          {
            id: 'gt_do1_3',
            taskNumber: 3,
            title: 'Task 3: Verify CI Pipeline Output',
            taskType: 'FLAG_CHECK',
            instructions:
              'After rotating the secret into prod vault, inspect the CI run summary and enter the green build flag.',
            artifactSnippet:
              '[ci] test-suite: 142/142 passed\n[ci] migration-dry-run: 0 errors\n[ci] prod-env-check: OK\nCI_GREEN_FLAG=SPR{ci_142_green}',
            promptLabel: 'Submit the CI verification flag.',
            hint: 'Copy SPR{ci_142_green}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{ci_142_green}'] },
            xpReward: 50,
          },
          {
            id: 'gt_do1_4',
            taskNumber: 4,
            title: 'Task 4: Document Rollback & Release Notes',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'Write formal Release Notes including the previous stable tag (`v2.3.9`) to roll back to if error rates spike.',
            artifactSnippet: 'Previous stable image: atlas/billing:v2.3.9\nNew release image: atlas/billing:v2.4.0',
            promptLabel: 'Submit Release Notes with rollback tag v2.3.9.',
            hint: 'Include v2.3.9 and v2.4.0 in your release notes.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['v2.3.9'], minLength: 15 },
            xpReward: 60,
          },
          {
            id: 'gt_do1_5',
            taskNumber: 5,
            title: 'Task 5: Confirm Production Canary Health Flag',
            taskType: 'FLAG_CHECK',
            instructions:
              'Canary deployment is at 100% traffic with 0% 5xx errors. Enter the final production verification flag.',
            artifactSnippet:
              '[canary] 5xx_rate=0.00% p99=41ms status=HEALTHY\nPROD_SHIP_FLAG=SPR{canary_healthy_v240}',
            promptLabel: 'Enter the production health flag.',
            hint: 'Copy SPR{canary_healthy_v240}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{canary_healthy_v240}'] },
            xpReward: 50,
          },
        ],
      },
      {
        id: 'gr_do_2',
        title: 'Production Hotfix & Rollback Drill',
        companyName: 'Atlas Logistics',
        role: 'DEVOPS_ENGINEER',
        scenarioSummary:
          'A memory leak triggered OOMKills 12 minutes after deploy. Execute an immediate rollback and verify recovery.',
        xpReward: 250,
        sortOrder: 2,
        tasks: [
          {
            id: 'gt_do2_1',
            taskNumber: 1,
            title: 'Task 1: Incident Commander Briefing',
            taskType: 'BRIEFING',
            instructions:
              'Alert: `checkout-worker` pods are restarting with exit code 137 (OOMKilled) after v2.5.0 deployed. Prioritize customer recovery (rollback first, root-cause second).',
            artifactSnippet: 'Rule of Incident Command: Mitigate customer impact via rollback before debugging.',
            promptLabel: 'Acknowledge the incident briefing and state the priority action (rollback).',
            hint: 'Mention rollback.',
            validationRule: { type: 'BRIEFING_ACK', requiredKeywords: ['rollback'] },
            xpReward: 40,
          },
          {
            id: 'gt_do2_2',
            taskNumber: 2,
            title: 'Task 2: Confirm Exit Code & Culprit Commit Flag',
            taskType: 'FLAG_CHECK',
            instructions:
              'Inspect the Kubernetes event log and submit the incident flag.',
            artifactSnippet:
              'Pod checkout-worker-7f9b: State=Terminated Reason=OOMKilled ExitCode=137\nINCIDENT_FLAG=SPR{oomkilled_137_v250}',
            promptLabel: 'Submit the incident flag.',
            hint: 'Copy SPR{oomkilled_137_v250}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{oomkilled_137_v250}'] },
            xpReward: 50,
          },
          {
            id: 'gt_do2_3',
            taskNumber: 3,
            title: 'Task 3: Submit Hotfix Revert PR',
            taskType: 'PR_SUBMISSION',
            instructions:
              'Submit a revert PR URL and 2-line summary documenting the rollback commit and memory spike mitigation.',
            artifactSnippet: 'git revert v2.5.0 -> PR link + 2-line summary',
            promptLabel: 'Submit Revert PR URL + 2-Line Summary',
            hint: 'Provide a valid https:// PR link and 2+ lines.',
            validationRule: { type: 'PR_URL', minLines: 2 },
            xpReward: 60,
          },
          {
            id: 'gt_do2_4',
            taskNumber: 4,
            title: 'Task 4: Verify Pod Stabilization',
            taskType: 'FLAG_CHECK',
            instructions:
              'Confirm memory usage returned to normal baseline and capture the stabilization flag.',
            artifactSnippet:
              '[metrics] checkout-worker RSS=184MiB/512MiB restarts=0\nRECOVERY_FLAG=SPR{rollback_stabilized}',
            promptLabel: 'Submit the recovery flag.',
            hint: 'Copy SPR{rollback_stabilized}.',
            validationRule: { type: 'FLAG', acceptedFlags: ['SPR{rollback_stabilized}'] },
            xpReward: 50,
          },
          {
            id: 'gt_do2_5',
            taskNumber: 5,
            title: 'Task 5: Publish Blameless Postmortem Summary',
            taskType: 'REVIEW_COMMENT',
            instructions:
              'Write a brief blameless postmortem note stating the preventive action (memory load test in CI).',
            artifactSnippet: 'Blameless postmortems focus on systemic safeguards, not blaming individuals.',
            promptLabel: 'Submit your postmortem preventive action note.',
            hint: 'Mention memory / load test safeguard.',
            validationRule: { type: 'REVIEW_COMMENT', requiredKeywords: ['memory'], minLength: 15 },
            xpReward: 50,
          },
        ],
      },
    ],
  },
];

export function seedLearningPaths(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM learning_paths').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const insertPath = db.prepare(
    `INSERT INTO learning_paths (id, slug, title, role, description, difficulty, estimated_minutes, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertRoom = db.prepare(
    `INSERT INTO guided_rooms (id, path_id, live_room_id, title, company_name, role, scenario_summary, xp_reward, sort_order)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)`
  );
  const insertTask = db.prepare(
    `INSERT INTO guided_tasks (id, guided_room_id, task_number, title, task_type, instructions, artifact_snippet, prompt_label, hint, validation_rule_json, xp_reward)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const p of LEARNING_PATHS_SEED) {
    insertPath.run(p.id, p.slug, p.title, p.role, p.description, p.difficulty, p.estimatedMinutes, p.sortOrder);
    for (const r of p.rooms) {
      insertRoom.run(r.id, p.id, r.title, r.companyName, r.role, r.scenarioSummary, r.xpReward, r.sortOrder);
      for (const t of r.tasks) {
        insertTask.run(
          t.id,
          r.id,
          t.taskNumber,
          t.title,
          t.taskType,
          t.instructions,
          t.artifactSnippet,
          t.promptLabel,
          t.hint,
          JSON.stringify(t.validationRule),
          t.xpReward
        );
      }
    }
  }
}

export function ensureLiveRoomGuidedMission(
  db: DatabaseSync,
  liveRoomId: string,
  roomName: string,
  scope: string
): void {
  const existing = db.prepare('SELECT id FROM guided_rooms WHERE live_room_id = ?').get(liveRoomId);
  if (existing) return;

  const grId = `gr_live_${liveRoomId}`;
  db.prepare(
    `INSERT INTO guided_rooms (id, path_id, live_room_id, title, company_name, role, scenario_summary, xp_reward, sort_order)
     VALUES (?, NULL, ?, ?, 'Squad Simulation', 'FULLSTACK', ?, 200, 1)`
  ).run(grId, liveRoomId, `${roomName} — Onboarding Mission`, scope);

  const tasks: Omit<GuidedTaskSeed, 'id'>[] = [
    {
      taskNumber: 1,
      title: 'Task 1: Squad Briefing & Architecture Scope',
      taskType: 'BRIEFING',
      instructions: `Welcome to "${roomName}". Before touching tickets on the Kanban board, review the project scope and confirm you understand the 6-stage gated release rules (no self-approval, structured QA rejections, and DevOps checklist closeout).`,
      artifactSnippet: `Project Scope:\n${scope}`,
      promptLabel: 'Acknowledge the squad briefing and state the rule for Code Review self-approval.',
      hint: 'Confirm you read the scope and note that original authors cannot self-approve.',
      validationRule: { type: 'BRIEFING_ACK', minLength: 8 },
      xpReward: 40,
    },
    {
      taskNumber: 2,
      title: 'Task 2: Inspect Assigned Tickets & Acceptance Criteria',
      taskType: 'REVIEW_COMMENT',
      instructions:
        'Open the Gated Board tab, inspect an active ticket matching your role, and summarize your first action or acceptance criterion check below.',
      artifactSnippet:
        'Tip: Backend/Frontend Devs start To Do tickets; Tech Leads audit Code Review PRs; QA validates Acceptance Criteria; DevOps verifies Ready for Release.',
      promptLabel: 'Summarize the ticket key and acceptance criterion you are focusing on.',
      hint: 'Include a ticket key (e.g. SPR-104) or action summary.',
      validationRule: { type: 'REVIEW_COMMENT', minLength: 12 },
      xpReward: 60,
    },
    {
      taskNumber: 3,
      title: 'Task 3: Execute a Gated Handoff on the Board',
      taskType: 'REVIEW_COMMENT',
      instructions:
        'Perform a real stage transition on the Gated Board (submit a PR, review a PR, run QA, or deploy a staged ticket) and record the handoff summary here for XP credit.',
      artifactSnippet:
        'Every board handoff is permanently recorded in the room Audit Log and counts toward your Verified Badge.',
      promptLabel: 'Describe the board handoff you completed (e.g. SPR-106 To Do -> In Progress).',
      hint: 'Describe the ticket key and stage transition completed.',
      validationRule: { type: 'REVIEW_COMMENT', minLength: 12 },
      xpReward: 100,
    },
  ];

  const insertTask = db.prepare(
    `INSERT INTO guided_tasks (id, guided_room_id, task_number, title, task_type, instructions, artifact_snippet, prompt_label, hint, validation_rule_json, xp_reward)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of tasks) {
    insertTask.run(
      `gt_live_${liveRoomId}_${t.taskNumber}`,
      grId,
      t.taskNumber,
      t.title,
      t.taskType,
      t.instructions,
      t.artifactSnippet,
      t.promptLabel,
      t.hint,
      JSON.stringify(t.validationRule),
      t.xpReward
    );
  }
}
