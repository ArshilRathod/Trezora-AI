# TREZORA AI — Demo & Pitch Walkthrough Guide

> **Core Thesis:** Corporate treasurers do not want an LLM doing arithmetic or approving transfers. TREZORA AI keeps **every number, FX swap, and policy decision strictly deterministic**, and uses AI for **orchestration, self-correction under guardrails, and executive explanation**—with mandatory human sign-off.

---

## 90-Second Pitch Frame

1. **The Problem:** On paper, a global company looks healthy (**\$26.0M** cash vs. **\$23.0M** 30-day obligations = **\$3.0M** surplus). In reality, cash is trapped across jurisdictions and currencies—so the US subsidiary still hits a **\$3.5M funding shortfall** starting on Day 5.
2. **Why Generic AI Fails:** Letting an LLM invent funding allocations risks hallucinated math, unhedged FX exposure, and regulatory violations (e.g., FEMA restrictions on onshore INR cash).
3. **Our Approach:** Deterministic `ROUND_HALF_UP` financial engineering + GIFT-IFSC regulatory guardrails + a specialized multi-step pipeline that **intercepts its own non-compliant draft** and re-plans before a human ever sees it.
4. **Control & Execution:** An independent **Hallucination Shield** catches tampered totals, RBAC enforces segregation of duties (`403` on self-approval or admin sign-off `>$1M`), and approved plans render read-only **ISO 20022 (`pacs.008.001.10`)** previews.

---

## Live Demo Walkthrough

### 1. Detect the Hidden Breach (`/` — Overview)
- Highlight **Global Cash: \$26.0M**, **30d Obligations: \$23.0M**, **Net Surplus: \$3.0M**.
- Point out the critical alert: the US subsidiary breaches its minimum reserve despite a positive group net position.

### 2. Inspect Liquidity & Basket FX Risk (`/liquidity`)
- Switch to the US entity to show the Day 0–7 cash-flow trajectory leading to the **Day 5 reserve breach** and **\$3.5M cumulative shortfall**.
- Open the **FX tab (`/liquidity?tab=fx`)** to show basket-matched stress testing on the exact active funding basket (`$2.0M SGD + $1.5M GBP`)—comparing unhedged cross-currency P&L volatility against locked 30-day FX forwards (**\$0.00** FX P&L variance).

### 3. Watch Self-Correcting Governance (`/intelligence`)
- Trigger the live SSE investigation (`POST /api/agents/investigate/stream`).
- Walk through the **Policy Intercepted → Re-Planned** loop:
  - **Candidate Plan v1** (`$2.5M IC_SG + $1.0M IC_UK + IC_IN INR`) is blocked by `POL-IC-001` & `REG-FEMA-002` (onshore INR blocked from offshore USD deficit).
  - **Candidate Plan v2** is automatically re-planned as compliant and 100% FX-hedged (`$2.0M IC_SG + $1.5M IC_UK + 30d FX swaps`).
- Expand the before/after diff and tool logs to show deterministic inputs, outputs, and latencies.
- *(Framing tip: describe this as specialized, auditable treasury checks with policy interception—emphasize reliability over "autonomous agent" hype.)*

### 4. Compare 3 Funding Strategies & Test the Hallucination Shield (`/funding`)
- Show the deterministic ACT/365 comparison:
  1. **External USD Bank Only:** **\$21,886.99** (`$0` FX exposure, highest cost)
  2. **Unhedged Intercompany Pool (`$2.0M SG + $1.5M UK`):** **\$16,613.02** (`$3.5M` open FX risk)
  3. **Hedged Intercompany Pool (`$2.0M SG + $1.5M UK + 30d FX Swaps`):** **\$18,154.12** all-in (**\$3,732.87** net risk-adjusted savings vs. bank, `$0` net FX exposure)
- Click **Simulate AI Hallucination / Tamper** (`POST /api/funding/verify-demo-tamper`):
  - The independent verifier catches the doctored `reported_total_cost_usd` (`-$5,000.00` delta) and **locks `Submit for Human Approval`**.
  - Restore the verified plan in one click.
- Optionally open **Scenarios (`/funding?tab=scenarios`)** to demonstrate dynamic reallocation under tighter pool caps.

### 5. Enforce RBAC & Preview Settlement (`/governance`)
- Use the **1-click header role switcher** (`POST /api/auth/demo-switch`) to prove segregation of duties live:
  - **Priya Nair (`treasury_manager`):** submits the plan, but is blocked from self-approval (`403`).
  - **Arjun Mehta (`administrator`):** blocked from approving plans `>$1M` (`403`).
  - **Elena Rostova (`approver`):** approves the `>$1M` plan with comments.
  - **Liam Brooks (`viewer`):** read-only access.
- On the **Policies tab (`/governance?tab=policies`)**, point out GIFT-IFSC guardrails (`REG-GRCTC-001`, `REG-FEMA-002`, and the `REG-SNRR-003` sweep alert).
- Open the read-only **ISO 20022 `pacs.008.001.10` FCSS preview** (`GET /api/approvals/:id/iso20022`) for the approved plan.
- Show the append-only trail on **Audit (`/governance?tab=audit`)**.

### 6. Path to Production (Quick Closing Line)
- Call out clearly that this prototype runs on a deterministic synthetic seed (`20260401`) with illustrative FX quotes and an in-memory store (`POST /api/demo/reset` restores the starting state).
- Moving to production swaps the synthetic inputs for live ERP/TMS feeds (`camt.054` bank statements), market FX spot/forward curves, persistent database storage, and bank-grade HSM signing—while keeping the exact same deterministic core and approval gates.
