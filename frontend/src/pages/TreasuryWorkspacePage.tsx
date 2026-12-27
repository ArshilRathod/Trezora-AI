import React from 'react'
import { useSearchParams } from 'react-router-dom'
import { SegmentedTabs } from '../components/ui'
import { LiquidityPage } from './LiquidityPage'
import { EntitiesPage } from './EntitiesPage'
import { FundingPage } from './FundingPage'
import { DebtPortfolioView } from '../components/DebtPortfolioView'

export type TreasuryTab = 'liquidity' | 'entities' | 'funding' | 'debt'

const normalizeTab = (raw: string | null, fallback: TreasuryTab): TreasuryTab => {
  if (raw === 'entities' || raw === 'funding' || raw === 'debt' || raw === 'liquidity') return raw
  return fallback
}

export const TreasuryWorkspacePage: React.FC<{ initialTab?: TreasuryTab }> = ({
  initialTab = 'liquidity',
}) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = normalizeTab(searchParams.get('tab'), initialTab)

  const setTab = (next: string) => {
    const params = new URLSearchParams(searchParams)
    params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <SegmentedTabs
        tabs={[
          { id: 'liquidity', label: 'Liquidity & Forecast' },
          { id: 'entities', label: 'Entities & Accounts' },
          { id: 'funding', label: 'Funding Optimizer' },
          { id: 'debt', label: 'Debt & Maturity' },
        ]}
        activeTab={activeTab}
        onChange={setTab}
      />

      {activeTab === 'liquidity' && <LiquidityPage />}
      {activeTab === 'entities' && <EntitiesPage />}
      {activeTab === 'funding' && <FundingPage embedded />}
      {activeTab === 'debt' && <DebtPortfolioView />}
    </div>
  )
}
