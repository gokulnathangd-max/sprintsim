import { useEffect, useState, type FormEvent } from 'react';
import { Layers, ArrowRight, UserCheck } from 'lucide-react';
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
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Form */}
        <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-lg p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-md bg-[#0F172A] text-white flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </span>
              <div>
                <h1 className="text-lg font-semibold text-[#0F172A] tracking-tight">SprintSim</h1>
                <p className="text-xs text-[#64748B]">Mentor-Led Corporate Engineering Simulation</p>
              </div>
            </div>
            <ThemeToggle />
          </div>

          <div className="flex border-b border-[#E2E8F0] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`pb-2.5 px-1 mr-6 text-sm font-medium border-b-2 transition-colors ${
                mode === 'login'
                  ? 'border-[#0F172A] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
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
              className={`pb-2.5 px-1 text-sm font-medium border-b-2 transition-colors ${
                mode === 'signup'
                  ? 'border-[#0F172A] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 px-3 py-2.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">Account Type</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['STUDENT', 'MENTOR'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setAccountType(type)}
                        className={`px-3 py-2.5 rounded-md border text-left transition-colors ${
                          accountType === type
                            ? 'border-[#0F172A] bg-[#F8FAFC] text-[#0F172A]'
                            : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="text-xs font-semibold">
                          {type === 'MENTOR' ? 'Mentor' : 'Student'}
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
                          {type === 'MENTOR' ? 'Admin / PM / Override' : 'Engineering Team Member'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#334155] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white text-[#0F172A]"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#334155] mb-1.5">
                Work / University Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@sprintsim.io"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white text-[#0F172A]"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-[#334155] mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white text-[#0F172A]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#0F172A] text-white text-sm font-medium hover:bg-[#1E293B] disabled:opacity-60 transition-colors"
            >
              {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In to Workspace' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Right column: Seeded Demo Workspace Switcher */}
        <div className="lg:col-span-6 bg-white border border-[#E2E8F0] rounded-lg p-8">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">Pre-Seeded 15-Day Sprint Sandbox</h2>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569] tabular-nums">
              Room ACM204
            </span>
          </div>
          <p className="text-xs text-[#64748B] leading-relaxed mb-5">
            Explore the active <strong className="text-[#0F172A] font-medium">Acme Billing Portal — Payments v2</strong> room immediately. All role gates, QA rejections, stuck tickets, and rotations are live. Password for all seeded accounts: <code className="px-1 py-0.5 bg-[#F1F5F9] rounded text-[#0F172A]">Password123!</code>
          </p>

          <div className="space-y-2">
            {demoAccounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin(acc.id)}
                className="w-full flex items-center justify-between p-3 rounded-md border border-[#E2E8F0] hover:border-[#94A3B8] hover:bg-[#F8FAFC] transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-md bg-[#F1F5F9] text-[#0F172A] flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">{acc.name}</div>
                    <div className="text-[11px] text-[#64748B] truncate">{acc.email}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      acc.account_type === 'MENTOR'
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#EFF6FF] text-[#1D4ED8]'
                    }`}
                  >
                    {acc.account_type === 'MENTOR'
                      ? 'Mentor'
                      : acc.current_role
                      ? ROLE_META[acc.current_role].label
                      : 'Student'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
