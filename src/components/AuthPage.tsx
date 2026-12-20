import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Layers } from 'lucide-react';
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
  const [showDemo, setShowDemo] = useState(false);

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
    <div className="min-h-screen bg-canvas flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-[#0F172A] dark:bg-[#F8FAFC] text-white dark:text-[#0F172A] flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </span>
          <span className="text-[15px] font-semibold text-ink tracking-tight">SprintSim</span>
        </div>
        <ThemeToggle />
      </div>

      <main className="flex-1 flex items-center justify-center px-4 pb-16 pt-4">
        <div className="w-full max-w-[420px] bg-surface border border-hairline rounded-xl p-7 shadow-sm">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-ink tracking-tight">
              {mode === 'login' ? 'Sign in to SprintSim' : 'Create your account'}
            </h1>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              {mode === 'login'
                ? 'Enter your Mentor or Student account to open your project room.'
                : 'Choose Mentor to run project rooms, or Student to join a team.'}
            </p>
          </div>

          {/* Clean Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-lg bg-subtle mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                mode === 'login' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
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
              className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                mode === 'signup' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 px-3 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    I am signing up as
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['STUDENT', 'MENTOR'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAccountType(type)}
                        className={`px-3 py-2.5 rounded-lg border text-left transition-colors ${
                          accountType === type
                            ? 'border-[#0F172A] dark:border-[#F8FAFC] bg-subtle text-ink'
                            : 'border-hairline bg-surface text-ink-muted hover:bg-inset'
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {type === 'MENTOR' ? 'Mentor' : 'Student'}
                        </div>
                        <div className="text-[11px] text-ink-muted mt-0.5">
                          {type === 'MENTOR' ? 'Create rooms & assign roles' : 'Join room & ship tasks'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-ink-secondary mb-1.5">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 text-sm border rounded-lg"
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
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-60"
            >
              {loading ? 'Signing in...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Subtle Collapsible Demo Switcher */}
          {demoAccounts.length > 0 && (
            <div className="mt-6 pt-5 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowDemo((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-medium text-ink-muted hover:text-ink transition-colors"
              >
                <span>Try a demo account (Room ACM204)</span>
                {showDemo ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showDemo && (
                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  {demoAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin(acc.id)}
                      className="px-2.5 py-2 rounded-lg border border-hairline bg-inset hover:bg-subtle text-left transition-colors"
                    >
                      <div className="text-xs font-medium text-ink truncate">{acc.name}</div>
                      <div className="text-[11px] text-ink-muted truncate">
                        {acc.account_type === 'MENTOR'
                          ? 'Mentor'
                          : acc.current_role
                          ? ROLE_META[acc.current_role].label
                          : 'Student'}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
