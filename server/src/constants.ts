export const STAGES = [
  'TODO',
  'IN_PROGRESS',
  'CODE_REVIEW',
  'QA_TESTING',
  'READY_FOR_RELEASE',
  'DONE',
] as const;

export type Stage = (typeof STAGES)[number];

export const STAGE_META: Record<
  Stage,
  {
    label: string;
    subtitle: string;
    ownerRole: string;
    rule: string;
    color: string;
    bg: string;
  }
> = {
  TODO: {
    label: 'To Do',
    subtitle: 'Planned & Waiting',
    ownerRole: 'Backend Dev / Frontend Dev',
    rule: 'Assigned developer clicks "Start Work" to move into In Progress.',
    color: '#64748B',
    bg: '#F1F5F9',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    subtitle: 'Active Development',
    ownerRole: 'Assigned Developer',
    rule: 'Submit a valid PR link and 2-line change summary to enter Code Review.',
    color: '#1D4ED8',
    bg: '#EFF6FF',
  },
  CODE_REVIEW: {
    label: 'Code Review',
    subtitle: 'Quality & Security Gate',
    ownerRole: 'Tech Lead (non-author)',
    rule: 'Tech Lead (never the original author) approves PR or requests changes.',
    color: '#B45309',
    bg: '#FFFBEB',
  },
  QA_TESTING: {
    label: 'QA Testing',
    subtitle: 'Breaking-It Phase',
    ownerRole: 'QA Engineer',
    rule: 'QA Engineer validates acceptance criteria or files a structured bug rejection.',
    color: '#4338CA',
    bg: '#EEF2FF',
  },
  READY_FOR_RELEASE: {
    label: 'Ready for Release',
    subtitle: 'Approved & Staged',
    ownerRole: 'DevOps Engineer',
    rule: 'DevOps verifies deployment checklist and closes the ticket.',
    color: '#0F766E',
    bg: '#F0FDFA',
  },
  DONE: {
    label: 'Done',
    subtitle: 'Shipped & Locked',
    ownerRole: 'Locked (Shipped)',
    rule: 'Permanently read-only once deployed and closed.',
    color: '#047857',
    bg: '#ECFDF5',
  },
};

export const ROLES = [
  'BACKEND_DEV',
  'FRONTEND_DEV',
  'TECH_LEAD',
  'QA_ENGINEER',
  'DEVOPS_ENGINEER',
] as const;

export type EngineeringRole = (typeof ROLES)[number];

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
    summary: 'Implements APIs, business logic, data validation, and server-side tests.',
    responsibilities: [
      'Pick up assigned To Do tickets and transition them to In Progress.',
      'Write clean server endpoints, migrations, and unit tests.',
      'Submit PRs with a valid link and 2-line change summary.',
      'Resolve Tech Lead review feedback and QA bug reports.',
    ],
    gates: ['To Do -> In Progress', 'In Progress -> Code Review'],
  },
  FRONTEND_DEV: {
    label: 'Frontend Dev',
    shortLabel: 'Frontend',
    summary: 'Builds UI views, state management, form validation, and accessibility.',
    responsibilities: [
      'Start assigned frontend tickets and implement responsive components.',
      'Handle loading, error, and empty states cleanly.',
      'Submit PRs with reproducible preview/test notes.',
      'Fix UI defects flagged during Code Review or QA Testing.',
    ],
    gates: ['To Do -> In Progress', 'In Progress -> Code Review'],
  },
  TECH_LEAD: {
    label: 'Tech Lead',
    shortLabel: 'Tech Lead',
    summary: 'Guards architecture, security, and maintainability at Code Review.',
    responsibilities: [
      'Review submitted PRs for edge cases, security, and code clarity.',
      'Approve qualified PRs to advance them to QA Testing.',
      'Request changes with specific, actionable review comments when gaps exist.',
      'Never self-approve any ticket where you are the original author.',
    ],
    gates: ['Code Review -> QA Testing', 'Code Review -> In Progress (Request Changes)'],
  },
  QA_ENGINEER: {
    label: 'QA Engineer',
    shortLabel: 'QA',
    summary: 'Verifies acceptance criteria, regression edges, and user flows before release.',
    responsibilities: [
      'Test approved builds against every acceptance criterion.',
      'Pass QA to stage verified work in Ready for Release.',
      'File structured bug reports (Steps to Reproduce + Expected vs. Actual) to reject failing tickets.',
    ],
    gates: ['QA Testing -> Ready for Release', 'QA Testing -> In Progress (File Bug)'],
  },
  DEVOPS_ENGINEER: {
    label: 'DevOps Engineer',
    shortLabel: 'DevOps',
    summary: 'Owns release readiness, CI/CD checks, environment parity, and final deployment.',
    responsibilities: [
      'Verify CI status, environment variables, and rollback readiness.',
      'Execute final Deploy & Close with release notes.',
      'Lock completed tickets in Done.',
    ],
    gates: ['Ready for Release -> Done'],
  },
};

export const ROTATION_ORDER: EngineeringRole[] = [
  'BACKEND_DEV',
  'FRONTEND_DEV',
  'TECH_LEAD',
  'QA_ENGINEER',
  'DEVOPS_ENGINEER',
];

export type TransitionAction =
  | 'START_WORK'
  | 'SUBMIT_FOR_REVIEW'
  | 'APPROVE_PR'
  | 'REQUEST_CHANGES'
  | 'PASS_QA'
  | 'REJECT_QA'
  | 'DEPLOY_CLOSE'
  | 'FORCE_OVERRIDE';

export const STUCK_THRESHOLD_MS = 24 * 60 * 60 * 1000;
