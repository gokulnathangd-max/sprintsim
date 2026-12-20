import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  ArrowRight,
  Calendar,
  Compass,
  ExternalLink,
  Flame,
  KeyRound,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { formatShortDate } from '../constants';
import { RolePill } from './StatusPill';
import type { IssuedBadge, LearningPathSummary, RoomSummary, User } from '../types';

export function StudentDashboard({ user }: { user: User }) {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [paths, setPaths] = useState<LearningPathSummary[]>([]);
  const [badges, setBadges] = useState<IssuedBadge[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    Promise.all([api.rooms.list(), api.paths.list(), api.badges.mine()])
      .then(([roomRes, pathRes, badgeRes]) => {
        setRooms(roomRes.rooms);
        setPaths(pathRes.paths);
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

  const rank = user.rank;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Header + Rank / Streak Summary */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h1 className="text-xl font-semibold text-[#0F172A] tracking-tight">Engineering Intern Workspace</h1>
            <p className="text-sm text-[#64748B] mt-1">
              Signed in as {user.name}. Master corporate workflows in Solo Learning Paths or ship with a Live Mentor Squad.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {rank && (
              <div className="flex items-center gap-4 px-4 py-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <div className="text-[11px] text-[#64748B]">Current Rank</div>
                  <div className="text-sm font-semibold text-[#0F172A]">{rank.rank}</div>
                </div>
                <div className="h-7 w-px bg-[#E2E8F0]" />
                <div>
                  <div className="text-[11px] text-[#64748B]">Earned XP</div>
                  <div className="text-sm font-semibold text-[#0F172A] tabular-nums">{rank.xpTotal} XP</div>
                </div>
                <div className="h-7 w-px bg-[#E2E8F0]" />
                <div>
                  <div className="text-[11px] text-[#64748B]">Streak</div>
                  <div className="text-sm font-semibold text-[#B45309] inline-flex items-center gap-1 tabular-nums">
                    <Flame className="w-3.5 h-3.5" />
                    {user.streakDays ?? 0}d
                  </div>
                </div>
              </div>
            )}

            <Link
              to={`/profile/${user.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Public Profile &amp; Badges
            </Link>
          </div>
        </div>
      </div>

      {/* TRACK 1: Guided Learning Paths (Solo Mode) */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              Track 1 — Role Mastery Paths (Solo Mode)
            </h2>
          </div>
          <Link to="/paths" className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1">
            Browse All Guided Rooms
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {paths.map((path) => {
            const pct = path.totalTasks > 0 ? Math.round((path.completedTasks / path.totalTasks) * 100) : 0;
            const firstRoom = path.rooms[0];
            return (
              <Link
                key={path.id}
                to={firstRoom ? `/guided-rooms/${firstRoom.id}` : '/paths'}
                className="bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-lg p-5 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <RolePill role={path.role} />
                    <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
                      ~{path.estimatedMinutes}m
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{path.title}</h3>
                  <p className="text-xs text-[#64748B] mt-1.5 line-clamp-2 leading-relaxed">{path.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#F1F5F9] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-[#64748B]">
                      {path.completedTasks}/{path.totalTasks} tasks
                    </span>
                    <span className="font-semibold text-[#0F172A]">{pct}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div className="h-full bg-[#047857]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* TRACK 2: Live Squad Rooms (Mentor-Led Mode) */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
          Track 2 — Live Squad Rooms (Mentor-Led Mode)
        </h2>

        {/* Join Room Bar */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">Join a Live Squad Room</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Enter the 6-character invite code shared by your Engineering Mentor.
              </p>
            </div>
            <form onSubmit={handleJoin} className="flex items-center gap-2">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={6}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="ACM204"
                  className="pl-9 pr-3 py-2 w-44 text-sm font-semibold tracking-widest uppercase border border-[#E2E8F0] rounded-md tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={joining || inviteCode.trim().length !== 6}
                className="px-4 py-2 rounded-md bg-[#0F172A] text-white text-sm font-medium hover:bg-[#1E293B] disabled:opacity-50 transition-colors"
              >
                {joining ? 'Joining...' : 'Join Room'}
              </button>
            </form>
          </div>
          {joinError && (
            <div className="mt-3 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {joinError}
            </div>
          )}
        </div>

        {loading ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 text-sm text-[#64748B]">
            Loading your rooms...
          </div>
        ) : rooms.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center">
            <p className="text-sm text-[#475569] font-medium">You have not joined any live squad rooms yet.</p>
            <p className="text-xs text-[#64748B] mt-1">Ask your Mentor for a 6-character invite code above.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rooms.map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="bg-white border border-[#E2E8F0] hover:border-[#94A3B8] rounded-lg p-5 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            room.status === 'ACTIVE'
                              ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                              : room.status === 'COMPLETED'
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-[#FFFBEB] text-[#B45309]'
                          }`}
                        >
                          {room.status === 'ACTIVE'
                            ? 'Active Sprint'
                            : room.status === 'COMPLETED'
                            ? 'Completed'
                            : 'Lobby'}
                        </span>
                        <RolePill role={room.myRole} />
                      </div>
                      <h3 className="text-base font-semibold text-[#0F172A]">{room.name}</h3>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
                  </div>
                  <p className="text-xs text-[#64748B] mt-2 line-clamp-2 leading-relaxed">{room.scope}</p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center gap-4 text-xs text-[#475569] tabular-nums">
                  <span>Mentor: {room.mentorName}</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#64748B]" />
                    {room.studentCount} Engineers
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                    {room.status === 'LOBBY'
                      ? `${room.durationDays}d Plan`
                      : `Day ${room.sprintDay} of ${room.durationDays}`}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* My Verified Badges */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-4">
          My Verified Badges ({badges.length})
        </h2>

        {badges.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 text-xs text-[#64748B]">
            No verified badges earned yet. Complete a Role Mastery Path above or earn Mentor sign-off in a Live Squad Room.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {badges.map((badge) => (
              <div key={badge.id} className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#ECFDF5] text-[#047857] text-xs font-semibold">
                      <Award className="w-3.5 h-3.5" />
                      Verified Credential
                    </span>
                    <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                      {badge.verificationId}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">{badge.badgeTitle}</h3>
                  <p className="text-xs text-[#64748B] mt-1">{badge.projectTitle}</p>
                  <div className="mt-3 text-xs text-[#475569] space-y-1 tabular-nums">
                    <div>Signed off by {badge.mentorName}</div>
                    <div>Issued {formatShortDate(badge.issuedAt)}</div>
                    <div>{badge.statsSummary.totalHandoffs} verified handoffs</div>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[#F1F5F9]">
                  <Link
                    to={`/verify/${badge.verificationId}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    Open Public Verification Page
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
