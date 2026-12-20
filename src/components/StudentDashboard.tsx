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
    <div className="min-h-full">
      {/* Architectural Desk Header */}
      <div className="border-b border-hairline bg-surface swiss-grid-bg px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-ink-faint mb-1">
              01 // Engineering Intern Desk
            </div>
            <h1 className="text-xl font-bold text-ink tracking-tight">{user.name}</h1>
            <p className="text-xs text-ink-muted mt-1">
              Train solo in Role Mastery Paths or collaborate inside gated Mentor Squad Rooms.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {rank && (
              <div className="inline-flex items-center divide-x divide-hairline border border-hairline rounded-[4px] bg-surface">
                <div className="px-3.5 py-2">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Rank</div>
                  <div className="text-xs font-semibold text-ink">{rank.rank}</div>
                </div>
                <div className="px-3.5 py-2">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">XP</div>
                  <div className="text-xs font-mono font-semibold text-ink tabular-nums">{rank.xpTotal}</div>
                </div>
                <div className="px-3.5 py-2">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Streak</div>
                  <div className="text-xs font-mono font-semibold text-[#B45309] inline-flex items-center gap-1 tabular-nums">
                    <Flame className="w-3 h-3" />
                    {user.streakDays ?? 0}d
                  </div>
                </div>
              </div>
            )}

            <Link
              to={`/profile/${user.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[4px] border border-hairline bg-surface text-xs font-medium text-ink hover:bg-subtle"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Public Dossier
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 lg:px-8 py-8 space-y-10">
        {/* TRACK 1: Role Mastery Paths (Hairline 4-Cell Grid) */}
        <section>
          <div className="flex items-center justify-between border-b border-hairline pb-2.5 mb-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted inline-flex items-center gap-2">
              <Compass className="w-3.5 h-3.5" />
              Track 01 // Role Mastery Paths (Solo Mode)
            </h2>
            <Link to="/paths" className="text-xs font-mono text-link hover:underline inline-flex items-center gap-1">
              ALL LABS
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="border border-hairline rounded-[4px] bg-surface grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-hairline overflow-hidden">
            {paths.map((path, idx) => {
              const pct = path.totalTasks > 0 ? Math.round((path.completedTasks / path.totalTasks) * 100) : 0;
              const firstRoom = path.rooms[0];
              return (
                <Link
                  key={path.id}
                  to={firstRoom ? `/guided-rooms/${firstRoom.id}` : '/paths'}
                  className="p-5 hover:bg-inset transition-colors flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="font-mono text-[10px] text-ink-faint">0{idx + 1}</span>
                      <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                        ~{path.estimatedMinutes}m
                      </span>
                    </div>
                    <RolePill role={path.role} />
                    <h3 className="text-sm font-semibold text-ink mt-2.5">{path.title}</h3>
                    <p className="text-xs text-ink-muted mt-1.5 line-clamp-2 leading-relaxed">
                      {path.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-hairline space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-ink-muted">
                        {path.completedTasks}/{path.totalTasks} TASKS
                      </span>
                      <span className="font-semibold text-ink">{pct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-subtle rounded-[2px] overflow-hidden">
                      <div className="h-full bg-[#047857] dark:bg-[#34D399]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* TRACK 2: Live Squad Rooms */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-hairline pb-2.5">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Track 02 // Live Squad Rooms (Mentor-Led Mode)
            </h2>

            <form onSubmit={handleJoin} className="flex items-center gap-2">
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-ink-faint absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={6}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="CODE (ACM204)"
                  className="pl-8 pr-2.5 py-1.5 w-40 text-xs font-mono font-semibold tracking-widest uppercase border rounded-[4px] tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={joining || inviteCode.trim().length !== 6}
                className="btn-primary px-3.5 py-1.5 rounded-[4px] text-xs font-mono uppercase tracking-wider font-semibold disabled:opacity-40"
              >
                {joining ? 'Joining...' : 'Join Squad'}
              </button>
            </form>
          </div>

          {joinError && (
            <div className="px-3 py-2 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {joinError}
            </div>
          )}

          {loading ? (
            <div className="bg-surface border border-hairline rounded-[4px] p-6 text-xs font-mono text-ink-muted">
              Loading your rooms...
            </div>
          ) : rooms.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-[4px] p-8 text-center">
              <p className="text-sm text-ink font-medium">No live squad rooms joined yet.</p>
              <p className="text-xs text-ink-muted mt-1">
                Enter a 6-character invite code from your Mentor above to join a sprint cohort.
              </p>
            </div>
          ) : (
            <div className="border border-hairline rounded-[4px] bg-surface divide-y divide-hairline overflow-hidden">
              {rooms.map((room) => (
                <Link
                  key={room.id}
                  to={`/rooms/${room.id}`}
                  className="p-5 hover:bg-inset transition-colors flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-[3px] text-[10px] font-mono uppercase tracking-wider font-semibold ${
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
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-[3px] bg-subtle border border-hairline text-ink">
                        {room.inviteCode}
                      </span>
                      <RolePill role={room.myRole} />
                    </div>
                    <h3 className="text-base font-semibold text-ink">{room.name}</h3>
                    <p className="text-xs text-ink-muted mt-1 line-clamp-1">{room.scope}</p>
                  </div>

                  <div className="flex items-center gap-5 text-xs font-mono text-ink-secondary tabular-nums shrink-0">
                    <span>MENTOR: {room.mentorName}</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-ink-faint" />
                      {room.studentCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-ink-faint" />
                      {room.status === 'LOBBY'
                        ? `${room.durationDays}D`
                        : `DAY ${String(room.sprintDay).padStart(2, '0')}/${room.durationDays}`}
                    </span>
                    <ArrowRight className="w-4 h-4 text-ink-faint" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Verified Credentials */}
        <section>
          <div className="border-b border-hairline pb-2.5 mb-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Verified Credentials ({badges.length})
            </h2>
          </div>

          {badges.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-[4px] p-6 text-xs font-mono text-ink-muted">
              No verified credentials issued yet. Complete a Role Mastery Path above or earn Mentor sign-off in a Live Squad Room.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {badges.map((badge) => (
                <div
                  key={badge.id}
                  className="bg-surface border border-hairline rounded-[4px] p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-hairline">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold text-[#047857]">
                        <Award className="w-3.5 h-3.5" />
                        Verified
                      </span>
                      <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                        {badge.verificationId}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-ink">{badge.badgeTitle}</h3>
                    <p className="text-xs text-ink-muted mt-1">{badge.projectTitle}</p>
                    <div className="mt-3 text-[11px] font-mono text-ink-secondary space-y-1 tabular-nums">
                      <div>SIGN-OFF: {badge.mentorName}</div>
                      <div>ISSUED: {formatShortDate(badge.issuedAt)}</div>
                      <div>HANDOFFS: {badge.statsSummary.totalHandoffs}</div>
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-hairline">
                    <Link
                      to={`/verify/${badge.verificationId}`}
                      className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-link hover:underline"
                    >
                      OPEN CERTIFICATE
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
