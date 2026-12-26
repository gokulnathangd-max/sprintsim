import { useState, type FormEvent } from 'react';
import { ArrowRight, GitPullRequest, ShieldCheck } from 'lucide-react';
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
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-canvas">
      {/* Left panel — brand + value proposition (Decide/Learn surface, one idea per section) */}
      <aside className="hidden lg:block lg:col-span-5 border-r border-hairline bg-surface p-10 flex flex-col justify-between">
        <div>
          <BrandLogo size="lg" showTagline />
          <div className="mt-8 space-y-4">
            <h2 className="text-2xl font-semibold text-ink tracking-tight leading-[1.2]">
              Practice real engineering delivery.
            </h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              Run 15-day synchronized sprints with role rotation, gated code reviews,
              QA verification, and verifiable proof-of-work credentials.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            <div className="flex items-start gap-2 text-sm text-ink-secondary leading-relaxed">
              <GitPullRequest className="w-4 h-4 shrink-0 mt-0.5 text-accent" />
              <span>Circular peer review ring — S1 → S2 → S3 → S4 → S5 → S1, with strict anti-self-approval</span>
            </div>
            <div className="flex items-start gap-2 text-sm text-ink-secondary leading-relaxed">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-accent" />
              <span>Verified badges and public certificates for resumes and LinkedIn</span>
            </div>
          </div>
        </div>

        <div className="pt-8 border-t border-hairline flex items-center justify-between gap-3 text-[10px] text-ink-faint">
          <span>SprintSim Engineering Simulation Platform</span>
          <span className="tabular-nums">15-Day Synchronized Track</span>
        </div>
      </aside>

      {/* Right panel — sign-in form */}
      <section className="lg:col-span-7 bg-canvas flex flex-col p-8 sm:p-12 xl:p-16">
        <div className="flex items-center justify-end">
          <ThemeToggle />
        </div>

        <div className="w-full max-w-[400px] mx-auto py-8">
          <div className="mb-8">
            <h1 className="text-2xl font-semibold text-ink tracking-tight">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="text-sm text-ink-muted mt-1 leading-relaxed">
              {mode === 'login'
                ? 'Sign in to your SprintSim workspace.'
                : 'Choose Mentor to lead project rooms, or Student to join a squad.'}
            </p>
          </div>

          {error && (
            <div className="mb-6 px-3.5 py-3 rounded-md bg-danger/10 border border-danger/30 text-xs text-danger">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="label">Account role</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['STUDENT', 'MENTOR'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAccountType(type)}
                        className={`px-3 py-2.5 rounded-md text-left transition-all border ${
                          accountType === type
                            ? 'border-accent bg-accent-bg text-accent-ink'
                            : 'border-hairline bg-surface text-ink-muted hover:bg-subtle hover:border-strong'
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {type === 'MENTOR' ? 'Mentor' : 'Student'}
                        </div>
                        <div className="text-[10px] text-ink-muted mt-0.5">
                          {type === 'MENTOR' ? 'Lead squads' : 'Join a squad'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="label">Full name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="input"
                  />
                </div>
              </>
            )}

            <div>
              <label className="label">Work email</label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="input"
              />
            </div>

            <div>
              <label className="label">Password</label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary btn-lg w-full"
            >
              {loading ? 'Signing in...' : mode === 'login' ? 'Sign in' : 'Create account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-8 text-center text-[11px] text-ink-muted">
            {mode === 'login' ? (
              <>
                New here?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('signup'); setError(null); }}
                  className="font-semibold text-accent hover:text-accent-hover underline"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(null); }}
                  className="font-semibold text-accent hover:text-accent-hover underline"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-auto pt-8 text-center text-[10px] text-ink-faint">
          Protected role gates • Peer-reviewed delivery
        </div>
      </section>
    </div>
  );
}
