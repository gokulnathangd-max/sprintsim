import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Download, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { api } from '../api';
import type { CertificationStudentProgress, User } from '../types';

interface CertificationViewProps {
  roomId: string;
  user: User;
}

const QUOTA_COLUMNS: { key: keyof CertificationStudentProgress['quotas']; label: string; target: number }[] = [
  { key: 'pythonBackend', label: 'Python & Backend', target: 3 },
  { key: 'codeReview', label: 'Code Review (Peer Gate)', target: 2 },
  { key: 'dataScience', label: 'Data Analysis & DS', target: 3 },
  { key: 'ml', label: 'Machine Learning', target: 2 },
  { key: 'qaTesting', label: 'QA Testing', target: 2 },
  { key: 'aiIntegration', label: 'AI Integration', target: 2 },
  { key: 'devops', label: 'DevOps & Release', target: 1 },
];

export function CertificationView({ roomId, user }: CertificationViewProps) {
  const [rows, setRows] = useState<CertificationStudentProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [approveTarget, setApproveTarget] = useState<CertificationStudentProgress | null>(null);
  const [withDistinction, setWithDistinction] = useState(false);
  const [mentorNote, setMentorNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMentor = user.accountType === 'MENTOR';

  async function loadCerts() {
    try {
      const res = await api.badges.certification(roomId);
      setRows(res.certification);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCerts();
  }, [roomId]);

  function openApproveModal(row: CertificationStudentProgress) {
    setApproveTarget(row);
    setWithDistinction(row.eligibleWithDistinction);
    setMentorNote('');
    setError(null);
  }

  async function handleApproveCertificate() {
    if (!approveTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      const badgeType = withDistinction ? 'WITH_DISTINCTION' : 'VERIFIED_INTERN';
      await api.badges.issue(roomId, {
        studentId: approveTarget.userId,
        badgeType,
        mentorNote: mentorNote.trim() || undefined,
      });
      await loadCerts();
      setApproveTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue certificate.');
    } finally {
      setSubmitting(false);
    }
  }

  const visibleRows = isMentor ? rows : rows.filter((r) => r.userId === user.id);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">15-Task Certification Progress</h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Unreviewed self-merged work counts as 0. Requires 15/15 peer-verified tasks and at least 1 rejection caught or fixed.
          </p>
        </div>

        {isMentor && (
          <a
            href={api.badges.roomCsvUrl(roomId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-surface text-xs font-medium text-ink hover:bg-subtle shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export Room CSV
          </a>
        )}
      </div>

      {/* Certificate Rules Callout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-surface border border-hairline text-xs">
          <div className="font-semibold text-ink flex items-center gap-1.5 mb-1">
            <Award className="w-4 h-4 text-[#1D4ED8]" />
            Verified Intern Tier
          </div>
          <p className="text-ink-muted">
            Hit <strong>15 / 15</strong> gate-cleared tasks (3 Py, 2 Review, 3 DS, 2 ML, 2 QA, 2 AI, 1 DevOps) plus at least{' '}
            <strong>1 peer rejection</strong> caught or fixed, approved by Mentor.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-surface border border-hairline text-xs">
          <div className="font-semibold text-ink flex items-center gap-1.5 mb-1">
            <ShieldCheck className="w-4 h-4 text-[#047857]" />
            With Distinction Tier
          </div>
          <p className="text-ink-muted">
            Requires <strong>15 / 15</strong> verified tasks, <strong>0 unresolved Stuck &gt; 24h</strong> tickets, and the Mentor distinction toggle.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="bg-surface border border-hairline rounded-xl p-8 text-xs text-ink-muted">
          Computing 15-task certification quotas...
        </div>
      ) : (
        <div className="space-y-4">
          {visibleRows.map((student) => {
            const pct = Math.round((student.totalCompleted / 15) * 100);
            return (
              <div
                key={student.userId}
                className="bg-surface border border-hairline rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">{student.name}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                          student.certStatus === 'WITH_DISTINCTION'
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : student.certStatus === 'VERIFIED_INTERN'
                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                            : student.certStatus === 'ELIGIBLE_VERIFIED_INTERN'
                            ? 'bg-[#FFFBEB] text-[#B45309]'
                            : 'bg-subtle text-ink-muted'
                        }`}
                      >
                        {student.certStatus === 'WITH_DISTINCTION'
                          ? 'With Distinction'
                          : student.certStatus === 'VERIFIED_INTERN'
                          ? 'Verified Intern'
                          : student.certStatus === 'ELIGIBLE_VERIFIED_INTERN'
                          ? 'Ready for Mentor Approval'
                          : `${student.totalCompleted} / 15 Completed`}
                      </span>
                    </div>
                    <div className="text-xs text-ink-muted mt-0.5 tabular-nums">
                      Rejections Caught/Fixed: <strong>{student.rejectionsHandled}</strong> • Unresolved Stuck &gt; 24h:{' '}
                      <strong className={student.unresolvedStuckCount > 0 ? 'text-[#B91C1C]' : ''}>
                        {student.unresolvedStuckCount}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {student.issuedCertificates.map((cert) => (
                      <Link
                        key={cert.id}
                        to={`/verify/${cert.verificationId}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-medium text-[#047857] hover:underline"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {cert.badgeTitle} ({cert.verificationId})
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    ))}

                    {isMentor && (
                      <button
                        type="button"
                        disabled={!student.eligibleVerifiedIntern}
                        title={
                          student.eligibleVerifiedIntern
                            ? 'Approve and issue official certificate'
                            : 'Requires 15/15 peer-verified tasks and at least 1 rejection caught or fixed.'
                        }
                        onClick={() => openApproveModal(student)}
                        className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-40"
                      >
                        <Award className="w-3.5 h-3.5" />
                        Approve Certificate
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-ink-muted tabular-nums">
                    <span>Total Verified Progress</span>
                    <span className="font-semibold text-ink">
                      {student.totalCompleted} / 15 ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-subtle overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] transition-all"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>

                {/* 7 Category Quota Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {QUOTA_COLUMNS.map((col) => {
                    const val = student.quotas[col.key];
                    const met = val >= col.target;
                    return (
                      <div
                        key={col.key}
                        className={`p-2.5 rounded-lg border text-xs ${
                          met ? 'border-[#A7F3D0] bg-[#ECFDF5]/40' : 'border-hairline bg-inset'
                        }`}
                      >
                        <div className="text-[11px] text-ink-muted truncate">{col.label}</div>
                        <div className="text-sm font-semibold text-ink tabular-nums mt-0.5">
                          {val} / {col.target}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Approve Certificate Modal */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-surface border border-hairline rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">Approve Certification</h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  {approveTarget.name} • {approveTarget.totalCompleted}/15 tasks verified
                </p>
              </div>
              <button type="button" onClick={() => setApproveTarget(null)} className="p-1 text-ink-muted">
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="px-3 py-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                {error}
              </div>
            )}

            <label
              className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs cursor-pointer ${
                approveTarget.eligibleWithDistinction
                  ? 'border-hairline bg-inset'
                  : 'border-hairline bg-inset opacity-60'
              }`}
            >
              <input
                type="checkbox"
                disabled={!approveTarget.eligibleWithDistinction}
                checked={withDistinction}
                onChange={(e) => setWithDistinction(e.target.checked)}
                className="mt-0.5 rounded"
              />
              <div>
                <div className="font-semibold text-ink">Award “With Distinction”</div>
                <div className="text-[11px] text-ink-muted mt-0.5">
                  {approveTarget.eligibleWithDistinction
                    ? 'Student achieved 15/15 tasks with zero unresolved Stuck > 24h flags.'
                    : `Ineligible: ${approveTarget.unresolvedStuckCount} unresolved Stuck > 24h flag(s).`}
                </div>
              </div>
            </label>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                Mentor Endorsement Note (Optional)
              </label>
              <textarea
                rows={3}
                value={mentorNote}
                onChange={(e) => setMentorNote(e.target.value)}
                placeholder="Completed all 15 CivicFlow AI milestones across Python, DS, ML, AI, QA, and DevOps."
                className="w-full px-3 py-2 text-xs border rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-hairline text-xs text-ink-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleApproveCertificate}
                className="btn-primary px-4 py-2 rounded-lg text-xs font-medium disabled:opacity-50"
              >
                {submitting
                  ? 'Issuing...'
                  : withDistinction
                  ? 'Approve Certificate (With Distinction)'
                  : 'Approve Certificate (Verified Intern)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
