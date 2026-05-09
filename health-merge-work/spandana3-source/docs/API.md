# Spandana Speech Report API

Base URL:

```text
http://localhost:4100/api
```

## Runtime Config

```http
GET /dashboard/config
```

Returns runtime dashboard settings and optional provider status.

## OTP Login

```http
POST /auth/request-otp
Content-Type: application/json

{
  "phone": "+919876543210",
  "role": "asha"
}
```

```http
POST /auth/verify-otp
Content-Type: application/json

{
  "phone": "+919876543210",
  "role": "asha",
  "code": "123456",
  "name": "ASHA Worker Name",
  "district": "Kolar",
  "village_name": "Hoskote",
  "language": "kn"
}
```

Roles:

```text
asha, phc_admin
```

Use the returned JWT:

```http
Authorization: Bearer <access_token>
```

## Speech Report

Browser speech recognition happens in the frontend. Submit the converted transcript here:

```http
POST /reports/manual
Authorization: Bearer <asha_token>
Content-Type: application/json

{
  "transcript": "Patient age 32 from Hoskote village has fever and body pain for 3 days. Two people affected."
}
```

The backend stores the report, creates a risk prediction, updates ASHA daily counts, and emits Socket.IO dashboard events.

## Dashboards

```http
GET /dashboard/asha
GET /dashboard/phc
GET /reports
GET /reports/alerts
POST /reports/daily-visits
```

## Optional Voice Webhooks

The old phone-call endpoints are still available for provider integrations:

```http
POST /voice/twilio/incoming
POST /voice/twilio/answer?sessionId=<uuid>&turn=1
POST /voice/exotel/recording
```

They are not required for the website speech workflow.

## AI Service

Optional base URL:

```text
http://localhost:9000
```

If it is not running in development, the Node backend uses its built-in local analysis fallback.
