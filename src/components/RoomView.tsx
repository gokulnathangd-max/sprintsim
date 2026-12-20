import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Flag,
  Kanban,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import { ROLE_META } from '../constants';
import { CreateTicketModal } from './CreateTicketModal';
import { GuidedRoomContent } from './GuidedRoomPage';
import { KanbanBoard } from './KanbanBoard';
import { OversightView } from './OversightView';
import { PerformanceView } from './PerformanceView';
import { RoomLobby } from './RoomLobby';
import { RotateRolesModal } from './RotateRolesModal';
import { CrimsonPill, RolePill } from './StatusPill';
import { TicketDrawer } from './TicketDrawer';
import { TransitionModals, type ActiveTransitionModal } from './TransitionModals';
import { WorkflowGuide } from './WorkflowGuide';
import type { EngineeringRole, RoomDetail, Ticket, TransitionAction, User } from '../types';

type RoomTab = 'board' | 'mission' | 'guide' | 'oversight' | 'performance';

const MODAL_ACTIONS: TransitionAction[] = [
  'SUBMIT_FOR_REVIEW',
  'REQUEST_CHANGES',
  'REJECT_QA',
  'DEPLOY_CLOSE',
  'FORCE_OVERRIDE',
];

export function RoomView({ user }: { user: User }) {
  const { roomId } = useParams<{ roomId: string }>();
  const [detail, setDetail] = useState<RoomDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RoomTab>('board');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [transitionModal, setTransitionModal] = useState<ActiveTransitionModal | null>(null);
  const [showRotateModal, setShowRotateModal] = useState(false);
  const [showCreateTicket, setShowCreateTicket] = useState(false);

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
    assigneeId?: string | null;
    isChangeRequest?: boolean;
  }) {
    if (!roomId) return;
    await api.tickets.create(roomId, payload);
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-sm text-[#64748B]">
        Loading sprint room...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center">
          <h2 className="text-base font-semibold text-[#0F172A]">Unable to Open Room</h2>
          <p className="text-xs text-[#64748B] mt-1">{error || 'Room not found.'}</p>
          <Link to="/" className="inline-flex items-center gap-1.5 mt-4 text-xs font-medium text-[#2563EB] hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Dashboard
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

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      {/* Room Header */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 mb-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <Link to="/" className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline">
                <ArrowLeft className="w-3.5 h-3.5" />
                Dashboard
              </Link>
              <span className="text-[#CBD5E1]">/</span>
              <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#0F172A] text-[11px] font-semibold tracking-wider tabular-nums">
                {room.inviteCode}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                  room.status === 'ACTIVE'
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : room.status === 'COMPLETED'
                    ? 'bg-[#ECFDF5] text-[#047857]'
                    : 'bg-[#FFFBEB] text-[#B45309]'
                }`}
              >
                {room.status === 'ACTIVE' ? 'Active Sprint' : room.status === 'COMPLETED' ? 'Completed' : 'Lobby'}
              </span>
              {room.status !== 'LOBBY' && (
                <span className="inline-flex items-center gap-1 text-xs text-[#475569] tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                  Day {room.sprintDay} of {room.durationDays}
                </span>
              )}
              {room.stuckCount > 0 && <CrimsonPill label={`${room.stuckCount} Stuck > 24h`} />}
            </div>

            <h1 className="text-lg font-semibold text-[#0F172A] tracking-tight">{room.name}</h1>
            <p className="text-xs text-[#64748B] mt-0.5 max-w-3xl">{room.scope}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!isMentor && myMembership && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="text-xs text-[#64748B]">Active Role:</span>
                <RolePill role={myMembership.currentRole} />
              </div>
            )}

            {isMentor && room.status === 'ACTIVE' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowRotateModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Manage Roles / Rotate Team
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('performance')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B]"
                >
                  <Award className="w-3.5 h-3.5" />
                  Review Team Performance
                </button>
              </>
            )}

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] tabular-nums">
              <Users className="w-3.5 h-3.5 text-[#64748B]" />
              {members.length} Engineers
            </div>
          </div>
        </div>

        {/* Navigation Tabs (when Active or Completed) */}
        {room.status !== 'LOBBY' && (
          <div className="flex flex-wrap items-center gap-1 mt-5 pt-4 border-t border-[#F1F5F9]">
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === 'board'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Gated Board
            </button>

            {room.guidedRoomId && (
              <button
                type="button"
                onClick={() => setActiveTab('mission')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeTab === 'mission'
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                Guided Tasks
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === 'guide'
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Workflow Guide
            </button>

            {isMentor && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('oversight')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    activeTab === 'oversight'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  Oversight &amp; Timeline
                  {room.stuckCount > 0 && (
                    <span className="ml-1 px-1.5 py-0.2 rounded bg-[#FEF2F2] text-[#B91C1C] text-[10px] font-semibold tabular-nums">
                      {room.stuckCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('performance')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    activeTab === 'performance'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  Team Performance &amp; Badges
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Role Rotation Banner for Students */}
      {showRotationBanner && myMembership?.lastRoleChangeTo && (
        <div className="mb-5 px-4 py-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-[#1E3A8A]">
            <strong>Your role was updated by your Mentor:</strong>{' '}
            {myMembership.lastRoleChangeFrom ? ROLE_META[myMembership.lastRoleChangeFrom].label : 'Unassigned'} →{' '}
            <strong>{ROLE_META[myMembership.lastRoleChangeTo].label}</strong>. Review your updated responsibilities.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('guide');
                handleAckRoleChange();
              }}
              className="px-2.5 py-1 rounded bg-[#0F172A] text-white text-xs font-medium"
            >
              Review Workflow Guide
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
        <div className="mb-5 px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-between gap-3 text-xs text-[#B91C1C]">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      {room.status === 'LOBBY' ? (
        <RoomLobby
          detail={detail}
          user={user}
          onAssignRole={(uid, role) => handleAssignRole(uid, role)}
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
      ) : activeTab === 'mission' && room.guidedRoomId ? (
        <GuidedRoomContent guidedRoomId={room.guidedRoomId} embedded />
      ) : activeTab === 'guide' ? (
        <WorkflowGuide activeRole={myMembership?.currentRole} isMentor={isMentor} />
      ) : activeTab === 'oversight' && isMentor ? (
        <OversightView
          tickets={tickets}
          members={members}
          auditLogs={auditLogs}
          roomStatus={room.status}
          onSelectTicket={(t) => setSelectedTicketId(t.id)}
          onAction={handleTicketAction}
          onReassignTicket={(tid, assigneeId) => handleUpdateTicket(tid, { assigneeId })}
          onOpenCreateTicket={() => setShowCreateTicket(true)}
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
        onShiftRotation={handleShiftRotation}
      />

      <CreateTicketModal
        open={showCreateTicket}
        members={members}
        onClose={() => setShowCreateTicket(false)}
        onCreate={handleCreateTicket}
      />
    </div>
  );
}
