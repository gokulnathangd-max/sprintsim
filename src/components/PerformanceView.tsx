import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, ExternalLink, Lock, X } from 'lucide-react';
import { api } from '../api';
import { ROLE_META, formatShortDate } from '../constants';
import { RolePill } from './StatusPill';
import type { StudentPerformance } from '../types';

interface PerformanceViewProps {
  roomId: string;
  roomStatus: 'LOBBY' | 'ACTIVE' | 'COMPLETED';
  onCompleteSprint: () => Promise<void>;
}

export function PerformanceView({ roomId, roomStatus, onCompleteSprint }: PerformanceViewProps) {
  const [performance, setPerformance] = useState<StudentPerformance[]>([]);
  const [loading, setLoading] = useState(true);
  const [issueTarget, setIssueTarget] = useState<StudentPerformance | null>(null);
  const [badgeType, setBadgeType] = useState<string>('FULL_LIFECYCLE');
  const [mentorNote, setMentorNote] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);

  async function loadPerformance() {
    try {
      const res = await api.badges.performance(roomId);
      setPerformance(res.performance);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPerformance();
  }, [roomId]);

  function openIssueModal(student: StudentPerformance) {
    setIssueTarget(student);
    setBadgeType('FULL_LIFECYCLE');
    setMentorNote('');
    setIssueError(null);
  }

  async function handleIssueBadge() {
    if (!issueTarget) return;
    setIssuing(true);
    setIssueError(null);
    try {
      await api.badges.issue(roomId, {
        studentId: issueTarget.userId,
        badgeType,
        mentorNote: mentorNote.trim() || undefined,
      });
      await loadPerformance();
      setIssueTarget(null);
    } catch (err) {
      setIssueError(err instanceof Error ? err.message : 'Unable to issue badge.');
    } finally {
      setIssuing(false);
    }
  }

  async function handleComplete() {
    setCompleting(true);
    try {
      await onCompleteSprint();
      await loadPerformance();
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Team Performance &amp; Proof-of-Work Sign-Off
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Metrics are computed directly from verified stage handoffs across every role held in this sprint.
          </p>
        </div>

        {roomStatus === 'ACTIVE' && (
          <button
            type="button"
            disabled={completing}
            onClick={handleComplete}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            {completing ? 'Completing...' : 'Complete Sprint & Archive Room'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-xs text-[#64748B]">
          Computing verified handoff statistics...
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Engineer</th>
                  <th className="py-3 px-4">Role History &amp; Per-Role Proof</th>
                  <th className="py-3 px-4 text-right">PRs</th>
                  <th className="py-3 px-4 text-right">Reviews</th>
                  <th className="py-3 px-4 text-right">Bugs Caught</th>
                  <th className="py-3 px-4 text-right">Releases</th>
                  <th className="py-3 px-4">Issued Badges &amp; Sign-Off</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {performance.map((s) => (
                  <tr key={s.userId} className="align-top hover:bg-[#F8FAFC]/60">
                    <td className="py-4 px-4">
                      <div className="font-semibold text-[#0F172A]">{s.name}</div>
                      <div className="text-[11px] text-[#64748B] mb-1.5">{s.email}</div>
                      <RolePill role={s.currentRole} />
                    </td>

                    <td className="py-4 px-4">
                      {s.rolesCompleted.length === 0 ? (
                        <span className="text-[#94A3B8]">No role history yet</span>
                      ) : (
                        <div className="space-y-1.5">
                          {s.rolesCompleted.map((rh) => (
                            <div
                              key={rh.id}
                              className="p-2 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-3 font-medium text-[#0F172A]">
                                <span>{rh.label}</span>
                                <span className="text-[#64748B] tabular-nums whitespace-nowrap">
                                  {formatShortDate(rh.startedAt)} – {rh.endedAt ? formatShortDate(rh.endedAt) : 'Present'}
                                </span>
                              </div>
                              <div className="text-[#475569] mt-0.5">{rh.summaryText}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="py-4 px-4 text-right font-semibold text-[#0F172A] tabular-nums">
                      {s.totals.prsSubmitted}
                    </td>
                    <td className="py-4 px-4 text-right font-semibold text-[#0F172A] tabular-nums">
                      {s.totals.reviewsCompleted}
                    </td>
                    <td className="py-4 px-4 text-right font-semibold text-[#0F172A] tabular-nums">
                      {s.totals.bugsCaught}
                    </td>
                    <td className="py-4 px-4 text-right font-semibold text-[#0F172A] tabular-nums">
                      {s.totals.releasesClosed}
                    </td>

                    <td className="py-4 px-4 space-y-2">
                      {s.issuedBadges.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857]"
                        >
                          <span className="font-medium inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {b.badgeTitle}
                          </span>
                          <Link
                            to={`/verify/${b.verificationId}`}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#047857] hover:underline shrink-0"
                          >
                            {b.verificationId}
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      ))}

                      <button
                        type="button"
                        disabled={s.totals.totalHandoffs === 0}
                        title={
                          s.totals.totalHandoffs === 0
                            ? 'Attendance alone does not earn a badge. At least 1 verified handoff is required.'
                            : undefined
                        }
                        onClick={() => openIssueModal(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-40 whitespace-nowrap"
                      >
                        <Award className="w-3.5 h-3.5" />
                        Issue Verified Badge
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Issue Badge Modal */}
      {issueTarget && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  Sign Off &amp; Issue Verified Badge
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">Recipient: {issueTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setIssueTarget(null)}
                className="p-1 text-[#64748B] hover:text-[#0F172A] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {issueError && (
              <div className="mb-4 px-3 py-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {issueError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Credential Type
                </label>
                <select
                  value={badgeType}
                  onChange={(e) => setBadgeType(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-md bg-white text-[#0F172A] font-medium"
                >
                  <option value="FULL_LIFECYCLE">
                    Verified Full-Lifecycle Engineer Badge ({issueTarget.rolesCompleted.length} role stints)
                  </option>
                  {Array.from(new Set(issueTarget.rolesCompleted.map((r) => r.role))).map((r) => (
                    <option key={r} value={r}>
                      Verified {ROLE_META[r].label} Badge
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Mentor Endorsement Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={mentorNote}
                  onChange={(e) => setMentorNote(e.target.value)}
                  placeholder="Demonstrated disciplined PR hygiene and caught critical regression edge cases in QA."
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                />
              </div>

              <div className="p-3 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] tabular-nums">
                Verified Totals: {issueTarget.totals.totalHandoffs} handoffs • {issueTarget.totals.prsSubmitted} PRs •{' '}
                {issueTarget.totals.reviewsCompleted} reviews • {issueTarget.totals.bugsCaught} bugs caught •{' '}
                {issueTarget.totals.releasesClosed} releases
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIssueTarget(null)}
                  className="px-3.5 py-2 rounded-md border border-[#E2E8F0] text-xs font-medium text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={issuing}
                  onClick={handleIssueBadge}
                  className="px-4 py-2 rounded-md bg-[#0F172A] text-white text-xs font-medium hover:bg-[#1E293B] disabled:opacity-60"
                >
                  {issuing ? 'Signing & Issuing...' : 'Approve & Generate Public Credential'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
