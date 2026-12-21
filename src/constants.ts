import type { EngineeringRole, Stage } from './types';

export const STAGES: Stage[] = [
  'TODO',
  'IN_PROGRESS',
  'CODE_REVIEW',
  'QA_TESTING',
  'READY_FOR_RELEASE',
  'DONE',
];

export const STAGE_META: Record<
  Stage,
  {
    label: string;
    subtitle: string;
    ownerRole: string;
    rule: string;
    rejectionPath?: string;
    color: string;
    bg: string;
    darkColor: string;
    darkBg: string;
  }
> = {
  TODO: {
    label: 'To Do',
    subtitle: 'Planned & Waiting',
    ownerRole: 'Backend Dev / Frontend Dev',
    rule: 'Assigned developer clicks "Start Work" to move ticket into In Progress.',
    color: '#64748B',
    bg: '#F1F5F9',
    darkColor: '#CBD5E1',
    darkBg: '#1E293B',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    subtitle: 'Active Development',
    ownerRole: 'Assigned Developer',
    rule: 'Submit a valid PR link and 2-line change summary to enter Code Review.',
    color: '#1D4ED8',
    bg: '#EFF6FF',
    darkColor: '#93C5FD',
    darkBg: '#172554',
  },
  CODE_REVIEW: {
    label: 'Code Review',
    subtitle: 'Quality & Security Gate',
    ownerRole: 'Tech Lead (non-author)',
    rule: 'Tech Lead (never the original author) approves PR or requests changes.',
    rejectionPath: 'Request Changes -> In Progress (mandatory review comment)',
    color: '#B45309',
    bg: '#FFFBEB',
    darkColor: '#FCD34D',
    darkBg: '#451A03',
  },
  QA_TESTING: {
    label: 'QA Testing',
    subtitle: 'Breaking-It Phase',
    ownerRole: 'QA Engineer',
    rule: 'QA Engineer verifies all acceptance criteria or files a bug rejection.',
    rejectionPath: 'Reject / File Bug -> In Progress (Steps to Reproduce + Expected vs. Actual)',
    color: '#4338CA',
    bg: '#EEF2FF',
    darkColor: '#A5B4FC',
    darkBg: '#1E1B4B',
  },
  READY_FOR_RELEASE: {
    label: 'Ready for Release',
    subtitle: 'Approved & Staged',
    ownerRole: 'DevOps Engineer',
    rule: 'DevOps verifies deployment checklist and clicks "Deploy & Close".',
    color: '#0F766E',
    bg: '#F0FDFA',
    darkColor: '#5EEAD4',
    darkBg: '#042F2E',
  },
  DONE: {
    label: 'Done',
    subtitle: 'Shipped & Locked',
    ownerRole: 'Locked (Read-Only)',
    rule: 'Permanently locked and read-only once deployed and closed.',
    color: '#047857',
    bg: '#ECFDF5',
    darkColor: '#6EE7B7',
    darkBg: '#022C22',
  },
};

export const ROLES: EngineeringRole[] = [
  'BACKEND_DEV',
  'FRONTEND_DEV',
  'TECH_LEAD',
  'QA_ENGINEER',
  'DEVOPS_ENGINEER',
];

export const ROLE_META: Record<
  EngineeringRole,
  {
    label: string;
    shortLabel: string;
    summary: string;
    responsibilities: string[];
    gates: string[];
  }
> = {
  BACKEND_DEV: {
    label: 'Backend Dev',
    shortLabel: 'Backend',
    summary: 'Implements server endpoints, data integrity rules, and unit/integration tests.',
    responsibilities: [
      'Pick up assigned To Do tickets and start work.',
      'Build reliable APIs, database queries, and edge-case validation.',
      'Submit Pull Requests with a valid link and 2-line change summary.',
      'Address Code Review comments and QA bug reports promptly.',
    ],
    gates: ['To Do -> In Progress', 'In Progress -> Code Review'],
  },
  FRONTEND_DEV: {
    label: 'Frontend Dev',
    shortLabel: 'Frontend',
    summary: 'Builds responsive user interfaces, client validation, and accessible interactions.',
    responsibilities: [
      'Pick up assigned frontend tickets and implement clean React UI.',
      'Verify keyboard navigation, error states, and layout consistency.',
      'Submit Pull Requests with a valid link and 2-line change summary.',
      'Resolve design/code review feedback and QA bug reports.',
    ],
    gates: ['To Do -> In Progress', 'In Progress -> Code Review'],
  },
  TECH_LEAD: {
    label: 'Tech Lead',
    shortLabel: 'Tech Lead',
    summary: 'Enforces architecture, security, and maintainability at the Code Review gate.',
    responsibilities: [
      'Review PR links, diffs, and test coverage before advancing to QA.',
      'Approve PRs that meet engineering standards.',
      'Request changes with clear, specific review comments when issues remain.',
      'Zero self-approval: never review or approve a ticket you originally authored.',
    ],
    gates: ['Code Review -> QA Testing', 'Code Review -> In Progress (Request Changes)'],
  },
  QA_ENGINEER: {
    label: 'QA Engineer',
    shortLabel: 'QA',
    summary: 'Validates acceptance criteria, edge cases, and regressions before release.',
    responsibilities: [
      'Test every ticket against all documented Acceptance Criteria.',
      'Pass QA to stage verified work in Ready for Release.',
      'Reject failing builds with Steps to Reproduce and Expected vs. Actual Behavior.',
    ],
    gates: ['QA Testing -> Ready for Release', 'QA Testing -> In Progress (File Bug)'],
  },
  DEVOPS_ENGINEER: {
    label: 'DevOps Engineer',
    shortLabel: 'DevOps',
    summary: 'Owns production readiness, CI verification, and final release sign-off.',
    responsibilities: [
      'Verify CI checks, environment config, and rollback plans before deploy.',
      'Execute Deploy & Close with concise release notes.',
      'Lock shipped tickets in Done.',
    ],
    gates: ['Ready for Release -> Done'],
  },
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatAgeHours(iso: string): string {
  const ms = Date.now() - Date.parse(iso);
  if (Number.isNaN(ms) || ms < 0) return '0h';
  const hours = Math.floor(ms / (60 * 60 * 1000));
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `${days}d ${remHours}h`;
}

export const SKILL_CATEGORIES = [
  'PYTHON_BACKEND',
  'CODE_REVIEW',
  'DATA_SCIENCE',
  'ML',
  'QA_TESTING',
  'AI_INTEGRATION',
  'DEVOPS',
  'GENERAL',
] as const;

export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const CERT_QUOTAS = {
  PYTHON_BACKEND: { label: 'Python & Backend', shortLabel: 'Py', target: 3 },
  CODE_REVIEW: { label: 'Code Review (Peer Gate)', shortLabel: 'Review', target: 2 },
  DATA_SCIENCE: { label: 'Data Analysis & DS', shortLabel: 'DS/DA', target: 3 },
  ML: { label: 'Machine Learning', shortLabel: 'ML', target: 2 },
  QA_TESTING: { label: 'QA Testing', shortLabel: 'QA', target: 2 },
  AI_INTEGRATION: { label: 'AI Integration', shortLabel: 'AI', target: 2 },
  DEVOPS: { label: 'DevOps & Release', shortLabel: 'DevOps', target: 1 },
} as const;

export type AiAgentMode = 'SOCRATIC_MENTOR' | 'SIMULATED_TECH_LEAD' | 'CHAOS_QA_USER';

export interface WaveDefinition {
  waveNumber: number;
  daysLabel: string;
  title: string;
  quotaLabel: string;
  aiMode: AiAgentMode;
  description: string;
}

export const COHORT_WAVES: WaveDefinition[] = [
  {
    waveNumber: 1,
    daysLabel: 'Day 1',
    title: 'Corporate Basics & Setup',
    quotaLabel: 'Setup & Guidelines',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Read GUIDELINES.md, verify Python venv setup, and align on peer review ring S1->S2->S3->S4->S5->S1.',
  },
  {
    waveNumber: 2,
    daysLabel: 'Days 2–3',
    title: 'Wave 1 — Python & Backend',
    quotaLabel: '3 tasks/student',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Implement API validation rules, HTTP 400 error guards, and remove dead legacy endpoints.',
  },
  {
    waveNumber: 3,
    daysLabel: 'Days 4–5',
    title: 'Wave 2 — Code Review / Peer Gate',
    quotaLabel: '2 tasks/student',
    aiMode: 'SIMULATED_TECH_LEAD',
    description: 'Conduct circular peer code reviews (S1->S2->S3->S4->S5->S1). Request changes with clear line feedback.',
  },
  {
    waveNumber: 4,
    daysLabel: 'Day 6',
    title: 'Wave 3 — Data Analysis & Data Science',
    quotaLabel: '3 tasks/student',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Clean dirty English CSV complaints with pandas without mutating the raw dataset.',
  },
  {
    waveNumber: 5,
    daysLabel: 'Day 7',
    title: 'Wave 4 — Machine Learning Baseline',
    quotaLabel: '2 tasks/student',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Train TF-IDF + LogisticRegression classifier, log macro-F1 & confusion matrix, expose predict_ticket().',
  },
  {
    waveNumber: 6,
    daysLabel: 'Days 8–9',
    title: 'Wave 5 — QA Testing',
    quotaLabel: '2 tasks/student',
    aiMode: 'CHAOS_QA_USER',
    description: 'Execute 10-case English negative & boundary suite; reject failing tickets with reproduction steps.',
  },
  {
    waveNumber: 7,
    daysLabel: 'Day 10',
    title: 'Wave 6 — AI Integration & Change Request',
    quotaLabel: '2 tasks/student',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Build 2-line citizen/officer auto-summarizer with JSON schema validation, timeout guard, and fallback.',
  },
  {
    waveNumber: 8,
    daysLabel: 'Days 11–12',
    title: 'Wave 7 — DevOps & Release',
    quotaLabel: '1 task/student',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Verify release checklist, clean legacy routes, test readiness, and deploy to Done.',
  },
  {
    waveNumber: 9,
    daysLabel: 'Day 13',
    title: 'Hardening & End-to-End Integration',
    quotaLabel: 'E2E Hardening',
    aiMode: 'CHAOS_QA_USER',
    description: 'Run full cross-module adversarial regression checks across API, cleaning, ML, and AI summarizer.',
  },
  {
    waveNumber: 10,
    daysLabel: 'Day 14',
    title: 'Demo Day & Retro (6 min per room)',
    quotaLabel: 'Demo & Retro',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Each room presents end-to-end CivicFlow AI triage flow and sprint retrospective in 6 minutes.',
  },
  {
    waveNumber: 11,
    daysLabel: 'Day 15',
    title: 'Mentor Sign-Off & Certificate Issuance',
    quotaLabel: '15/15 Sign-Off',
    aiMode: 'SOCRATIC_MENTOR',
    description: 'Mentor audits 15/15 certification quotas, issues Verified Intern / With Distinction badges, exports CSV.',
  },
];

export function getWaveDefinition(waveNumber: number): WaveDefinition {
  return COHORT_WAVES.find((w) => w.waveNumber === waveNumber) || COHORT_WAVES[0];
}
