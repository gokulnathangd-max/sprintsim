import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { SkillCategory } from './constants.ts';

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
  ticket_key?: string;
  title: string;
  user_story: string;
  acceptance_criteria: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  role_track: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
  skill_category?: SkillCategory;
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

export const CIVICFLOW_AI_BLUEPRINT: BlueprintSpec = {
  id: 'bp_civicflow_ai',
  slug: 'civicflow-ai',
  title: 'CivicFlow AI — Smart City Grievance Triage & Analytics Platform',
  description:
    'Build, clean, model, review, test, and release a smart city grievance triage platform covering Python API validation, pandas data cleaning, ML department prediction, AI auto-summarization with fallbacks, peer code reviews, QA edge-case testing, and DevOps release sign-off.',
  difficulty: 'INTERMEDIATE',
  tech_stack: 'Python / DS / ML / AI / QA / DevOps • 15-Day Synchronized Batch',
  files: [
    {
      file_path: 'GUIDELINES.md',
      language: 'markdown',
      role_scope: 'PLANNING',
      content: `# CivicFlow AI — Engineering Guidelines & Release Standards (Read-Only)

## 1. Strict Separation of Duties (No Self-Approval)
- Peer review follows a circular 1-step ring: \`S1 -> S2 -> S3 -> S4 -> S5 -> S1\`.
- You can **never** approve, pass QA, or release a ticket where you are the original author.
- Unreviewed self-merged work counts as **0** toward your 15/15 certification quota.

## 2. Pull Request & Rejection Standards
- Every PR submission requires a clear **2-line change summary**:
  - Line 1: What code/data contract changed.
  - Line 2: How you verified it (tests, assertions, edge cases).
- Every rejection from **Code Review** or **QA Testing** requires non-empty feedback / exact Steps to Reproduce + Expected vs. Actual Behavior.

## 3. Data & ML Hygiene
- **Never mutate raw source CSVs** (\`data/sample_grievances.csv\` stays untouched). Always work on a \`.copy()\` DataFrame and write cleaned output separately.
- Always split train/validation data **before** fitting \`TfidfVectorizer\` to prevent data leakage.
- Keep all code comments, test payloads, and grievance samples strictly in **English**.

## 4. Local Python Virtual Environment Setup
\`\`\`bash
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\\Scripts\\activate
pip install flask pandas scikit-learn pytest
pytest -v tests/test_grievances.py
\`\`\`

## 5. Verification Flags
- Backend API validation flag: \`SPR{civicflow_api_validated}\`
- DevOps release smoke flag: \`SPR{civicflow_release_ready}\`
`,
    },
    {
      file_path: 'app/routes.py',
      language: 'python',
      role_scope: 'BACKEND_DEV',
      content: `from datetime import datetime, timezone
from flask import Blueprint, jsonify, request

grievances_bp = Blueprint("grievances", __name__)

VALID_SEVERITIES = {"LOW", "MEDIUM", "HIGH", "CRITICAL"}
TICKET_STORE = []


# DEPRECATED LEGACY ROUTE: Remove GET /api/v1/legacy-tickets before v2 release
@grievances_bp.get("/api/v1/legacy-tickets")
def get_legacy_tickets():
    return jsonify({"tickets": TICKET_STORE, "deprecated": True}), 200


@grievances_bp.post("/api/v2/grievances")
def create_grievance():
    payload = request.get_json(silent=True) or {}
    text = payload.get("text")
    severity = str(payload.get("severity", "")).upper()
    ward_id = payload.get("ward_id")
    sla_hours = payload.get("sla_hours", 48)

    # BUG: Blank text, invalid severity, and ward_id <= 0 are NOT rejected with HTTP 400!
    # TODO (CFG-01):
    # 1. Reject missing or whitespace-only text with HTTP 400.
    # 2. Reject severity not in VALID_SEVERITIES with HTTP 400.
    # 3. Reject non-integer or ward_id <= 0 with HTTP 400.
    # 4. Reject invalid sla_hours (<= 0 or > 720) with HTTP 400.

    record = {
        "id": f"GRV-{len(TICKET_STORE) + 1001}",
        "text": str(text or "").strip(),
        "severity": severity,
        "ward_id": ward_id,
        "sla_hours": sla_hours,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "verification_flag": "SPR{civicflow_api_validated}",
    }
    TICKET_STORE.append(record)
    return jsonify({"ok": True, "grievance": record}), 201
`,
    },
    {
      file_path: 'app/cleaning.py',
      language: 'python',
      role_scope: 'BACKEND_DEV',
      content: `import re
import pandas as pd


def normalize_ward_name(raw_ward: object) -> str:
    """Normalize inconsistent ward labels like 'ward 04', ' WARD-4 ' -> 'Ward 4'."""
    if pd.isna(raw_ward):
        return "Unknown Ward"
    cleaned = re.sub(r"[-_]+", " ", str(raw_ward).strip())
    match = re.search(r"(\\d+)", cleaned)
    if match:
        return f"Ward {int(match.group(1))}"
    return cleaned.title() or "Unknown Ward"


def clean_grievances_df(raw_df: pd.DataFrame) -> pd.DataFrame:
    """Return a cleaned copy of the grievance dataset without mutating raw_df."""
    # TODO (DATA-02): Implement full pandas cleaning pipeline:
    # 1. Create df = raw_df.copy() so raw_df is never mutated in place.
    # 2. Drop rows where complaint text is blank or NaN.
    # 3. Normalize ward names via normalize_ward_name().
    # 4. Drop exact duplicate complaints (subset=["text", "ward_name", "department"]).
    # 5. Parse timestamps with pd.to_datetime(..., errors="coerce", utc=True) and fill missing safely.
    df = raw_df.copy()
    return df


def load_and_clean(source_csv: str, output_csv: str) -> pd.DataFrame:
    raw_df = pd.read_csv(source_csv)
    cleaned_df = clean_grievances_df(raw_df)
    cleaned_df.to_csv(output_csv, index=False)
    return cleaned_df
`,
    },
    {
      file_path: 'app/classifier.py',
      language: 'python',
      role_scope: 'BACKEND_DEV',
      content: `from typing import Dict, List, Tuple
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score
from sklearn.model_selection import train_test_split

DEPARTMENTS = ["Water", "Roads", "Power", "Sanitation"]

_VECTORIZER = TfidfVectorizer(ngram_range=(1, 2), max_features=3000)
_MODEL = LogisticRegression(max_iter=500, class_weight="balanced")
_IS_TRAINED = False


def train_baseline(texts: List[str], labels: List[str]) -> Dict[str, object]:
    """Train TF-IDF + LogisticRegression baseline and log macro-F1 + confusion matrix."""
    global _IS_TRAINED
    # TODO (ML-03):
    # 1. Perform stratified train/validation split BEFORE fitting TF-IDF (avoid data leakage!).
    # 2. Fit _VECTORIZER on X_train only, transform X_val separately.
    # 3. Fit _MODEL on training vectors and evaluate macro_f1 = f1_score(y_val, preds, average="macro").
    # 4. Compute cm = confusion_matrix(y_val, preds, labels=DEPARTMENTS).tolist().
    # 5. Set _IS_TRAINED = True and return {"macro_f1": macro_f1, "confusion_matrix": cm}.
    _IS_TRAINED = False
    return {"macro_f1": 0.0, "confusion_matrix": []}


def predict_ticket(text: str) -> Dict[str, object]:
    """Predict target municipal department and confidence score for an English grievance."""
    clean_text = (text or "").strip()
    if not clean_text:
        raise ValueError("Complaint text cannot be empty.")

    # TODO (ML-03): Replace keyword fallback with _VECTORIZER.transform([clean_text]) & _MODEL.predict_proba()
    if not _IS_TRAINED:
        lower = clean_text.lower()
        if any(w in lower for w in ("water", "pipe", "leak", "sewage")):
            return {"department": "Water", "confidence": 0.65, "source": "stub"}
        if any(w in lower for w in ("pothole", "road", "bridge", "traffic")):
            return {"department": "Roads", "confidence": 0.65, "source": "stub"}
        if any(w in lower for w in ("power", "electric", "blackout", "transformer")):
            return {"department": "Power", "confidence": 0.65, "source": "stub"}
        return {"department": "Sanitation", "confidence": 0.55, "source": "stub"}

    vec = _VECTORIZER.transform([clean_text])
    probs = _MODEL.predict_proba(vec)[0]
    best_idx = int(probs.argmax())
    return {
        "department": str(_MODEL.classes_[best_idx]),
        "confidence": round(float(probs[best_idx]), 4),
        "source": "tfidf_logreg",
    }
`,
    },
    {
      file_path: 'app/summarizer.py',
      language: 'python',
      role_scope: 'SHARED',
      content: `import json
from typing import Any, Dict

REQUIRED_KEYS = {"citizen_line", "officer_line", "fallback_used"}


def deterministic_fallback(text: str, department: str, ward_name: str, severity: str) -> Dict[str, Any]:
    """Deterministic 2-line English fallback summary when AI call fails or times out."""
    snippet = " ".join((text or "").strip().split())[:110]
    return {
        "citizen_line": f"Your {department} issue in {ward_name} ({severity}) has been logged for municipal dispatch.",
        "officer_line": f"[{severity}] {ward_name} / {department}: {snippet}",
        "fallback_used": True,
    }


def validate_summary_schema(raw_json: str) -> Dict[str, Any]:
    """Parse and validate strict 2-line JSON schema from LLM output."""
    # TODO (AI-04): Parse raw_json with json.loads(), confirm REQUIRED_KEYS exist and values are non-empty strings.
    data = json.loads(raw_json)
    if not isinstance(data, dict) or not REQUIRED_KEYS.issubset(data.keys()):
        raise ValueError("Invalid summary JSON schema")
    return data


def summarize_grievance(
    text: str,
    department: str,
    ward_name: str,
    severity: str,
    llm_caller=None,
    timeout_seconds: float = 4.0,
) -> Dict[str, Any]:
    """Generate a 2-line citizen + officer summary with timeout guard, schema check, and deterministic fallback."""
    # TODO (AI-04):
    # 1. Wrap llm_caller(prompt, timeout=timeout_seconds) in try/except TimeoutError/Exception.
    # 2. Validate returned JSON via validate_summary_schema().
    # 3. Always fall back cleanly to deterministic_fallback() on timeout or malformed JSON.
    return deterministic_fallback(text, department, ward_name, severity)
`,
    },
    {
      file_path: 'tests/test_grievances.py',
      language: 'python',
      role_scope: 'QA_ENGINEER',
      content: `import pytest
from flask import Flask
from app.routes import grievances_bp


@pytest.fixture
def client():
    app = Flask(__name__)
    app.register_blueprint(grievances_bp)
    return app.test_client()


# 10-Case English Negative & Boundary Test Suite (QA-05)
@pytest.mark.parametrize(
    "case_name,payload,expected_status",
    [
        ("01_empty_text", {"text": "", "severity": "HIGH", "ward_id": 4}, 400),
        ("02_whitespace_text", {"text": "   \\n\\t  ", "severity": "LOW", "ward_id": 2}, 400),
        ("03_emoji_only_noise", {"text": "🚧🔥💧", "severity": "MEDIUM", "ward_id": 3}, 400),
        ("04_slang_and_typos_valid", {"text": "wtr main brst near oak st pls send crew asap", "severity": "HIGH", "ward_id": 5}, 201),
        ("05_ward_zero_invalid", {"text": "Streetlight flickering at 5th Ave", "severity": "LOW", "ward_id": 0}, 400),
        ("06_ward_negative_invalid", {"text": "Overflowing bin outside school", "severity": "MEDIUM", "ward_id": -3}, 400),
        ("07_ward_string_invalid", {"text": "Power outage in Sector B", "severity": "CRITICAL", "ward_id": "four"}, 400),
        ("08_invalid_severity", {"text": "Fallen tree blocking lane", "severity": "EXTREME_PANIC", "ward_id": 7}, 400),
        ("09_oversized_text_boundary", {"text": "A" * 5001, "severity": "HIGH", "ward_id": 1}, 400),
        ("10_sla_hours_overflow", {"text": "Broken manhole cover", "severity": "HIGH", "ward_id": 6, "sla_hours": 99999}, 400),
    ],
)
def test_grievance_negative_and_boundary_cases(client, case_name, payload, expected_status):
    res = client.post("/api/v2/grievances", json=payload)
    assert res.status_code == expected_status, f"{case_name} returned {res.status_code}"


def test_legacy_tickets_endpoint_removed(client):
    res = client.get("/api/v1/legacy-tickets")
    assert res.status_code == 404
`,
    },
    {
      file_path: 'data/sample_grievances.csv',
      language: 'markdown',
      role_scope: 'PLANNING',
      content: `ticket_id,text,ward,department,severity,created_at
101,"Main water pipe leaking near Elm St crosswalk",ward 04,Water,HIGH,2026-12-01T08:15:00Z
102,"Main water pipe leaking near Elm St crosswalk",Ward 4,Water,HIGH,2026-12-01T08:15:00Z
103,"Deep pothole damaging bus tires on 9th Avenue", WARD-12 ,Roads,CRITICAL,
104,"Transformer sparking after rainstorm behind West Park",north ward 7,Power,CRITICAL,2026-12-01T09:42:00Z
105,"Garbage pickup missed for 4 days on Maple Lane",ward-02,Sanitation,MEDIUM,N/A
106,"",Ward 1,Roads,LOW,2026-12-01T10:05:00Z
107,"wtr pressure super low on 3rd floor apartments pls check",Ward 4,Water,MEDIUM,2026-12-01T11:20:00Z
108,"Streetlight pole bent after delivery truck clipped curb",WARD 12,Power,HIGH,2026-12-01T12:00:00Z
109,"Overflowing public bins attracting stray dogs at Market Sq",ward 2,Sanitation,HIGH,
110,"Broken traffic signal stuck on red at King & Pine",Ward 7,Roads,CRITICAL,2026-12-01T14:10:00Z
`,
    },
    {
      file_path: 'deploy/release.yml',
      language: 'yaml',
      role_scope: 'DEVOPS_ENGINEER',
      content: `service: civicflow-ai-triage
version: v2.0.0
environment: production

pre_deploy_checks:
  - id: pytest_green
    description: All 10 English edge-case tests in tests/test_grievances.py pass
    required: true
  - id: legacy_endpoint_removed
    description: Confirm GET /api/v1/legacy-tickets is deleted from app/routes.py
    required: true
  - id: raw_csv_immutable
    description: Confirm data/sample_grievances.csv was not modified in place
    required: true

rollback:
  previous_tag: v1.9.4
  smoke_flag: SPR{civicflow_release_ready}
`,
    },
  ],
  seed_tickets: [
    {
      ticket_key: 'CFG-01',
      title: 'Validate POST /api/v2/grievances & Remove Legacy Endpoint',
      user_story:
        'As a CivicFlow backend engineer, I need POST /api/v2/grievances to reject blank text, invalid severity, and ward_id <= 0 with HTTP 400, and delete the deprecated GET /api/v1/legacy-tickets route.',
      acceptance_criteria:
        '- Reject blank/whitespace text with HTTP 400\n- Reject invalid severity not in {LOW, MEDIUM, HIGH, CRITICAL} with HTTP 400\n- Reject non-integer or ward_id <= 0 with HTTP 400\n- Remove deprecated GET /api/v1/legacy-tickets route',
      priority: 'HIGH',
      role_track: 'BACKEND_DEV',
      skill_category: 'PYTHON_BACKEND',
      target_files: ['app/routes.py', 'GUIDELINES.md'],
    },
    {
      ticket_key: 'DATA-02',
      title: 'Clean Complaint CSV with Pandas Without Mutating Raw Source',
      user_story:
        'As a data analyst, I need clean_grievances_df() to normalize ward names, drop exact duplicates, and parse missing timestamps safely on a .copy() DataFrame without mutating raw data.',
      acceptance_criteria:
        '- Copy raw_df with .copy() before transforming\n- Normalize ward labels (e.g., "ward 04" -> "Ward 4")\n- Drop exact duplicate complaints and blank text rows\n- Parse timestamps with errors="coerce" and fill missing cleanly',
      priority: 'HIGH',
      role_track: 'BACKEND_DEV',
      skill_category: 'DATA_SCIENCE',
      target_files: ['app/cleaning.py', 'data/sample_grievances.csv'],
    },
    {
      ticket_key: 'ML-03',
      title: 'Train TF-IDF + Logistic Regression Classifier & Expose predict_ticket()',
      user_story:
        'As an ML engineer, I need train_baseline() to split data before vectorizing, log macro-F1 and confusion matrix across Water/Roads/Power/Sanitation, and expose predict_ticket().',
      acceptance_criteria:
        '- Split train/val via train_test_split before fitting TfidfVectorizer\n- Log macro-F1 via f1_score(..., average="macro") and confusion_matrix()\n- Predict Water, Roads, Power, or Sanitation via predict_ticket()',
      priority: 'HIGH',
      role_track: 'BACKEND_DEV',
      skill_category: 'ML',
      target_files: ['app/classifier.py'],
    },
    {
      ticket_key: 'AI-04',
      title: 'Add 2-Line Auto-Summarizer with JSON Schema Check, Timeout & Fallback',
      user_story:
        'As an AI integration engineer, I need summarize_grievance() to produce a 2-line citizen/officer summary with strict JSON schema validation, timeout guard, and deterministic fallback.',
      acceptance_criteria:
        '- Validate citizen_line, officer_line, and fallback_used keys\n- Enforce timeout guard around LLM calls\n- Return deterministic English fallback on timeout or malformed JSON',
      priority: 'MEDIUM',
      role_track: 'FULLSTACK',
      skill_category: 'AI_INTEGRATION',
      target_files: ['app/summarizer.py'],
    },
    {
      ticket_key: 'QA-05',
      title: 'Run 10-Case English Negative & Boundary Suite & Log Repro Steps',
      user_story:
        'As a QA engineer, I need to execute the 10-case negative and boundary test suite (empty text, emojis, slang/typos, invalid ward IDs, SLA overflow) in English and log exact reproduction steps for failures.',
      acceptance_criteria:
        '- Verify all 10 English adversarial & boundary payloads in tests/test_grievances.py\n- Confirm HTTP 400 on invalid inputs and HTTP 201 on valid English slang complaints\n- File exact Steps to Reproduce + Expected vs. Actual for any defect',
      priority: 'HIGH',
      role_track: 'FULLSTACK',
      skill_category: 'QA_TESTING',
      target_files: ['tests/test_grievances.py', 'app/routes.py'],
    },
  ],
};

export const ALL_BLUEPRINTS: BlueprintSpec[] = [CIVICFLOW_AI_BLUEPRINT, BILLING_PORTAL_BLUEPRINT];

export function seedBlueprints(db: DatabaseSync): void {
  const stmt = db.prepare(
    `INSERT INTO project_blueprints (id, slug, title, description, difficulty, tech_stack, files_json, seed_tickets_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       description = excluded.description,
       difficulty = excluded.difficulty,
       tech_stack = excluded.tech_stack,
       files_json = excluded.files_json,
       seed_tickets_json = excluded.seed_tickets_json`
  );
  for (const bp of ALL_BLUEPRINTS) {
    stmt.run(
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
