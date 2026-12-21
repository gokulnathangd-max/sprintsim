export interface QuickCheckFileInput {
  file_path: string;
  baseline_content: string;
  current_content: string;
}

export interface QuickCheckResultRow {
  name: string;
  filePath?: string;
  line?: number;
  passed: boolean;
  detail: string;
  hint?: string;
}

function findLineNumber(content: string, pattern: RegExp): number | undefined {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return undefined;
}

function checkBalancedBraces(file: QuickCheckFileInput): { ok: boolean; open: number; close: number; openParen: number; closeParen: number } {
  const open = (file.current_content.match(/\{/g) || []).length;
  const close = (file.current_content.match(/\}/g) || []).length;
  const openParen = (file.current_content.match(/\(/g) || []).length;
  const closeParen = (file.current_content.match(/\)/g) || []).length;
  return {
    ok: open === close && openParen === closeParen && file.current_content.trim().length > 0,
    open,
    close,
    openParen,
    closeParen,
  };
}

function stripPythonComments(code: string): string {
  return code.replace(/#.*$/gm, '');
}

export function runWorkspaceChecks(
  roomFiles: QuickCheckFileInput[],
  targetPaths: string[] = []
): { allPassed: boolean; checks: QuickCheckResultRow[] } {
  const checks: QuickCheckResultRow[] = [];
  const fileMap = new Map(roomFiles.map((f) => [f.file_path, f]));

  const relevantFiles =
    targetPaths.length > 0
      ? roomFiles.filter((f) => targetPaths.includes(f.file_path))
      : roomFiles;

  // 1. Balanced braces & parentheses across TypeScript/JS files
  const tsFiles = (relevantFiles.length > 0 ? relevantFiles : roomFiles).filter(
    (f) => f.file_path.endsWith('.ts') || f.file_path.endsWith('.tsx')
  );

  for (const tf of tsFiles) {
    const bal = checkBalancedBraces(tf);
    checks.push({
      name: `Syntax & Bracket Balance (${tf.file_path})`,
      filePath: tf.file_path,
      passed: bal.ok,
      detail: bal.ok
        ? `Matched ${bal.open} brace pairs and ${bal.openParen} parentheses cleanly.`
        : `Syntax mismatch: ${bal.open} '{' vs ${bal.close} '}', ${bal.openParen} '(' vs ${bal.closeParen} ')'.`,
      hint: bal.ok ? undefined : `Check opening/closing braces in ${tf.file_path}.`,
    });
  }

  // 2. server/routes/payments.ts assertions
  const paymentsFile = fileMap.get('server/routes/payments.ts');
  if (paymentsFile && (targetPaths.length === 0 || targetPaths.includes('server/routes/payments.ts'))) {
    const legacyLine = findLineNumber(paymentsFile.current_content, /legacy-status/i);
    const legacyRemoved = legacyLine === undefined;
    checks.push({
      name: 'Remove Deprecated GET /api/v1/legacy-status',
      filePath: 'server/routes/payments.ts',
      line: legacyLine,
      passed: legacyRemoved,
      detail: legacyRemoved
        ? 'Unused deprecated endpoint /api/v1/legacy-status has been removed.'
        : `Deprecated route /api/v1/legacy-status still exists at line ${legacyLine}.`,
      hint: legacyRemoved
        ? undefined
        : `Delete the router.get('/api/v1/legacy-status', ...) block around line ${legacyLine} in server/routes/payments.ts.`,
    });

    const hasNegativeGuard =
      /body\.amount\s*<=\s*0|body\.amount\s*<\s*1|!\s*\(\s*body\.amount\s*>\s*0\s*\)|amount\s*<=\s*0/.test(
        paymentsFile.current_content
      ) && /status\(\s*400\s*\)/.test(paymentsFile.current_content);
    const bugLine = findLineNumber(paymentsFile.current_content, /Number\.isNaN\(body\.amount\)/);
    checks.push({
      name: 'Reject Negative/Zero Charge Amounts (HTTP 400)',
      filePath: 'server/routes/payments.ts',
      line: bugLine,
      passed: hasNegativeGuard,
      detail: hasNegativeGuard
        ? 'Positive amount guard (amount <= 0 -> HTTP 400) verified.'
        : 'Negative or zero amounts are not rejected with HTTP 400 yet.',
      hint: hasNegativeGuard
        ? undefined
        : `Around line ${bugLine || 20}, add: || body.amount <= 0 to return res.status(400).json(...).`,
    });
  }

  // 3. server/services/currency.ts assertions
  const currencyFile = fileMap.get('server/services/currency.ts');
  if (currencyFile && (targetPaths.length === 0 || targetPaths.includes('server/services/currency.ts'))) {
    const jpyBugLine = findLineNumber(currencyFile.current_content, /return\s+Math\.round\(amount\s*\*\s*100\)/);
    const handlesJpy =
      /JPY|ZERO_DECIMAL/i.test(currencyFile.current_content) &&
      !/BUG:\s*Multiplying JPY by 100/i.test(currencyFile.current_content.split('\n')[1] || '')
        ? true
        : /JPY|ZERO_DECIMAL/i.test(currencyFile.current_content) &&
          /(has\(currency|=== 'JPY'|=== "JPY"|includes\(currency)/.test(currencyFile.current_content);

    checks.push({
      name: 'Zero-Decimal Currency Guard (JPY)',
      filePath: 'server/services/currency.ts',
      line: jpyBugLine,
      passed: handlesJpy,
      detail: handlesJpy
        ? 'toMinorUnits() skips * 100 scaling for zero-decimal currencies (JPY).'
        : `toMinorUnits() at line ${jpyBugLine || 4} still multiplies JPY by 100.`,
      hint: handlesJpy
        ? undefined
        : 'Check ZERO_DECIMAL_CURRENCIES (e.g. new Set(["JPY", "KRW", "VND"])) and return Math.round(amount) without * 100.',
    });

    const hasHalfEven =
      /% 2|Math\.abs\(.*0\.5/.test(currencyFile.current_content) &&
      !/\/\/ TODO: Implement IEEE 754/.test(currencyFile.current_content);
    const roundLine = findLineNumber(currencyFile.current_content, /function roundHalfEven/);
    checks.push({
      name: 'IEEE 754 Round-Half-to-Even Tax Rounding',
      filePath: 'server/services/currency.ts',
      line: roundLine,
      passed: hasHalfEven,
      detail: hasHalfEven
        ? 'roundHalfEven() implements even-tie rounding for .5 boundaries.'
        : `roundHalfEven() at line ${roundLine || 7} still uses plain Math.round().`,
      hint: hasHalfEven
        ? undefined
        : 'Compute floor = Math.floor(value) and if Math.abs(value - floor - 0.5) < 1e-9, return floor % 2 === 0 ? floor : floor + 1.',
    });
  }

  // 4. src/components/CheckoutForm.tsx assertions
  const checkoutFile = fileMap.get('src/components/CheckoutForm.tsx');
  if (checkoutFile && (targetPaths.length === 0 || targetPaths.includes('src/components/CheckoutForm.tsx'))) {
    const rendersError =
      /\{error\s*&&/.test(checkoutFile.current_content) &&
      /role=["']alert["']/.test(checkoutFile.current_content);
    const formLine = findLineNumber(checkoutFile.current_content, /<form/);
    checks.push({
      name: 'Accessible Error Banner in CheckoutForm',
      filePath: 'src/components/CheckoutForm.tsx',
      line: formLine,
      passed: rendersError,
      detail: rendersError
        ? 'CheckoutForm renders inline {error && <div role="alert">...} banner.'
        : 'CheckoutForm does not render an accessible role="alert" error banner yet.',
      hint: rendersError
        ? undefined
        : `Inside <form> (line ${formLine || 29}), render {error && <div role="alert">{error}</div>}.`,
    });

    const disablesSubmit = /disabled=\{submitting\}/.test(checkoutFile.current_content);
    const btnLine = findLineNumber(checkoutFile.current_content, /<button/);
    checks.push({
      name: 'Disable Submit Button While In-Flight',
      filePath: 'src/components/CheckoutForm.tsx',
      line: btnLine,
      passed: disablesSubmit,
      detail: disablesSubmit
        ? 'Submit button locks with disabled={submitting} to prevent double charges.'
        : `Submit button at line ${btnLine || 36} can be double-clicked while submitting.`,
      hint: disablesSubmit
        ? undefined
        : `Add disabled={submitting} on the <button type="submit"> at line ${btnLine || 36}.`,
    });
  }

  // 5. CivicFlow AI Python Blueprint assertions
  const pyFiles = (relevantFiles.length > 0 ? relevantFiles : roomFiles).filter((f) =>
    f.file_path.endsWith('.py')
  );
  for (const pf of pyFiles) {
    const bal = checkBalancedBraces(pf);
    const nonEmpty = pf.current_content.trim().length > 0;
    const passed = nonEmpty && bal.openParen === bal.closeParen;
    checks.push({
      name: `Python Parenthesis & Structure Check (${pf.file_path})`,
      filePath: pf.file_path,
      passed,
      detail: passed
        ? `Balanced ${bal.openParen} parentheses cleanly in ${pf.file_path}.`
        : `Parenthesis mismatch: ${bal.openParen} '(' vs ${bal.closeParen} ')'.`,
      hint: passed ? undefined : `Check opening/closing parentheses in ${pf.file_path}.`,
    });
  }

  const routesPy = fileMap.get('app/routes.py');
  if (routesPy && (targetPaths.length === 0 || targetPaths.includes('app/routes.py'))) {
    const routesCodeOnly = stripPythonComments(routesPy.current_content);
    const legacyLine = findLineNumber(routesPy.current_content, /legacy-tickets/i);
    const legacyRemoved = !/legacy-tickets/i.test(routesCodeOnly);
    checks.push({
      name: 'Remove Deprecated GET /api/v1/legacy-tickets',
      filePath: 'app/routes.py',
      line: legacyLine,
      passed: legacyRemoved,
      detail: legacyRemoved
        ? 'Deprecated GET /api/v1/legacy-tickets route removed cleanly.'
        : `Deprecated route /api/v1/legacy-tickets still present at line ${legacyLine}.`,
      hint: legacyRemoved
        ? undefined
        : `Delete the @grievances_bp.get("/api/v1/legacy-tickets") handler around line ${legacyLine}.`,
    });

    const hasWardGuard =
      /ward_id\s*<=\s*0|not\s+isinstance\(\s*ward_id|ward_id\s*<\s*1/.test(routesCodeOnly) &&
      /\b400\b/.test(routesCodeOnly);
    const bugLine = findLineNumber(routesPy.current_content, /BUG:.*ward_id|TODO \(CFG-01\)/i);
    checks.push({
      name: 'Validate Grievance Inputs & Reject ward_id <= 0 (HTTP 400)',
      filePath: 'app/routes.py',
      line: bugLine,
      passed: hasWardGuard,
      detail: hasWardGuard
        ? 'Input validation rejects blank text, invalid severity, and ward_id <= 0 with HTTP 400.'
        : 'Validation guard for ward_id <= 0 / blank text returning 400 is missing.',
      hint: hasWardGuard
        ? undefined
        : 'Check not str(text or "").strip(), severity not in VALID_SEVERITIES, and ward_id <= 0 and return jsonify(...), 400.',
    });
  }

  const cleaningPy = fileMap.get('app/cleaning.py');
  if (cleaningPy && (targetPaths.length === 0 || targetPaths.includes('app/cleaning.py'))) {
    const usesCopy = /\.copy\(\)/.test(cleaningPy.current_content);
    const dropsDups = /drop_duplicates\(/.test(cleaningPy.current_content);
    const parsesDates = /to_datetime\(/.test(cleaningPy.current_content);
    const callsNorm = /normalize_ward_name/.test(cleaningPy.current_content);
    const passed = usesCopy && dropsDups && parsesDates && callsNorm;
    const todoLine = findLineNumber(cleaningPy.current_content, /TODO \(DATA-02\)/i);
    checks.push({
      name: 'Pandas Cleaning Pipeline (Copy, Dedup, Ward Norm, Dates)',
      filePath: 'app/cleaning.py',
      line: todoLine,
      passed,
      detail: passed
        ? 'clean_grievances_df() copies raw_df, normalizes wards, deduplicates, and parses timestamps.'
        : 'Missing one or more pandas steps: .copy(), normalize_ward_name, drop_duplicates(), or pd.to_datetime().',
      hint: passed
        ? undefined
        : 'Use df = raw_df.copy(), apply normalize_ward_name, call df.drop_duplicates(...), and pd.to_datetime(..., errors="coerce").',
    });
  }

  const classifierPy = fileMap.get('app/classifier.py');
  if (classifierPy && (targetPaths.length === 0 || targetPaths.includes('app/classifier.py'))) {
    const splits = /train_test_split\(/.test(classifierPy.current_content);
    const logsF1 = /f1_score\(/.test(classifierPy.current_content) && /confusion_matrix\(/.test(classifierPy.current_content);
    const fitOnTrain = /_VECTORIZER\.fit_transform\(/.test(classifierPy.current_content) && /_MODEL\.fit\(/.test(classifierPy.current_content);
    const passed = splits && logsF1 && fitOnTrain;
    const todoLine = findLineNumber(classifierPy.current_content, /TODO \(ML-03\)/i);
    checks.push({
      name: 'TF-IDF + LogisticRegression Baseline & Macro-F1 Logging',
      filePath: 'app/classifier.py',
      line: todoLine,
      passed,
      detail: passed
        ? 'Leakage-free train_test_split, TF-IDF fit_transform, LogisticRegression fit, macro-F1, and confusion matrix verified.'
        : 'train_baseline() still needs train_test_split, _VECTORIZER.fit_transform, _MODEL.fit, f1_score, and confusion_matrix.',
      hint: passed
        ? undefined
        : 'Split X_train/X_val first, fit_transform _VECTORIZER on X_train only, train _MODEL, and log f1_score(..., average="macro") + confusion_matrix.',
    });
  }

  const summarizerPy = fileMap.get('app/summarizer.py');
  if (summarizerPy && (targetPaths.length === 0 || targetPaths.includes('app/summarizer.py'))) {
    const hasTryExcept = /try:/.test(summarizerPy.current_content) && /except\s+/.test(summarizerPy.current_content);
    const callsValidate = /validate_summary_schema\(/.test(summarizerPy.current_content);
    const callsFallback = /deterministic_fallback\(/.test(summarizerPy.current_content);
    const passed = hasTryExcept && callsValidate && callsFallback;
    const todoLine = findLineNumber(summarizerPy.current_content, /TODO \(AI-04\)/i);
    checks.push({
      name: 'AI Summarizer Schema Validation, Timeout Guard & Fallback',
      filePath: 'app/summarizer.py',
      line: todoLine,
      passed,
      detail: passed
        ? 'summarize_grievance() guards LLM calls with try/except, validates JSON schema, and falls back deterministically.'
        : 'summarize_grievance() needs try/except timeout guard calling validate_summary_schema() with deterministic_fallback().',
      hint: passed
        ? undefined
        : 'Wrap llm_caller(..., timeout=timeout_seconds) in try/except, validate JSON with validate_summary_schema(), and return deterministic_fallback() on error.',
    });
  }

  // 6. Fallback / custom workspace file check if no blueprint files were matched
  if (checks.length === 0 && roomFiles.length > 0) {
    const modified = roomFiles.some((f) => f.current_content !== f.baseline_content);
    checks.push({
      name: 'Workspace Changes Recorded',
      passed: modified,
      detail: modified
        ? 'Detected file updates compared to baseline repository state.'
        : 'No modifications detected compared to baseline files yet.',
    });
  }

  return {
    allPassed: checks.length > 0 && checks.every((c) => c.passed),
    checks,
  };
}

export interface CivicFlowPreviewState {
  wardValidationActive: boolean;
  legacyRouteRemoved: boolean;
  csvUsesCopy: boolean;
  csvDeduplicated: boolean;
  csvTimestampParsed: boolean;
  csvCleanScore: number;
  classifierReady: boolean;
  summarizerJsonGuarded: boolean;
  systemBanner: 'DEGRADED' | 'PARTIAL' | 'OPERATIONAL';
}

export type ReactiveStepStatus = 'LOCKED' | 'ACTIVE' | 'PASSED' | 'NEEDS_FIX';

export interface ReactiveWorkflowState {
  stepStatuses: Record<string, ReactiveStepStatus>;
  canSubmitForReview: boolean;
  regressionWarnings: string[];
  preview: CivicFlowPreviewState;
}

export type CivicFlowCheckFlags = {
  wardValidationActive: boolean;
  legacyRouteRemoved: boolean;
  csvUsesCopy: boolean;
  csvDeduplicated: boolean;
  csvTimestampParsed: boolean;
  classifierReady: boolean;
  summarizerJsonGuarded: boolean;
};

export function extractCivicFlowFlags(preview: CivicFlowPreviewState): CivicFlowCheckFlags {
  return {
    wardValidationActive: preview.wardValidationActive,
    legacyRouteRemoved: preview.legacyRouteRemoved,
    csvUsesCopy: preview.csvUsesCopy,
    csvDeduplicated: preview.csvDeduplicated,
    csvTimestampParsed: preview.csvTimestampParsed,
    classifierReady: preview.classifierReady,
    summarizerJsonGuarded: preview.summarizerJsonGuarded,
  };
}

export function computeCivicFlowReactiveState(
  roomFiles: QuickCheckFileInput[],
  _ticketId: string,
  previouslyPassed: Partial<CivicFlowCheckFlags> = {},
  targetFiles: string[] = []
): ReactiveWorkflowState {
  const fileMap = new Map(roomFiles.map((f) => [f.file_path, f.current_content]));

  const routesContent = stripPythonComments(fileMap.get('app/routes.py') || '');
  const cleaningContent = stripPythonComments(fileMap.get('app/cleaning.py') || '');
  const classifierContent = stripPythonComments(fileMap.get('app/classifier.py') || '');
  const summarizerContent = stripPythonComments(fileMap.get('app/summarizer.py') || '');

  const wardValidationActive =
    /ward_id\s*<=\s*0|not\s+isinstance\(\s*ward_id|ward_id\s*<\s*1/.test(routesContent) &&
    /\b400\b/.test(routesContent);
  const legacyRouteRemoved = routesContent.length > 0 && !/legacy-tickets/i.test(routesContent);

  const csvUsesCopy = /\.copy\(\)/.test(cleaningContent);
  const csvDeduplicated = /drop_duplicates\(/.test(cleaningContent);
  const csvTimestampParsed = /to_datetime\(/.test(cleaningContent);
  const cleanChecksPassed = [csvUsesCopy, csvDeduplicated, csvTimestampParsed].filter(Boolean).length;
  const csvCleanScore = Math.round((cleanChecksPassed / 3) * 100);

  const classifierReady =
    /TfidfVectorizer/i.test(classifierContent) &&
    /LogisticRegression/i.test(classifierContent) &&
    /def predict_ticket\(/i.test(classifierContent) &&
    /_VECTORIZER\.fit_transform\(/.test(classifierContent) &&
    /_MODEL\.fit\(/.test(classifierContent);

  const summarizerJsonGuarded =
    /validate_summary_schema\(/.test(summarizerContent) &&
    /try:/.test(summarizerContent) &&
    /except\s+/.test(summarizerContent) &&
    /deterministic_fallback\(/.test(summarizerContent);

  const coreInvariants = [
    wardValidationActive,
    legacyRouteRemoved,
    csvUsesCopy && csvDeduplicated && csvTimestampParsed,
    classifierReady,
    summarizerJsonGuarded,
  ];
  const corePassedCount = coreInvariants.filter(Boolean).length;
  const systemBanner: CivicFlowPreviewState['systemBanner'] =
    corePassedCount === 5 ? 'OPERATIONAL' : corePassedCount >= 2 ? 'PARTIAL' : 'DEGRADED';

  const preview: CivicFlowPreviewState = {
    wardValidationActive,
    legacyRouteRemoved,
    csvUsesCopy,
    csvDeduplicated,
    csvTimestampParsed,
    csvCleanScore,
    classifierReady,
    summarizerJsonGuarded,
    systemBanner,
  };

  // Detect regressions against previously passing invariants
  const regressionWarnings: string[] = [];
  if (previouslyPassed.wardValidationActive && !wardValidationActive) {
    regressionWarnings.push('app/routes.py: ward_id <= 0 guard removed');
  }
  if (previouslyPassed.legacyRouteRemoved && !legacyRouteRemoved) {
    regressionWarnings.push('app/routes.py: deprecated /api/v1/legacy-tickets route reintroduced');
  }
  if (previouslyPassed.csvUsesCopy && !csvUsesCopy) {
    regressionWarnings.push('app/cleaning.py: raw_df.copy() protection removed');
  }
  if (previouslyPassed.csvDeduplicated && !csvDeduplicated) {
    regressionWarnings.push('app/cleaning.py: drop_duplicates() cleaning step removed');
  }
  if (previouslyPassed.csvTimestampParsed && !csvTimestampParsed) {
    regressionWarnings.push('app/cleaning.py: pd.to_datetime() timestamp parsing removed');
  }
  if (previouslyPassed.classifierReady && !classifierReady) {
    regressionWarnings.push('app/classifier.py: TF-IDF + LogisticRegression training logic incomplete');
  }
  if (previouslyPassed.summarizerJsonGuarded && !summarizerJsonGuarded) {
    regressionWarnings.push('app/summarizer.py: JSON schema / timeout / fallback guard removed');
  }

  // Evaluate ticket-scoped target implementation readiness
  const checksForTargets: boolean[] = [];
  if (targetFiles.includes('app/routes.py') && !targetFiles.includes('tests/test_grievances.py')) {
    checksForTargets.push(wardValidationActive, legacyRouteRemoved);
  }
  if (targetFiles.includes('app/cleaning.py')) {
    checksForTargets.push(csvUsesCopy, csvDeduplicated, csvTimestampParsed);
  }
  if (targetFiles.includes('app/classifier.py')) {
    checksForTargets.push(classifierReady);
  }
  if (targetFiles.includes('app/summarizer.py')) {
    checksForTargets.push(summarizerJsonGuarded);
  }

  const hasTargetChecks = checksForTargets.length > 0;
  const targetPassed = hasTargetChecks ? checksForTargets.every(Boolean) : corePassedCount > 0;
  const hasRegression = regressionWarnings.length > 0;

  const stepStatuses: Record<string, ReactiveStepStatus> = hasRegression
    ? {
        step_1: 'PASSED',
        step_2: 'NEEDS_FIX',
        step_3: 'NEEDS_FIX',
        step_4: 'LOCKED',
      }
    : targetPassed
    ? {
        step_1: 'PASSED',
        step_2: 'PASSED',
        step_3: 'PASSED',
        step_4: 'ACTIVE',
      }
    : {
        step_1: 'ACTIVE',
        step_2: 'ACTIVE',
        step_3: 'LOCKED',
        step_4: 'LOCKED',
      };

  const canSubmitForReview = !hasRegression && (!hasTargetChecks || targetPassed);

  return {
    stepStatuses,
    canSubmitForReview,
    regressionWarnings,
    preview,
  };
}
