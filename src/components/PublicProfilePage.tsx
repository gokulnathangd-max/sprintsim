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
    )}_${profile.xpTotal}XP-0F172A?style=flat-square)](${window.location.href})`;
    navigator.clipboard?.writeText(md);
    setCopiedType('readme');
    setTimeout(() => setCopiedType(null), 1800);
  }

  const maxRoleXp = profile
    ? Math.max(100, ...ROLES.map((r) => profile.xpByRole[r] || 0))
    : 100;

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <span className="w-7 h-7 rounded-md bg-[#0F172A] text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            SprintSim Verified Engineer Profile
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Workspace
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center text-sm text-[#64748B]">
            Loading engineer profile...
          </div>
        ) : error || !profile ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center">
            <h1 className="text-base font-semibold text-[#0F172A]">Profile Not Found</h1>
            <p className="text-xs text-[#64748B] mt-1">{error}</p>
          </div>
        ) : (
          <>
            {/* Profile Hero Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded bg-[#0F172A] text-white text-xs font-semibold">
                      {profile.rank.rank}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] text-xs font-semibold tabular-nums">
                      <Flame className="w-3.5 h-3.5" />
                      {profile.streakDays}-Day Streak
                    </span>
                    <span className="text-xs text-[#64748B] tabular-nums">
                      Member since {formatShortDate(profile.createdAt)}
                    </span>
                  </div>
                  <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">{profile.name}</h1>
                  <p className="text-xs text-[#64748B] mt-0.5">{profile.title || 'Software Engineering Intern'}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={copyLink}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    {copiedType === 'url' ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedType === 'url' ? 'Copied Profile URL' : 'Copy Resume / LinkedIn Link'}
                  </button>
                  <button
                    type="button"
                    onClick={copyReadmeSnippet}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B]"
                  >
                    {copiedType === 'readme' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedType === 'readme' ? 'Copied Markdown' : 'Copy GitHub README Badge'}
                  </button>
                </div>
              </div>

              {/* Rank Progress & Earned Metrics */}
              <div className="mt-6 pt-6 border-t border-[#F1F5F9] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5 space-y-2">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-semibold text-[#0F172A]">
                      {profile.xpTotal} Total XP
                    </span>
                    <span className="text-[#64748B]">
                      {profile.rank.nextRank
                        ? `${profile.rank.nextThreshold! - profile.xpTotal} XP to ${profile.rank.nextRank}`
                        : 'Max Rank Achieved'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div
                      className="h-full bg-[#047857] transition-all"
                      style={{ width: `${profile.rank.progressPercent}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Ranks: Intern (0) → Junior Engineer (300) → Mid-Level (800) → Senior / Lead (1,600+)
                  </div>
                </div>

                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                  <div className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC]">
                    <div className="text-lg font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-[#1D4ED8]" />
                      {profile.firstTimeRightCount}
                    </div>
                    <div className="text-[11px] text-[#64748B]">First-Time-Right QA</div>
                  </div>
                  <div className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC]">
                    <div className="text-lg font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Bug className="w-4 h-4 text-[#B91C1C]" />
                      {profile.bugsCaughtCount}
                    </div>
                    <div className="text-[11px] text-[#64748B]">Real Bugs Caught</div>
                  </div>
                  <div className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC]">
                    <div className="text-lg font-bold text-[#0F172A] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#047857]" />
                      {profile.completedGuidedRooms}
                    </div>
                    <div className="text-[11px] text-[#64748B]">Guided Rooms Cleared</div>
                  </div>
                  <div className="p-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC]">
                    <div className="text-lg font-bold text-[#0F172A] flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-[#047857]" />
                      {profile.badges.length}
                    </div>
                    <div className="text-[11px] text-[#64748B]">Verified Badges</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Role XP Breakdown + Verifiable Badges */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-lg p-6">
                <h2 className="text-sm font-semibold text-[#0F172A] mb-4">XP Breakdown by Engineering Role</h2>
                <div className="space-y-3.5">
                  {ROLES.map((role) => {
                    const xp = profile.xpByRole[role] || 0;
                    const width = Math.round((xp / maxRoleXp) * 100);
                    return (
                      <div key={role} className="space-y-1">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="font-medium text-[#334155]">{ROLE_META[role].label}</span>
                          <span className="font-semibold text-[#0F172A]">{xp} XP</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                          <div className="h-full bg-[#1D4ED8]" style={{ width: `${width}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-lg p-6">
                <h2 className="text-sm font-semibold text-[#0F172A] mb-4">
                  Verifiable Role Badges ({profile.badges.length})
                </h2>
                {profile.badges.length === 0 ? (
                  <div className="p-6 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
                    No verified badges earned yet. Complete a Role Mastery Path or receive Mentor sign-off in a Live Squad Room.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.badges.map((b) => (
                      <div
                        key={b.id}
                        className="p-4 rounded-md border border-[#A7F3D0] bg-[#ECFDF5]/60 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857]">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {b.sourceType === 'SOLO_PATH' ? 'Path Mastery' : 'Mentor Sign-Off'}
                            </span>
                            <span className="font-mono text-[10px] text-[#047857] tabular-nums">
                              {b.verificationId}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[#0F172A]">{b.badgeTitle}</div>
                          <div className="text-[11px] text-[#475569] mt-0.5">{b.projectTitle}</div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-[#A7F3D0]/60 text-[11px]">
                          <span className="text-[#475569] tabular-nums">{formatShortDate(b.issuedAt)}</span>
                          <Link
                            to={`/verify/${b.verificationId}`}
                            className="inline-flex items-center gap-1 font-medium text-[#047857] hover:underline"
                          >
                            Verify
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Earned XP Ledger */}
            <div className="bg-white border border-[#E2E8F0] rounded-lg">
              <div className="px-6 py-4 border-b border-[#E2E8F0]">
                <h2 className="text-sm font-semibold text-[#0F172A]">Recent Verified Engineering Activity</h2>
              </div>
              <div className="divide-y divide-[#F1F5F9]">
                {profile.recentXp.length === 0 ? (
                  <div className="p-6 text-xs text-[#64748B]">No recent XP events logged yet.</div>
                ) : (
                  profile.recentXp.map((ev) => (
                    <div key={ev.id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-[#047857] mr-2 tabular-nums">+{ev.xpAmount} XP</span>
                        <span className="text-[#0F172A]">{ev.description}</span>
                      </div>
                      <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
