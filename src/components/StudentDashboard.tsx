import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Award, Calendar, ExternalLink, KeyRound, Users } from 'lucide-react';
import { api } from '../api';
import { formatShortDate } from '../constants';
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
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-hairline">
        <div>
          <h1 className="text-lg font-semibold text-ink tracking-tight">Project Rooms</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Welcome back, {user.name}. Join a room via invite code or open an active team sprint.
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
              placeholder="Invite code"
              className="pl-8 pr-3 py-2 w-48 text-xs font-medium tracking-wider uppercase border rounded-md tabular-nums input"
            />
          </div>
          <button
            type="submit"
            disabled={joining || inviteCode.trim().length !== 6}
            className="btn-primary btn-sm px-3.5 disabled:opacity-50"
          >
            {joining ? 'Joining...' : 'Join Room'}
          </button>
        </form>
      </div>

      {joinError && (
        <div className="px-3.5 py-3 rounded-md bg-danger/10 border border-danger/30 text-xs text-danger">
          {joinError}
        </div>
      )}

      {/* My Rooms */}
      <section className="space-y-3">
        <h2 className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          Joined Rooms ({rooms.length})
        </h2>

        {loading ? (
          <div className="card pad-lg text-xs text-ink-muted">
            Loading rooms…
          </div>
        ) : rooms.length === 0 ? (
          <div className="card pad-lg text-center">
            <p className="text-sm font-medium text-ink">No active project rooms</p>
            <p className="text-xs text-ink-muted mt-1">
              Enter your Mentor&rsquo;s 6-character invite code above to join your squad.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {rooms.map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="card pad-md hover:border-strong transition-border group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                        room.status === 'ACTIVE'
                          ? 'bg-info-bg text-info'
                          : room.status === 'COMPLETED'
                          ? 'bg-success-bg text-success'
                          : 'bg-warning-bg text-warning'
                      }`}
                    >
                      {room.status === 'ACTIVE' ? 'Active' : room.status === 'COMPLETED' ? 'Completed' : 'Lobby'}
                    </span>
                    <RolePill role={room.myRole} />
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-ink-faint shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <h3 className="text-sm font-semibold text-ink leading-snug">{room.name}</h3>
                <p className="text-xs text-ink-muted mt-1 line-clamp-2">{room.scope}</p>

                <div className="mt-4 pt-3 border-t border-hairline flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {room.studentCount} {room.studentCount === 1 ? 'student' : 'students'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {room.status === 'LOBBY' ? `${room.durationDays} days` : `Day ${room.sprintDay} of ${room.durationDays}`}
                  </span>
                  <span>{room.doneCount} / {room.ticketCount} done</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Earned Badges */}
      {badges.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Verified Badges ({badges.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {badges.map((badge) => (
              <div key={badge.id} className="card pad-md flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-success-bg text-success text-xs font-medium">
                      <Award className="w-3 h-3" />
                      Verified
                    </span>
                    <span className="text-[10px] font-mono text-ink-muted tabular-nums">{badge.verificationId}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-ink">{badge.badgeTitle}</h3>
                  <p className="text-xs text-ink-muted mt-1">{badge.projectTitle}</p>
                  <div className="mt-2 text-xs text-ink-muted space-y-0.5 tabular-nums">
                    <div>Mentor: {badge.mentorName}</div>
                    <div>Issued: {formatShortDate(badge.issuedAt)}</div>
                  </div>
                </div>
                <Link
                  to={`/verify/${badge.verificationId}`}
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-link hover:text-accent-hover pt-2 border-t border-hairline"
                >
                  View Certificate
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
