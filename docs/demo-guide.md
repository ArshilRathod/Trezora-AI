# TREZORA AI — Hackathon Demo Walkthrough Guide

## Primary Presentation Narrative

1. **Opening (Overview Dashboard `/`):**
   - Show **Global Cash: $26.00M**, **30d Obligations: $23.00M**, **Net Liquidity Position: $3.00M**.
   - Point out the critical alert banner: *Subsidiary Liquidity Shortage Detected Despite Positive Group Net Position*.
2. **Identify the Problem (Liquidity Intelligence `/liquidity?entity=US`):**
   - Show the exact US Day 0–7 cash-flow trajectory:
     - Day 0: `$5.0M`
     - Day 1: `+$0.5M` customer receipt → `$5.5M`
     - Day 3: `-$4.0M` supplier payment → `$1.5M`
     - Day 5: `-$1.0M` payroll → `$0.5M` (**Breaches $1.0M minimum reserve by $0.5M**)
     - Day 7: `-$3.0M` debt repayment → `-$2.5M` (**Cumulative $3.5M funding required**)
3. **Investigate with Multi-Agent AI (`/agents`):**
   - Click **Run 9-Agent Investigation**.
   - Watch real-time SSE events as Treasury Manager dispatches Cash Flow, Liquidity, FX Risk, Funding, Optimization, Compliance, Verification, and Reporting agents.
   - Click into the investigation and expand `tool_logs` to show real inputs, outputs, and execution latency.
4. **Optimize Funding (`/funding`):**
   - Base allocation ($2M SG cap, $2M UK cap, $5M External Bank at 7% + 0.05% drawdown fee):
     - **SG Intercompany Pool:** `$2,000,000` (`$7,931.51`)
     - **UK Intercompany Pool:** `$1,500,000` (`$8,681.51`)
     - **External Bank:** `$0`
     - **Total Cost:** **`$16,613.02`** vs Bank-Only **`$21,886.99`** (savings **`$5,273.97` / 24.10%**)
5. **Demonstrate Dynamic Adaptability (`/funding` or `/scenarios`):**
   - Click **Demo: Halve SG to $1M**.
   - OR-Tools dynamically reallocates: SG `$1.0M`, UK `$2.0M`, External Bank `$0.5M`. Total cost increases to **`$18,667.80`**.
6. **FX Stress Testing (`/fx`):**
   - Show `USD 3.5M` exposure at base `1 USD = 1.35 SGD` (**`SGD 4,725,000`**) vs stress `1.46 SGD` (**`SGD 5,110,000`**) = **`+SGD 385,000` (`+8.15%`)**.
7. **Compliance & Human Approval (`/compliance` → `/approvals`):**
   - Submit the verified funding plan for approval.
   - Note that `viewer` cannot approve (HTTP 403 RBAC). Switch top-bar role to **Elena Rostova (`approver`)** and click **Approve** with comments.
8. **Immutable Audit Trail & Reports (`/audit` → `/reports`):**
   - Show the recorded events and export CSV / Print executive report.
9. **Reset Demo Data:**
   - Click **Reset Demo Data** in the sidebar to restore the exact deterministic starting state.
