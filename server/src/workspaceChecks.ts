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

  // 5. Fallback / custom workspace file check if no blueprint files were matched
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
