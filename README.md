# Trezora

A corporate treasury and liquidity demo built around GIFT City (GIFT-IFSC GRCTC).

The idea is simple: global cash often looks fine on paper while one subsidiary is about to run dry. In this demo, the group holds `$26.0M` across six entities, but the US entity hits a minimum-reserve breach on Day 5 and needs `$3.5M`. Trezora finds the cheapest compliant way to fund it, locks in 30-day FX hedges, sweeps leftover offshore cash into short-term yield, checks every rule before anything moves, and sends the final plan through role-based human approval.

All numbers, FX quotes, policy rules, and bank messages are **synthetic demo data** seeded in memory (`DEMO_SEED=20260401` in `server/store.ts`). No real bank transfers, FX trades, or ISO 20022 dispatches happen.

---

## Why I built it this way

I wanted to make sure the AI never does financial math. Every balance, ACT/365 interest calculation, FX hedge cost, yield sweep, and policy check runs inside plain deterministic TypeScript (`server/engines.ts`, `server/money.ts`) using `ROUND_HALF_UP`.

When `GEMINI_API_KEY` is configured, Gemini only writes narrative summaries on top of already-verified JSON. If the key is missing, invalid, or slow (6-second timeout), it falls back cleanly to deterministic output without breaking the demo.

---

## What's inside

- **Global Liquidity & Forecasting** — Consolidated `$26.0M` cash vs. `$23.0M` 30-day obligations (`$3.0M` net surplus), daily 7/30/90-day curves, entity reserve health bars, currency allocation, and a 7-day cash event feed highlighting the US Day 5 breach.
- **Live ISO 20022 `camt.054` Feed** — A slide-over drawer where you can inject one-click bank events (`US_CUSTOMS_DEBIT`, `SG_POOL_FREEZE`, `EU_RECEIVABLE_CREDIT`) or paste custom `camt.054` XML. Everything recalculates across liquidity, funding, sweep, and the audit log. Custom XML is capped at 50 KB and blocks `DOCTYPE`/external entity declarations.
- **3-Strategy Funding Optimizer (ACT/365)** — Compares external USD bank funding (`$21,886.99`), unhedged intercompany pooling (`$16,613.02`, `$3.5M` open FX risk), and hedged intercompany pooling using `$2.0M SG + $1.5M UK + 30d FX swaps` (`$18,154.12` all-in, saving `$3,732.87` vs. bank with `$0` net FX exposure).
- **Idle Cash Yield Sweeper** — Takes post-funding offshore surplus (excluding `IN` under FEMA rules and avoiding double-counting active intercompany loans) and deploys it into GIFT-IFSC IBU 30-day term deposits (`4.85%`) and overnight MMF (`4.50%`). At baseline, `$4.25M` deploys for `$16,006.85` in 30-day yield, bringing combined Net 30d Benefit to `$19,739.72`.
- **FX Stress Testing** — Basket-matched stress testing on the active `$2.0M SGD + $1.5M GBP` funding mix, comparing unhedged variance against locked 30-day forward hedges.
- **GIFT-IFSC Rules & 2026 Precision** — Covers `REG-GRCTC-001` (GRCTC/IBU hub), `REG-FEMA-002` (blocks onshore IN/INR cash from funding offshore USD deficits), `REG-SNRR-003` (tracks the INR 18.5M SNRR sweep clock at Working Day 26/30), and `REG-GRCTC-004` (owned fund >= `$0.20M` and >= 5 IFSC staff). Includes `Income-tax Act 2025 s. 2(40)(v)` safe harbor metadata and ISO 20022 `pacs.008` previews with `GFCSC` routing codes (`ICIC0GTD001` -> `HDFC0GTD002`), the `08:00–20:00 IST` window, `16:30 IST` branch cutoff, and `<= 60 min` credit SLA.
- **9-Agent SSE Investigation** — Streams step-by-step tool calls over Server-Sent Events. Deliberately proposes an invalid Candidate Plan v1 (`$2.5M SG` + onshore `IN` cash), catches the violation (`POL-IC-001` and `REG-FEMA-002`), and re-plans to compliant Candidate Plan v2 with a before/after diff.
- **RBI FREE-AI Governance, Kill Switch & Prompt Guard** — Includes a model inventory, a 1-click AI Kill Switch (locks agent investigations with `423 Locked` while keeping deterministic engines online; `403` for read-only roles), and a deterministic pre-LLM prompt-injection guard (`RBI-FREE-AI-GUARD-01`) logged to the audit trail.
- **Tamper Check & Approvals** — A built-in tamper toggle fakes a `-$5,000.00` cost mismatch so you can watch the verifier lock submission. Approvals enforce segregation of duties (`POL-APR-004`) via a 1-click role switcher in the top bar.

---

## Stack

- **Frontend:** React 18, Vite 6, TypeScript, Tailwind CSS v3, TanStack Query, Recharts, Lucide icons
- **Backend:** Node.js 22+, Express 4, in-memory store (`server/store.ts`), optional `@google/genai`
- **Deployment:** Configured for single-project Vercel hosting (`vercel.json` + bundled `api/index.mjs`)

---

## Running locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Express serves the API and mounts Vite middleware in development.

Other useful scripts:

```bash
npm run lint          # Type-check frontend
npm run build         # Build React app to frontend/dist
npm run build:api     # Bundle serverless API to api/index.mjs
npm run vercel-build  # Full frontend + API build
```

You can reset the demo back to its starting state at any time from the sidebar/menu or via `POST /api/demo/reset`.

---

## Demo accounts

Password for all accounts is `demo1234` (you can also switch instantly from the top-bar role menu):

| Email | Name | Role | Permissions |
| :--- | :--- | :--- | :--- |
| `manager@trezora.demo` | Priya Nair | Treasury Manager | Runs & submits plans, toggles kill switch |
| `approver@trezora.demo` | Elena Rostova | Approver | Signs off plans over `$1M` |
| `admin@trezora.demo` | Arjun Mehta | Admin | System admin (blocked from approving over `$1M`) |
| `analyst@trezora.demo` | David Chen | Analyst | Forecasts & FX stress tests |
| `viewer@trezora.demo` | Liam Brooks | Viewer | Read-only access |

---

## Deploying to Vercel

This repo is ready to deploy as a single Vercel project (`vercel.json` builds `frontend/dist` and bundles the Express API into `api/index.mjs` with `data/**` included).

1. Push this repo to GitHub and import it in Vercel.
2. Add these environment variables in Vercel Project Settings:
   - `NODE_ENV` = `production`
   - `SECRET_KEY` = any long random string (keeps login tokens valid across cold starts)
   - `GEMINI_API_KEY` = optional (works offline without it)
   - `GEMINI_MODEL` = optional (defaults to `gemini-3.6-flash`)
3. Deploy. Check `/api/health` afterward to confirm it returns `"status": "ok"`.

**Note:** Because state lives in memory for this demo, Vercel cold starts can reset live mutations (injected bank feed events, kill switch state, approvals, and audit entries). If you need persistent state across restarts for a longer event, host `server.ts` on a single Node server (like Render or Railway) and point Vercel's `/api/*` rewrite there.

---

## Project layout

```text
api/index.mjs          Bundled Express handler for Vercel
data/policies/         Synthetic internal policy & GIFT-IFSC guardrail JSON
frontend/src/pages/    Overview, Liquidity/FX, Funding/Scenarios, AI War Room, Governance, Settings, Guided Tour
frontend/src/layouts/  AppShell (desktop sidebar, mobile bottom bar, Live Feed drawer)
server.ts              Express routes + static/Vite server
server/engines.ts      Deterministic forecast, optimizer, sweep, FX stress, XML & prompt guards
server/iso20022.ts     Simulated pacs.008 FCSS payload builder
server/llm.ts          Optional Gemini narrative helper with 6s fallback
server/store.ts        Seeded in-memory treasury dataset
```
