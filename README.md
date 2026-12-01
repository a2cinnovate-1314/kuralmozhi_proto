# KURALMOZHI — Universal Voice-First AI Business Operating System

> **Speak. Manage. Grow.** — *One Platform. Every Business. Just Speak.*

KURALMOZHI (`kuralmozhi-v2`) is a universal, conversational voice-first business management operating system supporting **Tamil**, **Tanglish**, and **English** across **22 interconnected business modules**, powered by a **React + TypeScript + Vite** frontend and a **Python FastAPI + SQLAlchemy + Neural Voice** backend.

---

## Architecture Highlights

- **Authoritative Database & Repository Pattern**:
  - Backend: SQLite (demo) / PostgreSQL (production) via SQLAlchemy ORM (`backend/app/models/business_models.py`) & Alembic migrations (`backend/alembic/`).
  - 4 isolated demo businesses seeded with 90 days of historical transactions (`demo_retail` reconciled to ₹8,500 today's sales across 28 bills, ₹7,200 yesterday's sales, ₹850 today's expenses, Ravi ₹1,250 outstanding, Murugan ₹4,500 payable).
  - Offline fallback: Dexie.js IndexedDB (`DemoRepository`) when FastAPI is offline.
- **Central AI Agent & Tool Registry** (`backend/app/ai/`):
  - 95 allowlisted business tools across all 22 modules (`tools/registry.py`).
  - RapidFuzz fuzzy product/customer/supplier matching + Tamil/Tanglish phonetic normalizer (`intents/nlu.py`).
  - Pluggable LLM provider abstraction (`Gemini`, `OpenAI`, `Ollama`, `DeterministicFallback`) configured via server environment variables.
  - Bound confirmation tokens with 5-minute TTL and single-use execution (`PendingConfirmationRecord`), RBAC permissions, and sliding-window rate limiting.
- **Human-Like Female Neural Voice**:
  - Tamil default: `ta-IN-PallaviNeural` | English default: `en-IN-NeerjaNeural`
  - Python Edge TTS for development/demo + official Azure Speech SDK adapter (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`) for production + Browser `SpeechSynthesis` fallback.
  - Tamil currency & number verbalization (`₹8,500` → `எட்டாயிரத்து ஐநூறு ரூபாய்`).
  - Faster-Whisper STT adapter (`POST /api/v1/voice/transcribe`) + Browser Web Speech Recognition (`maxAlternatives = 5`).

---

## Local Setup & Running

### 1. Backend (FastAPI + SQLite + Neural TTS)

```powershell
cd "c:\kuralmozhi project 2\kuralmozhi-v2\backend"
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\uvicorn.exe main:app --host 127.0.0.1 --port 8000
```

Swagger API documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend (React + Vite + TypeScript)

```powershell
cd "c:\kuralmozhi project 2\kuralmozhi-v2"
npm install
npm run dev -- --port 5173 --host 127.0.0.1
```

Open `http://127.0.0.1:5173/` in **Google Chrome** or **Microsoft Edge** for live microphone input and neural female voice playback.

### 3. Docker Compose (Optional)

Copy `.env.example` to `.env`, then run:

```bash
docker compose up --build
```

For production PostgreSQL:
```bash
docker compose --profile production up --build
```

---

## Running Automated Tests

```powershell
# Backend Pytest (AI agent, DB transactions, RBAC, GST, 22-module endpoints)
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend Vitest, Lint & TypeScript/Vite Build
cd ..
npm run test
npm run lint
npm run build
```

---

## Deploying to GitHub & Render (Blueprint / Without Docker Compose)

### 1. Push to Hackathon GitHub Repository (`a2cinnovate-1314/kuralmozhi_proto`)

`origin` currently points to `https://github.com/CHANDRUB2023/kuralmozhi_a2c.git`. To push safely without overwriting `origin`:

```powershell
git remote add hackathon https://github.com/a2cinnovate-1314/kuralmozhi_proto.git
git push -u hackathon main
```

### 2. Deploy via Render Blueprint (`render.yaml`)

1. Sign in to [Render](https://render.com) → **New + → Blueprint**.
2. Connect GitHub repository `a2cinnovate-1314/kuralmozhi_proto` (`main` branch).
3. Render automatically provisions from [render.yaml](render.yaml):
   - **PostgreSQL (`kuralmozhi-db`)** — persistent managed PostgreSQL (auto-seeded once with the 4 isolated demo businesses on startup).
   - **Backend Web Service (`kuralmozhi-api`)**
     - Root Directory: `backend`
     - Build Command: `pip install -r requirements.txt`
     - Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
     - Health Check Path: `/api/v1/health`
     - Env Vars: `DATABASE_URL` (linked), `KURALMOZHI_SECRET_KEY` (generated), `KURALMOZHI_CORS_ORIGIN_REGEX=^https://kuralmozhi.*\.onrender\.com$`, `KURALMOZHI_CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`, `LLM_PROVIDER=deterministic`
   - **Frontend Static Site (`kuralmozhi-web`)**
     - Build Command: `npm ci && npm run build`
     - Publish Directory: `dist`
     - Rewrite Rule: `/*` → `/index.html` (also mirrored in `public/_redirects`)
     - Env Var: `VITE_API_BASE_URL` (auto-linked from `kuralmozhi-api` host)

### Database Persistence Note (PostgreSQL vs SQLite on Render)

- **PostgreSQL (Recommended on Render)**: Configured via `DATABASE_URL` in `render.yaml` (`postgres://` URLs are automatically normalized to `postgresql://` by `backend/app/core/config.py`). Persists demo updates across deploys and restarts.
- **SQLite Ephemeral Disk Limitation**: If you deploy `kuralmozhi-api` without `DATABASE_URL`, SQLite (`kuralmozhi_demo.db`) lives on Render's ephemeral filesystem and resets on every service restart/redeploy.

---

## Known Limitations & Production Requirements

1. **Browser Speech Recognition**: Requires Chrome or Edge with microphone permission and internet connectivity; unsupported browsers fall back to manual text command entry.
2. **Faster-Whisper Backend STT**: `/api/v1/voice/transcribe` cleanly detects if `faster-whisper` is installed; install `faster-whisper` on the backend host to enable server-side audio transcription.
3. **Smart Shop Mode Wake-Word**: `"Hey KuralMozhi"` runs as active-session browser detection while the tab is open and active (not when the browser is closed or device is locked).
4. **Edge TTS vs Production Azure Speech**: `edge-tts` relies on Microsoft's online neural speech service during demo/dev; for commercial SLA production, set `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` and install `azure-cognitiveservices-speech`.
5. **External Integrations**: Government GSTN/NIC filings (IRN, E-Way Bill, GSTR-1/3B), WhatsApp/SMS notifications, and bank transfers operate strictly as local drafts/simulations in Demo Mode.
