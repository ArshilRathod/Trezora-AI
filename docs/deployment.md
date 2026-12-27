# Deployment Guide

TREZORA AI runs as a **single-process Node.js 22+ / Express 4 / React 18 + Vite 6** application with no external database required for the demo.

```
Browser / Judges
       │  HTTPS
Single Node.js Process (PORT=3000)
├── Express 4 REST + SSE API (/api/*)
├── Compiled React/Vite Frontend (dist/)
├── Deterministic Financial & Compliance Engine (server/engines.ts, server/money.ts)
├── In-Memory Seeded Store (server/store.ts)
└── Optional Gemini Narrative Layer (server/llm.ts — offline-safe fallback)
```

---

## 1. Local Development

```bash
npm install
npm run dev
```

- Serves both the frontend (via Vite middleware) and `/api/*` on `http://localhost:3000`.
- Type-check the frontend with `npm run lint`.

## 2. Production Build & Start

```bash
npm install
npm run build
NODE_ENV=production npm start
```

- `npm run build` compiles the React/Vite app to `dist/`.
- `npm start` runs `node server.ts`, serving `dist/` alongside `/api/*` on `PORT` (default `3000`).

> **Note:** `node server.ts` relies on native TypeScript execution (Node 22.6+ / Node 24). If deploying on an older Node runtime, run with `npx tsx server.ts`.

## 3. Environment Variables

All environment variables are optional. Copy `.env.example` to `.env` if you want to customize them:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port for Express |
| `NODE_ENV` | `development` | Set to `production` to serve built `dist/` assets |
| `GEMINI_API_KEY` | *(unset)* | Optional server-side Gemini API key (`GOOGLE_API_KEY` is also accepted) |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Gemini model used only for narrative polishing |
| `LLM_TIMEOUT_SECONDS` | `6` | Hard timeout before automatic `deterministic_fallback` |
| `SECRET_KEY` | *(ephemeral)* | JWT signing secret (set a stable value in hosted deployments) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `720` | Demo JWT lifetime in minutes |
| `DEMO_BASE_DATE` | `2026-04-01` | Deterministic base date for seeded cash flows |
| `DEMO_SEED` | `20260401` | Seed for synthetic treasury data |

## 4. Quick Live Demo Sharing (Cloudflare Tunnel)

To share a locally running instance over HTTPS for a demo:

```bash
# Terminal 1
npm run build
NODE_ENV=production npm start

# Terminal 2
cloudflared tunnel --url http://127.0.0.1:3000
```

On macOS, run `caffeinate -dimsu` in another terminal to prevent sleep during a presentation.
