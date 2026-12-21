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

export interface DemoAccount {
  id: string;
  name: string;
  email: string;
  account_type: AccountType;
  title: string;
  current_role: EngineeringRole | null;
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
    isSharedRepo?: boolean;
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
}
