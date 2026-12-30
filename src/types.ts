import type { AiAgentMode, SkillCategory, WaveDefinition } from './constants';

export type AccountType = 'MENTOR' | 'STUDENT';

export type Stage =
  | 'TODO'
  | 'IN_PROGRESS'
  | 'CODE_REVIEW'
  | 'QA_TESTING'
  | 'READY_FOR_RELEASE'
  | 'DONE';

export type EngineeringRole =
  | 'BACKEND_DEV'
  | 'FRONTEND_DEV'
  | 'TECH_LEAD'
  | 'QA_ENGINEER'
  | 'DEVOPS_ENGINEER';

export type TransitionAction =
  | 'START_WORK'
  | 'SUBMIT_FOR_REVIEW'
  | 'APPROVE_PR'
  | 'REQUEST_CHANGES'
  | 'PASS_QA'
  | 'REJECT_QA'
  | 'DEPLOY_CLOSE'
  | 'FORCE_OVERRIDE';

export interface RankProgress {
  rank: 'Intern' | 'Junior Engineer' | 'Mid-Level' | 'Senior / Lead';
  xpTotal: number;
  nextRank: string | null;
  currentThreshold: number;
  nextThreshold: number | null;
  progressPercent: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  accountType: AccountType;
  title: string;
  xpTotal?: number;
  streakDays?: number;
  rank?: RankProgress;
}

export interface RoomSummary {
  id: string;
  name: string;
  scope: string;
  inviteCode: string;
  durationDays: number;
  status: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
  mentorId: string;
  mentorName: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  sprintDay: number;
  studentCount: number;
  ticketCount: number;
  doneCount: number;
  stuckCount: number;
  myRole: EngineeringRole | null;
  cohortId?: string | null;
  cohortName?: string | null;
  waveMode?: boolean;
  activeWaveNumber?: number;
  activeWave?: WaveDefinition;
}

export interface CohortSummary {
  id: string;
  name: string;
  blueprintId: string | null;
  activeWaveNumber: number;
  activeWave: WaveDefinition;
  waveModeEnabled: boolean;
  createdAt: string;
  studentCount: number;
  rooms: {
    id: string;
    name: string;
    inviteCode: string;
    status: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
    durationDays: number;
  }[];
}

export interface CertificationStudentProgress {
  userId: string;
  name: string;
  email: string;
  roomId: string;
  roomName: string;
  inviteCode: string;
  quotas: {
    pythonBackend: number;
    codeReview: number;
    dataScience: number;
    ml: number;
    qaTesting: number;
    aiIntegration: number;
    devops: number;
  };
  targets: {
    pythonBackend: number;
    codeReview: number;
    dataScience: number;
    ml: number;
    qaTesting: number;
    aiIntegration: number;
    devops: number;
    total: number;
  };
  totalCompleted: number;
  rejectionsHandled: number;
  unresolvedStuckCount: number;
  eligibleVerifiedIntern: boolean;
  eligibleWithDistinction: boolean;
  certStatus: 'IN_PROGRESS' | 'ELIGIBLE_VERIFIED_INTERN' | 'VERIFIED_INTERN' | 'WITH_DISTINCTION';
  issuedCertificates: {
    id: string;
    verificationId: string;
    badgeType: string;
    badgeTitle: string;
    issuedAt: string;
  }[];
}

export interface AiChatResponse {
  mode: AiAgentMode;
  waveNumber: number;
  waveTitle: string;
  waveDays: string;
  provider: string;
  model: string;
  reply: string;
  guardrail: string;
}

export interface RoleStats {
  prsSubmitted: number;
  reviewsCompleted: number;
  reviewsApproved: number;
  changesRequested: number;
  qaPassed: number;
  bugsCaught: number;
  releasesClosed: number;
  totalHandoffs: number;
}

export interface RoleHistoryEntry {
  id: string;
  role: EngineeringRole;
  label: string;
  startedAt: string;
  endedAt: string | null;
  note: string | null;
  stats: RoleStats;
  summaryText: string;
}

export interface RoomMember {
  userId: string;
  name: string;
  email: string;
  title: string;
  currentRole: EngineeringRole | null;
  peerReviewerId?: string | null;
  peerReviewerName?: string | null;
  joinedAt: string;
  roleHistory: RoleHistoryEntry[];
  totals: RoleStats | null;
}

export interface ActionPermission {
  allowed: boolean;
  reason?: string;
}

export type TicketPermissions = Record<TransitionAction, ActionPermission>;

export interface AuditLogEntry {
  id: string;
  roomId: string;
  ticketId: string | null;
  actorId: string;
  actorName: string;
  actorRole: string | null;
  actionType: string;
  fromStage: Stage | null;
  toStage: Stage | null;
  summary: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface Ticket {
  id: string;
  roomId: string;
  ticketKey: string;
  title: string;
  userStory: string;
  acceptanceCriteria: string;
  stage: Stage;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  roleTrack: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
  skillCategory?: SkillCategory;
  assigneeId: string | null;
  assigneeName: string | null;
  originalAuthorId: string | null;
  originalAuthorName: string | null;
  prLink: string | null;
  prSummary: string | null;
  releaseNotes: string | null;
  wasRejected: boolean;
  rejectionCount: number;
  lastRejectionType: string | null;
  lastRejectionNote: string | null;
  needsReassignment: boolean;
  isChangeRequest: boolean;
  isLocked: boolean;
  isStuck: boolean;
  targetFiles?: string[];
  stageEnteredAt: string;
  createdAt: string;
  updatedAt: string;
  permissions: TicketPermissions;
  auditLogs: AuditLogEntry[];
}

export interface RoomDetail {
  room: {
    id: string;
    name: string;
    scope: string;
    inviteCode: string;
    durationDays: number;
    status: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
    mentorId: string;
    mentorName: string;
    createdAt: string;
    startedAt: string | null;
    completedAt: string | null;
    sprintDay: number;
    stuckCount: number;
    guidedRoomId?: string | null;
    cohortId?: string | null;
    cohortName?: string | null;
    waveMode?: boolean;
    activeWaveNumber?: number;
    activeWave?: WaveDefinition;
  };
  myMembership: {
    currentRole: EngineeringRole | null;
    roleChangeAck: boolean;
    lastRoleChangeFrom: EngineeringRole | null;
    lastRoleChangeTo: EngineeringRole | null;
    lastRoleChangeAt: string | null;
  } | null;
  members: RoomMember[];
  tickets: Ticket[];
  roomFiles?: {
    id: string;
    filePath: string;
    language: string;
    roleScope: string;
  }[];
  auditLogs: AuditLogEntry[];
}

export interface ProjectBlueprint {
  id: string;
  slug: string;
  title: string;
  description: string;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  techStack: string;
  fileCount: number;
  ticketCount: number;
}

export interface StudentPerformance {
  userId: string;
  name: string;
  email: string;
  currentRole: EngineeringRole | null;
  rolesCompleted: RoleHistoryEntry[];
  totals: RoleStats;
  eligibleFullLifecycle: boolean;
  issuedBadges: {
    id: string;
    verificationId: string;
    badgeType: string;
    badgeTitle: string;
    issuedAt: string;
  }[];
}

export interface IssuedBadge {
  id: string;
  verificationId: string;
  roomId: string;
  badgeType: string;
  badgeTitle: string;
  projectTitle: string;
  durationDays: number;
  mentorName: string;
  mentorNote: string | null;
  issuedAt: string;
  rolesCompleted: RoleHistoryEntry[];
  statsSummary: RoleStats;
}

export interface PublicBadgeVerification {
  verificationId: string;
  badgeType: string;
  badgeTitle: string;
  studentName: string;
  studentEmail: string;
  mentorName: string;
  mentorTitle: string;
  projectTitle: string;
  projectScope: string;
  durationDays: number;
  inviteCode: string;
  mentorNote: string | null;
  issuedAt: string;
  rolesCompleted: RoleHistoryEntry[];
  statsSummary: RoleStats;
}

export interface GuidedRoomSummary {
  id: string;
  pathId: string;
  title: string;
  companyName: string;
  role: string;
  scenarioSummary: string;
  xpReward: number;
  totalTasks: number;
  completedTasks: number;
  completed: boolean;
}

export interface LearningPathSummary {
  id: string;
  slug: string;
  title: string;
  role: EngineeringRole;
  description: string;
  difficulty: string;
  estimatedMinutes: number;
  totalTasks: number;
  completedTasks: number;
  completed: boolean;
  verificationId: string | null;
  rooms: GuidedRoomSummary[];
}

export interface GuidedTaskItem {
  id: string;
  taskNumber: number;
  title: string;
  taskType: 'BRIEFING' | 'PR_SUBMISSION' | 'BUG_REPORT' | 'REVIEW_COMMENT' | 'FLAG_CHECK';
  instructions: string;
  artifactSnippet: string | null;
  promptLabel: string;
  hint: string | null;
  xpReward: number;
  completed: boolean;
  unlocked: boolean;
  submission: Record<string, unknown> | null;
  completedAt: string | null;
}

export interface GuidedRoomDetail {
  room: {
    id: string;
    pathId: string | null;
    liveRoomId: string | null;
    title: string;
    companyName: string;
    role: string;
    scenarioSummary: string;
    xpReward: number;
    path: { id: string; title: string; slug: string } | null;
  };
  tasks: GuidedTaskItem[];
}

export interface PublicEngineerProfile {
  id: string;
  name: string;
  title: string;
  accountType: AccountType;
  createdAt: string;
  xpTotal: number;
  streakDays: number;
  firstTimeRightCount: number;
  bugsCaughtCount: number;
  completedGuidedRooms: number;
  rank: RankProgress;
  xpByRole: Record<EngineeringRole, number>;
  badges: {
    id: string;
    verificationId: string;
    badgeType: string;
    badgeTitle: string;
    sourceType: string;
    projectTitle: string;
    mentorName: string | null;
    issuedAt: string;
  }[];
  recentXp: {
    id: string;
    role: string | null;
    eventType: string;
    xpAmount: number;
    description: string;
    createdAt: string;
  }[];
}

export interface PlaybookStep {
  id: string;
  title: string;
  instruction: string;
  hint?: string;
  verifyType?: 'CHECK' | 'QUICK_CHECK' | 'PR_DIFF' | 'BUG_REPORT' | 'FLAG';
  expectedFlag?: string;
}

export interface TicketPlaybook {
  id: string;
  ticketId: string;
  roleType: EngineeringRole;
  description: string;
  steps: PlaybookStep[];
  definitionOfDone: string;
}

export interface TicketWorkspaceFile {
  id: string;
  ticketId: string;
  roomId?: string;
  filePath: string;
  language: string;
  roleScope?: string;
  isTargetFile?: boolean;
  editableByMe?: boolean;
  initialContent: string;
  currentContent: string;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: string;
}

export interface TicketPrSnapshot {
  id: string;
  ticketId: string;
  submittedBy: string;
  submittedByName: string;
  summary: string;
  diff: { file_path: string; before: string; after: string }[];
  createdAt: string;
}

export interface TicketReviewComment {
  id: string;
  snapshotId: string;
  authorId: string;
  authorName: string;
  filePath: string;
  lineNumber: number;
  comment: string;
  createdAt: string;
}

export interface TicketWorkspaceData {
  room: {
    id: string;
    name: string;
    inviteCode: string;
    status: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
    blueprintId?: string | null;
    isSharedRepo?: boolean;
    isSoloStudentRoom?: boolean;
    waveMode?: boolean;
    activeWaveNumber?: number;
    activeWave?: WaveDefinition;
  };
  ticket: {
    id: string;
    roomId: string;
    ticketKey: string;
    title: string;
    userStory: string;
    acceptanceCriteria: string;
    stage: Stage;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    roleTrack: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
    targetFiles?: string[];
    assigneeId: string | null;
    assigneeName: string | null;
    originalAuthorId: string | null;
    originalAuthorName: string | null;
    prLink: string | null;
    prSummary: string | null;
    releaseNotes: string | null;
    wasRejected: boolean;
    rejectionCount: number;
    lastRejectionType: string | null;
    lastRejectionNote: string | null;
    isLocked: boolean;
    permissions: TicketPermissions;
  };
  activeRole: EngineeringRole | 'MENTOR' | null;
  completedRoles?: string[];
  canEditFiles: boolean;
  canReviewInline: boolean;
  playbook: TicketPlaybook | null;
  allPlaybooks?: TicketPlaybook[];
  completedSteps: Record<string, boolean>;
  files: TicketWorkspaceFile[];
  latestSnapshot: TicketPrSnapshot | null;
  reviewComments: TicketReviewComment[];
  reactiveState?: ReactiveWorkflowState | null;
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

export interface LabProgressEntry {
  id: string;
  roomId: string;
  userId: string;
  name: string;
  email: string;
  dayNumber: number;
  moduleKey: string;
  status: 'LOCKED' | 'IN_PROGRESS' | 'CLEARED';
  attempts: number;
  bestScore: number;
  clearedAt: string | null;
  updatedAt: string;
}

export interface LabExerciseSpec {
  id: string;
  key: string;
  shortLabel: string;
  title: string;
  objective: string;
  rationale: string;
  acceptanceCriteria: string[];
  commands: string[];
  targetFile?: string;
}

export interface LabDayCurriculum {
  dayNumber: number;
  moduleKey: string;
  title: string;
  exercises: LabExerciseSpec[];
}

export interface LabDaySummary {
  dayNumber: number;
  moduleKey: string;
  title: string;
}

export interface LabGateCheck {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
  hint?: string;
}

export interface LabExerciseStatus {
  id: string;
  key: string;
  title: string;
  completed: boolean;
  unlocked: boolean;
  detail: string;
}

export interface LabGateResult {
  passed: boolean;
  output: string;
  score: number;
  maxScore: number;
  checks?: LabGateCheck[];
  exercises?: LabExerciseStatus[];
  workspacePath?: string;
}

export interface LabVscodeStatus {
  available: boolean;
  running: boolean;
  port?: number;
  workspacePath: string;
  iframeUrl: string;
  error?: string;
  idleTimeoutMinutes?: number;
}

export interface ReactiveWorkflowState {
  stepStatuses: Record<string, ReactiveStepStatus>;
  canSubmitForReview: boolean;
  regressionWarnings: string[];
  preview: CivicFlowPreviewState;
}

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

export interface MentorLabDayMeta {
  dayNumber: number;
  title: string;
  moduleKey: string;
  steps: { id: string; title: string }[];
}

export interface MentorLabStudentDayProgress {
  status: 'CLEARED' | 'IN_PROGRESS' | 'NOT_STARTED';
  score: number;
  attempts: number;
  clearedAt: string | null;
  updatedAt: string | null;
  steps: { id: string; status: 'CLEARED' | 'IN_PROGRESS' | 'LOCKED' }[];
}

export interface MentorLabStudentRow {
  userId: string;
  name: string;
  email: string;
  currentRole: EngineeringRole | null;
  hasSnapshot: boolean;
  lastActiveAt: string | null;
  days: Record<number, MentorLabStudentDayProgress>;
}

export interface MentorLabRoomRow {
  id: string;
  name: string;
  inviteCode: string;
  status: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
  activeWaveNumber: number;
  students: MentorLabStudentRow[];
}

export interface MentorLabMatrixResponse {
  days: MentorLabDayMeta[];
  rooms: MentorLabRoomRow[];
}
