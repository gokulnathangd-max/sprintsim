import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, GitPullRequest, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import { ThemeToggle } from '../theme';
import { BrandLogo } from './BrandLogo';
import type { AccountType, User } from '../types';

interface AuthPageProps {
  onAuthenticated: (user: User) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('STUDENT');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.auth.login(email, password)
          : await api.auth.signup({ name, email, password, accountType });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-surface">
      {/* Left Executive Panel — Full-Height Corporate Slate/Navy */}
      <aside
        className="lg:col-span-6 p-8 sm:p-12 xl:p-16 text-white flex flex-col justify-between gap-12 relative overflow-hidden"
        style={{
          backgroundColor: '#070C1B',
          backgroundImage:
            'radial-gradient(circle at 80% 25%, rgba(15, 118, 110, 0.24) 0%, transparent 48%), radial-gradient(circle at 18% 18%, rgba(37, 99, 235, 0.28) 0%, transparent 50%), radial-gradient(circle at 50% 92%, rgba(79, 70, 229, 0.18) 0%, transparent 46%)',
        }}
      >
        <div className="flex items-center justify-between">
          <BrandLogo size="md" variant="light-on-dark" showTagline />
        </div>

        <div className="max-w-lg space-y-6">
          <h2 className="text-3xl sm:text-[34px] font-semibold tracking-tight leading-[1.18] text-white">
            The workspace where engineering teams practice real delivery.
          </h2>
          <p className="text-sm text-slate-300/85 leading-relaxed">
            Run synchronized 15-day cohorts with role rotation, gated code reviews, QA bug rejections, DevOps release checklists, and verifiable proof-of-work credentials.
          </p>

          <div className="space-y-3 pt-2">
            {[
              {
                icon: GitPullRequest,
                text: 'Circular peer review ring (S1 → S2 → S3 → S4 → S5 → S1) with strict anti-self-approval',
              },
              {
                icon: CheckCircle2,
                text: 'Shared Python, pandas, ML & AI repositories with real-time reactive validation on save',
              },
              {
                icon: ShieldCheck,
                text: '15-task certification engine & public verification records for resumes and LinkedIn',
              },
            ].map((item, idx) => (
              <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-200/90">
                <item.icon className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 flex items-center justify-between gap-4 text-xs text-slate-400">
          <span>SprintSim Engineering Simulation Platform</span>
          <span className="tabular-nums">15-Day Synchronized Track</span>
        </div>
      </aside>

      {/* Right Form Panel — Full-Height Crisp Surface */}
      <section className="lg:col-span-6 bg-surface flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-end">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-[380px] mx-auto py-8">
          <div className="mb-7">
            <h1 className="text-2xl font-semibold text-ink tracking-tight">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
              {mode === 'login'
                ? 'Sign in to your SprintSim workspace.'
                : 'Choose Mentor to lead project rooms, or Student to join a squad.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Account role
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['STUDENT', 'MENTOR'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAccountType(type)}
                        className={`px-3 py-2.5 rounded-lg border text-left transition-colors ${
                          accountType === type
                            ? 'border-[#2563EB] bg-[#EFF6FF]/60 text-ink'
                            : 'border-hairline bg-inset text-ink-muted hover:bg-subtle'
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {type === 'MENTOR' ? 'Mentor' : 'Student'}
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5">
                          {type === 'MENTOR' ? 'Lead squads & waves' : 'Join room & ship tasks'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full px-3.5 py-2.5 text-sm border rounded-lg bg-surface text-ink"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Work email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full px-3.5 py-2.5 text-sm border rounded-lg bg-surface text-ink"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm border rounded-lg bg-surface text-ink"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60 mt-2"
            >
              {loading ? 'Signing in...' : mode === 'login' ? 'Sign in' : 'Create account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-ink-muted">
            {mode === 'login' ? (
              <>
                New here?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>

        <div className="text-center text-[11px] text-ink-faint">
          Protected role gates • Peer-reviewed delivery
        </div>
      </section>
    </div>
  );
}
