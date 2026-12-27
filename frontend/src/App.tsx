import React from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { WorkspaceProvider } from './context/WorkspaceContext'
import { AppShell } from './layouts/AppShell'
import { LandingPage } from './pages/LandingPage'
import { GuidedExperiencePage } from './pages/GuidedExperiencePage'
import { LoginPage } from './pages/LoginPage'
import { OverviewPage } from './pages/OverviewPage'
import { TreasuryWorkspacePage } from './pages/TreasuryWorkspacePage'
import { RiskWorkspacePage } from './pages/RiskWorkspacePage'
import { ScenarioLabPage } from './pages/ScenarioLabPage'
import { IntelligencePage } from './pages/IntelligencePage'
import { GovernancePage } from './pages/GovernancePage'
import { SettingsPage } from './pages/SettingsPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

const AppRoutes: React.FC = () => {
  const { isAuthenticated, loading } = useAuth()
  const navigate = useNavigate()

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center">
        <div className="text-sm text-[var(--text-muted)] animate-pulse">Loading TREZORA…</div>
      </div>
    )
  }

  return (
    <Routes>
      <Route
        path="/explore/guided"
        element={
          <GuidedExperiencePage
            onExitHome={() => navigate(isAuthenticated ? '/' : '/landing')}
            onOpenWorkspace={() => navigate(isAuthenticated ? '/' : '/login')}
          />
        }
      />
      <Route
        path="/landing"
        element={
          <LandingPage
            onEnterApp={() => navigate(isAuthenticated ? '/' : '/login')}
            onStartGuided={() => navigate('/explore/guided')}
          />
        }
      />
      {!isAuthenticated ? (
        <>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="*"
            element={
              <LandingPage
                onEnterApp={() => navigate('/login')}
                onStartGuided={() => navigate('/explore/guided')}
              />
            }
          />
        </>
      ) : (
        <>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route element={<AppShell />}>
            {/* Canonical 6-item Competition Prototype Hierarchy */}
            <Route path="/" element={<OverviewPage />} />
            <Route path="/treasury" element={<TreasuryWorkspacePage />} />
            <Route path="/risk" element={<RiskWorkspacePage />} />
            <Route path="/scenarios" element={<ScenarioLabPage />} />
            <Route path="/intelligence" element={<IntelligencePage />} />
            <Route path="/decisions" element={<GovernancePage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Backwards-compatible redirects (no duplicate UI) */}
            <Route path="/liquidity" element={<Navigate to="/treasury?tab=liquidity" replace />} />
            <Route path="/entities" element={<Navigate to="/treasury?tab=entities" replace />} />
            <Route path="/funding" element={<Navigate to="/treasury?tab=funding" replace />} />
            <Route path="/fx" element={<Navigate to="/risk" replace />} />
            <Route path="/global-treasury" element={<Navigate to="/treasury?tab=entities" replace />} />
            <Route path="/data-import" element={<Navigate to="/treasury" replace />} />
            <Route path="/impact" element={<Navigate to="/treasury?tab=funding" replace />} />
            <Route path="/ai" element={<Navigate to="/intelligence" replace />} />
            <Route path="/agents" element={<Navigate to="/intelligence" replace />} />
            <Route path="/copilot" element={<Navigate to="/intelligence" replace />} />
            <Route path="/governance" element={<Navigate to="/decisions" replace />} />
            <Route path="/approvals" element={<Navigate to="/decisions?tab=approvals" replace />} />
            <Route path="/compliance" element={<Navigate to="/decisions?tab=policies" replace />} />
            <Route path="/audit" element={<Navigate to="/decisions?tab=audit" replace />} />
            <Route path="/reports" element={<Navigate to="/decisions?tab=reports" replace />} />
            <Route path="/architecture" element={<Navigate to="/" replace />} />
          </Route>
        </>
      )}
    </Routes>
  )
}

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <WorkspaceProvider>
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <AppRoutes />
            </BrowserRouter>
          </WorkspaceProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
