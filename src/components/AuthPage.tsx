import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Layers, Terminal } from 'lucide-react';
import { api } from '../api';
import { ROLE_META } from '../constants';
import { ThemeToggle } from '../theme';
import type { AccountType, DemoAccount, User } from '../types';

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
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    api.auth
      .demoAccounts()
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => {});
  }, []);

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

  async function handleDemoLogin(userId: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await api.auth.demoLogin(userId);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas swiss-grid-bg flex flex-col">
      {/* Top Architectural Bar */}
      <header className="border-b border-hairline bg-surface">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-[4px] bg-[#111315] dark:bg-[#F3F4F6] text-white dark:text-[#0E1013] flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-ink">SprintSim</span>
            <span className="hidden sm:inline-block font-mono text-[11px] text-ink-faint border-l border-hairline pl-3">
              CORPORATE ENGINEERING SIMULATION // REV 2.4
            </span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Split Editorial Frame */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-5xl w-full bg-surface border border-hairline rounded-[4px] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Pane: Workspace Authentication */}
          <div className="lg:col-span-6 p-8 sm:p-10 border-b lg:border-b-0 lg:border-r border-hairline">
            <div className="font-mono text-[11px] uppercase tracking-widest text-ink-faint mb-2">
              01 // Workspace Access
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              Enter your engineering desk.
            </h1>
            <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
              Ship production features inside role-gated squads or train through self-paced incident rooms.
            </p>

            <div className="flex border-b border-hairline mt-7 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`pb-2.5 mr-6 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors ${
                  mode === 'login'
                    ? 'border-ink text-ink font-semibold'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`pb-2.5 text-xs font-mono uppercase tracking-wider border-b-2 transition-colors ${
                  mode === 'signup'
                    ? 'border-ink text-ink font-semibold'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="mb-4 px-3 py-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div>
                    <label className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1.5">
                      Seat Classification
                    </label>
                    <div className="grid grid-cols-2 border border-hairline rounded-[4px] overflow-hidden divide-x divide-hairline">
                      {(['STUDENT', 'MENTOR'] as const).map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setAccountType(type)}
                          className={`px-3 py-2.5 text-left transition-colors ${
                            accountType === type ? 'bg-subtle text-ink' : 'bg-surface text-ink-muted hover:bg-inset'
                          }`}
                        >
                          <div className="text-xs font-semibold">
                            {type === 'MENTOR' ? 'Mentor' : 'Student'}
                          </div>
                          <div className="text-[11px] text-ink-muted mt-0.5">
                            {type === 'MENTOR' ? 'PM / Tech Lead Override' : 'Squad Engineer'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="auth-name" className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jordan Taylor"
                      className="w-full px-3 py-2 text-sm border rounded-[4px]"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1.5">
                  Corporate / University Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@sprintsim.io"
                  className="w-full px-3 py-2 text-sm border rounded-[4px]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-1.5">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm border rounded-[4px]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[4px] text-xs font-semibold uppercase tracking-wider font-mono disabled:opacity-60"
              >
                {loading ? 'Authenticating...' : mode === 'login' ? 'Enter Workspace' : 'Provision Account'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {/* Right Pane: Sandbox Cohort Seat Roster */}
          <div className="lg:col-span-6 bg-inset flex flex-col justify-between">
            <div className="p-8 sm:p-10">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-mono text-[11px] uppercase tracking-widest text-ink-faint">
                  02 // Sandbox Roster
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-[3px] border border-hairline bg-surface text-ink tabular-nums">
                  COHORT ACM204
                </span>
              </div>
              <h2 className="text-base font-semibold text-ink">Acme Billing Portal — Payments v2</h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Select any pre-seeded engineering seat below to inspect live role gates, QA bug rejections, and role rotation history immediately.
              </p>

              {/* Roster Table */}
              <div className="mt-6 border border-hairline rounded-[4px] bg-surface divide-y divide-hairline overflow-hidden">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoLogin(acc.id)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-subtle transition-colors text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">{acc.name}</div>
                      <div className="text-[11px] font-mono text-ink-muted truncate">{acc.email}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-[3px] text-[10px] font-mono uppercase tracking-wider border ${
                          acc.account_type === 'MENTOR'
                            ? 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#0E1013] border-transparent'
                            : 'bg-inset text-ink border-hairline'
                        }`}
                      >
                        {acc.account_type === 'MENTOR'
                          ? 'Mentor'
                          : acc.current_role
                          ? ROLE_META[acc.current_role].shortLabel
                          : 'Intern'}
                      </span>
                      <ArrowRight className="w-3 h-3 text-ink-faint" />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="px-8 py-4 border-t border-hairline bg-surface flex items-center justify-between text-[11px] font-mono text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                DEMO PASS: Password123!
              </span>
              <span>DAY 08 / 15</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
