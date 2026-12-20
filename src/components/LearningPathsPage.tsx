import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, CheckCircle2, Clock, Compass, ExternalLink, Terminal, Users } from 'lucide-react';
import { api } from '../api';
import { RolePill } from './StatusPill';
import type { LearningPathSummary } from '../types';

export function LearningPathsPage() {
  const [paths, setPaths] = useState<LearningPathSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.paths
      .list()
      .then((res) => setPaths(res.paths))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-full">
      {/* Header Strip */}
      <div className="border-b border-hairline bg-surface swiss-grid-bg px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8">
            <div className="font-mono text-[11px] uppercase tracking-widest text-ink-faint mb-1 inline-flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              Track 01 // Self-Paced Engineering Labs
            </div>
            <h1 className="text-xl font-bold text-ink tracking-tight">Role Mastery Paths</h1>
            <p className="text-xs text-ink-muted mt-1 max-w-2xl leading-relaxed">
              Every guided room recreates a real corporate engineering incident. Inspect diffs and logs, capture proof-of-work flags, and submit PRs or bug reports to unlock the next stage.
            </p>
          </div>

          <div className="lg:col-span-4 border border-hairline rounded-[4px] bg-inset p-4 flex items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-[#047857] font-semibold inline-flex items-center gap-1">
                <Users className="w-3 h-3" />
                Track 02 // Live Squads
              </div>
              <div className="text-xs font-medium text-ink mt-0.5">Have a Mentor invite code?</div>
            </div>
            <Link
              to="/"
              className="px-3 py-1.5 rounded-[4px] border border-hairline bg-surface text-xs font-mono font-semibold text-ink hover:bg-subtle shrink-0"
            >
              SQUAD DESK →
            </Link>
          </div>
        </div>
      </div>

      {/* Paths Directory */}
      <div className="max-w-6xl mx-auto px-6 lg:px-8 py-8 space-y-6">
        {loading ? (
          <div className="bg-surface border border-hairline rounded-[4px] p-8 text-xs font-mono text-ink-muted">
            Loading Role Mastery Paths...
          </div>
        ) : (
          paths.map((path, pathIdx) => {
            const pct = path.totalTasks > 0 ? Math.round((path.completedTasks / path.totalTasks) * 100) : 0;

            return (
              <section key={path.id} className="bg-surface border border-hairline rounded-[4px] overflow-hidden">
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
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-mono uppercase tracking-wider font-semibold transition-colors ${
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
