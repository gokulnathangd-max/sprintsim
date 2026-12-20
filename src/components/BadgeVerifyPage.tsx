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
    <div className="min-h-screen bg-[#F8FAFC] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <span className="w-7 h-7 rounded-md bg-[#0F172A] text-white flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            SprintSim Credential Registry
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Workspace
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center text-sm text-[#64748B]">
            Verifying cryptographic record...
          </div>
        ) : error || !badge ? (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-10 text-center">
            <h1 className="text-base font-semibold text-[#0F172A]">Verification Record Not Found</h1>
            <p className="text-xs text-[#64748B] mt-1">{error || 'Invalid Verification ID.'}</p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            {/* Top Seal Banner */}
            <div className="px-8 py-6 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    VERIFIED PROOF-OF-WORK CREDENTIAL
                  </div>
                  <h1 className="text-xl font-bold text-[#0F172A] tracking-tight mt-0.5">{badge.badgeTitle}</h1>
                </div>
              </div>

              <button
                type="button"
                onClick={copyShareLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied Link' : 'Copy Share Link'}
              </button>
            </div>

            <div className="p-8 space-y-8">
              {/* Recipient & Project */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Awarded To
                  </div>
                  <div className="text-lg font-semibold text-[#0F172A] mt-1">{badge.studentName}</div>
                  <div className="text-xs text-[#64748B]">{badge.studentEmail}</div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Simulation Sprint Project
                  </div>
                  <div className="text-sm font-semibold text-[#0F172A] mt-1">{badge.projectTitle}</div>
                  <div className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                    {badge.durationDays}-Day Gated Engineering Sprint • Cohort {badge.inviteCode}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#475569] leading-relaxed p-4 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                {badge.projectScope}
              </p>

              {/* Verified Handoff Counts */}
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
                  Verified Handoff Metrics
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
                  {[
                    ['Total Handoffs', badge.statsSummary.totalHandoffs],
                    ['PRs Submitted', badge.statsSummary.prsSubmitted],
                    ['Reviews Completed', badge.statsSummary.reviewsCompleted],
                    ['Bugs Caught', badge.statsSummary.bugsCaught],
                    ['Releases Closed', badge.statsSummary.releasesClosed],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="p-3.5 rounded-md border border-[#E2E8F0] bg-white">
                      <div className="text-xl font-bold text-[#0F172A]">{val}</div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">{label}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Roles Completed */}
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
                  Roles Completed &amp; Audit Breakdown
                </h2>
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9]">
                  {badge.rolesCompleted.map((r) => (
                    <div
                      key={r.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#0F172A]">{r.label}</span>
                        <span className="text-[#64748B] ml-2">{r.summaryText}</span>
                      </div>
                      <span className="text-[#64748B] tabular-nums shrink-0">
                        {formatShortDate(r.startedAt)} – {r.endedAt ? formatShortDate(r.endedAt) : 'Sprint End'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {badge.mentorNote && (
                <div className="p-4 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                    Mentor Endorsement
                  </div>
                  <p className="text-xs text-[#0F172A] italic leading-relaxed">“{badge.mentorNote}”</p>
                </div>
              )}

              {/* Sign-Off Footer */}
              <div className="pt-6 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#0F172A]" />
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      Signed off by {badge.mentorName}
                    </div>
                    <div className="text-[#64748B]">
                      {badge.mentorTitle || 'Engineering Mentor'} • {formatShortDate(badge.issuedAt)}
                    </div>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-[11px] text-[#64748B]">Unique Verification ID</div>
                  <div className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {badge.verificationId}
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
