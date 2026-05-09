# Spandana AI Rural Health Surveillance MVP

Spandana is a 12-hour hackathon MVP for ASHA speech-based rural health surveillance. ASHA workers log in on the website, speak a patient update into the browser, review the converted text, and submit it. The Node.js backend stores the report, analyzes disease risk, sends optional SMS alerts, and pushes live updates to the React dashboard with Socket.IO.

## Folder Structure

```text
Spandana/
  backend-node/          Node.js Express, SQLite/PostgreSQL, Socket.IO, OTP, reports, optional SMS
  ai-service/            Optional Python FastAPI + scikit-learn disease-risk engine
  frontend/              React + Vite + Tailwind ASHA/PHC speech dashboard
  docker-compose.yml     PostgreSQL + optional AI service + Node backend + dashboard
  scripts/start-dev.ps1  Local multi-service launcher
```

The older `backend/` folder is kept in the workspace, but the active website MVP uses `backend-node/`.

## Architecture

```mermaid
flowchart LR
  ASHA["ASHA worker"] -->|"speaks in browser"| Web["React dashboard"]
  Web -->|"speech text report"| Node["Node.js Express backend"]
  Node -->|"optional AI analysis"| AI["Python FastAPI AI service"]
  Node --> DB[("SQLite local / PostgreSQL Docker")]
  AI --> Node
  Node --> SMS["Optional Twilio SMS / Fast2SMS"]
  Node -->|"Socket.IO"| Web
```

## Required Environment

For local development, the backend works without a `.env` file. If you want one, copy the example:

```powershell
cd D:\Spandana
Copy-Item backend-node\.env.example backend-node\.env
```

Useful local defaults:

```env
NODE_ENV=development
PORT=4100
FRONTEND_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-long-random-secret
DATABASE_URL=sqlite://./data/spandana.sqlite
AI_SERVICE_URL=http://localhost:9000
```

Phone-call webhooks still exist under `/api/voice/*`, but the normal MVP flow no longer requires Twilio, Exotel, or Bhashini. Browser speech-to-text handles the transcript in the website.

## Database Tables

The Node backend migrates SQLite locally or PostgreSQL in Docker on startup and creates:

- `asha_workers`
- `patient_reports`
- `transcripts`
- `disease_predictions`
- `outbreak_alerts`
- `sms_logs`
- `villages`
- `daily_visits`
- `otp_codes`
- `phc_officers`
- `call_sessions`

## Local Run

Install dependencies and start services:

```powershell
cd D:\Spandana
.\scripts\start-dev.ps1
```

Useful npm shortcuts from the workspace root:

```powershell
cd D:\Spandana
npm.cmd run build
npm.cmd run dev
npm.cmd run backend:dev
```

Open:

- Dashboard: http://localhost:5173
- Node backend: http://localhost:4100/health
- AI service, optional: http://localhost:9000/health

In development, the OTP is `123456`.

## Docker Run

```powershell
cd D:\Spandana
Copy-Item backend-node\.env.example backend-node\.env
docker compose up --build
```

Open:

- Dashboard: http://localhost:5173
- Node backend: http://localhost:4100/health

## API Highlights

```http
POST /api/auth/request-otp
POST /api/auth/verify-otp
GET  /api/dashboard/config
GET  /api/dashboard/asha
GET  /api/dashboard/phc
POST /api/reports/manual
POST /api/reports/daily-visits
```

Socket.IO events:

```text
transcript:new
report:new
alert:new
```

## Website Speech Flow

1. ASHA worker logs in with OTP.
2. ASHA worker opens the speech report panel and starts the microphone.
3. Browser speech recognition converts speech to editable text.
4. ASHA worker submits the transcript.
5. Backend extracts symptoms, duration, village, age, and case count, then compares the transcript with trained disease symptom profiles.
6. Backend stores `patient_reports` and `disease_predictions`; when no disease profile matches confidently, it records a low-risk "not to worry much" report.
7. Outbreak clustering checks similar village reports from the last 7 days.
8. Optional SMS alerts are sent when providers are configured.
9. Dashboard updates through Socket.IO.

## Important Notes

- Local development works without PostgreSQL, Twilio, Bhashini, or the Python AI service.
- The system uses real provider APIs when credentials are configured.
- No patient report data is hardcoded or stored in JSON files.
- The AI output is intentionally a risk label, not a final diagnosis.
- SMS credentials are required for production OTP and alert delivery.
