const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');

const SUB_EXERCISES = [
  {
    id: '1.1',
    key: 'env_setup',
    shortLabel: '1.1 Setup',
    title: '1.1 Environment Setup',
    objective:
      'Verify your Python 3 runtime and inspect README.md and fixtures/sample_grievances.csv in your isolated workspace.',
    rationale:
      'Reproducible environments prevent "works on my machine" failures before any feature code is written.',
    acceptanceCriteria: [
      'Workspace contains starter.py, README.md, and fixtures/sample_grievances.csv.',
      'python3 --version runs cleanly in the integrated terminal.',
      'fixtures/sample_grievances.csv remains unmodified read-only input.',
    ],
    commands: ['python3 --version', 'ls -la'],
  },
  {
    id: '1.2',
    key: 'project_scaffolding',
    shortLabel: '1.2 Scaffold',
    title: '1.2 Project Scaffolding',
    objective:
      'Open starter.py and implement init_project_spec() to return the validated CivicFlow project specification dictionary.',
    rationale:
      'Consistent slug naming, semantic versioning (0.1.0), standard folders, and secret exclusions keep squad repositories clean.',
    acceptanceCriteria: [
      'Return dict with keys: name, version, folders, read_only.',
      'name is lowercase hyphenated slug >= 3 chars (e.g. "civicflow-lab").',
      'version equals "0.1.0".',
      'folders includes "src", "data", "tests" (lowercase, no spaces).',
      'read_only includes "README.md" and "sample_grievances.csv".',
      'Never include passwords.txt, temp.tmp, or .env.',
    ],
    commands: ['python3 starter.py'],
  },
  {
    id: '1.3',
    key: 'git_init',
    shortLabel: '1.3 Git Init',
    title: '1.3 Git Initialization',
    objective:
      'Initialize Git in your lab workspace so your scaffolding changes are tracked for PR review.',
    rationale:
      'SprintSim enforces PR-based peer review and clean commit hygiene without leaking secrets.',
    acceptanceCriteria: [
      'Run git init in the integrated terminal.',
      'Verify .git directory exists in the workspace root.',
    ],
    commands: ['git init', 'git status'],
  },
  {
    id: '1.4',
    key: 'core_build_tests',
    shortLabel: '1.4 Tests',
    title: '1.4 Core Build & Tests',
    objective:
      'Run the automated Day 01 verification gate and confirm all 6 checks pass with a 20/20 score.',
    rationale:
      'Automated gate checks mirror CI/CD pipelines: every check must pass deterministically before review.',
    acceptanceCriteria: [
      'Save starter.py (Ctrl+S or Auto Save).',
      'Click "Run & Evaluate Test Cases" below.',
      'All 6 checks report PASS and score reaches 20/20.',
    ],
    commands: ['python3 test_gate.py'],
  },
];

function getSprintSimConfig() {
  let fileCfg = {};
  const folders = vscode.workspace.workspaceFolders;
  if (folders && folders.length > 0) {
    const cfgPath = path.join(folders[0].uri.fsPath, '.vscode', 'sprintsim.json');
    if (fs.existsSync(cfgPath)) {
      try {
        fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      } catch {
        fileCfg = {};
      }
    }
  }
  return {
    apiUrl: process.env.SPRINTSIM_API_URL || fileCfg.apiUrl || 'http://127.0.0.1:3001',
    roomId: process.env.SPRINTSIM_ROOM_ID || fileCfg.roomId || '',
    dayNumber: Number(process.env.SPRINTSIM_DAY_NUMBER || fileCfg.dayNumber || 1),
    sessionToken: process.env.SPRINTSIM_SESSION_TOKEN || fileCfg.sessionToken || '',
    publicUrl: process.env.SPRINTSIM_PUBLIC_URL || fileCfg.publicUrl || '',
  };
}

function apiRequest(method, apiPath, body) {
  const cfg = getSprintSimConfig();
  const targetUrl = new URL(apiPath, cfg.apiUrl);
  const client = targetUrl.protocol === 'https:' ? https : http;
  const payload = body !== undefined ? JSON.stringify(body) : null;

  const headers = {
    'Content-Type': 'application/json',
  };
  if (cfg.sessionToken) {
    headers.Cookie = `sprintsim_session=${encodeURIComponent(cfg.sessionToken)}`;
  }
  if (payload !== null) {
    headers['Content-Length'] = Buffer.byteLength(payload);
  }

  return new Promise((resolve, reject) => {
    const req = client.request(
      targetUrl,
      { method, headers, timeout: 15000 },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk.toString();
        });
        res.on('end', () => {
          let parsed = {};
          try {
            parsed = raw ? JSON.parse(raw) : {};
          } catch {
            parsed = { raw };
          }
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `HTTP ${res.statusCode}`));
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });
    if (payload !== null) {
      req.write(payload);
    }
    req.end();
  });
}

class SprintSimLabViewProvider {
  constructor(extensionUri) {
    this._extensionUri = extensionUri;
    this._view = undefined;
  }

  resolveWebviewView(webviewView) {
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri],
    };

    webviewView.webview.html = this._getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      const cfg = getSprintSimConfig();
      if (!cfg.roomId) {
        webviewView.webview.postMessage({
          type: 'error',
          message: 'Missing SprintSim room context in this workspace.',
        });
        return;
      }

      try {
        if (msg.type === 'init') {
          const [content, progress] = await Promise.all([
            apiRequest('GET', `/api/rooms/${encodeURIComponent(cfg.roomId)}/lab-content/${cfg.dayNumber}`).catch(
              () => null
            ),
            apiRequest('GET', `/api/rooms/${encodeURIComponent(cfg.roomId)}/lab-progress/my`).catch(
              () => null
            ),
          ]);

          webviewView.webview.postMessage({
            type: 'initData',
            config: {
              roomId: cfg.roomId,
              dayNumber: cfg.dayNumber,
              dashboardUrl: cfg.publicUrl ? `${cfg.publicUrl}/rooms/${cfg.roomId}` : '',
            },
            exercises: SUB_EXERCISES,
            content,
            progress,
          });
        } else if (msg.type === 'runTests') {
          await vscode.workspace.saveAll(false);
          const result = await apiRequest(
            'POST',
            `/api/rooms/${encodeURIComponent(cfg.roomId)}/lab-gate/${cfg.dayNumber}`,
            {}
          );
          webviewView.webview.postMessage({
            type: 'gateResult',
            result,
          });
        } else if (msg.type === 'askAi') {
          let codeSnippet = '';
          const folders = vscode.workspace.workspaceFolders;
          if (folders && folders.length > 0) {
            const starterPath = path.join(folders[0].uri.fsPath, 'starter.py');
            if (fs.existsSync(starterPath)) {
              codeSnippet = fs.readFileSync(starterPath, 'utf-8').slice(0, 3500);
            }
          }
          const reply = await apiRequest('POST', `/api/rooms/${encodeURIComponent(cfg.roomId)}/ai/chat`, {
            message: String(msg.prompt || ''),
            filePath: 'starter.py',
            codeSnippet,
          });
          webviewView.webview.postMessage({
            type: 'aiReply',
            reply,
          });
        } else if (msg.type === 'openFile') {
          const folders = vscode.workspace.workspaceFolders;
          if (folders && folders.length > 0) {
            const target = path.join(folders[0].uri.fsPath, String(msg.filePath || 'starter.py'));
            if (fs.existsSync(target)) {
              const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(target));
              await vscode.window.showTextDocument(doc, { preview: false });
            }
          }
        } else if (msg.type === 'returnToDashboard') {
          const url = cfg.publicUrl
            ? `${cfg.publicUrl}/rooms/${cfg.roomId}`
            : `${cfg.apiUrl}/rooms/${cfg.roomId}`;
          await vscode.env.openExternal(vscode.Uri.parse(url));
        }
      } catch (err) {
        webviewView.webview.postMessage({
          type: 'error',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    });
  }

  _getHtml(webview) {
    const nonce = String(Date.now());
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SprintSim Lab</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
      font-size: var(--vscode-font-size, 13px);
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
      line-height: 1.45;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--vscode-panel-border, #334155);
      margin-bottom: 10px;
    }
    .badge {
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .score-pill {
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      padding: 2px 7px;
      border-radius: 4px;
      background: rgba(16, 185, 129, 0.16);
      color: #6ee7b7;
    }
    .stepper {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
      margin-bottom: 12px;
    }
    .step-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 6px 8px;
      border-radius: 5px;
      border: 1px solid var(--vscode-panel-border, #334155);
      background: var(--vscode-editor-background);
      color: var(--vscode-foreground);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
    }
    .step-btn.active {
      border-color: var(--vscode-focusBorder, #3b82f6);
      background: var(--vscode-list-activeSelectionBackground, #1d4ed8);
      color: var(--vscode-list-activeSelectionForeground, #ffffff);
    }
    .step-btn.locked {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .step-btn.passed {
      border-color: #10b981;
    }
    .tabs {
      display: flex;
      gap: 6px;
      margin-bottom: 10px;
      border-bottom: 1px solid var(--vscode-panel-border, #334155);
      padding-bottom: 8px;
    }
    .tab-btn {
      flex: 1;
      padding: 6px 8px;
      border-radius: 4px;
      border: 1px solid var(--vscode-panel-border, #334155);
      background: transparent;
      color: var(--vscode-foreground);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .tab-btn.active {
      background: var(--vscode-button-secondaryBackground, #334155);
      color: var(--vscode-button-secondaryForeground, #ffffff);
    }
    .card {
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border, #334155);
      border-radius: 6px;
      padding: 10px;
      margin-bottom: 10px;
    }
    .card-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 6px;
    }
    h3 {
      margin: 0 0 8px;
      font-size: 14px;
      font-weight: 700;
    }
    ul.criteria {
      margin: 0;
      padding-left: 16px;
      font-size: 12px;
    }
    ul.criteria li { margin-bottom: 4px; }
    .cmd-box {
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 11px;
      background: var(--vscode-terminal-background, #090d16);
      padding: 6px 8px;
      border-radius: 4px;
      border: 1px solid var(--vscode-panel-border, #334155);
      color: #6ee7b7;
    }
    .primary-btn {
      width: 100%;
      padding: 8px 12px;
      border: none;
      border-radius: 5px;
      background: var(--vscode-button-background, #2563eb);
      color: var(--vscode-button-foreground, #ffffff);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      margin-bottom: 8px;
    }
    .primary-btn:hover { background: var(--vscode-button-hoverBackground, #1d4ed8); }
    .primary-btn:disabled { opacity: 0.55; cursor: wait; }
    .secondary-btn {
      width: 100%;
      padding: 7px 10px;
      border-radius: 5px;
      border: 1px solid var(--vscode-panel-border, #334155);
      background: var(--vscode-button-secondaryBackground, #1e293b);
      color: var(--vscode-button-secondaryForeground, #e2e8f0);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      margin-bottom: 8px;
    }
    .check-row {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 4px;
      border: 1px solid var(--vscode-panel-border, #334155);
      margin-bottom: 6px;
      font-size: 11px;
    }
    .tag-pass {
      font-weight: 700;
      color: #34d399;
      flex-shrink: 0;
    }
    .tag-fail {
      font-weight: 700;
      color: #f87171;
      flex-shrink: 0;
    }
    .ai-messages {
      max-height: 240px;
      overflow-y: auto;
      margin-bottom: 8px;
    }
    .ai-msg {
      padding: 8px;
      border-radius: 5px;
      border: 1px solid var(--vscode-panel-border, #334155);
      margin-bottom: 6px;
      font-size: 12px;
      white-space: pre-wrap;
    }
    .ai-msg.user { background: rgba(59, 130, 246, 0.12); }
    .ai-msg.assistant { background: var(--vscode-editor-background); }
    textarea {
      width: 100%;
      min-height: 60px;
      padding: 8px;
      border-radius: 4px;
      border: 1px solid var(--vscode-input-border, #334155);
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      font-family: inherit;
      font-size: 12px;
      margin-bottom: 6px;
      resize: vertical;
    }
    .error-banner {
      padding: 8px;
      border-radius: 4px;
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.4);
      color: #fca5a5;
      font-size: 11px;
      margin-bottom: 8px;
    }
    .footer-links {
      display: flex;
      gap: 6px;
      margin-top: 10px;
    }
  </style>
</head>
<body>
  <div class="header">
    <span class="badge" id="moduleBadge">DAY_01_LAB</span>
    <span class="score-pill" id="scorePill">Score: 0/20</span>
  </div>

  <div id="errorBox" class="error-banner" style="display:none;"></div>

  <div class="stepper" id="stepper"></div>

  <div class="tabs">
    <button class="tab-btn active" id="tabGuideBtn" type="button">Exercise &amp; Tests</button>
    <button class="tab-btn" id="tabAiBtn" type="button">Socratic AI</button>
  </div>

  <div id="guidePane">
    <div class="card">
      <h3 id="exTitle">Loading exercise...</h3>
      <div class="card-title">Objective</div>
      <p id="exObjective" style="margin:0 0 8px;font-size:12px;"></p>
      <div class="card-title">Engineering Rationale</div>
      <p id="exRationale" style="margin:0 0 8px;font-size:12px;opacity:0.85;"></p>
      <div class="card-title">Acceptance Criteria</div>
      <ul class="criteria" id="exCriteria"></ul>
    </div>

    <div class="card">
      <div class="card-title">Suggested Commands</div>
      <div class="cmd-box" id="exCommands"></div>
    </div>

    <button class="secondary-btn" id="openStarterBtn" type="button">Open starter.py in Editor</button>
    <button class="primary-btn" id="runTestsBtn" type="button">Run &amp; Evaluate Test Cases</button>
    <button class="secondary-btn" id="nextExBtn" type="button" style="display:none;">Next Exercise &rarr;</button>

    <div id="resultsBox"></div>
  </div>

  <div id="aiPane" style="display:none;">
    <div class="card">
      <div class="card-title">Advisory Socratic Mentor</div>
      <div style="font-size:11px;opacity:0.8;">
        Explains concepts and errors in English without writing full copy-paste solutions.
      </div>
    </div>
    <div class="ai-messages" id="aiMessages"></div>
    <textarea id="aiInput" placeholder="Ask a question about starter.py or failing checks..."></textarea>
    <button class="primary-btn" id="askAiBtn" type="button">Ask Socratic AI</button>
  </div>

  <div class="footer-links">
    <button class="secondary-btn" id="dashboardBtn" type="button">Return to Dashboard</button>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    let exercises = [];
    let activeIdx = 0;
    let unlockedIdx = 0;
    let passedIds = new Set();
    let lastChecks = [];
    let aiMsgs = [];

    const errorBox = document.getElementById('errorBox');
    const stepper = document.getElementById('stepper');
    const guidePane = document.getElementById('guidePane');
    const aiPane = document.getElementById('aiPane');
    const tabGuideBtn = document.getElementById('tabGuideBtn');
    const tabAiBtn = document.getElementById('tabAiBtn');
    const runTestsBtn = document.getElementById('runTestsBtn');
    const nextExBtn = document.getElementById('nextExBtn');
    const openStarterBtn = document.getElementById('openStarterBtn');
    const dashboardBtn = document.getElementById('dashboardBtn');
    const askAiBtn = document.getElementById('askAiBtn');
    const aiInput = document.getElementById('aiInput');
    const aiMessages = document.getElementById('aiMessages');
    const resultsBox = document.getElementById('resultsBox');

    function showError(msg) {
      if (!msg) {
        errorBox.style.display = 'none';
        return;
      }
      errorBox.textContent = msg;
      errorBox.style.display = 'block';
    }

    function renderStepper() {
      stepper.innerHTML = '';
      exercises.forEach((ex, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isLocked = idx > unlockedIdx;
        const isPassed = passedIds.has(ex.id);
        btn.className = 'step-btn' + (idx === activeIdx ? ' active' : '') + (isLocked ? ' locked' : '') + (isPassed ? ' passed' : '');
        btn.disabled = isLocked;
        btn.innerHTML = '<span>' + ex.shortLabel + '</span><span>' + (isPassed ? '✓' : isLocked ? '🔒' : '•') + '</span>';
        btn.addEventListener('click', () => {
          if (!isLocked) {
            activeIdx = idx;
            renderStepper();
            renderExercise();
          }
        });
        stepper.appendChild(btn);
      });
    }

    function renderExercise() {
      const ex = exercises[activeIdx];
      if (!ex) return;
      document.getElementById('exTitle').textContent = ex.title;
      document.getElementById('exObjective').textContent = ex.objective;
      document.getElementById('exRationale').textContent = ex.rationale;
      const ul = document.getElementById('exCriteria');
      ul.innerHTML = '';
      ex.acceptanceCriteria.forEach((item) => {
        const li = document.createElement('li');
        li.textContent = item;
        ul.appendChild(li);
      });
      document.getElementById('exCommands').textContent = ex.commands.map((c) => '$ ' + c).join('\\n');
      nextExBtn.style.display = (activeIdx < exercises.length - 1 && unlockedIdx > activeIdx) ? 'block' : 'none';
    }

    function renderChecks() {
      resultsBox.innerHTML = '';
      if (!lastChecks.length) return;
      lastChecks.forEach((chk) => {
        const row = document.createElement('div');
        row.className = 'check-row';
        const tag = document.createElement('span');
        tag.className = chk.passed ? 'tag-pass' : 'tag-fail';
        tag.textContent = chk.passed ? '[PASS]' : '[FAIL]';
        const detail = document.createElement('span');
        detail.textContent = chk.detail;
        row.appendChild(tag);
        row.appendChild(detail);
        resultsBox.appendChild(row);
      });
    }

    function renderAi() {
      aiMessages.innerHTML = '';
      aiMsgs.forEach((m) => {
        const div = document.createElement('div');
        div.className = 'ai-msg ' + m.role;
        div.textContent = (m.role === 'user' ? 'You: ' : 'Mentor: ') + m.text;
        aiMessages.appendChild(div);
      });
      aiMessages.scrollTop = aiMessages.scrollHeight;
    }

    tabGuideBtn.addEventListener('click', () => {
      tabGuideBtn.classList.add('active');
      tabAiBtn.classList.remove('active');
      guidePane.style.display = 'block';
      aiPane.style.display = 'none';
    });

    tabAiBtn.addEventListener('click', () => {
      tabAiBtn.classList.add('active');
      tabGuideBtn.classList.remove('active');
      guidePane.style.display = 'none';
      aiPane.style.display = 'block';
    });

    openStarterBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'openFile', filePath: 'starter.py' });
    });

    runTestsBtn.addEventListener('click', () => {
      showError('');
      runTestsBtn.disabled = true;
      runTestsBtn.textContent = 'Evaluating...';
      vscode.postMessage({ type: 'runTests' });
    });

    nextExBtn.addEventListener('click', () => {
      if (activeIdx < exercises.length - 1 && activeIdx + 1 <= unlockedIdx) {
        activeIdx += 1;
        renderStepper();
        renderExercise();
      }
    });

    askAiBtn.addEventListener('click', () => {
      const text = aiInput.value.trim();
      if (text.length < 2) return;
      showError('');
      aiMsgs.push({ role: 'user', text });
      aiInput.value = '';
      askAiBtn.disabled = true;
      renderAi();
      vscode.postMessage({ type: 'askAi', prompt: text });
    });

    dashboardBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'returnToDashboard' });
    });

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg.type === 'initData') {
        exercises = msg.exercises || [];
        const dayStr = String(msg.config?.dayNumber || 1).padStart(2, '0');
        document.getElementById('moduleBadge').textContent = 'DAY_' + dayStr + '_PROJECT_INIT';
        const progList = msg.progress?.labProgress || [];
        const cleared = progList.some((p) => p.status === 'CLEARED');
        if (cleared) {
          unlockedIdx = exercises.length - 1;
          exercises.forEach((e) => passedIds.add(e.id));
          document.getElementById('scorePill').textContent = 'Score: 20/20';
        }
        renderStepper();
        renderExercise();
      } else if (msg.type === 'gateResult') {
        runTestsBtn.disabled = false;
        runTestsBtn.textContent = 'Run & Evaluate Test Cases';
        const r = msg.result || {};
        document.getElementById('scorePill').textContent = 'Score: ' + (r.score || 0) + '/' + (r.maxScore || 20);
        lastChecks = r.checks || [];
        if (Array.isArray(r.exercises)) {
          r.exercises.forEach((ex, i) => {
            if (ex.completed) {
              passedIds.add(ex.id);
              if (i + 1 > unlockedIdx && i + 1 < exercises.length) {
                unlockedIdx = i + 1;
              }
            }
          });
        }
        if (r.passed) {
          exercises.forEach((e) => passedIds.add(e.id));
          unlockedIdx = exercises.length - 1;
        } else if (unlockedIdx < 1) {
          unlockedIdx = 1;
        }
        renderStepper();
        renderExercise();
        renderChecks();
      } else if (msg.type === 'aiReply') {
        askAiBtn.disabled = false;
        aiMsgs.push({ role: 'assistant', text: msg.reply?.reply || 'No reply received.' });
        renderAi();
      } else if (msg.type === 'error') {
        runTestsBtn.disabled = false;
        runTestsBtn.textContent = 'Run & Evaluate Test Cases';
        askAiBtn.disabled = false;
        showError(msg.message);
      }
    });

    vscode.postMessage({ type: 'init' });
  </script>
</body>
</html>`;
  }
}

function activate(context) {
  const provider = new SprintSimLabViewProvider(context.extensionUri);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('sprintsim.labView', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  // Open the SprintSim Lab side panel automatically on workspace load
  setTimeout(() => {
    vscode.commands.executeCommand('workbench.view.extension.sprintsim-lab').then(
      () => vscode.commands.executeCommand('sprintsim.labView.focus'),
      () => {}
    );
  }, 600);
}

function deactivate() {}

module.exports = { activate, deactivate };
