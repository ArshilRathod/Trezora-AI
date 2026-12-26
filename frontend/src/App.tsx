import React, { useState } from 'react'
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
import { FXPage } from './pages/FXPage'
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
  const [showLogin, setShowLogin] = useState(false)

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center">
        <div className="text-sm text-ink-muted animate-pulse">Loading TREZORA AI…</div>
      </div>
    )
  }

  return (
    <Routes>
      <Route
        path="/explore/guided"
        element={
          <GuidedExperiencePage
            onExitHome={() => {
              setShowLogin(false)
              navigate('/')
            }}
            onOpenWorkspace={() => {
              setShowLogin(true)
              navigate('/')
            }}
          />
        }
      />
      {!isAuthenticated ? (
        <Route
          path="*"
          element={
            showLogin ? (
              <LoginPage />
            ) : (
              <LandingPage
                onEnterApp={() => setShowLogin(true)}
                onStartGuided={() => navigate('/explore/guided')}
              />
            )
          }
        />
      ) : (
        <Route element={<AppShell />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/liquidity" element={<LiquidityPage />} />
          <Route path="/global-treasury" element={<Navigate to="/liquidity" replace />} />
          <Route path="/funding" element={<FundingPage />} />
          <Route path="/fx" element={<FXPage />} />
          <Route path="/scenarios" element={<ScenarioLabPage />} />
          <Route path="/intelligence" element={<IntelligencePage />} />
          <Route path="/ai" element={<Navigate to="/intelligence" replace />} />
          <Route path="/agents" element={<Navigate to="/intelligence" replace />} />
          <Route path="/copilot" element={<Navigate to="/intelligence" replace />} />
          <Route path="/governance" element={<GovernancePage />} />
          <Route path="/approvals" element={<Navigate to="/governance" replace />} />
          <Route path="/audit" element={<Navigate to="/governance" replace />} />
          <Route path="/compliance" element={<Navigate to="/governance" replace />} />
          <Route path="/reports" element={<Navigate to="/governance" replace />} />
          <Route path="/impact" element={<Navigate to="/funding" replace />} />
          <Route path="/architecture" element={<Navigate to="/" replace />} />
          <Route path="/data-import" element={<Navigate to="/liquidity" replace />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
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
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </WorkspaceProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

export default App
