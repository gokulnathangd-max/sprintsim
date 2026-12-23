# Day 1 – Foundational Basics (SprintSim Theory)

## 1. SDLC Overview – Waterfall vs. Agile
- **Waterfall**: Linear phases (Requirements → Design → Implementation → Verification → Maintenance). Heavy upfront documentation; changes later are costly.
- **Agile**: Iterative cycles (sprints); working software over comprehensive docs; continuous customer feedback.
- **Example**: Building a bridge (Waterfall) vs. releasing a minimal grievance‑triage feature and iterating (Agile).

## 2. Scrum vs. Kanban
| Aspect | Scrum | Kanban |
|--------|-------|--------|
| Timeboxing | Fixed‑length sprints (2‑4 wks) | Continuous flow, no fixed boxes |
| Roles | PO, Scrum Master, Dev Team | No prescribed roles |
| Ceremonies | Planning, Daily Stand‑up, Review, Retro | Optional daily stand‑up; focus on flow metrics |
| WIP limits | Implicit via sprint backlog | Explicit limits per column |
| Metrics | Velocity (spoints per sprint) | Lead time, cycle time, Cumulative Flow Diagram |
- **Example**: Scrum – 2‑week sprint planning on Monday; Kanban – WIP limit of 2 in “Code Review”.

## 3. Team Roles (Common Scrum/Kanban Roles)
| Role | Core Responsibilities |
|------|------------------------|
| **Product Owner (PO)** | Defines *what* to build, prioritises backlog, maximises value. |
| **Scrum Master** | Servant‑leader; removes impediments, facilitates ceremonies, ensures Scrum rules. |
| **Developer / Engineer** | Designs, codes, tests, delivers the increment. |
| **QA / Test Engineer** | Creates test cases, runs functional/non‑functional tests, reports defects. |
| **Business Analyst** (optional) | Translates stakeholder needs into user stories. |
| **UI/UX Designer** (if applicable) | Provides wireframes/designs that become story inputs. |
- **Example** (6‑person room): PO writes “dashboard showing grievance volume by ward”; Scrum Master keeps stand‑up on time; Developer implements API; QA writes end‑to‑end tests; Designer mocks up layout; second Developer works on ML classification.

## 4. User Stories – Format & INVEST Criteria
**Format**: `As a <role/persona> I want <goal/feature> so that <benefit/reason>`

**INVEST checklist** (each story should be):
- **I**ndependent – can be delivered without other stories.
- **N**egotiable – details can be discussed.
- **V**aluable – provides user/stakeholder value.
- **E**stimatable – effort can be roughly gauged.
- **S**mall – fits within a single sprint.
- **T**estable – acceptance criteria can be verified.

**Example**: `As a city resident, I want to submit a pothole complaint via a web form, so that the municipal works team can prioritize repairs.`

## 5. Acceptance Criteria (AC)
- A concrete, testable list of conditions that must be true for the story to be “done”.
- Often written as Given‑When‑Then tables or bullet points.

**Example AC for the pothole‑submission story**:
1. Form has fields: Location (text), Description (textarea), Photo (optional upload).
2. All required fields are validated client‑side (regex for location, min‑length for description).
3. Submitting sends a POST to `/api/grievances` with JSON `{location, description, photoUrl}`.
4. On success, response contains a `ticketId` and user sees a “Thank you” screen.
5. Validation failures show inline error messages and prevent submission.
6. Submitted grievance appears in the internal dashboard within 5 seconds (polling).

## 6. Daily Stand‑up Format & Best Practices
- **3 questions** (max 15 min, each speaker ≤ 2 min):
  1. What did I complete yesterday?
  2. What will I do today?
  3. Do I have any impediments/blockers?
- **Best practices**: Keep it standing/timed; only the speaker has the floor; note blockers for after the meeting; use a shared board.

**Example stand‑up (6‑person room)**:
| Person | Yesterday | Today | Blockers |
|--------|-----------|-------|----------|
| S1 | Finished form validation | Will write unit tests for API | No |
| S2 | Designed DB schema | Will create migration script | DB password expired (will reset) |
| S3 | – | Will implement ML classifier pipeline | Pending data‑labeling approval |
| S4 | Fixed typo in README | Will assist S2 with DB password | No |
| S5 | Reviewed AC for story #12 | Will draft QA test cases | No |
| S6 | – | Will set up CI pipeline for linting | CI cache miss (minor) |

## 7. Code Review vs. QA Testing
| Aspect | Code Review | QA Testing |
|--------|-------------|------------|
| **When** | As soon as a PR is opened; before merging to `main`. | After code is merged (or on test branch) before “Ready for Release”. |
| **Goal** | Improve code quality, share knowledge, catch bugs early, enforce style. | Verify functional behavior, performance, security, AC compliance. |
| **Output** | Review comments, requested changes, “Approved” (LGTM) badge. | Test report, defect tickets, pass/fail status. |
| **Anti‑self‑approval** | Reviewer must be a *different* team member. | Tester must be different from the developer who wrote the feature. |
| **Typical artifacts** | Diff view, comment threads, approval badge. | Test cases, bug reports, exploratory screenshots, automated test results. |
- **Example**: Developer opens PR “Add grievance classifier”. Teammate S2 comments “Add unit test for TF‑IDF vectorizer.” Developer adds test, S2 gives LGTM, PR merges. QA then runs 20 sample grievances, records F1‑score, files a ticket if < 0.80, and moves the ticket to “Ready for Release” only after all test cases pass.

## 8. Definition of Done (DoD)
A shared checklist that a ticket must satisfy before moving to the **Done** column. Typical items:
- Code written and reviewed (LGTM).  
- Unit tests written and passing.  
- Integration / end‑to‑end tests passing.  
- Documentation updated (README, API docs).  
- Performance criteria met (if applicable).  
- Security checklist passed (no secrets in code).  
- Acceptance criteria fulfilled.  
- Deployed to staging and verified by QA.

**Example DoD for “Submit grievance” ticket**:
| ✅ | Item |
|---|------|
| ✅ | Front‑end form built and accessible (WCAG AA). |
| ✅ | Backend endpoint `/api/grievances` implemented with validation. |
| ✅ | Unit test covering required‑field validation. |
| ✅ | Integration test that posts a grievance and receives `ticketId`. |
| ✅ | Code review completed by at least one peer (anti‑self‑approval). |
| ✅ | QA test cases executed on staging; all pass. |
| ✅ | API documented in `README.md` with request/response examples. |
| ✅ | No `console.log` or TODO comments left in the merged commit. |

A ticket cannot be moved to **Ready for Release** or **Done** unless every DoD item is checked.

## 9. Introduction to the SprintSim Platform & Ticket Lifecycle
- **SprintSim** simulates an agile environment where tickets move through: **To Do → In Progress → Code Review → QA Testing → Ready for Release → Done**.
- The **Active Wave banner** (Mentor‑controlled) synchronises all 5 rooms: everyone works on the same “wave” (Day 1‑15) so peer‑review circles stay aligned.
- Each ticket carries: title/description (user‑story format), labels (e.g., `python`, `code-review`, `ml`, `qa`), assignee, and required reviewers based on the circular pairing.
- **Typical Day‑1 flow**:
  1. Mentor sets **Wave 1** banner.
  2. Interns claim “foundation” tickets (e.g., “Set up Git repo”, “Write first user story”, “Run first pytest”).
  3. After completing, they move the ticket to **Code Review**, where the next person in the circle reviews.
  4. Reviewer either **approves** (LGTM) or **requests changes** (adds a non‑empty note).
  5. After approval, the ticket proceeds to **QA Testing**, then **Ready for Release**, and finally **Done**.

## 10. Peer‑Review Circle Basics (S1 → S2 → … → S1)
- **Closed loop**: In a 6‑person room the order is `S1 → S2 → S3 → S4 → S5 → S6 → S1`; in a 5‑person room it’s `S1 → S2 → S3 → S4 → S5 → S1`.
- **Anti‑self‑approval**: No one may approve their own ticket; the reviewer must be the *next* person in the ring.
- **Rejection note**: If a reviewer rejects, they must write a non‑empty note (e.g., “Missing unit test for data‑preprocessing”).
- **Flow**:
  1. Intern finishes a ticket → moves to **Code Review**.
  2. System assigns the next reviewer in the ring.
  3. Reviewer examines code, leaves comments, and either **Approves** or **Requests Changes**.
  4. If changes are requested, the author fixes them, pushes a new commit, and the reviewer re‑evaluates.
  5. Once approved, the ticket proceeds to the next lifecycle stage.

**Example (5‑person room)**:
| Intern | Reviewer (next) | Action |
|--------|-----------------|--------|
| S1 | S2 | S2 reviews S1’s PR, leaves comment “Add type hints”, then approves. |
| S2 | S3 | S3 reviews S2’s PR, approves without comment. |
| S3 | S4 | S4 requests changes: “Rename function X to Y”. S3 renames, pushes, S4 re‑reviews, approves. |
| S4 | S5 | S5 approves. |
| S5 | S1 | S1 reviews S5’s PR, approves. |

The circle guarantees every ticket receives at least one fresh pair of eyes before advancing, and the anti‑self‑approval rule prevents “rubber‑stamping”.

## 11. Embedded AI Assistant Modes & Cooldown
- The assistant watches the **Active Wave** and automatically switches its mode:

| Mode | Purpose |
|------|---------|
| **Socratic Mentor** | Asks guiding questions (“What do you think the TF‑IDF vector represents?”) to help you think through a problem. |
| **Simulated Tech Lead** | Gives high‑level direction (“Consider using a pipeline object to encapsulate the preprocessing steps”). |
| **Chaos QA User** | Behaves like an unpredictable user, reporting edge‑case failures (“What happens if I submit a grievance with an emoji in the description?”). |

- **10‑second per‑student cooldown**: After you ask the assistant a question, you must wait 10 seconds before asking again (or before the assistant will respond to another student). This prevents spamming and encourages deliberate use.

**Example**: You’re stuck on why the TF‑IDF matrix is sparse. You type `@ai Socratic Mentor` and ask “What could cause such high sparsity?” The assistant replies with a probing question. You wait the 10‑second cooldown, then can ask another question or let a teammate use the assistant.

---

*This markdown file can be referenced in SprintSim’s onboarding material, stored in the repository, and linked from the Mentor’s dashboard for Day 1 theory sessions.*