# SprintSim

**SprintSim** is a Mentor-Led Corporate Software Engineering Roleplay & Internship Simulation Platform. It combines two complementary tracks:

1. **Track 1 — Role Mastery Paths (Solo Mode)**: Self-paced, scenario-driven corporate engineering rooms (Backend, QA, Tech Lead, DevOps) broken into sequential tasks requiring proof-of-work flags, PR links, code review comments, and structured bug reports.
2. **Track 2 — Live Squad Rooms (Mentor-Led Mode)**: 15-day collaborative sprint cohorts featuring a 6-stage gated Kanban board (`To Do` → `In Progress` → `Code Review` → `QA Testing` → `Ready for Release` → `Done`), server-enforced role gates, no-self-approval carryover after role rotation, Mentor oversight & Force Overrides, and verifiable proof-of-work credentials.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Router, Lucide Icons, Light & Night Mode
- **Backend**: Express 5, Node.js SQLite (`node:sqlite`), HMAC-signed session cookies (`scrypt` password hashing)
- **Testing**: Node.js built-in test runner (`node --experimental-strip-types --test`)

## Getting Started

```bash
npm install
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Backend API server: `http://localhost:3001`

### Production Build

```bash
npm run typecheck
npm test
npm run build
npm start
```

### Pre-Seeded Demo Cohort (Room `ACM204`)

- **Mentor**: `elena.vance@sprintsim.io`
- **Students**: `aarav.sharma@sprintsim.io`, `maya.lin@sprintsim.io`, `liam.oconnor@sprintsim.io`, `priya.patel@sprintsim.io`, `noah.kim@sprintsim.io`
- **Password**: `Password123!` (or use one-click sandbox cards on the Sign-In page)
