const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');

const SUB_EXERCISES = [
  {
    id: '1.1',
    key: 'env_setup',
    shortLabel: '1.1 Env & Manifest',
    title: '1.1 — Virtual Environment & Dependency Manifest',
    objective:
      'Create an isolated Python virtual environment (venv/) and declare pytest in requirements.txt.',
    rationale:
      'Isolated virtual environments prevent dependency conflicts across machines and CI pipelines.',
    acceptanceCriteria: [
      'Run python3 -m venv venv in the integrated terminal.',
      'Create requirements.txt containing pytest.',
    ],
    commands: ['python3 -m venv venv', 'echo "pytest" > requirements.txt'],
    targetFile: 'requirements.txt',
  },
  {
    id: '1.2',
    key: 'project_scaffolding',
    shortLabel: '1.2 Scaffolding',
    title: '1.2 — Project Scaffolding & Filenames',
    objective:
      'Create app/__init__.py, app/main.py, tests/test_main.py, README.md, and .gitignore ignoring venv/.',
    rationale:
      'Standardized package/test separation and .gitignore hygiene keep sprint repositories clean.',
    acceptanceCriteria: [
      'Create app/__init__.py and app/main.py.',
      'Create tests/test_main.py and README.md.',
      'Create .gitignore with venv/ listed.',
    ],
    commands: ['mkdir -p app tests', 'touch app/__init__.py app/main.py tests/test_main.py .gitignore'],
    targetFile: 'app/main.py',
  },
  {
    id: '1.3',
    key: 'git_init',
    shortLabel: '1.3 Git Commit',
    title: '1.3 — Git Initialization & Clean Commit',
    objective:
      'Initialize Git, stage the project scaffold, and commit without tracking venv/.',
    rationale:
      'Clean commits without virtual environment binaries are mandatory for peer code review.',
    acceptanceCriteria: [
      'Run git init in the workspace root.',
      'Stage and commit files (git log -n 1 succeeds).',
      'Confirm git ls-files venv returns empty.',
    ],
    commands: ['git init', 'git add .', 'git commit -m "chore: initial scaffold"', 'git ls-files venv'],
    targetFile: '.gitignore',
  },
  {
    id: '1.4',
    key: 'core_build_tests',
    shortLabel: '1.4 Core & Tests',
    title: '1.4 — Core Implementation & Unit Tests',
    objective:
      'Implement format_ticket_id(prefix: str, number: int) -> str in app/main.py and write at least 2 unit tests in tests/test_main.py.',
    rationale:
      'Explicit input validation (ValueError) and automated pytest coverage prevent silent runtime defects.',
    acceptanceCriteria: [
      'format_ticket_id("SPR", 1) returns "SPR-001".',
      'Raises ValueError for empty/non-string prefix, negative numbers, or booleans.',
      'At least 2 unit tests in tests/test_main.py pass under pytest.',
    ],
    commands: ['python3 -m pytest tests/test_main.py -v'],
    targetFile: 'app/main.py',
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

  const headers = { 'Content-Type': 'application/json' };
  if (cfg.sessionToken) {
    headers.Cookie = `sprintsim_session=${encodeURIComponent(cfg.sessionToken)}`;
  }
  if (payload !== null) {
    headers['Content-Length'] = Buffer.byteLength(payload);
  }

  return new Promise((resolve, reject) => {
    const req = client.request(targetUrl, { method, headers, timeout: 25000 }, (res) => {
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
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    if (payload !== null) req.write(payload);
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

    webviewView.webview.html = this._getHtml();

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
            apiRequest('GET', `/api/rooms/${encodeURIComponent(cfg.roomId)}/lab-content/${cfg.dayNumber}`).catch(() => null),
            apiRequest('GET', `/api/rooms/${encodeURIComponent(cfg.roomId)}/lab-progress/my`).catch(() => null),
          ]);
          webviewView.webview.postMessage({
            type: 'initData',
            config: { roomId: cfg.roomId, dayNumber: cfg.dayNumber },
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
          webviewView.webview.postMessage({ type: 'gateResult', result });
        } else if (msg.type === 'askAi') {
          let codeSnippet = '';
          const folders = vscode.workspace.workspaceFolders;
          const targetRel = String(msg.targetFile || 'README.md');
          if (folders && folders.length > 0) {
            const targetPath = path.join(folders[0].uri.fsPath, targetRel);
            if (fs.existsSync(targetPath)) {
              codeSnippet = fs.readFileSync(targetPath, 'utf-8').slice(0, 3500);
            }
          }
          const contextPrefix = msg.activeExerciseTitle
            ? `[Day ${cfg.dayNumber} — ${msg.activeExerciseTitle}]${msg.latestFailure ? ` [Latest Failed Check: ${msg.latestFailure}]` : ''}\n`
            : '';
          const reply = await apiRequest('POST', `/api/rooms/${encodeURIComponent(cfg.roomId)}/ai/chat`, {
            message: `${contextPrefix}${String(msg.prompt || '')}`,
            filePath: targetRel,
            codeSnippet,
          });
          webviewView.webview.postMessage({ type: 'aiReply', reply });
        } else if (msg.type === 'openFile') {
          const folders = vscode.workspace.workspaceFolders;
          if (folders && folders.length > 0) {
            const target = path.join(folders[0].uri.fsPath, String(msg.filePath || 'app/main.py'));
            if (fs.existsSync(target)) {
              const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(target));
              await vscode.window.showTextDocument(doc, { preview: false });
            }
          }
        }
      } catch (err) {
        webviewView.webview.postMessage({
          type: 'error',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    });
  }

  _getHtml() {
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
      font-size: 12px;
      color: #e4e4e7;
      background: #18181b;
      line-height: 1.5;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 10px;
      border-bottom: 1px solid #27272a;
      margin-bottom: 10px;
    }
    .badge {
      font-family: 'JetBrains Mono', 'Fira Code', monospace;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
      background: #0f172a;
      border: 1px solid #334155;
      color: #93c5fd;
    }
    .score-pill {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 4px;
      background: #052e16;
      border: 1px solid #16a34a;
      color: #86efac;
    }
    .stepper {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
      margin-bottom: 10px;
    }
    .step-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 4px;
      border: 1px solid #27272a;
      background: #1e1e1e;
      color: #e4e4e7;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
    }
    .step-btn.active { border-color: #3b82f6; background: #1e3a8a; color: #ffffff; }
    .step-btn.passed { border-color: #16a34a; }
    .step-btn.locked { opacity: 0.45; border-color: #64748b; cursor: not-allowed; }
    .state-tag {
      font-family: 'JetBrains Mono', monospace;
      font-size: 9px;
      padding: 1px 4px;
      border-radius: 3px;
      text-transform: uppercase;
    }
    .state-pass { background: #16a34a; color: #ffffff; }
    .state-active { background: #2563eb; color: #ffffff; }
    .state-locked { background: #64748b; color: #ffffff; }
    .tabs {
      display: flex;
      gap: 6px;
      margin-bottom: 10px;
      border-bottom: 1px solid #27272a;
      padding-bottom: 8px;
    }
    .tab-btn {
      flex: 1;
      padding: 6px 8px;
      border-radius: 4px;
      border: 1px solid #27272a;
      background: #1e1e1e;
      color: #a1a1aa;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .tab-btn.active { background: #0f172a; color: #ffffff; border-color: #3b82f6; }
    .card {
      background: #1e1e1e;
      border: 1px solid #27272a;
      border-radius: 4px;
      padding: 10px;
      margin-bottom: 10px;
    }
    .card-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #94a3b8;
      margin-bottom: 4px;
    }
    h3 { margin: 0 0 8px; font-size: 13px; font-weight: 700; color: #f8fafc; }
    ul.criteria { margin: 0; padding-left: 16px; }
    ul.criteria li { margin-bottom: 4px; color: #d4d4d8; }
    .cmd-box {
      font-family: 'JetBrains Mono', 'Fira Code', monospace;
      font-size: 11px;
      background: #090d16;
      padding: 8px;
      border-radius: 4px;
      border: 1px solid #27272a;
      color: #86efac;
      white-space: pre-wrap;
    }
    .primary-btn {
      width: 100%;
      padding: 8px 12px;
      border: 1px solid #16a34a;
      border-radius: 4px;
      background: #16a34a;
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      margin-bottom: 8px;
    }
    .primary-btn:disabled { opacity: 0.55; cursor: wait; }
    .secondary-btn {
      width: 100%;
      padding: 7px 10px;
      border-radius: 4px;
      border: 1px solid #334155;
      background: #0f172a;
      color: #e2e8f0;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      margin-bottom: 8px;
    }
    .check-row {
      padding: 7px 8px;
      border-radius: 4px;
      border: 1px solid #27272a;
      background: #1e1e1e;
      margin-bottom: 6px;
      font-size: 11px;
    }
    .check-head { display: flex; align-items: flex-start; gap: 6px; }
    .tag-pass {
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 3px;
      background: #16a34a;
      color: #ffffff;
      flex-shrink: 0;
    }
    .tag-fail {
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 3px;
      background: #dc2626;
      color: #ffffff;
      flex-shrink: 0;
    }
    .hint { margin-top: 4px; color: #fca5a5; font-size: 11px; padding-left: 4px; }
    .ai-messages { max-height: 240px; overflow-y: auto; margin-bottom: 8px; }
    .ai-msg {
      padding: 8px;
      border-radius: 4px;
      border: 1px solid #27272a;
      margin-bottom: 6px;
      font-size: 12px;
      white-space: pre-wrap;
    }
    .ai-msg.user { background: #0f172a; }
    .ai-msg.assistant { background: #1e1e1e; }
    textarea {
      width: 100%;
      min-height: 60px;
      padding: 8px;
      border-radius: 4px;
      border: 1px solid #334155;
      background: #090d16;
      color: #f8fafc;
      font-family: inherit;
      font-size: 12px;
      margin-bottom: 6px;
      resize: vertical;
    }
    .error-banner {
      padding: 8px;
      border-radius: 4px;
      background: #450a0a;
      border: 1px solid #dc2626;
      color: #fecaca;
      font-size: 11px;
      margin-bottom: 8px;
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
    <button class="tab-btn active" id="tabGuideBtn" type="button">Exercise &amp; Gate</button>
    <button class="tab-btn" id="tabAiBtn" type="button">Socratic AI Mentor</button>
  </div>

  <div id="guidePane">
    <div class="card">
      <h3 id="exTitle">Loading exercise...</h3>
      <div class="card-title">Objective</div>
      <p id="exObjective" style="margin:0 0 8px;"></p>
      <div class="card-title">Engineering Rationale</div>
      <p id="exRationale" style="margin:0 0 8px;color:#a1a1aa;"></p>
      <div class="card-title">Acceptance Criteria</div>
      <ul class="criteria" id="exCriteria"></ul>
    </div>

    <div class="card">
      <div class="card-title">Terminal Commands</div>
      <div class="cmd-box" id="exCommands"></div>
    </div>

    <button class="secondary-btn" id="openTargetBtn" type="button">Open Target File in Editor</button>
    <button class="primary-btn" id="runTestsBtn" type="button">Run &amp; Evaluate Test Cases</button>
    <button class="secondary-btn" id="nextExBtn" type="button" style="display:none;">Next Exercise -&gt;</button>
    <div id="resultsBox"></div>
  </div>

  <div id="aiPane" style="display:none;">
    <div class="card">
      <div class="card-title">Context-Aware Socratic Mentor</div>
      <div id="aiContextLabel" style="font-size:11px;color:#94a3b8;">Active exercise context attached automatically.</div>
    </div>
    <div class="ai-messages" id="aiMessages"></div>
    <textarea id="aiInput" placeholder="Ask about your active exercise or failing check..."></textarea>
    <button class="primary-btn" id="askAiBtn" type="button" style="background:#2563eb;border-color:#2563eb;">Ask Socratic AI</button>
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
    const openTargetBtn = document.getElementById('openTargetBtn');
    const askAiBtn = document.getElementById('askAiBtn');
    const aiInput = document.getElementById('aiInput');
    const aiMessages = document.getElementById('aiMessages');
    const resultsBox = document.getElementById('resultsBox');

    function showError(msg) {
      if (!msg) { errorBox.style.display = 'none'; return; }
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
        const badgeClass = isPassed ? 'state-pass' : isLocked ? 'state-locked' : 'state-active';
        const badgeText = isPassed ? 'PASS' : isLocked ? 'LOCKED' : 'ACTIVE';
        btn.innerHTML = '<span>' + ex.shortLabel + '</span><span class="state-tag ' + badgeClass + '">' + badgeText + '</span>';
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
      openTargetBtn.textContent = 'Open ' + (ex.targetFile || 'app/main.py');
      nextExBtn.style.display = (activeIdx < exercises.length - 1 && unlockedIdx > activeIdx) ? 'block' : 'none';
      const failed = lastChecks.find((c) => !c.passed);
      document.getElementById('aiContextLabel').textContent =
        'Context: ' + ex.title + (failed ? ' | Failed: ' + failed.detail : '');
    }

    function renderChecks() {
      resultsBox.innerHTML = '';
      lastChecks.forEach((chk) => {
        const row = document.createElement('div');
        row.className = 'check-row';
        const head = document.createElement('div');
        head.className = 'check-head';
        const tag = document.createElement('span');
        tag.className = chk.passed ? 'tag-pass' : 'tag-fail';
        tag.textContent = chk.passed ? 'PASS' : 'FAIL';
        const detail = document.createElement('span');
        detail.textContent = chk.detail;
        head.appendChild(tag);
        head.appendChild(detail);
        row.appendChild(head);
        if (!chk.passed && chk.hint) {
          const hint = document.createElement('div');
          hint.className = 'hint';
          hint.textContent = 'Hint: ' + chk.hint;
          row.appendChild(hint);
        }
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

    openTargetBtn.addEventListener('click', () => {
      const ex = exercises[activeIdx];
      vscode.postMessage({ type: 'openFile', filePath: ex?.targetFile || 'app/main.py' });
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
      const ex = exercises[activeIdx];
      const failed = lastChecks.find((c) => !c.passed);
      vscode.postMessage({
        type: 'askAi',
        prompt: text,
        activeExerciseTitle: ex?.title || '',
        latestFailure: failed?.detail || '',
        targetFile: ex?.targetFile || 'README.md',
      });
    });

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg.type === 'initData') {
        const curr = msg.content?.curriculum;
        exercises = (curr && Array.isArray(curr.exercises) && curr.exercises.length > 0)
          ? curr.exercises
          : (msg.exercises || []);
        const dayNum = Number(msg.config?.dayNumber || curr?.dayNumber || 1);
        const dayStr = String(dayNum).padStart(2, '0');
        const moduleKey = curr?.moduleKey || ('DAY_' + dayStr + '_PROJECT_INIT');
        document.getElementById('moduleBadge').textContent = moduleKey;
        const progList = (msg.progress?.labProgress || []).filter(
          (p) => (p.dayNumber ?? p.day_number) === dayNum
        );
        exercises.forEach((ex, idx) => {
          const sk = 'DAY_' + dayStr + '_STEP_' + dayNum + '_' + (idx + 1);
          const hit = progList.find((p) => (p.moduleKey || p.module_key) === sk && p.status === 'CLEARED');
          if (hit) {
            passedIds.add(ex.id);
            if (idx + 1 > unlockedIdx && idx + 1 < exercises.length) unlockedIdx = idx + 1;
          }
        });
        const mainProg = progList.find((p) => (p.moduleKey || p.module_key) === moduleKey);
        if (mainProg) {
          const best = mainProg.bestScore ?? mainProg.best_score ?? 0;
          document.getElementById('scorePill').textContent = 'Score: ' + best + '/20';
          if (mainProg.status === 'CLEARED') {
            unlockedIdx = exercises.length - 1;
            exercises.forEach((e) => passedIds.add(e.id));
          }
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
          passedIds = new Set();
          unlockedIdx = 0;
          r.exercises.forEach((ex, i) => {
            if (ex.completed) passedIds.add(ex.id);
            if (ex.unlocked && i > unlockedIdx) unlockedIdx = i;
          });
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

  setTimeout(() => {
    vscode.commands.executeCommand('workbench.view.extension.sprintsim-lab').then(
      () => vscode.commands.executeCommand('sprintsim.labView.focus'),
      () => {}
    );
  }, 600);
}

function deactivate() {}

module.exports = { activate, deactivate };
