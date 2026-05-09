# Spandana

Spandana is a full-stack AI-powered health intelligence MVP filtered from `Spandana.zip` to keep the Urban User, Health Officer, and Pharmacy platforms. The rural dashboard from the archive has been removed from this extracted copy.

## What Is Included

- FastAPI backend with JWT auth, phone OTP demo login, SQLAlchemy models, SQLite fallback, PostgreSQL-ready config, Redis/Celery hooks, audit logs, and RBAC.
- React TypeScript frontend with Urban User, district official, and pharmacy dashboards connected to live REST APIs.
- AI service modules for symptom extraction, outbreak scoring, HRV cardiac risk, mental health risk scoring, wellness plans, and report-photo analysis.
- Pharmacy API and SMS ingestion, wearable sync, alert action APIs, care plans, analytics, and WebSocket alert stream.
- Docker Compose setup for frontend, backend, Redis, worker, and optional PostgreSQL.

## Local Setup

```powershell
cd D:\Spandana\spandana-zip-remaining-platforms
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Backend:

```powershell
cd D:\Spandana\spandana-zip-remaining-platforms\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Frontend:

```powershell
cd D:\Spandana\spandana-zip-remaining-platforms\frontend
npm install
npm run dev
```

Or run both with:

```powershell
cd D:\Spandana\spandana-zip-remaining-platforms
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
| Urban user | `+919900000002` | Urban health dashboard |
| Health official | `+919900000003` | Public health dashboard |
| Pharmacy | `+919900000004` | Pharmacy surveillance |

The frontend role switcher signs in using these demo profiles automatically.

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

Without keys, the MVP still runs using console SMS, local map visualization, and offline demo data.

## Architecture

```mermaid
flowchart LR
  Urban["Urban user<br/>Wearable and symptoms"] --> API
  Pharmacy["Pharmacy<br/>API, dashboard, SMS"] --> API
  Official["Health official dashboard"] --> API
  API --> DB[("SQLite MVP / PostgreSQL production")]
  API --> Agents["AI Agents<br/>Diagnostic, Wellness, Locality"]
  Agents --> Alerts["Alerts and care plans"]
  Alerts --> Official
  Alerts --> Urban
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
- `WS /api/v1/ws/alerts`

Detailed examples are in [docs/API.md](docs/API.md). Architecture notes are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Docker

```powershell
cd D:\Spandana\spandana-zip-remaining-platforms
Copy-Item backend\.env.example backend\.env
docker compose up --build
```

Frontend runs at http://localhost:5173 and proxies API calls to the backend container.

## Production Notes

- Switch `DATABASE_URL` to PostgreSQL, for example `postgresql+psycopg://spandana:spandana@postgres:5432/spandana`.
- Replace `SECRET_KEY`.
- Configure optional voice/SMS field-report webhooks only if you retain those ingestion channels.
- Configure Bhashini for speech-to-text and language support.
- Configure `GOOGLE_MAPS_API_KEY` and `VITE_GOOGLE_MAPS_API_KEY`.
- Use HTTPS, managed database backups, centralized logs, and secrets management for deployment.
- Keep pharmacy data category-only and anonymous as implemented.
