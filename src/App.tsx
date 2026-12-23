import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from './api';
import { AuthPage } from './components/AuthPage';
import { BadgeVerifyPage } from './components/BadgeVerifyPage';
import { GuidedRoomPage } from './components/GuidedRoomPage';
import { LearningPathsPage } from './components/LearningPathsPage';
import { MentorDashboard } from './components/MentorDashboard';
import { Navbar } from './components/Navbar';
import { PublicProfilePage } from './components/PublicProfilePage';
import { RoomView } from './components/RoomView';
import { StudentDashboard } from './components/StudentDashboard';
import { TicketWorkspacePage } from './components/TicketWorkspacePage';
import { ThemeProvider } from './theme';
import type { User } from './types';
import { VirtualLabView } from './components/VirtualLabView';

function AppShell() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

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
            <div className="min-h-screen bg-canvas flex flex-col lg:flex-row">
              <Navbar user={user} onLogout={handleLogout} />
              <main className="flex-1 min-w-0">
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
                  <Route path="/lab" element={<VirtualLabView roomId="1" activeWaveNumber={1} user={user} />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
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
