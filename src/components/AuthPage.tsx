import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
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
    <div className="min-h-screen bg-canvas flex flex-col justify-between">
      {/* Subtle Top Utility Bar */}
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <BrandLogo size="sm" />
        <ThemeToggle />
      </div>

      {/* Centered Split-Card Executive Auth Layout */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-[920px] rounded-2xl border border-hairline bg-surface shadow-[0_20px_50px_-12px_rgba(15,23,42,0.14)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Executive Navy Panel */}
          <div
            className="md:col-span-6 p-8 sm:p-10 text-white flex flex-col justify-between gap-10 relative overflow-hidden"
            style={{
              backgroundColor: '#0A0F24',
              backgroundImage:
                'radial-gradient(circle at 82% 28%, rgba(13, 148, 136, 0.24) 0%, transparent 48%), radial-gradient(circle at 18% 18%, rgba(37, 99, 235, 0.28) 0%, transparent 52%), radial-gradient(circle at 55% 92%, rgba(99, 102, 241, 0.22) 0%, transparent 46%)',
            }}
          >
            <div>
              <BrandLogo size="md" variant="light-on-dark" showTagline />
            </div>

            <div className="space-y-4">
              <h2 className="text-2xl sm:text-[27px] font-semibold tracking-tight leading-[1.22] text-white">
                The workspace where aspiring engineers ship real team handoffs.
              </h2>
              <p className="text-xs sm:text-[13px] text-slate-300/85 leading-relaxed">
                Practice 15-day engineering sprints with gated PR reviews, QA rejections, DevOps release checklists, and verified proof-of-work credentials.
              </p>
            </div>

            <div className="pt-5 border-t border-white/10 space-y-3">
              <p className="text-xs text-slate-200/90 leading-relaxed">
                “Students don’t just write functions — they resolve peer review blocks, catch QA regressions, and ship production releases.”
              </p>
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#2563EB] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                  SS
                </span>
                <span className="text-xs text-slate-300">
                  SprintSim Engineering Program • 15-Day Cohort Track
                </span>
              </div>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="md:col-span-6 p-8 sm:p-11 flex flex-col justify-center bg-surface">
            <div className="mb-7">
              <h1 className="text-2xl font-bold text-ink tracking-tight">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h1>
              <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
                {mode === 'login'
                  ? 'Sign in to your SprintSim workspace.'
                  : 'Choose Mentor to run project squads, or Student to join a room.'}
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
                      className="w-full px-3.5 py-2.5 text-sm border rounded-lg"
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
                  className="w-full px-3.5 py-2.5 text-sm border rounded-lg"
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
                  className="w-full px-3.5 py-2.5 text-sm border rounded-lg"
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
        </div>
      </main>

      <div className="h-8" />
    </div>
  );
}
