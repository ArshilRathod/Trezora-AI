import React, { createContext, useContext, useState } from 'react'

export interface WorkspaceContextValue {
  entityCode: string
  setEntityCode: (code: string) => void
  reportingCurrency: string
  setReportingCurrency: (ccy: string) => void
  reportingDate: string
  setReportingDate: (date: string) => void
  aiDrawerOpen: boolean
  setAiDrawerOpen: (open: boolean) => void
  liveFeedOpen: boolean
  setLiveFeedOpen: (open: boolean) => void
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  entityCode: '',
  setEntityCode: () => {},
  reportingCurrency: 'USD',
  setReportingCurrency: () => {},
  reportingDate: '2026-04-01',
  setReportingDate: () => {},
  aiDrawerOpen: false,
  setAiDrawerOpen: () => {},
  liveFeedOpen: false,
  setLiveFeedOpen: () => {},
})

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [entityCode, setEntityCode] = useState('')
  const [reportingCurrency, setReportingCurrency] = useState('USD')
  const [reportingDate, setReportingDate] = useState('2026-04-01')
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false)
  const [liveFeedOpen, setLiveFeedOpen] = useState(false)

  return (
    <WorkspaceContext.Provider
      value={{
        entityCode,
        setEntityCode,
        reportingCurrency,
        setReportingCurrency,
        reportingDate,
        setReportingDate,
        aiDrawerOpen,
        setAiDrawerOpen,
        liveFeedOpen,
        setLiveFeedOpen,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  )
}

export const useWorkspace = () => useContext(WorkspaceContext)
