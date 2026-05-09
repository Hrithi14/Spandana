# Spandana API Quick Reference

This filtered extraction exposes the Urban User, Health Officer, and Pharmacy web platforms. Field-report APIs can remain as backend data sources, but the rural dashboard from the archive is not included in the extracted frontend.

Base URL:

```text
http://localhost:8000/api/v1
```

Local OTP is `123456` when `ENVIRONMENT=local`.

## Auth

```http
POST /auth/request-otp
Content-Type: application/json

{
  "phone": "+919900000001",
  "channel": "demo"
}
```

```http
POST /auth/verify-otp
Content-Type: application/json

{
  "phone": "+919900000001",
  "code": "123456",
  "role": "asha",
  "name": "Sunita",
  "location": "Hoskote Village",
  "district": "Kolar",
  "language": "kn"
}
```

Use the returned token:

```http
Authorization: Bearer <access_token>
```

## ASHA Voice/Text Report

```http
POST /asha-reports
Authorization: Bearer <asha_token>
Content-Type: application/json

{
  "transcription": "I visited 5 homes. Three people have fever and cough in Hoskote village.",
  "village": "Hoskote",
  "district": "Kolar",
  "language": "en"
}
```

The Diagnostic Agent extracts symptoms, case count, severity, urgency, and location.

## ASHA Report Photo

```http
POST /asha-reports/upload-photo
Authorization: Bearer <asha_token>
Content-Type: multipart/form-data

file=<image>
transcription=Uploaded lab report photo
village=Hoskote
district=Kolar
language=en
```

The local report-vision analyzer stores image quality metadata and runs OCR when Tesseract is available.

## Twilio/Bhashini Voice Webhook

```http
POST /asha-reports/voice-webhook
Content-Type: multipart/form-data

transcription=Three fever cases in Hoskote
from_phone=+919900000001
village=Hoskote
district=Kolar
language=en
```

Production flow: Twilio call recording -> Bhashini speech-to-text -> this webhook.

## Pharmacy Surveillance

```http
POST /pharmacy/reports
Authorization: Bearer <pharmacy_token>
Content-Type: application/json

{
  "medicine_category": "fever",
  "quantity": 42,
  "location": "Hoskote",
  "district": "Kolar",
  "source": "dashboard"
}
```

SMS ingestion format:

```http
POST /pharmacy/sms
Content-Type: application/json

{
  "body": "FEVER 20 HOSKOTE",
  "from_phone": "+919900000004"
}
```

No patient names or identifiers are stored.

## Wearable Sync

```http
POST /wearables/sync
Authorization: Bearer <urban_user_token>
Content-Type: application/json

{
  "user_id": 2,
  "hrv": 44,
  "sleep_hours": 6.4,
  "heart_rate": 84,
  "activity_steps": 7245,
  "stress": 0.46,
  "source": "Google Fit"
}
```

HRV drop above 15 percent contributes to cardiac-risk alerts.

## Dashboard

```http
GET /dashboard/summary
GET /dashboard/public-health
GET /alerts
POST /alerts/{alert_id}/action
```

Alert action payload:

```json
{
  "action": "deploy_testing",
  "notes": "Team assigned to Hoskote PHC"
}
```

Allowed actions:

```text
deploy_testing, request_fogging, send_public_sms, request_stock, acknowledge, resolve, false_positive
```

## Realtime Stream

```text
ws://localhost:8000/api/v1/ws/alerts
```

The frontend listens to this stream and falls back to 15-second polling.
