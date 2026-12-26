import { ArrowRight, Award, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { ROLE_META, ROLES, STAGES, STAGE_META } from '../constants';
import { useTheme } from '../theme';
import type { EngineeringRole } from '../types';

interface WorkflowGuideProps {
  activeRole?: EngineeringRole | null;
  isMentor?: boolean;
}

export function WorkflowGuide({ activeRole, isMentor }: WorkflowGuideProps) {
  const { theme } = useTheme();
  const orderedRoles: EngineeringRole[] = activeRole
    ? [activeRole, ...ROLES.filter((r) => r !== activeRole)]
    : ROLES;

  return (
    <div className="space-y-8">
      {/* Educational Callouts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex items-start gap-3">
          <Info className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">Why Rejections Are Normal</h3>
            <p className="text-xs text-[#475569] mt-1 leading-relaxed">
              Rejections are normal in real engineering. A ticket bouncing back from Code Review or QA to In Progress means the team caught a bug before users saw it.
            </p>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex items-start gap-3">
          <Award className="w-5 h-5 text-[#047857] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">Verified Badge Eligibility</h3>
            <p className="text-xs text-[#475569] mt-1 leading-relaxed">
              Attendance alone does not earn a badge. Badges require active handoffs across engineering gates and final Mentor sign-off.
            </p>
          </div>
        </div>
      </div>

      {/* 6-Stage Gated Pipeline */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-[#0F172A]">6-Stage Corporate Release Pipeline</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Tickets progress strictly left to right. Every stage enforces role-based separation of duties.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {STAGES.map((stage, idx) => {
            const meta = STAGE_META[stage];
            return (
              <div
                key={stage}
                className="border border-[#E2E8F0] rounded-lg p-4 bg-[#F8FAFC] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                      STAGE {idx + 1}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded text-xs font-semibold"
                      style={{
                        color: theme === 'dark' ? meta.darkColor : meta.color,
                        backgroundColor: theme === 'dark' ? meta.darkBg : meta.bg,
                      }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#0F172A] mb-1">{meta.subtitle}</div>
                  <p className="text-xs text-[#475569] leading-relaxed">{meta.rule}</p>
                </div>

                <div className="mt-3 pt-3 border-t border-[#E2E8F0] space-y-1 text-[11px]">
                  <div className="text-[#334155]">
                    <span className="text-[#64748B]">Acts here:</span>{' '}
                    <span className="font-medium">{meta.ownerRole}</span>
                  </div>
                  {meta.rejectionPath && (
                    <div className="text-[#B91C1C] font-medium flex items-center gap-1">
                      <ArrowRight className="w-3 h-3 shrink-0" />
                      {meta.rejectionPath}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Role-by-Role Responsibility Cards */}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[#0F172A]">Role-by-Role Responsibilities</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {activeRole
              ? `Your current active role (${ROLE_META[activeRole].label}) is highlighted first.`
              : isMentor
              ? 'Overview of student roles and Mentor governance.'
              : 'Your assigned role determines which gate actions are enabled on the board.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {orderedRoles.map((roleKey) => {
            const meta = ROLE_META[roleKey];
            const isCurrent = activeRole === roleKey;
            return (
              <div
                key={roleKey}
                className={`rounded-lg p-5 border ${
                  isCurrent
                    ? 'bg-white border-[#0F172A] ring-1 ring-[#0F172A]'
                    : 'bg-white border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-sm font-semibold text-[#0F172A]">{meta.label}</h3>
                  {isCurrent && (
                    <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-[11px] font-medium">
                      Your Active Role
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed mb-3">{meta.summary}</p>
                <ul className="space-y-1.5 mb-4">
                  {meta.responsibilities.map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#334155]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-3 border-t border-[#F1F5F9] text-[11px] text-[#64748B]">
                  <span className="font-medium text-[#0F172A]">Allowed Gates:</span> {meta.gates.join(' • ')}
                </div>
              </div>
            );
          })}

          {/* Mentor Card */}
          <div
            className={`rounded-lg p-5 border ${
              isMentor ? 'bg-white border-[#0F172A] ring-1 ring-[#0F172A]' : 'bg-white border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0F172A]" />
                Mentor (Admin / PM)
              </h3>
              {isMentor && (
                <span className="px-2 py-0.5 rounded bg-[#0F172A] text-white text-[11px] font-medium">
                  Your Role
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed mb-3">
              Oversees sprint health, rotates team roles, unblocks stuck tickets, and signs off on verified proof-of-work badges.
            </p>
            <ul className="space-y-1.5 mb-4">
              <li className="flex items-start gap-2 text-xs text-[#334155]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                <span>Assign starting roles and trigger live Shift Team Rotations anytime.</span>
              </li>
              <li className="flex items-start gap-2 text-xs text-[#334155]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                <span>Create tickets, edit acceptance criteria, and introduce Change Requests.</span>
              </li>
              <li className="flex items-start gap-2 text-xs text-[#334155]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                <span>Execute audited Force Overrides on stalled tickets and issue final badges.</span>
              </li>
            </ul>
            <div className="pt-3 border-t border-[#F1F5F9] text-[11px] text-[#64748B]">
              <span className="font-medium text-[#0F172A]">Safety Rule:</span> Original authors cannot self-approve even after rotating to Tech Lead.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
