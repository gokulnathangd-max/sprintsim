import type {
  AiChatResponse,
  CertificationStudentProgress,
  CohortSummary,
  DayTheoryLesson,
  GuidedRoomDetail,
  IssuedBadge,
  LearningPathSummary,
  ProjectBlueprint,
  PublicBadgeVerification,
  PublicEngineerProfile,
  RankProgress,
  ReactiveWorkflowState,
  RoomDetail,
  RoomSummary,
  StudentPerformance,
  TicketReviewComment,
  TicketWorkspaceData,
  TransitionAction,
  User,
  LabDayCurriculum,
  LabDaySummary,
  LabProgressEntry,
  LabGateResult,
  LabVscodeStatus,
} from './types';
import type { SkillCategory, WaveDefinition } from './constants';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  auth: {
    me: () => request<{ user: User | null }>('/api/auth/me'),
    login: (email: string, password: string) =>
      request<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    signup: (payload: {
      name: string;
      email: string;
      password: string;
      accountType: 'MENTOR' | 'STUDENT';
      title?: string;
    }) =>
      request<{ user: User }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  },
  rooms: {
    list: () => request<{ rooms: RoomSummary[] }>('/api/rooms'),
    blueprints: () => request<{ blueprints: ProjectBlueprint[] }>('/api/rooms/blueprints'),
    cohorts: () => request<{ cohorts: CohortSummary[]; waves: WaveDefinition[] }>('/api/rooms/cohorts'),
    setCohortWave: (cohortId: string, waveNumber: number) =>
      request<{ ok: boolean; waveNumber: number; activeWave: WaveDefinition; syncedRoomCount: number }>(
        `/api/rooms/cohorts/${cohortId}/wave`,
        { method: 'POST', body: JSON.stringify({ waveNumber }) }
      ),
    setRoomWave: (roomId: string, payload: { waveNumber?: number; waveMode?: boolean }) =>
      request<{ ok: boolean; waveMode: boolean; activeWaveNumber: number; activeWave: WaveDefinition }>(
        `/api/rooms/${roomId}/wave`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      ),
    create: (payload: {
      name: string;
      scope: string;
      durationDays: number;
      blueprintId?: string | null;
      waveMode?: boolean;
      createCohortBatch?: boolean;
      roomCount?: number;
    }) =>
      request<{
        room: { id: string; inviteCode: string };
        cohortId?: string | null;
        cohortRooms?: { id: string; name: string; inviteCode: string }[];
      }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    join: (inviteCode: string) =>
      request<{ roomId: string; status: string; alreadyMember: boolean }>('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      }),
    detail: (roomId: string) => request<RoomDetail>(`/api/rooms/${roomId}`),
    ackRoleChange: (roomId: string) =>
      request<{ ok: boolean }>(`/api/rooms/${roomId}/ack-role-change`, { method: 'POST' }),
    assignRole: (roomId: string, payload: { userId: string; role: string; note?: string }) =>
      request<{ ok: boolean }>(`/api/rooms/${roomId}/assign-role`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    rotateTeam: (roomId: string, note?: string) =>
      request<{ ok: boolean }>(`/api/rooms/${roomId}/rotate`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      }),
    start: (roomId: string) => request<{ ok: boolean }>(`/api/rooms/${roomId}/start`, { method: 'POST' }),
    complete: (roomId: string) => request<{ ok: boolean }>(`/api/rooms/${roomId}/complete`, { method: 'POST' }),
    delete: (roomId: string, deleteStudents = false) =>
      request<{ ok: boolean; deletedRoomId: string; deletedStudentCount: number }>(
        `/api/rooms/${roomId}?deleteStudents=${deleteStudents ? 'true' : 'false'}`,
        { method: 'DELETE' }
      ),
    deleteCohort: (cohortId: string, deleteStudents = false) =>
      request<{ ok: boolean; deletedCohortId: string; deletedRoomCount: number; deletedStudentCount: number }>(
        `/api/rooms/cohorts/${cohortId}?deleteStudents=${deleteStudents ? 'true' : 'false'}`,
        { method: 'DELETE' }
      ),
    removeMember: (roomId: string, userId: string, deleteAccount = false) =>
      request<{ ok: boolean; removedUserId: string; deletedAccount: boolean }>(
        `/api/rooms/${roomId}/members/${userId}?deleteAccount=${deleteAccount ? 'true' : 'false'}`,
        { method: 'DELETE' }
      ),
    addMember: (roomId: string, payload: { userId: string; role?: string }) =>
      request<{ ok: boolean; userId: string; role: string | null }>(
        `/api/rooms/${roomId}/members`,
        { method: 'POST', body: JSON.stringify(payload) }
      ),
    theory: (roomId: string) =>
      request<{
        activeWaveNumber: number;
        lessons: DayTheoryLesson[];
        completedWaves: Record<number, boolean>;
      }>(`/api/rooms/${roomId}/theory`),
    completeTheory: (roomId: string, waveNumber: number, completed = true) =>
      request<{ ok: boolean; waveNumber: number; completed: boolean }>(
        `/api/rooms/${roomId}/theory/${waveNumber}/complete`,
        {
          method: 'POST',
          body: JSON.stringify({ completed }),
        }
      ),
    updateTheory: (
      roomId: string,
      waveNumber: number,
      payload: Partial<
        Pick<
          DayTheoryLesson,
          'title' | 'summary' | 'whyItMatters' | 'basicsFromScratch' | 'codeExample' | 'commonMistakes' | 'actionChecklist'
        >
      >
    ) =>
      request<{ ok: boolean; waveNumber: number }>(`/api/rooms/${roomId}/theory/${waveNumber}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    labProgress: (roomId: string) =>
      request<{ labProgress: LabProgressEntry[] }>(`/api/rooms/${roomId}/lab-progress`),
    mentorLabMatrix: () =>
      request<import('./types').MentorLabMatrixResponse>('/api/rooms/mentor/lab-matrix'),
    mentorStudentSnapshot: (roomId: string, studentId: string) =>
      request<{ files: Record<string, string>; updatedAt: string | null }>(
        `/api/rooms/${roomId}/lab-snapshot/${studentId}`
      ),
    labProgressMy: (roomId: string) =>
      request<{ labProgress: LabProgressEntry[] }>(`/api/rooms/${roomId}/lab-progress/my`),
    labProgressUpdate: (
      roomId: string,
      dayNumber: number,
      moduleKey: string,
      payload: { status?: 'LOCKED' | 'IN_PROGRESS' | 'CLEARED'; attempts?: number; bestScore?: number }
    ) =>
      request<{
        ok: boolean;
        dayNumber: number;
        moduleKey: string;
        status: string;
        attempts: number;
        bestScore: number;
        cleared: boolean;
      }>(`/api/rooms/${roomId}/lab-progress/${dayNumber}/${moduleKey}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    getLabContent: (roomId: string, dayNumber: number) =>
      request<{
        readme: string;
        readmeMarkdown?: string;
        starterCode: string;
        testGateOutput: string;
        fixtures: Record<string, string>;
        curriculum?: LabDayCurriculum;
        days?: LabDaySummary[];
        workspacePath?: string | null;
      }>(`/api/rooms/${roomId}/lab-content/${dayNumber}`),
    getLabVscodeStatus: (roomId: string, dayNumber: number, warm = false) =>
      request<LabVscodeStatus>(
        `/api/rooms/${roomId}/lab-vscode/${dayNumber}/status${warm ? '?warm=true' : ''}`
      ),
    vscodeHeartbeat: (roomId: string, dayNumber: number) =>
      request<{ ok: boolean; running: boolean }>(
        `/api/rooms/${roomId}/lab-vscode/${dayNumber}/heartbeat`,
        { method: 'POST' }
      ),
    vscodePrewarm: (roomId: string, dayNumber = 1) =>
      request<{ ok: boolean; running: boolean; warming: boolean; workspacePath: string }>(
        `/api/rooms/${roomId}/vscode-prewarm`,
        {
          method: 'POST',
          body: JSON.stringify({ dayNumber }),
        }
      ),
    getLabWorkspaceFiles: (roomId: string, params: { dayNumber: number }) =>
      request<{ files: Array<{ name: string; path: string; type: 'file' | 'directory'; size: number }>; workspacePath: string }>(
        `/api/rooms/${roomId}/lab-workspace/files?dayNumber=${params.dayNumber}`
      ),
    labWorkspaceSave: (roomId: string, payload: { dayNumber: number; filePath: string; content: string }) =>
      request<{ ok: boolean; filePath: string; dayNumber: number }>(`/api/rooms/${roomId}/lab-workspace/save`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    labWorkspaceRead: (roomId: string, params: { dayNumber: number; filePath: string }) =>
      request<{ filePath: string; content: string }>(
        `/api/rooms/${roomId}/lab-workspace/read?dayNumber=${params.dayNumber}&filePath=${encodeURIComponent(params.filePath)}`
      ),
    labWorkspaceCreate: (
      roomId: string,
      payload: { dayNumber: number; filePath: string; type: 'file' | 'directory'; content?: string }
    ) =>
      request<{ ok: boolean; filePath: string; type: string }>(`/api/rooms/${roomId}/lab-workspace/create`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    labWorkspaceRename: (
      roomId: string,
      payload: { dayNumber: number; oldPath: string; newPath: string }
    ) =>
      request<{ ok: boolean; oldPath: string; newPath: string }>(`/api/rooms/${roomId}/lab-workspace/rename`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    labWorkspaceDelete: (roomId: string, params: { dayNumber: number; filePath: string }) =>
      request<{ ok: boolean; filePath: string }>(
        `/api/rooms/${roomId}/lab-workspace/file?dayNumber=${params.dayNumber}&filePath=${encodeURIComponent(params.filePath)}`,
        { method: 'DELETE' }
      ),
    labWorkspaceExec: (roomId: string, payload: { dayNumber: number; command: string }) =>
      request<{ ok: boolean; exitCode: number; stdout: string; stderr: string; output: string; cwd: string }>(
        `/api/rooms/${roomId}/lab-workspace/exec`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    setLabContent: (roomId: string, dayNumber: number, labContent: {
      readme: string;
      starterCode: string;
      testGateOutput: string;
      fixtures: Record<string, string>;
    }) =>
      request<{ ok: boolean }>(`/api/rooms/${roomId}/lab-content/${dayNumber}`, {
        method: "POST",
        body: JSON.stringify(labContent),
      }),
    runLabGate: (roomId: string, dayNumber: number, starterCode?: string) =>
      request<LabGateResult>(`/api/rooms/${roomId}/lab-gate/${dayNumber}`, {
        method: 'POST',
        body: JSON.stringify(starterCode !== undefined ? { starterCode } : {}),
      }),
  },
  tickets: {
    create: (
      roomId: string,
      payload: {
        title: string;
        userStory: string;
        acceptanceCriteria: string;
        priority: 'HIGH' | 'MEDIUM' | 'LOW';
        roleTrack: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
        skillCategory?: SkillCategory;
        assigneeId?: string | null;
        isChangeRequest?: boolean;
        targetFiles?: string[];
        starterCode?: string;
      }
    ) =>
      request<{ ticketId: string; ticketKey: string }>(`/api/rooms/${roomId}/tickets`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (
      roomId: string,
      ticketId: string,
      payload: Partial<{
        title: string;
        userStory: string;
        acceptanceCriteria: string;
        priority: 'HIGH' | 'MEDIUM' | 'LOW';
        roleTrack: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
        assigneeId: string | null;
      }>
    ) =>
      request<{ ok: boolean }>(`/api/rooms/${roomId}/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    transition: (roomId: string, ticketId: string, action: TransitionAction, payload: Record<string, unknown> = {}) =>
      request<{ ok: boolean; nextStage: string }>(`/api/rooms/${roomId}/tickets/${ticketId}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action, ...payload }),
      }),
  },
  badges: {
    performance: (roomId: string) =>
      request<{ performance: StudentPerformance[]; certification: CertificationStudentProgress[] }>(
        `/api/rooms/${roomId}/performance`
      ),
    certification: (roomId: string) =>
      request<{ certification: CertificationStudentProgress[] }>(`/api/rooms/${roomId}/certification`),
    cohortCertification: (cohortId: string) =>
      request<{ cohort: CohortSummary; certification: CertificationStudentProgress[] }>(
        `/api/cohorts/${cohortId}/certification`
      ),
    roomCsvUrl: (roomId: string) => `/api/rooms/${roomId}/certification/export-csv`,
    cohortCsvUrl: (cohortId: string) => `/api/cohorts/${cohortId}/export-csv`,
    issue: (roomId: string, payload: { studentId: string; badgeType: string; mentorNote?: string }) =>
      request<{ id: string; verificationId: string; badgeTitle: string }>(`/api/rooms/${roomId}/badges`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    mine: () => request<{ badges: IssuedBadge[] }>('/api/badges/mine'),
    verifyPublic: (verificationId: string) =>
      request<{ badge: PublicBadgeVerification }>(`/api/verify/${verificationId}`),
  },
  ai: {
    chat: (
      roomId: string,
      payload: { message: string; ticketId?: string; filePath?: string; codeSnippet?: string }
    ) =>
      request<AiChatResponse>(`/api/rooms/${roomId}/ai/chat`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  paths: {
    list: () => request<{ paths: LearningPathSummary[] }>('/api/paths'),
    roomDetail: (guidedRoomId: string) =>
      request<GuidedRoomDetail>(`/api/guided-rooms/${guidedRoomId}`),
    submitTask: (guidedRoomId: string, taskId: string, payload: Record<string, unknown>) =>
      request<{
        ok: boolean;
        xpAwarded: number;
        roomCompleted: boolean;
        pathCompleted: boolean;
        verificationId: string | null;
        xpTotal: number;
        streakDays: number;
        rank: RankProgress;
      }>(`/api/guided-rooms/${guidedRoomId}/tasks/${taskId}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    profile: (userId: string) =>
      request<{ profile: PublicEngineerProfile }>(`/api/profile/${userId}`),
  },
  workspace: {
    get: (ticketId: string) => request<TicketWorkspaceData>(`/api/tickets/${ticketId}/workspace`),
    saveFile: (ticketId: string, fileId: string, content: string) =>
      request<{ ok: boolean; saved?: boolean; updatedAt: string; reactiveState?: ReactiveWorkflowState | null }>(
        `/api/tickets/${ticketId}/workspace/files/${fileId}`,
        {
          method: 'PUT',
          body: JSON.stringify({ content }),
        }
      ),
    toggleStep: (ticketId: string, roleType: string, stepId: string, completed: boolean) =>
      request<{ ok: boolean; completed: boolean }>(`/api/tickets/${ticketId}/workspace/steps/toggle`, {
        method: 'POST',
        body: JSON.stringify({ roleType, stepId, completed }),
      }),
    verifyFlag: (ticketId: string, roleType: string, stepId: string, flag: string) =>
      request<{ ok: boolean; verified: boolean }>(`/api/tickets/${ticketId}/workspace/steps/verify-flag`, {
        method: 'POST',
        body: JSON.stringify({ roleType, stepId, flag }),
      }),
    addReviewComment: (
      ticketId: string,
      payload: { snapshotId: string; filePath: string; lineNumber: number; comment: string }
    ) =>
      request<{ comment: TicketReviewComment }>(`/api/tickets/${ticketId}/workspace/review-comments`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    updatePlaybook: (
      ticketId: string,
      payload: {
        roleType: string;
        description: string;
        steps: { id: string; title: string; instruction: string; hint?: string }[];
        definitionOfDone: string;
      }
    ) =>
      request<{ ok: boolean }>(`/api/tickets/${ticketId}/workspace/playbook`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    quickCheck: (ticketId: string) =>
      request<{
        allPassed: boolean;
        checks: { name: string; filePath?: string; line?: number; passed: boolean; detail: string; hint?: string }[];
      }>(`/api/tickets/${ticketId}/workspace/quick-check`, {
        method: 'POST',
      }),
  },
};
