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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Track Comparison Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-lg p-6">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1D4ED8] mb-2">
            <Compass className="w-4 h-4" />
            TRACK 1: GUIDED LEARNING PATHS (SOLO MODE)
          </div>
          <h1 className="text-xl font-semibold text-[#0F172A] tracking-tight">Role Mastery Paths</h1>
          <p className="text-sm text-[#64748B] mt-1 leading-relaxed">
            Self-paced, scenario-driven corporate engineering labs. Every room breaks down a realistic company incident into digestible tasks with sequential unlocking and proof-of-work flag verification—no mentor required.
          </p>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#047857] mb-2">
              <Users className="w-4 h-4" />
              TRACK 2: LIVE SQUAD ROOMS
            </div>
            <h2 className="text-sm font-semibold text-[#0F172A]">Collaborate with a Mentor &amp; Squad</h2>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
              Join a live cohort room with an invite code to experience multi-role PR reviews, QA rejections, and Mentor-controlled rotations.
            </p>
          </div>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
          >
            Go to Live Squad Rooms
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Role Mastery Paths List */}
      {loading ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-sm text-[#64748B]">
          Loading structured learning paths...
        </div>
      ) : (
        <div className="space-y-6">
          {paths.map((path) => {
            const pct = path.totalTasks > 0 ? Math.round((path.completedTasks / path.totalTasks) * 100) : 0;

            return (
              <section key={path.id} className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
                <div className="p-6 border-b border-[#E2E8F0]">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <RolePill role={path.role} />
                        <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569] text-[11px] font-medium">
                          {path.difficulty}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-[#64748B] tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          ~{path.estimatedMinutes} min
                        </span>
                        {path.completed && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#047857] text-[11px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Path Mastered
                          </span>
                        )}
                      </div>
                      <h2 className="text-base font-semibold text-[#0F172A]">{path.title}</h2>
                      <p className="text-xs text-[#64748B] mt-1 max-w-3xl leading-relaxed">{path.description}</p>
                    </div>

                    <div className="flex flex-col sm:items-end gap-2 shrink-0 min-w-[200px]">
                      <div className="flex items-center justify-between sm:justify-end gap-3 w-full text-xs tabular-nums">
                        <span className="text-[#64748B]">
                          {path.completedTasks}/{path.totalTasks} tasks verified
                        </span>
                        <span className="font-semibold text-[#0F172A]">{pct}%</span>
                      </div>
                      <div className="w-full sm:w-48 h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                        <div
                          className="h-full bg-[#047857] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {path.verificationId && (
                        <Link
                          to={`/verify/${path.verificationId}`}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857] hover:underline"
                        >
                          <Award className="w-3.5 h-3.5" />
                          View Path Badge ({path.verificationId})
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                {/* Guided Rooms inside Path */}
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#F1F5F9]">
                  {path.rooms.map((room, idx) => (
                    <div key={room.id} className="p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] tabular-nums">
                            Room {idx + 1} • {room.companyName}
                          </span>
                          <span className="text-[11px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] px-2 py-0.5 rounded tabular-nums">
                            +{room.xpReward} XP
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-[#0F172A]">{room.title}</h3>
                        <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{room.scenarioSummary}</p>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-[#F1F5F9]">
                        <span className="text-xs text-[#475569] tabular-nums flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-[#64748B]" />
                          {room.completedTasks}/{room.totalTasks} tasks complete
                        </span>
                        <Link
                          to={`/guided-rooms/${room.id}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                            room.completed
                              ? 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                              : 'bg-[#0F172A] text-white hover:bg-[#1E293B]'
                          }`}
                        >
                          {room.completed ? 'Review Room' : room.completedTasks > 0 ? 'Continue Room' : 'Start Room'}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
