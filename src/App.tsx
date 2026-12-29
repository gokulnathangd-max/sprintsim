import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { api } from './api';
import { AuthPage } from './components/AuthPage';
import { BadgeVerifyPage } from './components/BadgeVerifyPage';
import { CommandPalette } from './components/CommandPalette';
import { GuidedRoomPage } from './components/GuidedRoomPage';
import { LearningPathsPage } from './components/LearningPathsPage';
import { MentorDashboard } from './components/MentorDashboard';
import { PageTransitionWrapper } from './components/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { PublicProfilePage } from './components/PublicProfilePage';
import { RoomView } from './components/RoomView';
import { StudentDashboard } from './components/StudentDashboard';
import { TicketWorkspacePage } from './components/TicketWorkspacePage';
import { ThemeProvider } from './theme';
import type { User } from './types';
import { VirtualLabView } from './components/VirtualLabView';

function LabRouteWrapper({ user }: { user: User }) {
  const { roomId: routeRoomId, dayNumber: routeDayNumber } = useParams<{ roomId?: string; dayNumber?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const explicitRoomId = routeRoomId || searchParams.get('roomId') || '';
  const dayNum = Number(routeDayNumber || searchParams.get('day') || searchParams.get('dayNumber') || '1') || 1;
  const [resolvedRoomId, setResolvedRoomId] = useState<string>(explicitRoomId);
  const [resolving, setResolving] = useState<boolean>(!explicitRoomId);

  useEffect(() => {
    if (explicitRoomId) {
      setResolvedRoomId(explicitRoomId);
      setResolving(false);
      return;
    }
    let active = true;
    api.rooms
      .list()
      .then((res) => {
        if (!active) return;
        const firstId = res.rooms?.[0]?.id || '';
        setResolvedRoomId(firstId);
        if (firstId) {
          navigate(`/rooms/${encodeURIComponent(firstId)}/lab/${dayNum}`, { replace: true });
        }
      })
      .catch(() => {
        if (active) setResolvedRoomId('');
      })
      .finally(() => {
        if (active) setResolving(false);
      });
    return () => {
      active = false;
    };
  }, [explicitRoomId, dayNum, navigate]);

  if (resolving) {
    return (
      <div className="h-screen w-screen bg-[#1e1e1e] text-[#e4e4e7] flex items-center justify-center text-xs font-mono">
        Loading Virtual Lab...
      </div>
    );
  }

  if (!resolvedRoomId) {
    return (
      <div className="h-screen w-screen bg-[#1e1e1e] text-[#e4e4e7] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-sm font-semibold">No active SprintSim room found</div>
        <p className="text-xs text-[#94a3b8]">Join or create a project room from the dashboard before opening the Virtual Lab.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-3 py-1.5 rounded bg-[#2563EB] hover:bg-[#1d4ed8] text-white text-xs font-medium"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  return <VirtualLabView roomId={resolvedRoomId} activeWaveNumber={dayNum} user={user} />;
}

function AppShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const isFullScreenLab = pathname === '/lab' || /^\/rooms\/[^/]+\/lab\/\d+/.test(pathname);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshUser = useCallback(() => {
    api.auth
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  async function handleLogout() {
    await api.auth.logout();
    setUser(null);
    navigate('/');
  }

  return (
    <Routes>
      <Route path="/verify/:verificationId" element={<BadgeVerifyPage />} />
      <Route path="/profile/:userId" element={<PublicProfilePage />} />

      <Route
        path="*"
        element={
          checkingAuth ? (
            <div className="min-h-screen bg-canvas flex items-center justify-center text-sm text-ink-muted">
              Loading SprintSim...
            </div>
          ) : !user ? (
            <AuthPage onAuthenticated={setUser} />
          ) : (
            <div className={isFullScreenLab ? 'w-screen h-screen overflow-hidden bg-[#0D1117]' : 'min-h-screen bg-canvas flex flex-col lg:flex-row'}>
              {!isFullScreenLab && (
                <Navbar
                  user={user}
                  onLogout={handleLogout}
                  onOpenCommandPalette={() => setPaletteOpen(true)}
                />
              )}
              <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
              <main className={isFullScreenLab ? 'w-full h-full' : 'flex-1 min-w-0'}>
                <PageTransitionWrapper routeKey={isFullScreenLab ? 'lab' : pathname} className="h-full">
                <Routes>
                  <Route
                    path="/"
                    element={
                      user.accountType === 'MENTOR' ? (
                        <MentorDashboard user={user} />
                      ) : (
                        <StudentDashboard user={user} />
                      )
                    }
                  />
                  <Route path="/paths" element={<LearningPathsPage />} />
                  <Route
                    path="/guided-rooms/:guidedRoomId"
                    element={<GuidedRoomPage onProgressUpdated={refreshUser} />}
                  />
                  <Route path="/rooms/:roomId" element={<RoomView user={user} />} />
                  <Route
                    path="/rooms/:roomId/tickets/:ticketId/workspace"
                    element={<TicketWorkspacePage user={user} />}
                  />
                  <Route path="/rooms/:roomId/lab/:dayNumber" element={<LabRouteWrapper user={user} />} />
                  <Route path="/lab" element={<LabRouteWrapper user={user} />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                </PageTransitionWrapper>
              </main>
            </div>
          )
        }
      />
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
