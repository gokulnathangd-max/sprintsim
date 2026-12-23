import { useEffect, useRef, useState } from 'react';
import { FileCode, Play, Save, Terminal, X } from 'lucide-react';
import { api } from '../api';
import type { User } from '../types';

interface VirtualLabViewProps {
  roomId: string;
  activeWaveNumber: number;
  user: User;
  onOpenAiWithQuestion?: (question: string) => void;
}

const MODULE_ID = 'DAY_01_PROJECT_INIT';
const MODULE_TITLE = 'Day 01: Project Init';
const MARKS_TOTAL = 20;
const START_DATE = '23 Dec, 26';
const END_DATE = '05 Jan, 27';

// Light-mode portal palette
const PAGE_BG = '#f8fafc';
const CARD_BG = '#ffffff';
const BORDER = '#e2e8f0';
const TEXT_PRIMARY = '#0f172a';
const TEXT_SECONDARY = '#475569';
const TEXT_MUTED = '#94a3b8';
const ACCENT = '#0b4f5c';
const ACCENT_HOVER = '#09404d';
const GREEN_TEXT = '#047857';
const GREEN_BG = '#ecfdf5';
const RED_TEXT = '#b91c1c';
const RED_BG = '#fef2f2';

// Dark IDE palette
const IDE_BG = '#0d1117';
const IDE_SIDEBAR = '#111827';
const IDE_PANE = '#111827';
const IDE_BORDER = '#1f2937';
const IDE_TEXT = '#e5e7eb';
const IDE_TEXT_MUTED = '#9ca3af';
const EDITOR_BG = '#0d1117';
const CONSOLE_BG = '#090d16';
const GREEN = '#10b981';
const RED = '#ef4444';
const BLUE = '#3b82f6';

const STARTER_CODE = `def init_project_spec():
    return {
        "name": "",       # TODO 1: "civicflow-lab" (lowercase, hyphens only)
        "version": "",    # TODO 2: "0.1.0"
        "folders": [],    # TODO 3: ["src", "data", "tests"]
    }`;

const README_CONTENT = `# Day 01: Project Init

## Objective
Implement the \`init_project_spec()\` function in starter.py to define the project scaffold specification.

## Requirements
1. Set \`name\` to \`"civicflow-lab"\` (lowercase, hyphens only).
2. Set \`version\` to \`"0.1.0"\`.
3. Set \`folders\` to \`["src", "data", "tests"]\`.

## Submission
Edit starter.py in the right pane, then select **Run Tests** to validate your implementation against the three checks above. A score of 20/20 clears the module.`;

// Pre-flight checks applied to user code
function runChecks(code: string): { name: string; passed: boolean; detail: string }[] {
  const checks: { name: string; passed: boolean; detail: string }[] = [];

  // Check 1: name === "civicflow-lab"
  const nameMatch = code.match(/"name"\s*:\s*"([^"]*)"/);
  const nameVal = nameMatch ? nameMatch[1] : '';
  checks.push({
    name: 'Project name is "civicflow-lab"',
    passed: nameVal === 'civicflow-lab',
    detail: nameVal ? `found "${nameVal}"` : 'not found',
  });

  // Check 2: version === "0.1.0"
  const versionMatch = code.match(/"version"\s*:\s*"([^"]*)"/);
  const versionVal = versionMatch ? versionMatch[1] : '';
  checks.push({
    name: 'Project version is "0.1.0"',
    passed: versionVal === '0.1.0',
    detail: versionVal ? `found "${versionVal}"` : 'not found',
  });

  // Check 3: folders === ["src", "data", "tests"]
  const foldersMatch = code.match(/"folders"\s*:\s*\[([^\]]*)\]/);
  const foldersRaw = foldersMatch ? foldersMatch[1] : '';
  const foldersVal = foldersRaw
    .split(',')
    .map((s) => s.trim().replace(/"/g, ''))
    .filter(Boolean);
  const foldersOk =
    foldersVal.length === 3 &&
    foldersVal[0] === 'src' &&
    foldersVal[1] === 'data' &&
    foldersVal[2] === 'tests';
  checks.push({
    name: 'Project folders are ["src", "data", "tests"]',
    passed: foldersOk,
    detail: foldersRaw ? `[${foldersVal.join(', ')}]` : 'not found',
  });

  return checks;
}

const baseStyle: React.CSSProperties = {
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
};

const cardStyle: React.CSSProperties = {
  backgroundColor: CARD_BG,
  border: `1px solid ${BORDER}`,
  borderRadius: '8px',
};

export function VirtualLabView({ roomId, activeWaveNumber, user }: VirtualLabViewProps) {
  const [screen, setScreen] = useState<'portal' | 'workspace'>('portal');
  const [status, setStatus] = useState<'not-started' | 'cleared'>('not-started');
  const [score, setScore] = useState(0);
  const [code, setCode] = useState(STARTER_CODE);
  const [unsaved, setUnsaved] = useState(false);
  const [checkResults, setCheckResults] = useState<
    Array<{ name: string; passed: boolean; detail: string }>
  >([]);
  const [running, setRunning] = useState(false);
  const consoleRef = useRef<HTMLDivElement>(null);

  function addConsoleLine(text: string, type: 'system' | 'input' | 'output' | 'pass' | 'fail' = 'system') {
    if (!consoleRef.current) return;
    const line = document.createElement('div');
    line.className = 'console-line mb-0.5';
    line.textContent = text;
    if (type === 'pass') line.style.color = GREEN;
    if (type === 'fail') line.style.color = RED;
    if (type === 'input') line.style.color = BLUE;
    consoleRef.current.appendChild(line);
    consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
  }

  async function loadLabContent() {
    try {
      const res = await api.rooms.getLabContent(roomId, activeWaveNumber);
      if (res.starterCode) {
        setCode(res.starterCode);
      }
    } catch (err) {
      // Fall back to default starter code if API unavailable
    }
  }

  useEffect(() => {
    loadLabContent();
  }, [roomId, activeWaveNumber]);

  function handleSave() {
    setUnsaved(false);
    addConsoleLine('$ file saved: starter.py', 'system');
  }

  function handleRunTests() {
    setRunning(true);
    setCheckResults([]);
    addConsoleLine('$ python test_gate.py starter.py', 'input');

    setTimeout(() => {
      const results = runChecks(code);
      setCheckResults(results);

      const passed = results.filter((r) => r.passed).length;
      const newScore = Math.round((passed / results.length) * MARKS_TOTAL);
      setScore(newScore);

      results.forEach((r) => {
        addConsoleLine(`${r.passed ? 'PASS' : 'FAIL'} — ${r.name} (${r.detail})`, r.passed ? 'pass' : 'fail');
      });

      if (passed === results.length) {
        setStatus('cleared');
        addConsoleLine('All checks passed. Module cleared. Score: 20/20', 'system');
      } else {
        addConsoleLine(`Score: ${newScore}/${MARKS_TOTAL}. Fix failing checks and run again.`, 'system');
      }

      setRunning(false);
    }, 600);
  }

  function handleBack() {
    setScreen('portal');
    setCode(STARTER_CODE);
    setUnsaved(false);
    setCheckResults([]);
    setScore(0);
    setStatus('not-started');
  }

  // Portal screen
  const portal = (
    <div style={{ ...baseStyle, minHeight: '100vh' }}>
      <div style={{ padding: '24px 32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
          <span style={{ fontWeight: 600, color: TEXT_PRIMARY, fontSize: 16 }}>INTERNSHIP SYNOVERS</span>
          <span style={{ color: TEXT_MUTED, fontSize: 12, fontFamily: 'monospace' }}>|</span>
          <span style={{ color: TEXT_SECONDARY, fontSize: 14 }}>{MODULE_TITLE}</span>
        </div>

        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <div
            style={{
              ...cardStyle,
              padding: '32px 40px',
              border: `1px solid ${BORDER}`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
              <div>
                <div style={{ color: TEXT_MUTED, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Module ID
                </div>
                <div style={{ color: TEXT_PRIMARY, fontSize: 16, fontWeight: 600, fontFamily: 'monospace' }}>
                  {MODULE_ID}
                </div>
              </div>
              <div
                style={{
                  padding: '6px 12px',
                  borderRadius: '4px',
                  fontSize: 12,
                  fontWeight: 600,
                  backgroundColor: status === 'cleared' ? GREEN_BG : RED_BG,
                  color: status === 'cleared' ? GREEN_TEXT : RED_TEXT,
                  border: `1px solid ${status === 'cleared' ? GREEN_TEXT : RED_TEXT}`,
                }}
              >
                {status === 'cleared' ? 'Cleared' : 'Not Started'}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 24, marginBottom: 24 }}>
              <div style={{ flex: 1 }}>
                <div style={{ color: TEXT_MUTED, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Score
                </div>
                <div style={{ color: TEXT_PRIMARY, fontSize: 20, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {score} / {MARKS_TOTAL}
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ color: TEXT_MUTED, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                  Dates
                </div>
                <div style={{ color: TEXT_PRIMARY, fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>
                  {START_DATE} – {END_DATE}
                </div>
              </div>
            </div>

            <button
              onClick={() => setScreen('workspace')}
              disabled={running}
              style={{
                width: '100%',
                padding: '12px 24px',
                backgroundColor: ACCENT,
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontSize: 14,
                fontWeight: 600,
                cursor: running ? 'not-allowed' : 'pointer',
                opacity: running ? 0.6 : 1,
                transition: 'background-color 0.15s ease',
              }}
              onMouseEnter={(e) => {
                if (!running) (e.currentTarget as HTMLButtonElement).style.backgroundColor = ACCENT_HOVER;
              }}
              onMouseLeave={(e) => {
                if (!running) (e.currentTarget as HTMLButtonElement).style.backgroundColor = ACCENT;
              }}
            >
              Open Lab
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  // Workspace screen
  const workspace = (
    <div style={{ ...baseStyle, backgroundColor: IDE_BG, color: IDE_TEXT, minHeight: '100vh' }}>
      {/* Top bar */}
      <div style={{ backgroundColor: IDE_SIDEBAR, borderBottom: `1px solid ${IDE_BORDER}`, padding: '10px 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
        <button
          onClick={handleBack}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: 'none',
            border: 'none',
            color: IDE_TEXT_MUTED,
            fontSize: 13,
            cursor: 'pointer',
            padding: '6px 12px',
            borderRadius: '4px',
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = IDE_TEXT; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = IDE_TEXT_MUTED; }}
        >
          <X size={14} /> Back
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: TEXT_PRIMARY, fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {MODULE_ID} — {MODULE_TITLE}
          </div>
          <div style={{ color: IDE_TEXT_MUTED, fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
            {code.length} characters · {unsaved ? 'Unsaved' : 'Saved'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={handleSave}
            disabled={!unsaved || running}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: IDE_SIDEBAR,
              border: `1px solid ${IDE_BORDER}`,
              color: IDE_TEXT,
              fontSize: 12,
              padding: '6px 12px',
              borderRadius: '4px',
              cursor: (!unsaved || running) ? 'not-allowed' : 'pointer',
              opacity: (!unsaved || running) ? 0.5 : 1,
            }}
          >
            <Save size={14} /> Save
          </button>
          <button
            onClick={handleRunTests}
            disabled={running}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: ACCENT,
              border: 'none',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 600,
              padding: '6px 16px',
              borderRadius: '4px',
              cursor: running ? 'not-allowed' : 'pointer',
              opacity: running ? 0.6 : 1,
            }}
          >
            <Play size={14} /> Run Tests
          </button>
        </div>
      </div>

      {/* Split panes */}
      <div style={{ display: 'flex', flex: 1, height: 'calc(100vh - 52px)' }}>
        {/* Left pane: README + fixtures */}
        <div style={{ width: '34%', borderRight: `1px solid ${IDE_BORDER}`, backgroundColor: IDE_SIDEBAR, display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#0a0b10' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: IDE_TEXT_MUTED, fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <FileCode size={14} /> README.md
            </div>
          </div>
          <div style={{ flex: 1, overflow: 'auto', padding: '20px', fontSize: 13, lineHeight: 1.6, color: IDE_TEXT }}>
            {README_CONTENT.split('\n').map((line, i) => (
              <div key={i} style={{ marginBottom: 14, whiteSpace: 'pre-wrap' }}>
                {line.startsWith('# ') ? (
                  <div style={{ color: IDE_TEXT, fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{line.slice(2)}</div>
                ) : line.startsWith('## ') ? (
                  <div style={{ color: BLUE, fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{line.slice(3)}</div>
                ) : line.startsWith('1.') || line.startsWith('2.') || line.startsWith('3.') ? (
                  <div style={{ color: IDE_TEXT, paddingLeft: 16 }}>{line}</div>
                ) : line.startsWith('`') && line.endsWith('`') ? (
                  <div style={{ color: '#ff7b72', fontFamily: 'monospace', fontSize: 12, backgroundColor: '#0d1117', padding: '2px 6px', borderRadius: '3px', display: 'inline-block' }}>{line}</div>
                ) : (
                  <div style={{ color: IDE_TEXT_MUTED }}>{line}</div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right pane: Editor + console */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: IDE_BG }}>
          {/* Editor */}
          <div style={{ flex: 1, borderBottom: `1px solid ${IDE_BORDER}`, display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '10px 16px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#0a0b10', display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: IDE_TEXT_MUTED, fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <Terminal size={14} /> starter.py
              </div>
              <div style={{ color: TEXT_MUTED, fontSize: 11 }}>Python · read-write</div>
            </div>
            <textarea
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setUnsaved(true);
              }}
              style={{
                flex: 1,
                width: '100%',
                backgroundColor: EDITOR_BG,
                color: EDITOR_TEXT,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: 13,
                lineHeight: 1.5,
                padding: '16px',
                border: 'none',
                outline: 'none',
                resize: 'none',
                tabSize: 2,
                whiteSpace: 'pre',
                spellCheck: false,
              }}
            />
          </div>

          {/* Console */}
          <div style={{ height: '38%', borderTop: `1px solid ${IDE_BORDER}`, backgroundColor: CONSOLE_BG, display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '8px 16px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#07080c', display: 'flex', alignItems: 'center', gap: 8, color: IDE_TEXT_MUTED, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <Terminal size={12} /> Test Console
            </div>
            <div ref={consoleRef} style={{ flex: 1, overflowY: 'auto', padding: '12px 16px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', fontSize: 12, color: IDE_TEXT }}>
              <div style={{ color: IDE_TEXT_MUTED }}>$ ready</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // Check results badge (shown below top bar when tests have run)
  const resultsBanner = checkResults.length > 0 ? (
    <div style={{ padding: '10px 20px', borderBottom: `1px solid ${IDE_BORDER}`, backgroundColor: '#0a0b10', display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      {checkResults.map((r, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: r.passed ? GREEN : RED,
            }}
          />
          <span style={{ color: r.passed ? GREEN : RED, fontVariantNumeric: 'tabular-nums' }}>
            {r.passed ? '✓' : '✗'} {r.name}
          </span>
        </div>
      ))}
      <div style={{ marginLeft: 'auto', color: IDE_TEXT_MUTED, fontSize: 11 }}>
        Score: {score} / {MARKS_TOTAL}
      </div>
    </div>
  ) : null;

  return screen === 'portal' ? portal : (
    <>
      {workspace}
      {resultsBanner}
    </>
  );
}
