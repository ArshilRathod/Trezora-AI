# TREZORA AI

**Autonomous Intelligence for Global Treasury.**

TREZORA AI is an enterprise-grade Agentic AI corporate treasury intelligence prototype built for the GIFT City Fintech Hackathon. It combines **deterministic Python financial engineering (Decimal precision + Google OR-Tools optimization)** with a **genuine 9-agent LangGraph orchestration system**, internal corporate policy compliance checks, human-in-the-loop approvals, and an append-only audit trail.

> **Important Safety Notice:** All data in this prototype is **synthetic demonstration data** generated from a deterministic seed (`20260401`). All FX rates are illustrative synthetic rates (NOT live market quotes). Compliance rules reflect synthetic **internal corporate policies** (NOT external regulations or certifications). Zero live bank transfers or FX trades are executed.

---

## Key Capabilities

- **Global Treasury Dashboard:** Real-time visibility into USD 26.0M global cash, USD 23.0M 30-day obligations, USD 3.0M net surplus, entity/currency breakdown, filters, alerts, and pending approvals.
- **Liquidity Intelligence:** Deterministic 7/30/90-day cash-flow forecasting using Python `Decimal` arithmetic. Detects the US subsidiary Day 5 reserve breach (USD 0.5M shortfall) and Day 7 cumulative USD 3.5M funding requirement.
- **Funding Optimization Engine:** Google OR-Tools (`CBC`) mixed-integer/linear solver minimizing total cost (`Interest = P × r × Days / 365 + Variable Fee + Fixed Fee`) across intercompany pools and external bank credit.
- **FX Intelligence:** Tracks exposures across USD, EUR, GBP, SGD, INR, and AED with scenario stress testing (`USD 3.5M @ 1.35 → 1.46 SGD = SGD 4.725M → 5.110M, +8.15%`).
- **Scenario Simulation Lab:** Interactive what-if environment comparing Baseline vs Modified allocations, funding costs, liquidity deltas, and risk ratings (save & reopen scenarios).
- **Multi-Agent AI Command Center:** Genuine LangGraph 9-agent workflow streaming real tool executions via Server-Sent Events (SSE): Treasury Manager → Cash Flow → Liquidity → FX Risk → Funding → Optimization → Compliance → Verification (bounded retry ≤ 3) → Reporting. Supports local Ollama (`qwen3.5:4b` / `qwen3.5:2b` fallback) and operates transparently in `deterministic_fallback` mode when Ollama is offline.
- **AI Financial Copilot:** Tool-grounded natural language assistant citing exact backend records and calculations.
- **Compliance & Policy Intelligence:** Synthetic internal policy retrieval + clear placeholder slots for future authoritative external regulatory documents (IFSCA/RBI).
- **Human Approval Workflow & Immutable Audit Trail:** RBAC-protected approve/reject gate (`approver` / `administrator` required) recording append-only audit logs.
- **Reports & Export:** CSV downloads (treasury, funding plans, approvals) and printable PDF executive summary.

---

## Quick Start (Local Development)

### 1. Backend (FastAPI + Python 3.12)

```bash
cd backend
source .venv/bin/activate   # or create venv and pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API Docs (Swagger): http://127.0.0.1:8000/docs

### 2. Frontend (React + TypeScript + Vite)

```bash
cd frontend
npm install
npm run dev
```

Application UI: http://localhost:5173

### 3. Run Automated Tests

```bash
backend/.venv/bin/pytest backend/tests/test_trezora.py -v
```

### 4. Demo Users (RBAC Switcher in Top Bar)

Password for `/api/auth/login` is `demo1234`:
- `manager@trezora.demo` — Priya Nair (`treasury_manager`)
- `approver@trezora.demo` — Elena Rostova (`approver`) — **can approve/reject proposals**
- `analyst@trezora.demo` — David Chen (`treasury_analyst`)
- `admin@trezora.demo` — Arjun Mehta (`administrator`)
- `viewer@trezora.demo` — Liam Brooks (`viewer` — read-only)

---

## Zero-Budget Deployment Architecture

See [docs/deployment.md](docs/deployment.md) for Vercel + Neon PostgreSQL + MacBook Air M4 (FastAPI + Ollama Qwen3.5 4B/2B) + Cloudflare Quick Tunnel setup.
