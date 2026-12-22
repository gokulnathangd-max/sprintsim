import { COHORT_WAVES } from './constants.ts';

export interface TheoryConceptCard {
  heading: string;
  explanation: string;
  example?: string;
}

export interface DayTheoryLesson {
  waveNumber: number;
  daysLabel: string;
  title: string;
  connectedTicketKey: string;
  summary: string;
  whyItMatters: string;
  basicsFromScratch: TheoryConceptCard[];
  codeExample?: {
    title: string;
    language: string;
    snippet: string;
    explanation: string;
  };
  commonMistakes: string[];
  actionChecklist: string[];
  quickCheck: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
  customizedByMentor?: boolean;
}

export const DAY_THEORY_LESSONS: DayTheoryLesson[] = [
  {
    waveNumber: 1,
    daysLabel: 'Day 1',
    title: 'Corporate Basics & SDLC Foundations',
    connectedTicketKey: 'GUIDELINES.md',
    summary:
      'Foundations of how corporate software teams organize sprints, track tickets through gated stages, peer-review code safely, and ship work that passes certification — everything an intern needs before touching the CivicFlow AI codebase.',
    whyItMatters:
      'In a real company, nobody edits production files blindly. Tickets move through strict stages so bugs are caught early, ownership is clear, and new teammates can ship safely on Day 1. Skipping these basics is why most first PRs get rejected.',
    basicsFromScratch: [
      {
        heading: '1. SDLC — Waterfall vs. Agile',
        explanation:
          'Waterfall is a linear, phase-gated process: Requirements → Design → Build → Test → Deploy → Maintenance. Each phase must finish before the next starts, so late changes are expensive. Agile breaks work into short, repeating cycles (sprints) that deliver a working increment every cycle and absorb feedback continuously.',
        example: 'Waterfall: a city bridge is fully designed before construction begins. Agile: a minimal grievance-triage feature ships in Week 1, then reporting and AI classification are added in later sprints based on citizen feedback.',
      },
      {
        heading: '2. Scrum vs. Kanban',
        explanation:
          'Scrum uses fixed-length sprints (usually 2 weeks) with defined roles (Product Owner, Scrum Master, Developers) and ceremonies (Sprint Planning, Daily Stand-up, Sprint Review, Retrospective). Kanban uses a continuous flow board with explicit work-in-progress (WIP) limits per column and no fixed timeboxes.',
        example: 'Scrum: the room plans a 2-week sprint on Monday, stands up daily, reviews on Friday. Kanban: tickets flow To Do → In Progress → Code Review → QA → Done with a WIP limit of 2 in Code Review, so no stage gets clogged.',
      },
      {
        heading: '3. SprintSim Engineering Roles',
        explanation:
          'SprintSim assigns one of five engineering roles per student: Backend Dev, Frontend Dev, Tech Lead, QA Engineer, DevOps Engineer. Each role owns specific stage gates — for example, only Tech Lead can approve Code Review, only QA can pass QA Testing, only DevOps can deploy to Done.',
        example: 'Backend Dev builds /api/v2/grievances and opens a PR. Tech Lead reviews it. QA tests against acceptance criteria. DevOps verifies deploy/release.yml and clicks Deploy & Close.',
      },
      {
        heading: '4. Team Roles vs. Platform Roles',
        explanation:
          'Corporate Scrum also has a Product Owner (decides what to build, prioritizes backlog) and Scrum Master (removes blockers, keeps ceremonies on time). SprintSim\'s Mentor plays the Scrum Master/Owner hybrid role: sets the Active Wave banner, assigns rooms, and signs off certificates.',
        example: 'PO: "I need a dashboard showing grievance volume by ward." Mentor: sets Wave 1 banner, opens the room, and tracks who completes the 15 certification tasks.',
      },
      {
        heading: '5. User Stories — Format & INVEST',
        explanation:
          'A user story follows: "As a <role>, I want <goal>, so that <benefit>." Every story should be INVEST: Independent, Negotiable, Valuable, Estimable, Small, and Testable. In SprintSim, this maps to the ticket\'s userStory field.',
        example: 'As a city resident, I want to submit a pothole complaint via a web form, so that the municipal works team can prioritize repairs. Estimable: 3 story points. Small enough to finish in one sprint.',
      },
      {
        heading: '6. Acceptance Criteria (AC)',
        explanation:
          'Acceptance criteria are a concrete, testable checklist that must be true for a story to be done. Write them as bullets or Given-When-Then tables. QA verifies every AC before a ticket leaves QA Testing.',
        example: 'AC: The form validates required fields client-side. Submitting POSTs to /api/grievances returns a ticketId. On validation failure an inline error appears and nothing is submitted.',
      },
      {
        heading: '7. Daily Stand-up Format',
        explanation:
          'A 15-minute time-boxed meeting. Each person answers three questions: What did I complete yesterday? What will I do today? Do I have any blockers? Blockers are noted for resolution after the meeting, not solved during it.',
        example: 'S1: "Yesterday I finished form validation. Today I write API unit tests. No blockers." S2: "Yesterday I designed the DB schema. Today I write migrations. Blocker: database password expired."',
      },
      {
        heading: '8. Code Review vs. QA Testing',
        explanation:
          'Code Review happens before merging to main and focuses on code quality, security, and style by a non-author peer. QA Testing happens after merge and verifies functional behavior, edge cases, and acceptance criteria against a build. Both gates are enforced in SprintSim\'s Kanban.',
        example: 'Code Review: a teammate comments "add a unit test for the TF-IDF vectorizer" on a PR. QA: runs 20 sample grievances through the classifier, records F1-score, and files a ticket if below 0.80.',
      },
      {
        heading: '9. Definition of Done (DoD)',
        explanation:
          'A shared checklist every ticket must satisfy before reaching Done: code reviewed (LGTM), unit tests passing, integration tests passing, docs updated, security checklist passed, acceptance criteria met, QA verified on staging. A ticket cannot be marked Done unless every item is checked.',
        example: 'DoD for "Submit grievance": front-end form is WCAG AA accessible, backend endpoint validates input, unit test covers required-field validation, QA executed all cases on staging, API documented in README.',
      },
      {
        heading: '10. SprintSim Ticket Lifecycle',
        explanation:
          'Tickets move strictly left-to-right through six gated stages: To Do → In Progress → Code Review → QA Testing → Ready for Release → Done. The Mentor controls the Active Wave banner so all five rooms progress together day by day. You cannot skip a stage.',
        example: 'A developer claims a To Do ticket, starts work, submits a PR link to enter Code Review, a peer approves or requests changes, QA tests the build, DevOps deploys and closes it.',
      },
      {
        heading: '11. Peer Review Ring & Anti-Self-Approval',
        explanation:
          'Reviews follow a closed loop inside each room: 6-person rooms S1→S2→S3→S4→S5→S6→S1; 5-person rooms S1→S2→S3→S4→S5→S1. The original author can never approve their own PR. Every rejection requires a non-empty note explaining why.',
        example: 'S1 submits a PR; S2 reviews it, leaves "missing type hints", then approves. S2 submits; S3 reviews and approves. No one reviews their own ticket.',
      },
      {
        heading: '12. Embedded AI Assistant Modes & Cooldown',
        explanation:
          'The assistant auto-switches modes based on the Active Wave: Socratic Mentor (asks guiding questions), Simulated Tech Lead (gives high-level direction), and Chaos QA User (reports edge-case failures). There is a 10-second cooldown per student between questions. It is read-only/advisory — it cannot approve PRs or move tickets to Done.',
        example: 'You ask the Socratic Mentor "What causes TF-IDF sparsity?" and get a probing question back. After the 10-second cooldown, you can ask again or let a teammate use the assistant.',
      },
      {
        heading: '13. Git & Command-Line Basics',
        explanation:
          'Git tracks source history: init, clone, add, commit, push, pull, branch, merge. The command line lets you navigate folders, create files, run scripts, and inspect errors without a GUI. SprintSim tracks PR links per ticket, so you must push to GitHub/GitLab to advance.',
        example: 'git init; git add app/routes.py; git commit -m "feat: add ward_id validation"; git push origin feature/grievance-validation',
      },
      {
        heading: '14. Python Virtual Environment (.venv)',
        explanation:
          'A virtual environment isolates project packages (Flask, pandas, scikit-learn, pytest) so one project never breaks another on your machine. Always activate .venv before installing or running anything for SprintSim.',
        example: 'python -m venv .venv  # creates isolated folder; activate .venv before installing or running anything for SprintSim',
      },
      {
        heading: '15. Reading GUIDELINES.md & Read-Only Files',
        explanation:
          'GUIDELINES.md and data/sample_grievances.csv are read-only reference specs. Never modify them. Read GUIDELINES.md first in any ticket workspace to note verification flags, PR summary rules, and read-only source files before committing code.',
        example: 'Open GUIDELINES.md inside the ticket workspace and note which files are editable versus read-only.',
      },
      {
        heading: '16. Debugging Fundamentals',
        explanation:
          'Read error messages top-to-bottom. Use print statements or a debugger to inspect variable values. Step over (next line) vs step into (inside function) vs continue (to next breakpoint). Reproduce the bug before trying to fix it.',
        example: 'If pytest fails with "ModuleNotFoundError: No module named pandas", check that .venv is activated and pandas is installed.',
      },
      {
        heading: '17. Bug Report Writing',
        explanation:
          'A high-signal bug report includes: exact Steps to Reproduce (payload + endpoint), Expected Behavior, Actual Behavior, Environment, and Screenshots/Logs. Vague reports like "it doesn\'t work" are rejected by QA and Tech Lead.',
        example: 'Expected: HTTP 400 when ward_id=0 | Actual: Returned HTTP 201 and stored GRV-1001 | Payload: {"text":"Streetlight","severity":"LOW","ward_id":0}',
      },
      {
        heading: '18. Pull Request Anatomy & Change Summary',
        explanation:
          'A PR needs a valid link, a 2-line change summary (what changed + why), and linked ticket. One-word summaries like "fixed" are rejected. Reviewers read every changed file in the diff before approving.',
        example: 'Summary: "Add ward_id > 0 validation to POST /api/v2/grievances. Prevents negative and zero ward IDs from entering the grievance store."',
      },
      {
        heading: '19. Timeboxing & WIP Limits',
        explanation:
          'Timeboxing means fixing a maximum time for a task (e.g., stand-up is 15 minutes). WIP limits cap how many tickets can sit in a stage at once (e.g., max 2 in Code Review). They prevent bottlenecks and keep flow moving.',
        example: 'If Code Review already has 2 tickets, you cannot start reviewing a third until one moves to QA Testing.',
      },
      {
        heading: '20. Certification Quotas Overview',
        explanation:
          'To become a Verified Intern you need 15/15 tasks across quotas: 3 Python/Backend, 2 Code Review, 3 Data Science/DA, 2 ML, 2 QA Testing, 2 AI Integration, 1 DevOps — plus at least 1 documented peer rejection handled (rejectionsHandled >= 1).',
        example: 'Track progress in the Certification Progress tab. Self-merged unreviewed work counts as 0 toward the 15/15 quota.',
      },
    ],
    codeExample: {
      title: 'Standard Python Project Setup & Test Run',
      language: 'bash',
      snippet: `python -m venv .venv
source .venv/bin/activate   # Windows: .venv\\Scripts\\activate
pip install flask pandas scikit-learn pytest
pytest -v tests/test_grievances.py`,
      explanation:
        'Activating .venv ensures pytest and pandas come from the project environment rather than global system Python.',
    },
    commonMistakes: [
      'Installing packages globally without activating .venv first.',
      'Modifying raw source datasets (data/sample_grievances.csv) or read-only GUIDELINES.md.',
      'Submitting a PR with a 1-word summary ("fixed") instead of the mandatory 2-line change summary.',
      'Trying to approve your own Pull Request instead of routing it to your assigned peer reviewer.',
      'Skipping Acceptance Criteria and marking a ticket Done based on "it works on my machine."',
      'Running QA only on the happy path and missing blank text, negative ward_id, or emoji inputs.',
      'Leaving deprecated /api/v1/legacy-tickets active while deploying to production.',
      'Forgetting to push the PR link to SprintSim, so Code Review can never start.',
    ],
    actionChecklist: [
      'Open GUIDELINES.md inside any ticket workspace and note the verification flags.',
      'Check your assigned peer reviewer in the S1 -> S2 -> S3 -> S4 -> S5 -> S1 ring.',
      'Review the 6 Kanban stages so you know who acts at each gate.',
      'Write one user story with INVEST criteria and its Acceptance Checklist for your first ticket.',
      'Run the daily stand-up format with your room: yesterday, today, blockers.',
      'Activate .venv and run pytest -v tests/test_grievances.py before your first commit.',
      'Open the Certification Progress tab and confirm which of the 7 quota categories you still need.',
    ],
    quickCheck: {
      question: 'Why does SprintSim block original authors from approving their own Pull Request in a team room?',
      options: [
        'To slow down development artificially',
        'To enforce separation of duties so a fresh peer catches overlooked edge cases',
        'Because Python does not support self-approval',
      ],
      correctIndex: 1,
      explanation: 'Independent peer review is a core corporate safety gate; unreviewed self-merged work counts as 0.',
    },
  },
  {
    waveNumber: 2,
    daysLabel: 'Days 2–3',
    title: 'Wave 1 — Python & Backend',
    connectedTicketKey: 'CFG-01',
    summary:
      'Master HTTP request/response basics, JSON payload validation, status codes (201 vs 400 vs 404), and removing dead legacy endpoints.',
    whyItMatters:
      'An API is the front door to your database. If POST /api/v2/grievances accepts blank text or ward_id = -1, corrupted records enter production and crash downstream analytics.',
    basicsFromScratch: [
      {
        heading: '1. HTTP Methods & Status Codes',
        explanation:
          'GET reads data, POST creates records. 201 Created means a valid grievance was saved; 400 Bad Request means the client sent invalid input; 404 Not Found means the route does not exist.',
        example: 'Invalid ward_id <= 0 -> return jsonify({"error": "Invalid ward_id"}), 400',
      },
      {
        heading: '2. Never Trust Client Input (Defensive Validation)',
        explanation:
          'Always strip whitespace from strings, check enums against an allow-list (VALID_SEVERITIES), and validate numeric bounds (ward_id > 0, 1 <= sla_hours <= 720).',
      },
      {
        heading: '3. The Python Boolean Integer Trap',
        explanation:
          'In Python, bool is a subclass of int, so isinstance(True, int) evaluates to True! Always reject booleans explicitly when checking integers.',
        example: 'if isinstance(ward_id, bool) or not isinstance(ward_id, int) or ward_id <= 0: ...',
      },
      {
        heading: '4. Deleting Dead / Deprecated Routes',
        explanation:
          'Unused v1 endpoints (like GET /api/v1/legacy-tickets) bypass modern validation and create security surface area. Remove them rather than leaving them live.',
      },
    ],
    codeExample: {
      title: 'Defensive Flask Input Validation Pattern',
      language: 'python',
      snippet: `text = str(payload.get("text") or "").strip()
severity = str(payload.get("severity", "")).upper()
ward_id = payload.get("ward_id")

if not text:
    return jsonify({"error": "Complaint text is required"}), 400
if severity not in VALID_SEVERITIES:
    return jsonify({"error": "Invalid severity"}), 400
if isinstance(ward_id, bool) or not isinstance(ward_id, int) or ward_id <= 0:
    return jsonify({"error": "ward_id must be a positive integer"}), 400`,
      explanation:
        'Each invalid condition exits early with HTTP 400 and a clear English error message before mutating TICKET_STORE.',
    },
    commonMistakes: [
      'Checking `if not text:` without `.strip()`, which lets whitespace-only `"   "` pass validation.',
      'Forgetting `isinstance(ward_id, bool)` so `ward_id=True` sneaks in as integer `1`.',
      'Leaving `/api/v1/legacy-tickets` commented or active in `app/routes.py`.',
    ],
    actionChecklist: [
      'Open CFG-01 in the split-screen workspace and inspect app/routes.py.',
      'Add HTTP 400 guards for blank text, invalid severity, ward_id <= 0, and sla_hours bounds.',
      'Delete GET /api/v1/legacy-tickets, verify Live Preview & Quick Check pass, and submit a 2-line PR.',
    ],
    quickCheck: {
      question: 'Which HTTP status code should POST /api/v2/grievances return when ward_id is -1?',
      options: ['200 OK', '201 Created', '400 Bad Request'],
      correctIndex: 2,
      explanation: 'HTTP 400 Bad Request tells the client their input failed validation before any record was created.',
    },
  },
  {
    waveNumber: 3,
    daysLabel: 'Days 4–5',
    title: 'Wave 2 — Code Review / Peer Gate',
    connectedTicketKey: 'CFG-01',
    summary:
      'Learn how Tech Leads and peer reviewers audit diffs systematically, spot hidden edge cases, and write constructive line-by-line feedback.',
    whyItMatters:
      'Approving buggy code makes the reviewer responsible for production incidents too. Great code reviews catch edge cases before QA or citizens see them.',
    basicsFromScratch: [
      {
        heading: '1. Reading a Unified Diff (+ Additions vs - Deletions)',
        explanation:
          'Green `+` lines show what the author added; red `-` lines show what was removed. Always compare the diff against every Acceptance Criterion bullet.',
      },
      {
        heading: '2. Think Like an Attacker (Edge-Case Checklist)',
        explanation:
          'Ask: What if a field is null, empty `"   "`, negative (`ward_id <= 0`), wrong type (`"four"`), or mutated in place?',
      },
      {
        heading: '3. Actionable, Respectful Review Comments',
        explanation:
          'Never write vague feedback like "bad code". Reference the exact file, line number, failure scenario, and expected behavior.',
        example: 'Good: "app/routes.py line 14: Please guard isinstance(ward_id, bool) so True is rejected with 400."',
      },
    ],
    codeExample: {
      title: 'Example of High-Signal Inline Review Feedback',
      language: 'text',
      snippet: `[Line 18 - app/routes.py]
Observation: Missing guard for sla_hours > 720.
Risk: Boundary test 10_sla_hours_overflow expects HTTP 400.
Requested fix: Reject sla_hours <= 0 or sla_hours > 720 before appending.`,
      explanation:
        'Specific line + risk + requested behavior helps the author fix the defect on the very next commit.',
    },
    commonMistakes: [
      'Clicking Approve PR without reading every changed file in the PR Diff & Review tab.',
      'Clicking Request Changes without clear, reproducible line-level instructions.',
      'Trying to approve your own authored PR instead of handing off to your assigned peer.',
    ],
    actionChecklist: [
      'Open your peer’s ticket in Code Review and inspect the full diff in PR Diff & Review.',
      'Click line numbers to post at least 1 specific inline review comment.',
      'Either Approve PR or Request Changes with actionable notes.',
    ],
    quickCheck: {
      question: 'When rejecting a PR in Code Review, what makes a review comment effective?',
      options: [
        'Writing "Looks wrong, fix it"',
        'Citing the exact file/line, edge case risk, and required fix',
        'Fixing the file yourself in someone else’s branch',
      ],
      correctIndex: 1,
      explanation: 'Clear line-level context lets the original author resolve the defect rapidly and builds audit history.',
    },
  },
  {
    waveNumber: 4,
    daysLabel: 'Day 6',
    title: 'Wave 3 — Data Analysis & Data Science',
    connectedTicketKey: 'DATA-02',
    summary:
      'Clean messy real-world English CSV complaints in pandas using non-mutating copies, regex label normalization, deduplication, and safe UTC timestamp parsing.',
    whyItMatters:
      'Dirty city data ("ward 04", " WARD-4 ", duplicate tickets, "N/A" timestamps) skews municipal resource allocation. Never destroy the raw audit log while cleaning.',
    basicsFromScratch: [
      {
        heading: '1. Immutability: Always Start with raw_df.copy()',
        explanation:
          'Modifying raw_df directly corrupts the source DataFrame in memory. Calling df = raw_df.copy() guarantees your raw source stays untouched.',
      },
      {
        heading: '2. String Normalization with Regex',
        explanation:
          'Citizens and clerks type "ward 04", "WARD-4", and "north ward 7". Extract or standardize formatting so analytics group Ward 4 accurately.',
        example: 're.search(r"(\\d+)", text) -> f"Ward {int(match.group(1))}"',
      },
      {
        heading: '3. Dropping Blank Text & Exact Duplicates',
        explanation:
          'Filter out NaN or whitespace-only rows first, then run df.drop_duplicates(subset=["text", "ward_name", "department"]).',
      },
      {
        heading: '4. Safe Timestamp Parsing (errors="coerce")',
        explanation:
          'Real CSVs contain missing dates or "N/A". Using pd.to_datetime(series, errors="coerce", utc=True) converts invalid strings to NaT instead of crashing.',
      },
    ],
    codeExample: {
      title: 'Non-Mutating Pandas Cleaning Pattern',
      language: 'python',
      snippet: `df = raw_df.copy()
df = df.dropna(subset=["text"])
df = df[df["text"].astype(str).str.strip() != ""]
df["ward_name"] = df["ward"].apply(normalize_ward_name)
df = df.drop_duplicates(subset=["text", "ward_name", "department"])
df["created_at"] = pd.to_datetime(df["created_at"], errors="coerce", utc=True)`,
      explanation:
        'Each transformation acts safely on df (the copy), preserving raw_df and preventing timestamp exceptions.',
    },
    commonMistakes: [
      'Mutating raw_df directly or overwriting data/sample_grievances.csv.',
      'Running drop_duplicates() before normalizing ward names ("ward 04" vs "Ward 4" won’t match as duplicates!).',
      'Calling pd.to_datetime() without errors="coerce", causing ValueError on "N/A" rows.',
    ],
    actionChecklist: [
      'Open DATA-02 and inspect data/sample_grievances.csv (read-only) to spot dirty rows.',
      'Implement clean_grievances_df() in app/cleaning.py using .copy(), normalize_ward_name(), drop_duplicates(), and pd.to_datetime().',
      'Check Live Preview -> CSV Cleaning Pipeline (100%) and Officer Triage Cleaned vs Raw view.',
    ],
    quickCheck: {
      question: 'Why should ward names be normalized BEFORE calling df.drop_duplicates()?',
      options: [
        'Because pandas sorts strings alphabetically first',
        'So "ward 04" and "Ward 4" normalize to "Ward 4" and get caught as exact duplicates',
        'Because .copy() only works after normalization',
      ],
      correctIndex: 1,
      explanation: 'Normalizing first ensures formatting variants collapse into the same canonical key before deduplication.',
    },
  },
  {
    waveNumber: 5,
    daysLabel: 'Day 7',
    title: 'Wave 4 — Machine Learning Baseline',
    connectedTicketKey: 'ML-03',
    summary:
      'Build a leakage-free TF-IDF + Logistic Regression text classifier for municipal departments and evaluate it with Macro-F1 and a Confusion Matrix.',
    whyItMatters:
      'Before deploying fancy LLMs, strong ML teams ship a fast, interpretable baseline. Knowing how to avoid train/test data leakage separates reliable ML engineers from beginners.',
    basicsFromScratch: [
      {
        heading: '1. What Does TF-IDF Do?',
        explanation:
          'ML models need numbers, not raw English sentences. TF-IDF converts grievance text into weighted word scores (rare domain words like "transformer" or "sewage" get higher weight than "the").',
      },
      {
        heading: '2. Preventing Data Leakage (Split BEFORE Vectorizing!)',
        explanation:
          'Always run train_test_split(..., stratify=labels) first. Call _VECTORIZER.fit_transform(X_train) on training text only, and _VECTORIZER.transform(X_val) on validation text.',
        example: 'NEVER fit TfidfVectorizer on the full dataset before splitting!',
      },
      {
        heading: '3. Why Macro-F1 Beats Plain Accuracy',
        explanation:
          'If 80% of complaints are Water, a dumb model guessing "Water" gets 80% accuracy. Macro-F1 averages F1 equally across Water, Roads, Power, and Sanitation.',
      },
      {
        heading: '4. Reading a Confusion Matrix',
        explanation:
          'A confusion matrix shows true departments on rows vs predicted departments on columns, revealing which categories get mixed up (e.g., flooded roads vs water leaks).',
      },
    ],
    codeExample: {
      title: 'Leakage-Free TF-IDF + Logistic Regression Training',
      language: 'python',
      snippet: `X_train, X_val, y_train, y_val = train_test_split(
    texts, labels, test_size=0.25, random_state=42, stratify=labels
)
X_train_vec = _VECTORIZER.fit_transform(X_train)
X_val_vec = _VECTORIZER.transform(X_val)
_MODEL.fit(X_train_vec, y_train)
preds = _MODEL.predict(X_val_vec)
macro_f1 = float(f1_score(y_val, preds, average="macro"))
cm = confusion_matrix(y_val, preds, labels=DEPARTMENTS).tolist()`,
      explanation:
        'Splitting before fit_transform prevents validation word frequencies from leaking into training weights.',
    },
    commonMistakes: [
      'Calling `_VECTORIZER.fit_transform(texts)` on the entire dataset before `train_test_split`.',
      'Evaluating accuracy instead of `f1_score(..., average="macro")`.',
      'Forgetting to set `_IS_TRAINED = True` so `predict_ticket()` stays stuck in stub fallback mode.',
    ],
    actionChecklist: [
      'Open ML-03 and inspect app/classifier.py.',
      'Implement train_baseline() with stratified train_test_split, fit_transform on X_train, macro-F1, and confusion_matrix.',
      'Verify predict_ticket() uses _MODEL.predict_proba() once trained and check Live Preview.',
    ],
    quickCheck: {
      question: 'When should TfidfVectorizer.fit_transform() be called?',
      options: [
        'On the full dataset before train_test_split()',
        'Only on X_train after train_test_split()',
        'Only on X_val after training LogisticRegression',
      ],
      correctIndex: 1,
      explanation: 'Fitting only on X_train ensures zero validation information leaks into the feature vocabulary or IDF weights.',
    },
  },
  {
    waveNumber: 6,
    daysLabel: 'Days 8–9',
    title: 'Wave 5 — QA Testing',
    connectedTicketKey: 'QA-05',
    summary:
      'Learn structured Quality Assurance: boundary value analysis, negative payloads in English, pytest parameterization, and writing reproducible bug reports.',
    whyItMatters:
      'Users don’t just send clean forms—they submit emojis, blank spaces, 10,000-character pastes, and negative IDs. QA proves the system holds up under chaos.',
    basicsFromScratch: [
      {
        heading: '1. Positive vs Negative & Boundary Testing',
        explanation:
          'Positive tests check valid English input (including citizen slang like "wtr main brst pls fix" -> 201). Negative/boundary tests check edges: "", "   ", emojis, ward_id=0/-3/"four", >5000 chars, sla_hours=99999 -> 400.',
      },
      {
        heading: '2. Parameterized Pytest Suites',
        explanation:
          '@pytest.mark.parametrize runs one clean test function across 10 different inputs without duplicating boilerplate.',
      },
      {
        heading: '3. Writing High-Signal Bug Reports',
        explanation:
          'When rejecting a ticket from QA Testing, always supply exact Steps to Reproduce (payload + endpoint) and Expected vs Actual Behavior.',
        example: 'Expected: HTTP 400 when ward_id=0 | Actual: Returned HTTP 201 and stored GRV-1001.',
      },
    ],
    codeExample: {
      title: '10-Case Boundary Assertions in Pytest',
      language: 'python',
      snippet: `@pytest.mark.parametrize("case_name,payload,expected_status", [
    ("01_empty_text", {"text": "", "severity": "HIGH", "ward_id": 4}, 400),
    ("04_slang_valid", {"text": "wtr main brst pls fix", "severity": "HIGH", "ward_id": 5}, 201),
    ("05_ward_zero", {"text": "Streetlight flickering", "severity": "LOW", "ward_id": 0}, 400),
])
def test_grievance_cases(client, case_name, payload, expected_status):
    assert client.post("/api/v2/grievances", json=payload).status_code == expected_status`,
      explanation:
        'Each case declares exact input and expected HTTP status code in English.',
    },
    commonMistakes: [
      'Testing only the happy path (`ward_id=4`, clean sentence) and missing `0`, `-1`, string IDs, or emojis.',
      'Forgetting that legitimate citizen slang with typos ("wtr main brst pls fix") MUST still return 201.',
      'Passing QA when `/api/v1/legacy-tickets` still returns 200 instead of 404.',
    ],
    actionChecklist: [
      'Open QA-05 and inspect tests/test_grievances.py.',
      'Use Live Preview -> Citizen Portal test presets (Negative Ward, Blank Text, Emoji Noise, Slang).',
      'Pass QA only if all 10 cases behave cleanly; otherwise Reject / File Bug with exact reproduction steps.',
    ],
    quickCheck: {
      question: 'How should POST /api/v2/grievances handle a valid English complaint containing casual shorthand ("wtr main brst pls send crew") with ward_id=5?',
      options: [
        'Reject with HTTP 400 because of spelling typos',
        'Accept with HTTP 201 because citizens use shorthand when reporting emergencies',
        'Return HTTP 500 Internal Server Error',
      ],
      correctIndex: 1,
      explanation: 'Real citizens type informal shorthand in emergencies; the API should validate structure & safety, not penalize casual spelling.',
    },
  },
  {
    waveNumber: 7,
    daysLabel: 'Day 10',
    title: 'Wave 6 — AI Integration & Change Request',
    connectedTicketKey: 'AI-04',
    summary:
      'Wrap unreliable external LLM calls with strict timeouts, JSON schema validation, and deterministic fallback templates so AI features never break core triage.',
    whyItMatters:
      'In production, LLMs time out, get rate-limited, or return broken JSON. Resilient AI engineering means your app still works cleanly 100% of the time when the model fails.',
    basicsFromScratch: [
      {
        heading: '1. Why LLM Outputs Must Be Schema-Validated',
        explanation:
          'Never trust raw model strings. Parse with json.loads(), confirm it is a dict, and verify required keys (citizen_line, officer_line, fallback_used) exist and are non-empty.',
      },
      {
        heading: '2. Timeout Guards (try / except)',
        explanation:
          'Wrap every external model call with a strict timeout (e.g., 4.0s) inside try/except so a slow upstream API never hangs a municipal officer’s queue.',
      },
      {
        heading: '3. Deterministic Fallback Templates',
        explanation:
          'If the LLM errors or fails schema validation, fall back automatically to deterministic_fallback() returning clean English 2-line citizen/officer summaries.',
      },
    ],
    codeExample: {
      title: 'Timeout + Schema Validation + Fallback Pattern',
      language: 'python',
      snippet: `try:
    if llm_caller is None:
        return deterministic_fallback(text, department, ward_name, severity)
    raw = llm_caller(text, timeout=timeout_seconds)
    return validate_summary_schema(raw)
except Exception:
    return deterministic_fallback(text, department, ward_name, severity)`,
      explanation:
        'Any network timeout, JSONDecodeError, or missing schema key degrades gracefully to deterministic_fallback().',
    },
    commonMistakes: [
      'Calling an LLM without a timeout or exception handler.',
      'Accepting partial JSON missing `citizen_line` or `officer_line`.',
      'Ignoring Mid-Sprint Change Requests when product requirements shift on Day 10.',
    ],
    actionChecklist: [
      'Open AI-04 and complete validate_summary_schema() + summarize_grievance() in app/summarizer.py.',
      'Confirm Live Preview -> Officer Triage Card upgrades from Stub Mode to Schema + Fallback Ready.',
      'Submit your 2-line PR snapshot for peer Code Review.',
    ],
    quickCheck: {
      question: 'What should summarize_grievance() do if the LLM returns invalid JSON after 3 seconds?',
      options: [
        'Crash with an unhandled JSONDecodeError',
        'Retry infinitely until the request succeeds',
        'Catch the error and return deterministic_fallback() in English',
      ],
      correctIndex: 2,
      explanation: 'Graceful degradation via deterministic_fallback() keeps the triage queue responsive and schema-safe.',
    },
  },
  {
    waveNumber: 8,
    daysLabel: 'Days 11–12',
    title: 'Wave 7 — DevOps & Release',
    connectedTicketKey: 'deploy/release.yml',
    summary:
      'Execute production release gates: CI verification, legacy endpoint audit, rollback tagging, smoke flags, and immutable ticket locking.',
    whyItMatters:
      'Code isn’t valuable sitting on a branch—it has to ship safely with a rollback plan in case production metrics spike after deployment.',
    basicsFromScratch: [
      {
        heading: '1. Pre-Deploy Checklists & Release Gates',
        explanation:
          'Before deploying v2.0.0, DevOps verifies: (1) all pytest/unit checks are green, (2) deprecated routes are gone, and (3) raw source files remain untouched.',
      },
      {
        heading: '2. Rollback Tagging & Smoke Checks',
        explanation:
          'Always record previous_tag (e.g., v1.9.4) and verify a post-deploy smoke test flag (SPR{civicflow_release_ready}) immediately after rollout.',
      },
      {
        heading: '3. Why Done Tickets Lock Permanently',
        explanation:
          'Once Deployed & Closed, tickets become immutable audit records for compliance and badge verification.',
      },
    ],
    codeExample: {
      title: 'Reading deploy/release.yml Gate Contract',
      language: 'yaml',
      snippet: `service: civicflow-ai-triage
version: v2.0.0
pre_deploy_checks:
  - id: pytest_green
  - id: legacy_endpoint_removed
  - id: raw_csv_immutable
rollback:
  previous_tag: v1.9.4
  smoke_flag: SPR{civicflow_release_ready}`,
      explanation:
        'Each required check in release.yml maps directly to the 3-item DevOps checklist in the Release Console.',
    },
    commonMistakes: [
      'Deploying while deprecated `/api/v1/legacy-tickets` is still present in `app/routes.py`.',
      'Skipping release notes or forgetting the rollback tag.',
    ],
    actionChecklist: [
      'Inspect deploy/release.yml in the workspace and verify smoke flag SPR{civicflow_release_ready}.',
      'Confirm Live Preview banner is OPERATIONAL before closing final tickets.',
      'Check all 3 items in the Release Console and click Deploy & Close.',
    ],
    quickCheck: {
      question: 'Why must a rollback tag (like previous_tag: v1.9.4) be documented before deploying v2.0.0?',
      options: [
        'To delete old Git history',
        'So the team can revert production to a known-good build immediately if an outage occurs',
        'Because YAML requires every file to have two version numbers',
      ],
      correctIndex: 1,
      explanation: 'Fast rollback minimizes outage blast radius if a newly deployed release misbehaves.',
    },
  },
  {
    waveNumber: 9,
    daysLabel: 'Day 13',
    title: 'Hardening & End-to-End Integration',
    connectedTicketKey: 'QA-05',
    summary:
      'Trace the entire CivicFlow AI pipeline end-to-end and resolve cross-module regressions without breaking passing checks.',
    whyItMatters:
      'Individual modules often work in isolation yet fail when chained together. Day 13 hardening ensures every layer—API, pandas, ML, AI, and QA—operates as one reliable system.',
    basicsFromScratch: [
      {
        heading: '1. End-to-End Data Flow Tracing',
        explanation:
          'Citizen POST -> Validation (400/201) -> Cleaning (.copy/dedup/dates) -> TF-IDF Prediction -> 2-Line Summarizer -> Officer Triage Queue.',
      },
      {
        heading: '2. Regression Awareness',
        explanation:
          'Whenever an edit removes an existing invariant (such as deleting ward_id <= 0 validation), SprintSim immediately flags NEEDS_FIX and blocks PR submission until fixed.',
      },
    ],
    commonMistakes: [
      'Accidentally removing a validation guard while refactoring another feature.',
      'Leaving unresolved Stuck > 24h tickets idle in Code Review or QA Testing.',
    ],
    actionChecklist: [
      'Check Live Preview -> Ward Analytics -> Live Module Readiness (all 6 rows should show READY).',
      'Clear any NEEDS_FIX regressions or stuck tickets across your team board.',
    ],
    quickCheck: {
      question: 'What does an OPERATIONAL banner in CivicFlow Live Preview confirm?',
      options: [
        'Only that the server booted',
        'All 5 core invariants (ward guard, legacy removal, CSV cleaning, ML classifier, AI summarizer) pass simultaneously',
        'That Mentor sign-off is skipped',
      ],
      correctIndex: 1,
      explanation: 'OPERATIONAL activates only when every core SDLC invariant passes together with zero regressions.',
    },
  },
  {
    waveNumber: 10,
    daysLabel: 'Day 14',
    title: 'Demo Day & Retro (6 min per room)',
    connectedTicketKey: 'GUIDELINES.md',
    summary:
      'Present your squad’s working CivicFlow AI platform in 6 minutes and run a crisp, blameless engineering retrospective.',
    whyItMatters:
      'Great engineers don’t just code—they communicate trade-offs, live metrics, and lessons learned clearly to stakeholders and hiring managers.',
    basicsFromScratch: [
      {
        heading: '1. The 6-Minute Demo Structure',
        explanation:
          'Minute 1: Problem & City Scope -> Minutes 2–3: Live Citizen Portal & Validation -> Minute 4: Officer Queue, Cleaning & ML F1 -> Minute 5: Bug Catch Story -> Minute 6: Team Retro.',
      },
      {
        heading: '2. Blameless Engineering Retrospectives',
        explanation:
          'Focus on systems, not individuals: What slowed down PR handoffs? Which QA test caught the trickiest bug? What would we automate next?',
      },
    ],
    commonMistakes: [
      'Spending 5 minutes reading slides instead of demonstrating the live working application.',
      'Skipping the real bug rejection & fix story—interviewers love hearing how you caught and resolved a defect.',
    ],
    actionChecklist: [
      'Verify every squad member has documented PRs, reviews, and at least 1 rejection handled.',
      'Walk through Citizen Portal -> Officer Triage -> Ward Analytics for your 6-minute presentation.',
    ],
    quickCheck: {
      question: 'What makes a 6-minute engineering Demo Day presentation stand out?',
      options: [
        'Reading every line of boilerplate code aloud',
        'Demonstrating the live product flow, measurable metrics, and a real peer bug catch + fix',
        'Hiding any bugs the team encountered',
      ],
      correctIndex: 1,
      explanation: 'Showing real working flows plus how your team caught and resolved defects proves genuine engineering ownership.',
    },
  },
  {
    waveNumber: 11,
    daysLabel: 'Day 15',
    title: 'Mentor Sign-Off & Certificate Issuance',
    connectedTicketKey: 'GUIDELINES.md',
    summary:
      'Audit your 15/15 certification quotas, understand Verified Intern vs With Distinction tiers, and verify your shareable public credentials.',
    whyItMatters:
      'Attendance alone doesn’t prove skill. Your final SprintSim certificate links directly to cryptographic handoff counts audited by your Mentor.',
    basicsFromScratch: [
      {
        heading: '1. How the 15-Task Quota Works',
        explanation:
          '3 Python & Backend + 2 Peer Code Reviews + 3 Data Analysis/DS + 2 Machine Learning + 2 QA Testing + 2 AI Integration + 1 DevOps Release = 15 verified tasks.',
      },
      {
        heading: '2. Verified Intern vs With Distinction',
        explanation:
          'Verified Intern requires 15/15 peer-reviewed tasks + at least 1 peer rejection caught or fixed. With Distinction adds zero unresolved Stuck > 24h flags + Mentor toggle.',
      },
    ],
    commonMistakes: [
      'Assuming unreviewed self-merged work counts toward the 15/15 quota (it counts as 0!).',
      'Leaving assigned tickets idle > 24h in Review/QA, which blocks With Distinction eligibility.',
    ],
    actionChecklist: [
      'Open the Certification Progress tab and confirm all 7 category quotas and Rejections Handled >= 1.',
      'Ask your Mentor to approve your certificate and copy your /verify/SPR-VRF-... link for LinkedIn/resumes.',
    ],
    quickCheck: {
      question: 'Which extra condition is required to unlock "With Distinction" on top of 15/15 verified tasks?',
      options: [
        'Submitting work without peer review',
        'Zero unresolved "Stuck > 24h" flags plus Mentor distinction approval',
        'Completing only Backend tasks',
      ],
      correctIndex: 1,
      explanation: 'With Distinction recognizes 15/15 completion combined with zero unresolved SLA bottlenecks.',
    },
  },
];

export function getDefaultTheoryForWave(waveNumber: number): DayTheoryLesson {
  const found = DAY_THEORY_LESSONS.find((l) => l.waveNumber === waveNumber);
  if (found) return found;
  const fallbackWave = COHORT_WAVES[0];
  return {
    ...DAY_THEORY_LESSONS[0],
    waveNumber: fallbackWave.waveNumber,
    daysLabel: fallbackWave.daysLabel,
    title: fallbackWave.title,
  };
}
