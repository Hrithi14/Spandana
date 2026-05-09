# Spandana

Spandana is a full-stack AI-powered health intelligence MVP for rural ASHA reporting, urban health monitoring, pharmacy surveillance, and public health outbreak dashboards.

## What Is Included

- FastAPI backend with JWT auth, phone OTP demo login, SQLAlchemy models, SQLite fallback, PostgreSQL-ready config, Redis/Celery hooks, audit logs, and RBAC.
- React TypeScript frontend with routed ASHA Worker, Public Health Officer, and Admin dashboards connected to live REST APIs.
- Working sidebar navigation for every requested page, Leaflet risk maps, Recharts analytics, OTP/JWT login, role guards, dark mode, notification drawer, search, and interactive action forms.
- AI service modules for symptom extraction, outbreak scoring, HRV cardiac risk, mental health risk scoring, wellness plans, and report-photo analysis.
- IVR/webhook-ready ASHA voice endpoint, photo upload endpoint, pharmacy API and SMS ingestion, wearable sync, alert action APIs, care plans, analytics, and WebSocket alert stream.
- Docker Compose setup for frontend, backend, Redis, worker, and optional PostgreSQL.

## Local Setup

```powershell
cd D:\Spandana
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Backend:

```powershell
cd D:\Spandana\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Frontend:

```powershell
cd D:\Spandana\frontend
npm install
npm run dev
```

Or run both with:

```powershell
cd D:\Spandana
.\scripts\start-dev.ps1
```

Open:

- Frontend: http://localhost:5173
- Backend health: http://localhost:8000/health
- API docs: http://localhost:8000/docs

The app seeds demo users and health data on backend startup. Local OTP is `123456`.

## Demo Users

| Role | Phone | Dashboard |
| --- | --- | --- |
| ASHA worker | `+919900000001` | Rural dashboard |
| Health official | `+919900000003` | Public health dashboard |
| Admin | `+919900000005` | Admin dashboard |

The login page can request a local OTP or use the demo shortcut buttons. Local OTP is `123456`.

## External Keys

Google Maps, Twilio, and Bhashini are wired through environment variables. They are not hardcoded because production API keys must be owned by your project account.

Add these to `backend/.env` and `frontend/.env` when available:

```env
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=
BHASHINI_API_KEY=
GOOGLE_MAPS_API_KEY=
VITE_WS_URL=ws://127.0.0.1:8000/api/v1/ws/alerts
VITE_GOOGLE_MAPS_API_KEY=
```

Without keys, the MVP still runs using console SMS, typed/demo ASHA transcription, local map visualization, and offline report-photo quality analysis.

## Architecture

```mermaid
flowchart LR
  ASHA["ASHA worker<br/>Voice, SMS, Photo"] --> API["FastAPI API Gateway"]
  Urban["Urban user<br/>Wearable and symptoms"] --> API
  Pharmacy["Pharmacy<br/>API, dashboard, SMS"] --> API
  Official["Health official dashboard"] --> API
  API --> DB[("SQLite MVP / PostgreSQL production")]
  API --> Agents["AI Agents<br/>Diagnostic, Wellness, Locality"]
  Agents --> Alerts["Alerts and care plans"]
  Alerts --> Official
  Alerts --> ASHA
  API --> Redis["Redis + Celery"]
  API --> Maps["Google Maps adapter<br/>fallback map if no key"]
  API --> Telecom["Twilio + Bhashini adapters"]
```

## Main API Endpoints

- `POST /api/v1/auth/request-otp`
- `POST /api/v1/auth/verify-otp`
- `POST /api/v1/asha-reports`
- `POST /api/v1/asha-reports/voice-webhook`
- `POST /api/v1/asha-reports/upload-photo`
- `POST /api/v1/pharmacy/reports`
- `POST /api/v1/pharmacy/sms`
- `POST /api/v1/wearables/sync`
- `GET /api/v1/wearables/risk/{user_id}`
- `GET /api/v1/alerts`
- `POST /api/v1/alerts/{alert_id}/action`
- `POST /api/v1/care-plans/generate`
- `GET /api/v1/dashboard/public-health`
- `GET /api/v1/maps/districts`
- `GET /api/v1/analytics/districts`
- `GET /api/v1/ai/predictions`
- `GET /api/v1/wearables/trends`
- `GET /api/v1/users`
- `GET /api/v1/admin/system`
- `GET /api/v1/admin/api-monitoring`
- `GET /api/v1/admin/data-sources`
- `GET /api/v1/admin/audit-logs`
- `POST /api/v1/notifications`
- `POST /api/v1/resource-requests`
- `WS /api/v1/ws/alerts`

Detailed examples are in [docs/API.md](docs/API.md). Architecture notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Docker

```powershell
cd D:\Spandana
Copy-Item backend\.env.example backend\.env
docker compose up --build
```

Docker Compose starts PostgreSQL, Redis, FastAPI, the Celery worker, and the web dashboard. Frontend runs at http://localhost:5173 and proxies API calls to the backend container.

## Production Notes

- Local Python defaults to SQLite for convenience; Docker Compose uses PostgreSQL with `postgresql+psycopg://spandana:spandana@postgres:5432/spandana`.
- Replace `SECRET_KEY`.
- Configure Twilio toll-free/IVR webhooks to call `/api/v1/asha-reports/voice-webhook`.
- Configure Bhashini for speech-to-text and language support.
- Configure `GOOGLE_MAPS_API_KEY` and `VITE_GOOGLE_MAPS_API_KEY`.
- Use HTTPS, managed database backups, centralized logs, and secrets management for deployment.
- Keep pharmacy data category-only and anonymous as implemented.
