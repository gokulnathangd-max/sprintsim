import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Award,
  BookOpen,
  Bot,
  Calendar,
  GraduationCap,
  Kanban,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import { COHORT_WAVES, ROLE_META, STAGES, STAGE_META } from '../constants';
import { AiAssistantPanel } from './AiAssistantPanel';
import { CertificationView } from './CertificationView';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { CreateTicketModal } from './CreateTicketModal';
import { DayTheoryView } from './DayTheoryView';
import { KanbanBoard } from './KanbanBoard';
import { OversightView } from './OversightView';
import { PerformanceView } from './PerformanceView';
import { RoomLobby } from './RoomLobby';
import { RotateRolesModal } from './RotateRolesModal';
import { CrimsonPill, RolePill } from './StatusPill';
import { TicketDrawer } from './TicketDrawer';
import { TransitionModals, type ActiveTransitionModal } from './TransitionModals';
import { VirtualLabView } from './VirtualLabView';
import { WorkflowGuide } from './WorkflowGuide';
import type { EngineeringRole, RoomDetail, RoomMember, Ticket, TransitionAction, User } from '../types';

type RoomTab = 'board' | 'theory' | 'steps' | 'certification' | 'lab' | 'oversight' | 'performance';

const MODAL_ACTIONS: TransitionAction[] = [
  'SUBMIT_FOR_REVIEW',
  'REQUEST_CHANGES',
  'REJECT_QA',
  'DEPLOY_CLOSE',
  'FORCE_OVERRIDE',
];

/* Design system: tab navigation */
const tabStyles = {
  board: 'rounded-lg bg-subtle text-ink hover:bg-inset transition-colors',
  theory: 'rounded-lg bg-subtle text-ink hover:bg-inset transition-colors',
  steps: 'rounded-lg bg-subtle text-ink hover:bg-inset transition-colers',
  certification: 'rounded-lg bg-subtle text-ink hover:bg-inset transition-colors',
  lab: 'rounded-lg bg-subtle text-ink hover:bg-inset transition-colors',
  oversight: 'rounded-lg bg-subtle text-ink hover:bg-inset transition-colors',
  performance: 'rounded-lg bg-subtle text-ink hover:bg-inset transition-colors',
};

export function RoomView({ user }: { user: User }) {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [detail, setDetail] = useState<RoomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RoomTab>('board');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [transitionModal, setTransitionModal] = useState<ActiveTransitionModal | null>(null);
  const [showRotateModal, setShowRotateModal] = useState(false);
  const [showCreateTicket, setShowCreateTicket] = useState(false);
  const [showRoomAi, setShowRoomAi] = useState(false);
  const [deleteRoomOpen, setDeleteRoomOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<RoomMember | null>(null);

  // DEBUG: Visible indicator
  const searchParams = new URLSearchParams(location.search);
  const isLabMode = searchParams.get('lab') === 'workspace';
  
  // Check for lab=workspace URL parameter to open Virtual Lab directly
  useEffect(() => {
    console.log('[RoomView] location.search:', location.search);
    console.log('[RoomView] searchParams:', searchParams.toString());
    console.log('[RoomView] isLabMode:', isLabMode);
    if (isLabMode) {
      console.log('[RoomView] Setting activeTab to lab');
      setActiveTab('lab');
    }
  }, [location.search]);

  const loadRoom = useCallback(async () => {
    if (!roomId) return;
    try {
      const data = await api.rooms.detail(roomId);
      setDetail(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load room.');
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    loadRoom();
    const timer = setInterval(loadRoom, 5000);
    return () => clearInterval(timer);
  }, [loadRoom]);

  async function executeTransition(
    ticketId: string,
    action: TransitionAction,
    payload: Record<string, unknown> = {}
  ) {
    if (!roomId) return;
    setActionError(null);
    await api.tickets.transition(roomId, ticketId, action, payload);
    await loadRoom();
  }

  async function handleTicketAction(ticket: Ticket, action: TransitionAction) {
    if (MODAL_ACTIONS.includes(action)) {
      setTransitionModal({ ticket, action });
      return;
    }
    try {
      await executeTransition(ticket.id, action);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Transition blocked.');
    }
  }

  async function handleAssignRole(userId: string, role: EngineeringRole, note?: string) {
    if (!roomId) return;
    await api.rooms.assignRole(roomId, { userId, role, note });
    await loadRoom();
  }

  async function handleShiftRotation(note?: string) {
    if (!roomId) return;
    await api.rooms.rotateTeam(roomId, note);
    await loadRoom();
  }

  async function handleStartWorkflow() {
    if (!roomId) return;
    await api.rooms.start(roomId);
    await loadRoom();
  }

  async function handleCompleteSprint() {
    if (!roomId) return;
    await api.rooms.complete(roomId);
    await loadRoom();
  }

  async function handleCreateTicket(payload: {
    title: string;
    userStory: string;
    acceptanceCriteria: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    roleTrack: 'BACKEND_DEV' | 'FRONTEND_DEV' | 'FULLSTACK';
    skillCategory?: import('../constants').SkillCategory;
    assigneeId?: string | null;
    isChangeRequest?: boolean;
    targetFiles?: string[];
    starterCode?: string;
  }) {
    if (!roomId) return;
    await api.tickets.create(roomId, payload);
    await loadRoom();
  }

  async function handleWaveUpdate(waveNumber?: number, waveMode?: boolean) {
    if (!roomId) return;
    await api.rooms.setRoomWave(roomId, { waveNumber, waveMode });
    await loadRoom();
  }

  async function handleUpdateTicket(
    ticketId: string,
    payload: Partial<{
      title: string;
      userStory: string;
      acceptanceCriteria: string;
      priority: 'HIGH' | 'MEDIUM' | 'LOW';
      assigneeId: string | null;
    }>
  ) {
    if (!roomId) return;
    await api.tickets.update(roomId, ticketId, payload);
    await loadRoom();
  }

  async function handleAckRoleChange() {
    if (!roomId) return;
    await api.rooms.ackRoleChange(roomId);
    await loadRoom();
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-sm text-ink-muted">
        Loading project room...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-surface border border-hairline rounded-xl p-8 text-center">
          <h2 className="text-base font-semibold text-ink">Unable to Open Room</h2>
          <p className="text-xs text-ink-muted mt-1">{error || 'Room not found.'}</p>
          <Link to="/" className="inline-flex items-center gap-1.5 mt-4 text-xs font-medium text-link hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Rooms
          </Link>
        </div>
      </div>
    );
  }

  const { room, members, myMembership, tickets, auditLogs } = detail;
  const isMentor = user.accountType === 'MENTOR';
  const selectedTicket = selectedTicketId ? tickets.find((t) => t.id === selectedTicketId) || null : null;

  const showRotationBanner =
    !isMentor &&
    myMembership &&
    !myMembership.roleChangeAck &&
    myMembership.lastRoleChangeTo !== null;

  const activeRole = myMembership?.currentRole;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
      {/* Room Header & Underline Tabs */}
      <div className="bg-surface border border-hairline rounded-xl px-5 pt-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Link to="/" className="inline-flex items-center gap-1 text-xs font-medium text-link hover:underline">
                <ArrowLeft className="w-3.5 h-3.5" />
                Rooms
              </Link>
              <span className="text-ink-faint">/</span>
              <span className="px-2 py-0.5 rounded bg-subtle text-ink text-[11px] font-semibold tabular-nums">
                {room.inviteCode}
              </span>
              {room.status !== 'LOBBY' && (
                <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                  <Calendar className="w-3.5 h-3.5" />
                  Day {room.sprintDay}/{room.durationDays}
                </span>
              )}
              {room.stuckCount > 0 && <CrimsonPill label={`${room.stuckCount} Stuck > 24h`} />}
            </div>

            <h1 className="text-base sm:text-lg font-semibold text-ink tracking-tight">{room.name}</h1>
            <p className="text-xs text-ink-muted mt-0.5 max-w-3xl line-clamp-1">{room.scope}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isMentor && myMembership && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-inset border border-hairline">
                <span className="text-[11px] text-ink-muted">Role:</span>
                <RolePill role={myMembership.currentRole} />
              </div>
            )}

            {room.status !== 'LOBBY' && (
              <button
                type="button"
                onClick={() => setShowRoomAi((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  showRoomAi ? 'btn-primary' : 'border-hairline bg-inset text-ink hover:bg-subtle'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                AI Assistant
              </button>
            )}

            {isMentor && room.status === 'ACTIVE' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowRotateModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-surface text-xs font-medium text-ink hover:bg-subtle"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Rotate Roles
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateTicket(true)}
                  className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Task
                </button>
              </>
            )}

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-inset border border-hairline text-xs text-ink-muted tabular-nums">
              <Users className="w-3.5 h-3.5" />
              {members.length}
            {isMentor && (
              <button
                type="button"
                onClick={() => setDeleteRoomOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-medium text-[#B91C1C]"
                title="Delete this room"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Room
              </button>
            )}
          </div>
        </div>

        {/* Crisp Underline Navigation Tabs */}
        {room.status !== 'LOBBY' && (
          <div className="flex flex-wrap items-center gap-5 border-t border-hairline">
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs font-medium transition-colors ${
                activeTab === 'board'
                  ? 'border-[#2563EB] text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Project Board
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('theory')}
              className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs font-medium transition-colors ${
                activeTab === 'theory'
                  ? 'border-[#2563EB] text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Day Theory
              {room.activeWave?.daysLabel && (
                <span className="px-1.5 py-0.5 rounded bg-inset border border-hairline text-[10px] font-medium text-ink-muted tabular-nums">
                  {room.activeWave.daysLabel}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('steps')}
              className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs font-medium transition-colors ${
                activeTab === 'steps'
                  ? 'border-[#2563EB] text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Project Steps &amp; Roles
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('certification')}
              className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs font-medium transition-colors ${
                activeTab === 'certification'
                  ? 'border-[#2563EB] text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Certification Progress
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('lab')}
              className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs font-medium transition-colors ${
                activeTab === 'lab'
                  ? 'border-[#2563EB] text-ink'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Virtual Lab
            </button>

            {isMentor && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('oversight')}
                  className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs font-medium transition-colors ${
                    activeTab === 'oversight'
                      ? 'border-[#2563EB] text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  Activity &amp; Overrides
                  {room.stuckCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded bg-[#FEF2F2] text-[#B91C1C] text-[10px] font-semibold tabular-nums">
                      {room.stuckCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('performance')}
                  className={`inline-flex items-center gap-1.5 py-2.5 border-b-2 text-xs font-medium transition-colors ${
                    activeTab === 'performance'
                      ? 'border-[#2563EB] text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  Performance &amp; Badges
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Expandable SprintSim AI Assistant (opened from Header button) */}
      {room.status !== 'LOBBY' && showRoomAi && (
        <AiAssistantPanel
          roomId={room.id}
          waveNumber={room.activeWaveNumber || 1}
          open={showRoomAi}
          onOpenChange={setShowRoomAi}
        />
      )}

      {/* Current Active Wave Banner + Circular Peer Pairing Ring */}
      {(room.waveMode || isMentor) && (
        <div className="bg-surface border border-hairline rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold">
                <Layers className="w-3.5 h-3.5" />
                Current Active Wave: {room.activeWave?.daysLabel || 'Day 1'} —{' '}
                {room.activeWave?.title || 'Corporate Basics & Setup'}
              </span>
              {room.cohortName && (
                <span className="px-2 py-0.5 rounded-md bg-inset border border-hairline text-[11px] font-medium text-ink-muted">
                  Batch: {room.cohortName}
                </span>
              )}
              {room.activeWave?.quotaLabel && (
                <span className="text-[11px] font-medium text-ink-muted">
                  Target: {room.activeWave.quotaLabel}
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('theory')}
                className="text-[11px] font-semibold text-link hover:underline"
              >
                Read Today&apos;s Theory →
              </button>
            </div>
            {room.activeWave?.description && (
              <p className="text-xs text-ink-muted">{room.activeWave.description}</p>
            )}
            {members.length >= 2 && (
              <div className="text-[11px] text-ink-muted flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="font-semibold text-ink">Peer Review Ring:</span>
                {members.map((m, idx) => (
                  <span key={m.userId} className="inline-flex items-center gap-1">
                    <span className={m.userId === user.id ? 'font-semibold text-ink underline' : ''}>
                      S{idx + 1} ({m.name.split(' ')[0]})
                    </span>
                    <span className="text-ink-faint">→</span>
                  </span>
                ))}
                <span>S1 ({members[0].name.split(' ')[0]})</span>
              </div>
            )}
          </div>

          {isMentor && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Current Active Wave"
                value={room.activeWaveNumber || 1}
                onChange={(e) => handleWaveUpdate(Number(e.target.value), true)}
                className="px-3 py-1.5 text-xs font-medium border rounded-lg"
              >
                {COHORT_WAVES.map((w) => (
                  <option key={w.waveNumber} value={w.waveNumber}>
                    {w.daysLabel}: {w.title}
                  </option>
                ))}
              </select>
              {!room.waveMode && (
                <button
                  type="button"
                  onClick={() => handleWaveUpdate(room.activeWaveNumber || 1, true)}
                  className="px-2.5 py-1.5 rounded-lg border border-hairline bg-inset hover:bg-subtle text-xs font-medium text-ink"
                >
                  Enable Wave Mode
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Clear 6-Step Project Bar when on Board */}
      {room.status !== 'LOBBY' && activeTab === 'board' && (
        <div className="bg-surface border border-hairline rounded-xl p-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {STAGES.map((st, idx) => {
              const count = tickets.filter((t) => t.stage === st).length;
              const isMyStep =
                (st === 'TODO' && (activeRole === 'BACKEND_DEV' || activeRole === 'FRONTEND_DEV')) ||
                (st === 'IN_PROGRESS' && (activeRole === 'BACKEND_DEV' || activeRole === 'FRONTEND_DEV')) ||
                (st === 'CODE_REVIEW' && activeRole === 'TECH_LEAD') ||
                (st === 'QA_TESTING' && activeRole === 'QA_ENGINEER') ||
                (st === 'READY_FOR_RELEASE' && activeRole === 'DEVOPS_ENGINEER');

              return (
                <div
                  key={st}
                  className={`px-3 py-2 rounded-lg border text-xs ${
                    isMyStep
                      ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                      : 'border-hairline bg-inset'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-ink truncate">
                      {idx + 1}. {STAGE_META[st].label}
                    </span>
                    <span className="text-xs font-semibold text-ink-muted tabular-nums">{count}</span>
                  </div>
                  <div className="text-[11px] text-ink-muted truncate mt-0.5">
                    {isMyStep ? 'Your step' : STAGE_META[st].ownerRole}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Role Rotation Banner for Students */}
      {showRotationBanner && myMembership?.lastRoleChangeTo && (
        <div className="px-4 py-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-[#1E3A8A]">
            <strong>Your role was updated by your Mentor:</strong>{' '}
            {myMembership.lastRoleChangeFrom ? ROLE_META[myMembership.lastRoleChangeFrom].label : 'Unassigned'} →{' '}
            <strong>{ROLE_META[myMembership.lastRoleChangeTo].label}</strong>.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('steps');
                handleAckRoleChange();
              }}
              className="btn-primary px-2.5 py-1 rounded-md text-xs font-medium"
            >
              View Project Steps
            </button>
            <button
              type="button"
              onClick={handleAckRoleChange}
              className="p-1 text-[#1E3A8A] hover:bg-[#DBEAFE] rounded"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Action Error Alert */}
      {actionError && (
        <div className="px-4 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-between gap-3 text-xs text-[#B91C1C]">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* DEBUG BANNER */}
      <div style={{
        backgroundColor: isLabMode ? '#fef3c7' : '#f0fdf4',
        border: `2px solid ${isLabMode ? '#f59e0b' : '#10b981'}`,
        borderRadius: '8px',
        margin: '8px 16px',
        padding: '8px 12px',
        fontSize: '12px',
        fontFamily: 'monospace',
        color: isLabMode ? '#92400e' : '#065f46',
      }}>
        <strong>DEBUG:</strong> activeTab = <code>{activeTab}</code> | isLabMode = <code>{String(isLabMode)}</code> | location.search = <code>{location.search}</code>
        {isLabMode && <span style={{marginLeft: '12px', color: '#10b981'}}><strong>→ Rendering VirtualLabView</strong></span>}
      </div>

      {/* Main Content */}
      {room.status === 'LOBBY' ? (
        <RoomLobby
          detail={detail}
          user={user}
          onAssignRole={(uid, role) => handleAssignRole(uid, role)}
          onRemoveStudent={(member) => setMemberToRemove(member)}
          onStartWorkflow={handleStartWorkflow}
          onOpenCreateTicket={() => setShowCreateTicket(true)}
        />
      ) : activeTab === 'board' ? (
        <KanbanBoard
          tickets={tickets}
          user={user}
          myRole={myMembership?.currentRole || null}
          roomStatus={room.status}
          onSelectTicket={(t) => setSelectedTicketId(t.id)}
          onAction={handleTicketAction}
          onOpenCreateTicket={() => setShowCreateTicket(true)}
        />
      ) : activeTab === 'theory' ? (
        <DayTheoryView
          roomId={room.id}
          activeWaveNumber={room.activeWaveNumber || 1}
          isMentor={isMentor}
          onGoToBoard={() => setActiveTab('board')}
          onOpenAiWithQuestion={() => setShowRoomAi(true)}
        />
      ) : activeTab === 'steps' ? (
        <WorkflowGuide activeRole={myMembership?.currentRole} isMentor={isMentor} />
      ) : activeTab === 'certification' ? (
        <CertificationView roomId={room.id} user={user} />
      ) : activeTab === 'lab' ? (
        <VirtualLabView
          roomId={room.id}
          activeWaveNumber={room.activeWaveNumber || 1}
          user={user}
          onOpenAiWithQuestion={() => setShowRoomAi(true)}
        />
      ) : activeTab === 'oversight' && isMentor ? (
        <OversightView
          tickets={tickets}
          members={members}
          auditLogs={auditLogs}
          roomStatus={room.status}
          roomId={room.id}
          onSelectTicket={(t) => setSelectedTicketId(t.id)}
          onAction={handleTicketAction}
          onReassignTicket={(tid, assigneeId) => handleUpdateTicket(tid, { assigneeId })}
          onRemoveStudent={(member) => setMemberToRemove(member)}
          onOpenCreateTicket={() => setShowCreateTicket(true)}
          onAddStudent={(userId, role) => api.rooms.addMember(room.id, { userId, role })}
        />
      ) : activeTab === 'performance' && isMentor ? (
        <PerformanceView
          roomId={room.id}
          roomStatus={room.status}
          onCompleteSprint={handleCompleteSprint}
        />
      ) : null}

      {/* Drawers & Modals */}
      <TicketDrawer
        ticket={selectedTicket}
        user={user}
        members={members}
        onClose={() => setSelectedTicketId(null)}
        onAction={handleTicketAction}
        onUpdateTicket={handleUpdateTicket}
      />

      <TransitionModals
        key={transitionModal ? `${transitionModal.ticket.id}-${transitionModal.action}` : 'closed'}
        modal={transitionModal}
        onClose={() => setTransitionModal(null)}
        onSubmit={executeTransition}
      />

      <RotateRolesModal
        open={showRotateModal}
        members={members}
        onClose={() => setShowRotateModal(false)}
        onAssignRole={handleAssignRole}
        onRemoveStudent={(member) => setMemberToRemove(member)}
        onShiftRotation={handleShiftRotation}
      />

      <CreateTicketModal
        open={showCreateTicket}
        members={members}
        roomFiles={detail.roomFiles || []}
        onClose={() => setShowCreateTicket(false)}
        onCreate={handleCreateTicket}
      />

      <ConfirmDeleteModal
        open={deleteRoomOpen}
        title={`Delete Room "${room.name}"?`}
        description="This permanently deletes this room, all tasks, shared codebase files, day theory progress, and audit logs."
        confirmLabel="Delete Room"
        checkboxLabel={
          members.length > 0
            ? `Also delete student accounts exclusive to this room (${members.length} enrolled)`
            : undefined
        }
        checkboxHelp="Students who belong to other active rooms are kept and only removed from this room."
        onClose={() => setDeleteRoomOpen(false)}
        onConfirm={async (deleteStudents) => {
          if (!roomId) return;
          await api.rooms.delete(roomId, deleteStudents);
          navigate('/');
        }}
      />

      <ConfirmDeleteModal
        open={memberToRemove !== null}
        title={`Remove ${memberToRemove?.name || 'Student'} from Room?`}
        description="Removing this student unassigns any open tasks currently assigned to them, recalculates the circular peer review ring, and revokes their access to this room."
        confirmLabel="Remove Student"
        checkboxLabel="Also permanently delete this student's SprintSim account"
        checkboxHelp="Only deletes the user account if they are not enrolled in any other room."
        onClose={() => setMemberToRemove(null)}
        onConfirm={async (deleteAccount) => {
          if (!roomId || !memberToRemove) return;
          await api.rooms.removeMember(roomId, memberToRemove.userId, deleteAccount);
          setMemberToRemove(null);
          await loadRoom();
        }}
      />
    </div>
  </div>
  );
}
