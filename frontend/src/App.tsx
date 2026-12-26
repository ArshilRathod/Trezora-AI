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
import { LiquidityPage } from './pages/LiquidityPage'
import { FundingPage } from './pages/FundingPage'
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
            <Route path="/" element={<OverviewPage />} />
            <Route path="/liquidity" element={<LiquidityPage />} />
            <Route path="/fx" element={<Navigate to="/liquidity?tab=fx" replace />} />
            <Route path="/global-treasury" element={<Navigate to="/liquidity" replace />} />
            <Route path="/data-import" element={<Navigate to="/liquidity" replace />} />
            <Route path="/funding" element={<FundingPage />} />
            <Route path="/scenarios" element={<Navigate to="/funding?tab=scenarios" replace />} />
            <Route path="/impact" element={<Navigate to="/funding" replace />} />
            <Route path="/intelligence" element={<IntelligencePage />} />
            <Route path="/ai" element={<Navigate to="/intelligence" replace />} />
            <Route path="/agents" element={<Navigate to="/intelligence" replace />} />
            <Route path="/copilot" element={<Navigate to="/intelligence" replace />} />
            <Route path="/governance" element={<GovernancePage />} />
            <Route path="/approvals" element={<Navigate to="/governance?tab=approvals" replace />} />
            <Route path="/compliance" element={<Navigate to="/governance?tab=policies" replace />} />
            <Route path="/audit" element={<Navigate to="/governance?tab=audit" replace />} />
            <Route path="/reports" element={<Navigate to="/governance?tab=audit" replace />} />
            <Route path="/architecture" element={<Navigate to="/" replace />} />
            <Route path="/settings" element={<SettingsPage />} />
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
