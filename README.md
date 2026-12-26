# TREZORA AI

**Autonomous Intelligence for Global Treasury.**

TREZORA AI is an enterprise-grade corporate treasury intelligence prototype built for the GIFT City Fintech Hackathon. It runs as a single-process **Node.js 22 + Express 4 + React 18 / Vite 6** application combining **strictly deterministic `ROUND_HALF_UP` financial engineering**, **GIFT-IFSC GRCTC regulatory guardrails**, a **30-day FX-hedged funding optimizer**, a **self-correcting 9-agent SSE pipeline**, **RBAC human approval gates with ISO 20022 (`pacs.008`) FCSS previews**, and **optional live Gemini narrative synthesis with automatic `deterministic_fallback`**.

> **Important Safety Notice:** All data in this prototype is **synthetic demonstration data** generated from a deterministic seed (`20260401`) stored in memory (`server/store.ts`, resettable via `POST /api/demo/reset`). FX spot and forward swap rates are illustrative synthetic inputs (NOT live market quotes). Regulatory rules and internal policies are synthetic demonstration guardrails (NOT certified legal advice). Zero live bank transfers, ISO 20022 messages, or FX trades are executed.

---

## Key Capabilities

- **Global Treasury & Liquidity Intelligence (`OverviewPage`, `LiquidityPage`):** Real-time visibility into `$26.0M` global cash, `$23.0M` 30-day obligations, `$3.0M` net surplus, and daily 7/30/90-day forecasts flagging the US subsidiary Day 5 reserve breach and `$3.5M` funding shortfall.
- **GIFT City (GIFT-IFSC GRCTC) Guardrails:** Enforces `REG-GRCTC-001` (Aurelia Treasury IFSC hub / IBU multi-currency header `GIFT-IBU-HDR-USD-0001`), `REG-FEMA-002` (blocks direct onshore IN / INR cash from funding offshore USD deficits), and `REG-SNRR-003` (tracks the INR 18.5M / ~$220K eq. onshore SNRR 30-working-day sweep alert at Working Day 26 of 30).
- **3-Strategy FX-Hedged Funding Optimizer (`FundingPage`):** Deterministic ACT/365 solver comparing:
  1. **External USD Bank Only:** `$21,886.99` (`$0` FX exposure, high cost)
  2. **Unhedged Intercompany Pool (`$2.0M SG + $1.5M UK`):** `$16,613.02` (`$3.5M` open FX risk)
  3. **Hedged Intercompany Pool (`$2.0M SG + $1.5M UK + 30d FX Swaps`):** `$18,154.12` all-in (`$3,732.87` net risk-adjusted savings vs bank, `$0` net FX exposure)
- **Basket-Matched FX Stress Testing (`FXPage`):** Compares unhedged cross-currency P&L impact on the exact active funding basket (`$2.0M SGD + $1.5M GBP`) against locked 30-day FX forward hedges (`$0.00` FX P&L variance).
- **AI Hallucination Shield (`FundingPage`):** Interactive `Simulate AI Hallucination / Tamper` toggle beside the verification badge calls `POST /api/funding/verify-demo-tamper`, catches the doctored `reported_total_cost_usd` (`-$5,000.00` delta), locks `Submit for Human Approval`, and restores the verified plan in one click.
- **Self-Correcting 9-Agent SSE Pipeline (`IntelligencePage`):** Streams real backend tool executions over SSE (`POST /api/agents/investigate/stream`) with an explicit **Policy Intercepted → Re-Planned** loop: Candidate Plan v1 (`$2.5M IC_SG + $1.0M IC_UK + IC_IN INR`) is blocked by `POL-IC-001` & `REG-FEMA-002` and automatically re-planned to compliant, 100% FX-hedged Candidate Plan v2 (`$2.0M IC_SG + $1.5M IC_UK + 30d FX swaps`), complete with an expandable before/after diff.
- **Optional Live Gemini Narrative Layer (`server/llm.ts`):** Uses `@google/genai` server-side strictly to polish executive briefs and Copilot answers from verified deterministic JSON. Enforces a 6-second timeout and automatically reverts to `deterministic_fallback (offline-safe)` if `GEMINI_API_KEY` / `GOOGLE_API_KEY` is unset, invalid, or unreachable. **Never performs arithmetic or overrides policies.**
- **Governance, Live RBAC Switcher & ISO 20022 Preview (`AppShell`, `GovernancePage`, `ApprovalsPage`):** Compact 1-click header role switcher (`POST /api/auth/demo-switch`) for live segregation-of-duties demos (`403` inline `POL-APR-004` banner on self-approval or admin sign-off `>$1M`). Approved plans generate read-only ISO 20022 `pacs.008.001.10` FCSS settlement previews (`GET /api/approvals/:id/iso20022`).

---

## Quick Start

```bash
npm install
npm run dev
```

- **App & API Server:** `http://localhost:3000` (Express mounts Vite middleware in dev and serves `dist/` in production).
- **Type-check Frontend:** `npm run lint`
- **Production Build:** `npm run build`
- **Start Production Server:** `npm start`

### Optional Environment Variables (`.env.example`)

- `GEMINI_API_KEY` (optional) — enables server-side `live_gemini` narrative synthesis; unset defaults cleanly to `deterministic_fallback (offline-safe)`.
- `GEMINI_MODEL` (optional, default `gemini-3.6-flash`) — Gemini model name used for narrative polishing.
- `LLM_TIMEOUT_SECONDS` (optional, default `6`) — hard timeout before automatic fallback.

### Demo Users (1-Click Role Switcher in Top Bar)

Default password for `POST /api/auth/login` is `demo1234`:
- `manager@trezora.demo` — Priya Nair (`treasury_manager` — can run & submit)
- `admin@trezora.demo` — Arjun Mehta (`administrator` — blocked `>$1M`)
- `approver@trezora.demo` — Elena Rostova (`approver` — can approve `>$1M`)
- `analyst@trezora.demo` — David Chen (`treasury_analyst`)
- `viewer@trezora.demo` — Liam Brooks (`viewer` — read-only)
