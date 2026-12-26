# TREZORA AI System Architecture

Single-process **Node.js 22 + Express 4 + React 18 / Vite 6** application running on port `3000`. In development, `tsx server.ts` mounts Vite middleware; in production, `node server.ts` serves the compiled frontend bundle alongside `/api/*`.

## Core Layers

- **Frontend (`frontend/src/`):** React 18, TypeScript, Vite 6, Tailwind CSS, TanStack Query, React Router, Recharts, Lucide React.
  - Active routes (`frontend/src/App.tsx`): `OverviewPage` (`/`), `LiquidityPage` (`/liquidity`), `FundingPage` (`/funding`), `FXPage` (`/fx`), `ScenarioLabPage` (`/scenarios`), `IntelligencePage` (`/intelligence`), `GovernancePage` (`/governance` hosting `ApprovalsPage` + `AuditTrailPage`), `SettingsPage` (`/settings`), plus `LandingPage`, `LoginPage`, and `GuidedExperiencePage`.
  - Global `AppShell` provides the 1-click Header Role Switcher wired to `POST /api/auth/demo-switch` (updates JWT + invalidates approval/audit queries without reloading or losing workspace state).
- **API & Auth Server (`server.ts`, `server/security.ts`):** Express 4 REST + SSE endpoints with JWT authentication and strict RBAC enforcement (`403` on self-approval, `403` for `administrator` on plans `>$1M`, `approver`-only sign-off `>$1M`).
- **In-Memory Deterministic Store (`server/store.ts`):** Seeded (`20260401`, base date `2026-04-01`) synthetic store with zero external database dependency and instant reset via `POST /api/demo/reset`. Stores legal entities, cash flows, funding sources (with 30-day FX forward swap rates), GIFT-IFSC / FEMA policies, the high-priority SNRR 30-working-day sweep alert, investigations, funding plans, approvals, and append-only audit logs.
- **Financial & Compliance Engine (`server/money.ts`, `server/engines.ts`):**
  - Strictly deterministic `ROUND_HALF_UP` arithmetic (`server/money.ts`) for balances, 7/30/90-day cash forecasts, ACT/365 simple interest, fees, and 30-day FX forward/swap hedge costs (`USD/SGD` 45 bps ann., `USD/GBP` 65 bps ann.).
  - 3-strategy optimizer comparison (`External Bank Only` vs `Unhedged IC Pool` vs `100% FX-Hedged IC Pool`) and 7-check independent plan verifier powering the **AI Hallucination Shield** (`POST /api/funding/verify-demo-tamper`).
  - Basket-matched FX stress tester comparing unhedged P&L impact on the exact active funding basket (`$2.0M SGD + $1.5M GBP`) against locked forward hedges (`$0.00` FX P&L variance).
  - Compliance evaluator validating internal treasury policies (`POL-IC-001` through `POL-LMT-006`) alongside GIFT City guardrails (`REG-GRCTC-001`, `REG-FEMA-002`, `REG-SNRR-003`).
- **Self-Correcting 9-Agent SSE Pipeline (`server/engines.ts` → `/api/agents/investigate/stream`):**
  - Streams structured SSE events (`investigation_started`, `agent_started`, `tool_started`, `tool_completed`, `agent_completed`, `policy_intervention`, `investigation_completed`, `complete`).
  - Executes an explicit deterministic self-correction cycle: Optimization Agent drafts unconstrained Candidate Plan v1 (`$2.5M IC_SG + $1.0M IC_UK` + `IC_IN` INR candidate) → Compliance Agent intercepts breaches (`POL-IC-001`, `REG-FEMA-002`, `REG-GRCTC-001`) and emits `policy_intervention` → Treasury Manager dispatches constrained replan → Optimization Agent emits compliant, 100% FX-hedged Candidate Plan v2 (`$2.0M IC_SG + $1.5M IC_UK + 30d FX swaps`) → Compliance, Verification (7/7 checks), and Reporting complete the brief.
- **ISO 20022 Settlement Preview (`server/iso20022.ts`):** Builds read-only `pacs.008.001.10` XML and JSON previews (`GET /api/approvals/:id/iso20022`) tagged with settlement rails (`GIFT-IFSC FCSS ~6s` vs `SWIFT T+1/T+2`) and SHA-256 audit signature digests.
- **Optional Live Gemini Narrative Layer (`server/llm.ts`):**
  - Server-side `@google/genai` integration (`ai.interactions.create` with `store: false`) exposing `synthesizeCopilotAnswer()` and `generateExecutiveBrief()`.
  - Strictly decoupled from computation: receives pre-computed deterministic JSON outputs only and never alters numbers, allocations, or policy statuses.
  - Enforces a 6-second timeout (`LLM_TIMEOUT_SECONDS`) and silently falls back to `deterministic_fallback (offline-safe)` if `GEMINI_API_KEY` / `GOOGLE_API_KEY` is unset, invalid, or unreachable.
  - Runtime status is reported live via `GET /api/health`, `GET /api/agents/status`, and `SettingsPage` as either `live_gemini (<model>)` or `deterministic_fallback (offline-safe)`.
