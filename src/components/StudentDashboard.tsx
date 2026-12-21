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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-ink tracking-tight">Your Project Rooms</h1>
        <p className="text-sm text-ink-muted mt-1">
          Welcome, {user.name}. Join a room with your Mentor’s code or open your active project below.
        </p>
      </div>

      {/* Join Room Card */}
      <section className="bg-surface border border-hairline rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Join a Room</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Enter the 6-character code provided by your Mentor.
            </p>
          </div>
          <form onSubmit={handleJoin} className="flex items-center gap-2">
            <div className="relative">
              <KeyRound className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                maxLength={6}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="X7K9M2"
                className="pl-9 pr-3 py-2 w-40 text-sm font-semibold tracking-widest uppercase border rounded-lg tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={joining || inviteCode.trim().length !== 6}
              className="btn-primary px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-45"
            >
              {joining ? 'Joining...' : 'Join'}
            </button>
          </form>
        </div>
        {joinError && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {joinError}
          </div>
        )}
      </section>

      {/* My Rooms */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Joined Rooms ({rooms.length})
        </h2>

        {loading ? (
          <div className="bg-surface border border-hairline rounded-xl p-8 text-sm text-ink-muted">
            Loading rooms...
          </div>
        ) : rooms.length === 0 ? (
          <div className="bg-surface border border-hairline rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-ink">You haven’t joined any rooms yet</p>
            <p className="text-xs text-ink-muted mt-1">
              Ask your Mentor for a 6-character invite code and enter it above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rooms.map((room) => (
              <Link
                key={room.id}
                to={`/rooms/${room.id}`}
                className="bg-surface border border-hairline hover:border-strong rounded-xl p-5 transition-colors flex flex-col justify-between gap-4"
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
