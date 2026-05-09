# Spandana Architecture

This filtered extraction keeps the Health Officer and Admin web platforms. Backend field-report ingestion remains available as a data source for outbreak intelligence, but the rural ASHA worker frontend routes were removed from the extracted app.

## Runtime Layers

```mermaid
flowchart TD
  A["ASHA worker<br/>Basic phone, voice, SMS, report photo"] --> B["FastAPI Gateway"]
  C["Urban user<br/>Web/mobile, wearable sync"] --> B
  D["Pharmacy<br/>Dashboard/API/SMS"] --> B
  E["Health official<br/>Realtime dashboard"] --> B
  B --> F["SQLAlchemy ORM"]
  F --> G[("SQLite MVP<br/>PostgreSQL production")]
  B --> H["Diagnostic Agent"]
  B --> I["Wellness Agent"]
  B --> J["Locality Agent"]
  H --> K["Clinical and mental health alerts"]
  I --> L["Care plans and SMS reminders"]
  J --> M["Outbreak predictions"]
  K --> E
  M --> E
  L --> A
  B --> N["Redis + Celery reminders"]
  B --> O["Twilio and Bhashini adapters"]
  B --> P["Google Maps adapter"]
```

## AI Modules

Diagnostic Agent:

- NLP symptom extraction
- Case count extraction
- Village/location hints
- Severity and urgency scoring
- Mental-health risk from transcript and optional voice features
- Report-photo quality and OCR analysis

Wellness Agent:

- SMS-friendly care recommendations
- Medication reminders
- Family alert flag for serious symptoms

Locality Agent:

- Weighted fusion of ASHA reports, pharmacy sales, and wearable anomalies
- Outbreak confidence score
- 5-7 day lead-time estimate
- District risk mapping

Cardiac Engine:

- HRV baseline comparison
- HRV drop greater than 15 percent
- Heart rate, sleep, and stress scoring
- Doctor/family alert trigger

## Low-Connectivity Behavior

- ASHA workers can call IVR or send SMS.
- Pharmacy can send category-only SMS such as `FEVER 20 HOSKOTE`.
- Frontend includes offline demo data and polling fallback.
- Care plans are SMS-friendly and do not require smartphones.
- External integrations are optional adapters, not hard dependencies.

## Security Model

- JWT bearer tokens
- Phone OTP login
- Role-based endpoint guards
- Audit log table
- Consent fields for wearable data
- Anonymous pharmacy ingestion
- Environment variables for secrets

## Deployment Targets

- Local: SQLite + Vite + FastAPI
- Docker: frontend, backend, Redis, Celery worker
- Production: PostgreSQL, managed Redis, HTTPS, secret manager, observability
