# TREZORA AI System Architecture

- **Frontend (`frontend/`):** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React, React Router, TanStack Query, Axios. Never communicates directly with PostgreSQL/SQLite or Ollama.
- **Backend API (`backend/app/api/`):** FastAPI with Pydantic request/response validation, JWT/RBAC authorization, CORS restriction, and SSE streaming (`/api/agents/investigate/stream`).
- **Financial Engine (`backend/app/financial_engine/`):** Pure deterministic Python `Decimal` calculations for balances, 7/30/90-day cash-flow rollups, ACT/365 simple-interest funding cost, FX conversion & stress testing, and independent verification.
- **Optimization (`backend/app/optimization/optimizer.py`):** Google OR-Tools `CBC` solver dynamically minimizing total funding cost under capacity, duration, and entity borrowing constraints.
- **Multi-Agent Orchestration (`backend/app/agents/orchestrator.py`):** LangGraph `StateGraph` coordinating 9 specialist agents with real logged tool invocations (`AgentRun` & `AgentToolLog`), bounded retry loop (`MAX_RETRIES=3`), and transparent LLM fallback when Ollama is offline.
- **Data Integration Layer (`backend/app/data_providers/`):** Abstract provider interfaces decoupling the engine from data sources so live FX/ERP/banking/regulatory feeds can replace synthetic providers later without changing core logic.
- **Database (`backend/app/models/entities.py`):** 27 normalized SQLAlchemy ORM tables supporting both SQLite (local dev) and PostgreSQL (Neon deployment) with `Numeric` monetary columns and provenance flags.
