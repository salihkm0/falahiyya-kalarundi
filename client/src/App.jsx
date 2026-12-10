import React, { Suspense, lazy, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { clearAuth, getStoredUser } from './api';
import { SkeletonCards } from './components/Skeleton';

const ResultsPage = lazy(() => import('./pages/ResultsPage'));
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage'));
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));

function PageFallback() {
  return (
    <div style={{ padding: '1.5rem', maxWidth: '900px', margin: '0 auto' }}>
      <SkeletonCards count={3} />
    </div>
  );
}

function AppShell({ user, setUser, onLogout }) {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin') && location.pathname !== '/admin/login';

  if (isAdminRoute) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route
            path="/admin"
            element={
              user ? (
                <AdminDashboardPage user={user} onLogout={onLogout} />
              ) : (
                <Navigate to="/admin/login" replace />
              )
            }
          />
        </Routes>
      </Suspense>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <div className="brand-badge">F</div>
            <div>
              <div className="brand-title">Al Madrasathul Falahiyya</div>
              <div className="brand-sub">Official Examination Results</div>
            </div>
          </NavLink>

          <nav aria-label="Primary navigation" className="nav-links">
            <NavLink to="/" end className="nav-link">
              Exam Results
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="main-content">
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<ResultsPage />} />
            <Route path="/results" element={<ResultsPage />} />
            <Route
              path="/admin/login"
              element={
                user ? <Navigate to="/admin" replace /> : <AdminLoginPage onLogin={setUser} />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => getStoredUser());

  function handleLogout() {
    clearAuth();
    setUser(null);
  }

  return (
    <BrowserRouter>
      <AppShell user={user} setUser={setUser} onLogout={handleLogout} />
    </BrowserRouter>
  );
}
