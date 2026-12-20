import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, Check, CheckCircle2, Copy, Layers, ShieldCheck, ArrowLeft } from 'lucide-react';
import { api } from '../api';
import { formatShortDate } from '../constants';
import { ThemeToggle } from '../theme';
import type { PublicBadgeVerification } from '../types';

export function BadgeVerifyPage() {
  const { verificationId } = useParams<{ verificationId: string }>();
  const [badge, setBadge] = useState<PublicBadgeVerification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!verificationId) return;
    api.badges
      .verifyPublic(verificationId)
      .then((res) => setBadge(res.badge))
      .catch((err) => setError(err instanceof Error ? err.message : 'Credential not found.'))
      .finally(() => setLoading(false));
  }, [verificationId]);

  function copyShareLink() {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="min-h-screen bg-canvas swiss-grid-bg py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Link to="/" className="inline-flex items-center gap-2.5 text-sm font-bold text-ink">
            <span className="w-7 h-7 rounded-[4px] bg-[#111315] dark:bg-[#F3F4F6] text-white dark:text-[#0E1013] flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            <span>SprintSim</span>
            <span className="font-mono text-[11px] font-normal text-ink-muted uppercase tracking-wider">
              // Credential Registry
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
            Verifying cryptographic record...
          </div>
        ) : error || !badge ? (
          <div className="bg-surface border border-hairline rounded-[4px] p-10 text-center">
            <h1 className="text-base font-semibold text-ink">Verification Record Not Found</h1>
            <p className="text-xs text-ink-muted mt-1">{error || 'Invalid Verification ID.'}</p>
          </div>
        ) : (
          <div className="bg-surface border-2 border-strong rounded-[4px] p-1.5">
            <div className="border border-hairline rounded-[2px] overflow-hidden">
              {/* Top Certificate Seal */}
              <div className="px-7 py-6 border-b border-hairline bg-inset flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-[4px] bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider font-semibold text-[#047857]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified Proof-of-Work Transcript
                    </div>
                    <h1 className="text-xl font-bold text-ink tracking-tight mt-0.5">{badge.badgeTitle}</h1>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={copyShareLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-hairline bg-surface text-xs font-mono font-medium text-ink hover:bg-subtle shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'COPIED' : 'SHARE LINK'}
                </button>
              </div>

              <div className="p-7 space-y-7">
                {/* Recipient & Project */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-hairline">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">
                      Awarded To
                    </div>
                    <div className="text-lg font-bold text-ink mt-1">{badge.studentName}</div>
                    <div className="text-xs font-mono text-ink-muted">{badge.studentEmail}</div>
                  </div>

                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">
                      Engineering Program
                    </div>
                    <div className="text-sm font-semibold text-ink mt-1">{badge.projectTitle}</div>
                    <div className="text-xs font-mono text-ink-muted mt-0.5 tabular-nums">
                      {badge.durationDays}D SIMULATION • {badge.inviteCode}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-ink-secondary leading-relaxed p-4 rounded-[4px] bg-inset border border-hairline">
                  {badge.projectScope}
                </p>

                {/* Verified Handoff Counts */}
                <div>
                  <h2 className="font-mono text-[10px] uppercase tracking-widest text-ink-faint mb-3">
                    Verified Handoff Metrics
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-5 border border-hairline rounded-[4px] divide-y sm:divide-y-0 sm:divide-x divide-hairline tabular-nums">
                    {[
                      ['Handoffs', badge.statsSummary.totalHandoffs],
                      ['PRs', badge.statsSummary.prsSubmitted],
                      ['Reviews', badge.statsSummary.reviewsCompleted],
                      ['Bugs Caught', badge.statsSummary.bugsCaught],
                      ['Releases', badge.statsSummary.releasesClosed],
                    ].map(([label, val]) => (
                      <div key={String(label)} className="p-3.5 bg-surface">
                        <div className="text-xl font-bold font-mono text-ink">{val}</div>
                        <div className="text-[10px] font-mono uppercase text-ink-muted mt-0.5">{label}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Roles Completed */}
                <div>
                  <h2 className="font-mono text-[10px] uppercase tracking-widest text-ink-faint mb-3">
                    Roles Completed &amp; Audit Breakdown
                  </h2>
                  <div className="border border-hairline rounded-[4px] divide-y divide-hairline">
                    {badge.rolesCompleted.map((r) => (
                      <div
                        key={r.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-ink">{r.label}</span>
                          <span className="text-ink-muted ml-2">{r.summaryText}</span>
                        </div>
                        <span className="font-mono text-[11px] text-ink-muted tabular-nums shrink-0">
                          {formatShortDate(r.startedAt)} – {r.endedAt ? formatShortDate(r.endedAt) : 'Sprint End'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {badge.mentorNote && (
                  <div className="p-4 rounded-[4px] bg-inset border border-hairline">
                    <div className="font-mono text-[10px] uppercase tracking-widest text-ink-faint mb-1">
                      Mentor Endorsement
                    </div>
                    <p className="text-xs text-ink italic leading-relaxed">“{badge.mentorNote}”</p>
                  </div>
                )}

                {/* Sign-Off Footer */}
                <div className="pt-5 border-t border-hairline flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-ink" />
                    <div>
                      <div className="font-semibold text-ink">Signed off by {badge.mentorName}</div>
                      <div className="font-mono text-[11px] text-ink-muted">
                        {badge.mentorTitle || 'Engineering Mentor'} • {formatShortDate(badge.issuedAt)}
                      </div>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <div className="font-mono text-[10px] uppercase tracking-widest text-ink-faint">
                      Verification ID
                    </div>
                    <div className="font-mono font-semibold text-ink tabular-nums">
                      {badge.verificationId}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
