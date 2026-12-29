import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Award, Calendar, ExternalLink, KeyRound, Users } from 'lucide-react';
import { api } from '../api';
import { formatShortDate } from '../constants';
import { AnimatedCounter, SprintPulseHeatmap } from './EngineeringPrimitives';
import { MagneticButton, RevealBlock, SpotlightCard } from './MotionPrimitives';
import { RolePill } from './StatusPill';
import type { IssuedBadge, RoomSummary, User } from '../types';

export function StudentDashboard({ user }: { user: User }) {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [badges, setBadges] = useState<IssuedBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    Promise.all([api.rooms.list(), api.badges.mine()])
      .then(([roomRes, badgeRes]) => {
        setRooms(roomRes.rooms);
        setBadges(badgeRes.badges);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      const res = await api.rooms.join(inviteCode.trim().toUpperCase());
      navigate(`/rooms/${res.roomId}`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-hairline">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Project Rooms</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Welcome back, {user.name}. Join a room via invite code or jump into an active team sprint.
          </p>
        </div>

        <form onSubmit={handleJoin} className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative">
            <KeyRound className="w-3.5 h-3.5 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              maxLength={6}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="Invite code (e.g. X7K9M2)"
              className="pl-8 pr-3 py-2 w-48 text-xs font-semibold tracking-wider uppercase border rounded-lg tabular-nums"
            />
          </div>
          <MagneticButton
            type="submit"
            disabled={joining || inviteCode.trim().length !== 6}
            className="btn-primary px-3.5 py-2 rounded-lg text-xs font-medium disabled:opacity-45 cursor-pointer"
          >
            {joining ? 'Joining...' : 'Join Room'}
          </MagneticButton>
        </form>
      </div>

      {joinError && (
        <div className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
          {joinError}
        </div>
      )}

      {/* Swiss-Grid Telemetry Strip + Live Sprint Pulse */}
      {!loading && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-hairline rounded-md bg-surface divide-y lg:divide-y-0 lg:divide-x divide-hairline">
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Active Sprints
              </div>
              <div className="text-xl font-bold text-ink mt-1">
                <AnimatedCounter value={rooms.filter((r) => r.status === 'ACTIVE').length} />
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Joined Rooms
              </div>
              <div className="text-xl font-bold text-ink mt-1">
                <AnimatedCounter value={rooms.length} />
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Current Wave
              </div>
              <div className="text-xl font-bold text-ink mt-1">
                <AnimatedCounter
                  value={Math.max(1, ...rooms.map((r) => r.sprintDay || 1))}
                  suffix="/15"
                />
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-ink-faint">
                Verified Credentials
              </div>
              <div className="text-xl font-bold text-[#16A34A] mt-1">
                <AnimatedCounter value={badges.length} />
              </div>
            </div>
          </div>

          <SprintPulseHeatmap
            activeDays={Math.max(1, ...rooms.map((r) => r.sprintDay || 1))}
            velocityValue={
              rooms.length > 0
                ? Math.min(
                    100,
                    Math.round(
                      (rooms.reduce((acc, r) => acc + (r.sprintDay || 1), 0) /
                        Math.max(1, rooms.reduce((acc, r) => acc + (r.durationDays || 15), 0))) *
                        100
                    )
                  )
                : 0
            }
            velocityLabel="Sprint Progress"
          />
        </div>
      )}

      {/* My Rooms */}
      <section className="space-y-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Joined Rooms ({rooms.length})
        </h2>

        {loading ? (
          <div className="bg-surface border border-hairline rounded-xl p-6 text-xs text-ink-muted">
            Loading rooms...
          </div>
        ) : rooms.length === 0 ? (
          <div className="bg-surface border border-hairline rounded-xl p-8 text-center">
            <p className="text-sm font-medium text-ink">No active project rooms</p>
            <p className="text-xs text-ink-muted mt-1">
              Enter your Mentor’s 6-character invite code in the top-right bar to join your squad.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {rooms.map((room, idx) => (
              <RevealBlock key={room.id} delay={Math.min(idx * 0.05, 0.25)}>
                <SpotlightCard className="tactile-card rounded-md h-full">
                  <Link
                    to={`/rooms/${room.id}`}
                    className="p-5 flex flex-col justify-between gap-4 h-full"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                              room.status === 'ACTIVE'
                                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                : room.status === 'COMPLETED'
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            {room.status === 'ACTIVE'
                              ? 'In Progress'
                              : room.status === 'COMPLETED'
                              ? 'Completed'
                              : 'Lobby'}
                          </span>
                          <RolePill role={room.myRole} />
                        </div>
                        <ArrowRight className="w-4 h-4 text-ink-faint shrink-0 mt-0.5" />
                      </div>
                      <h3 className="text-base font-semibold text-ink">{room.name}</h3>
                      <p className="text-xs text-ink-muted mt-1.5 line-clamp-2 leading-relaxed">{room.scope}</p>
                    </div>

                    <div className="pt-3 border-t border-hairline flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
                      <span>Mentor: {room.mentorName}</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {room.studentCount} Members
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {room.status === 'LOBBY'
                          ? `${room.durationDays} days`
                          : `Day ${room.sprintDay} of ${room.durationDays}`}
                      </span>
                    </div>
                  </Link>
                </SpotlightCard>
              </RevealBlock>
            ))}
          </div>
        )}
      </section>

      {/* Earned Badges */}
      {badges.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Your Verified Badges ({badges.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className="bg-surface border border-hairline rounded-xl p-5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#047857] text-xs font-medium">
                      <Award className="w-3.5 h-3.5" />
                      Verified
                    </span>
                    <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                      {badge.verificationId}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-ink">{badge.badgeTitle}</h3>
                  <p className="text-xs text-ink-muted mt-0.5">{badge.projectTitle}</p>
                  <div className="mt-2.5 text-xs text-ink-muted space-y-0.5 tabular-nums">
                    <div>Mentor: {badge.mentorName}</div>
                    <div>Issued: {formatShortDate(badge.issuedAt)}</div>
                  </div>
                </div>
                <Link
                  to={`/verify/${badge.verificationId}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-link hover:underline pt-2 border-t border-hairline"
                >
                  View Certificate
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
