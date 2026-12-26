# Zero-Software-Budget Deployment Guide

Target architecture for the hackathon demo on MacBook Air M4 (16GB RAM):

```
Public Hackathon Judges
        │
   Vercel Frontend (Free Tier)
        │  HTTPS
 Cloudflare Quick Tunnel
        │
   MacBook Air M4 (caffeinate -dimsu)
   ├── FastAPI Backend (127.0.0.1:8000)
   ├── Ollama Local LLM (127.0.0.1:11434 — NEVER EXPOSED)
   └── Deterministic Financial Engine + OR-Tools
        │
   Neon PostgreSQL (Free Tier) or local SQLite fallback
```

## 1. Optional Local Ollama Setup (Qwen3.5 4B / 2B Fallback)

```bash
brew install ollama
ollama serve &
ollama pull qwen3.5:4b
# Fallback if memory/latency constrained:
# ollama pull qwen3.5:2b
```

Note: TREZORA AI operates cleanly in `deterministic_fallback` mode if Ollama is stopped or unavailable.

## 2. Backend + Neon PostgreSQL

Set `DATABASE_URL` in `backend/.env` to your Neon PostgreSQL connection string (or keep `sqlite:///./trezora.db` for local demo):

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## 3. Cloudflare Quick Tunnel (Backend HTTPS Only)

```bash
brew install cloudflared
cloudflared tunnel --url http://127.0.0.1:8000
```

**Security check:** Never expose port `11434` (Ollama). Update `CORS_ORIGINS` in `backend/.env` to include your Vercel frontend URL.

## 4. Keep Mac Awake During Live Demo

```bash
caffeinate -dimsu
```

## 5. Frontend on Vercel

Deploy `frontend/` on Vercel with environment variable:
- `VITE_API_BASE_URL=https://<your-cloudflared-url>.trycloudflare.com`
