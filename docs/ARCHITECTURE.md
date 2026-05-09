# Spandana Architecture

## Runtime Layers

```mermaid
flowchart TD
  A["ASHA worker<br/>speaks in website"] --> B["React + Vite dashboard"]
  B --> C["Browser speech-to-text"]
  C --> D["Node.js Express backend<br/>REST APIs + Socket.IO"]
  D --> E["SQLite local / PostgreSQL Docker"]
  D --> F["Optional Python FastAPI AI service"]
  D --> G["Optional Twilio SMS / Fast2SMS"]
  D --> H["Socket.IO realtime stream"]
  H --> B
```

## Core Services

Node backend:

- OTP login and JWT auth
- ASHA worker registration by mobile number
- Speech transcript report API
- SQLite local migration and PostgreSQL Docker migration
- Built-in local analysis fallback when the Python AI service is unavailable
- Optional SMS alert delivery and logging
- Socket.IO events for transcripts, reports, and alerts

AI service:

- NLP symptom extraction
- Duration, age, village, case-count, and houses-visited extraction
- Trained disease symptom profile matching with a low-risk "not to worry much" outcome when no profile matches confidently
- Possible disease risk label, not a final diagnosis
- Risk and urgency scoring using symptom combinations, duration, case count, and village clustering

Frontend:

- OTP login for ASHA workers and PHC admins
- Browser microphone speech-to-text panel
- Editable transcript before submission
- ASHA daily visits, report count, high-risk cases, and alerts
- PHC live reports, village risk heatmap, trends, and outbreak alerts
- Socket.IO event feed

## Database

SQLite is used by default for local development. Docker overrides `DATABASE_URL` and uses PostgreSQL. Startup migration creates:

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

## Speech Report Flow

```mermaid
stateDiagram-v2
  [*] --> Login
  Login --> SpeakReport
  SpeakReport --> ReviewTranscript
  ReviewTranscript --> SubmitReport
  SubmitReport --> AnalyzeRisk
  AnalyzeRisk --> StoreReport
  StoreReport --> EmitRealtime
  EmitRealtime --> [*]
```

## Deployment

- Local: PowerShell launcher starts Node backend, Vite frontend, and the optional AI service when Python is available.
- Docker: `docker compose up --build` starts PostgreSQL, AI service, Node backend, and frontend.
- Production: deploy the backend behind HTTPS, set strong secrets, and configure SMS/voice providers only if those optional flows are needed.
