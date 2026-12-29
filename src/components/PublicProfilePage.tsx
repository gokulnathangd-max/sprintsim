import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Bug,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Flame,
  Layers,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { ROLE_META, ROLES, formatDateTime, formatShortDate } from '../constants';
import { ThemeToggle } from '../theme';
import { AnimatedCounter, SpotlightCard } from './MotionPrimitives';
import type { PublicEngineerProfile } from '../types';

export function PublicProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const [profile, setProfile] = useState<PublicEngineerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'url' | 'readme' | null>(null);

  useEffect(() => {
    if (!userId) return;
    api.paths
      .profile(userId)
      .then((res) => setProfile(res.profile))
      .catch((err) => setError(err instanceof Error ? err.message : 'Profile not found.'))
      .finally(() => setLoading(false));
  }, [userId]);

  function copyLink() {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedType('url');
    setTimeout(() => setCopiedType(null), 1800);
  }

  function copyReadmeSnippet() {
    if (!profile) return;
    const md = `[![SprintSim Rank: ${profile.rank.rank} (${profile.xpTotal} XP)](https://img.shields.io/badge/SprintSim-${encodeURIComponent(
      profile.rank.rank
    )}_${profile.xpTotal}XP-111315?style=flat-square)](${window.location.href})`;
    navigator.clipboard?.writeText(md);
    setCopiedType('readme');
    setTimeout(() => setCopiedType(null), 1800);
  }

  const maxRoleXp = profile
    ? Math.max(100, ...ROLES.map((r) => profile.xpByRole[r] || 0))
    : 100;

  return (
    <div className="min-h-screen bg-canvas swiss-grid-bg py-8 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5 text-sm font-bold text-ink">
            <span className="w-7 h-7 rounded-[4px] bg-[#111315] dark:bg-[#F3F4F6] text-white dark:text-[#0E1013] flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            <span>SprintSim</span>
            <span className="font-mono text-[11px] font-normal text-ink-muted uppercase tracking-wider">
              // Verified Engineering Dossier
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/" className="inline-flex items-center gap-1 text-xs font-mono text-link hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              DESK
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="bg-surface border border-hairline rounded-[4px] p-10 text-center text-xs font-mono text-ink-muted">
            Loading engineer transcript...
          </div>
        ) : error || !profile ? (
          <div className="bg-surface border border-hairline rounded-[4px] p-10 text-center">
            <h1 className="text-base font-semibold text-ink">Dossier Not Found</h1>
            <p className="text-xs text-ink-muted mt-1">{error}</p>
          </div>
        ) : (
          <SpotlightCard className="bg-surface border border-strong rounded-[4px] overflow-hidden">
            {/* Printed Transcript Header */}
            <div className="p-7 border-b border-hairline flex flex-col md:flex-row md:items-center md:justify-between gap-5">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="px-2.5 py-0.5 rounded-[3px] bg-[#111315] dark:bg-[#F3F4F6] text-white dark:text-[#0E1013] font-mono text-[11px] uppercase tracking-wider font-semibold">
                    {profile.rank.rank}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#FFFBEB] text-[#B45309] font-mono text-[11px] font-semibold tabular-nums">
                    <Flame className="w-3 h-3" />
                    {profile.streakDays}D STREAK
                  </span>
                  <span className="font-mono text-[11px] text-ink-faint tabular-nums">
                    ID: {profile.id.toUpperCase()} • SINCE {formatShortDate(profile.createdAt).toUpperCase()}
                  </span>
                </div>
                <h1 className="text-2xl font-bold text-ink tracking-tight">{profile.name}</h1>
                <p className="text-xs text-ink-muted mt-0.5">{profile.title || 'Software Engineering Intern'}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] border border-hairline bg-surface text-xs font-mono font-medium text-ink hover:bg-subtle"
                >
                  {copiedType === 'url' ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedType === 'url' ? 'COPIED URL' : 'COPY RESUME LINK'}
                </button>
                <button
                  type="button"
                  onClick={copyReadmeSnippet}
                  className="btn-primary inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] text-xs font-mono font-semibold"
                >
                  {copiedType === 'readme' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedType === 'readme' ? 'COPIED MARKDOWN' : 'GITHUB README BADGE'}
                </button>
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-5 border-b border-hairline divide-y md:divide-y-0 md:divide-x divide-hairline bg-inset tabular-nums">
              <div className="p-4">
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Total Earned XP</div>
                <div className="text-xl font-bold font-mono text-ink mt-1">{profile.xpTotal}</div>
              </div>
              <div className="p-4">
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">First-Time-Right QA</div>
                <div className="text-xl font-bold font-mono text-ink mt-1 inline-flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#1D4ED8]" />
                  {profile.firstTimeRightCount}
                </div>
              </div>
              <div className="p-4">
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Real Bugs Caught</div>
                <div className="text-xl font-bold font-mono text-ink mt-1 inline-flex items-center gap-1.5">
                  <Bug className="w-4 h-4 text-[#B91C1C]" />
                  {profile.bugsCaughtCount}
                </div>
              </div>
              <div className="p-4">
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Labs Cleared</div>
                <div className="text-xl font-bold font-mono text-ink mt-1 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#047857]" />
                  {profile.completedGuidedRooms}
                </div>
              </div>
              <div className="p-4">
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">Verified Badges</div>
                <div className="text-xl font-bold font-mono text-ink mt-1 inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#047857]" />
                  {profile.badges.length}
                </div>
              </div>
            </div>

            {/* Role XP Breakdown + Verifiable Badges */}
            <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-hairline divide-y lg:divide-y-0 lg:divide-x divide-hairline">
              <div className="lg:col-span-5 p-6">
                <h2 className="font-mono text-[11px] uppercase tracking-widest text-ink-muted font-semibold mb-4">
                  XP Distribution by Role
                </h2>
                <div className="space-y-3.5">
                  {ROLES.map((role) => {
                    const xp = profile.xpByRole[role] || 0;
                    const width = Math.round((xp / maxRoleXp) * 100);
                    return (
                      <div key={role} className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-ink-secondary">{ROLE_META[role].label}</span>
                          <span className="font-semibold text-ink">{xp} XP</span>
                        </div>
                        <div className="w-full h-1.5 rounded-[2px] bg-subtle overflow-hidden">
                          <div className="h-full bg-[#1D4ED8] dark:bg-[#60A5FA]" style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-7 p-6">
                <h2 className="font-mono text-[11px] uppercase tracking-widest text-ink-muted font-semibold mb-4">
                  Verifiable Credentials ({profile.badges.length})
                </h2>
                {profile.badges.length === 0 ? (
                  <div className="p-6 rounded-[4px] bg-inset border border-hairline text-xs font-mono text-ink-muted">
                    No credentials issued yet. Complete a Role Mastery Path or receive Mentor sign-off in a Live Squad Room.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.badges.map((b) => (
                      <div
                        key={b.id}
                        className="p-4 rounded-[4px] border border-[#A7F3D0] bg-[#ECFDF5]/60 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider font-semibold text-[#047857]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {b.sourceType === 'SOLO_PATH' ? 'Path Mastery' : 'Mentor Sign-Off'}
                            </span>
                            <span className="font-mono text-[10px] text-[#047857] tabular-nums">
                              {b.verificationId}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-ink">{b.badgeTitle}</div>
                          <div className="text-[11px] text-ink-muted mt-0.5">{b.projectTitle}</div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#A7F3D0]/60 text-[11px] font-mono">
                          <span className="text-ink-muted tabular-nums">{formatShortDate(b.issuedAt)}</span>
                          <Link
                            to={`/verify/${b.verificationId}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#047857] hover:underline"
                          >
                            VERIFY
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Verified Activity Log */}
            <div>
              <div className="px-6 py-3.5 border-b border-hairline bg-inset font-mono text-[11px] uppercase tracking-widest text-ink-muted font-semibold">
                Verified Engineering Ledger
              </div>
              <div className="divide-y divide-hairline">
                {profile.recentXp.length === 0 ? (
                  <div className="p-6 text-xs font-mono text-ink-muted">No recent XP events recorded yet.</div>
                ) : (
                  profile.recentXp.map((ev) => (
                    <div key={ev.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#047857] mr-2.5 tabular-nums">
                          +{ev.xpAmount} XP
                        </span>
                        <span className="text-ink">{ev.description}</span>
                      </div>
                      <span className="font-mono text-[11px] text-ink-muted tabular-nums shrink-0">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </SpotlightCard>
        )}
      </div>
    </div>
  );
}
