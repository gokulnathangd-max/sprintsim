import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Award, CheckCircle2, Clock, Compass, ExternalLink, Terminal, Users } from 'lucide-react';
import { api } from '../api';
import { InteractivePipelineSvg, RevealBlock } from './MotionPrimitives';
import { RolePill } from './StatusPill';
import type { LearningPathSummary } from '../types';

export function LearningPathsPage() {
  const navigate = useNavigate();
  const [paths, setPaths] = useState<LearningPathSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.paths
      .list()
      .then((res) => setPaths(res.paths))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-hairline">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1 inline-flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            Self-Paced Engineering Labs
          </div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Role Mastery Paths</h1>
          <p className="text-xs text-ink-muted mt-0.5 max-w-2xl leading-relaxed">
            Practice real corporate incidents step by step. Inspect diffs and logs, capture proof-of-work flags, and submit PRs or bug reports to advance.
          </p>
        </div>

        <div className="border border-hairline rounded-xl bg-surface px-4 py-3 flex items-center justify-between gap-4 shrink-0">
          <div>
            <div className="text-[11px] font-semibold text-[#047857] inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              Live Mentor Squads
            </div>
            <div className="text-xs text-ink-muted mt-0.5">Have a room invite code?</div>
          </div>
          <Link
            to="/"
            className="btn-primary px-3 py-1.5 rounded-lg text-xs font-medium shrink-0"
          >
            Go to Rooms →
          </Link>
        </div>
      </div>

      {/* Paths Directory */}
      <div className="space-y-5">
        {loading ? (
          <div className="bg-surface border border-hairline rounded-xl p-8 text-xs text-ink-muted">
            Loading Role Mastery Paths...
          </div>
        ) : (
          paths.map((path, pathIdx) => {
            const pct = path.totalTasks > 0 ? Math.round((path.completedTasks / path.totalTasks) * 100) : 0;

            return (
              <section key={path.id} className="bg-surface border border-hairline rounded-xl overflow-hidden">
                <div className="p-6 border-b border-hairline flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="font-mono text-[11px] font-semibold text-ink-faint">
                        PATH 0{pathIdx + 1}
                      </span>
                      <RolePill role={path.role} />
                      <span className="px-2 py-0.5 rounded-[3px] bg-subtle border border-hairline text-ink-muted text-[10px] font-mono uppercase">
                        {path.difficulty}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-ink-muted tabular-nums">
                        <Clock className="w-3 h-3" />
                        {path.estimatedMinutes}M
                      </span>
                      {path.completed && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#ECFDF5] text-[#047857] text-[10px] font-mono uppercase font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Mastered
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-ink">{path.title}</h2>
                    <p className="text-xs text-ink-muted mt-1 max-w-3xl leading-relaxed">{path.description}</p>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0 min-w-[210px]">
                    <div className="flex items-center justify-between sm:justify-end gap-3 w-full text-xs font-mono tabular-nums">
                      <span className="text-ink-muted">
                        {path.completedTasks}/{path.totalTasks} VERIFIED
                      </span>
                      <span className="font-semibold text-ink">{pct}%</span>
                    </div>
                    <div className="w-full sm:w-48 h-1.5 rounded-[2px] bg-subtle overflow-hidden">
                      <div className="h-full bg-[#047857] dark:bg-[#34D399]" style={{ width: `${pct}%` }} />
                    </div>
                    {path.verificationId && (
                      <Link
                        to={`/verify/${path.verificationId}`}
                        className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-[#047857] hover:underline"
                      >
                        <Award className="w-3.5 h-3.5" />
                        CREDENTIAL: {path.verificationId}
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Sequential Scenario Pipeline Visualizer */}
                {path.rooms.length > 0 && (
                  <div className="px-6 py-3 border-b border-hairline bg-inset/60">
                    <InteractivePipelineSvg
                      nodes={path.rooms.map((r, rIdx) => ({
                        id: r.id,
                        label: `Lab 0${rIdx + 1}: ${r.companyName}`,
                        status: r.completed ? 'done' : rIdx === 0 || path.rooms[rIdx - 1]?.completed ? 'active' : 'locked',
                        href: `/guided-rooms/${r.id}`,
                      }))}
                      onSelectNode={(node) => {
                        if (node.href) navigate(node.href);
                      }}
                    />
                  </div>
                )}

                {/* Rooms Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-hairline bg-inset/40">
                  {path.rooms.map((room, idx) => (
                    <div key={room.id} className="p-5 flex flex-col justify-between gap-4 hover:bg-inset transition-colors">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted tabular-nums">
                            LAB 0{idx + 1} // {room.companyName}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-2 py-0.5 rounded-[3px] tabular-nums">
                            +{room.xpReward} XP
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-ink">{room.title}</h3>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">{room.scenarioSummary}</p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-hairline">
                        <span className="text-[11px] font-mono text-ink-muted tabular-nums inline-flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5" />
                          {room.completedTasks}/{room.totalTasks} TASKS
                        </span>
                        <Link
                          to={`/guided-rooms/${room.id}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            room.completed
                              ? 'border border-hairline bg-surface text-ink hover:bg-subtle'
                              : 'btn-primary'
                          }`}
                        >
                          {room.completed ? 'Review Lab' : room.completedTasks > 0 ? 'Resume Lab' : 'Launch Lab'}
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
