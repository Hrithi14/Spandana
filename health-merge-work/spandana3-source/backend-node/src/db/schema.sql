CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS villages (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  district TEXT NOT NULL,
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  population INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (name, district)
);

CREATE TABLE IF NOT EXISTS asha_workers (
  id BIGSERIAL PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  village_id BIGINT REFERENCES villages(id),
  district TEXT,
  language TEXT NOT NULL DEFAULT 'kn',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS phc_officers (
  id BIGSERIAL PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  district TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id BIGSERIAL PRIMARY KEY,
  phone TEXT NOT NULL,
  role TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS call_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  call_sid TEXT,
  from_phone TEXT NOT NULL,
  asha_worker_id BIGINT REFERENCES asha_workers(id),
  status TEXT NOT NULL DEFAULT 'started',
  language TEXT NOT NULL DEFAULT 'kn',
  collected JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS patient_reports (
  id BIGSERIAL PRIMARY KEY,
  asha_worker_id BIGINT REFERENCES asha_workers(id),
  village_id BIGINT REFERENCES villages(id),
  village_name TEXT,
  district TEXT,
  patient_age INTEGER,
  symptoms TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  duration_days INTEGER,
  transcript_text TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  urgency_level TEXT NOT NULL,
  source_call_sid TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transcripts (
  id BIGSERIAL PRIMARY KEY,
  call_session_id UUID REFERENCES call_sessions(id) ON DELETE SET NULL,
  provider_recording_url TEXT,
  language TEXT NOT NULL,
  transcript_text TEXT NOT NULL,
  turn_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS disease_predictions (
  id BIGSERIAL PRIMARY KEY,
  patient_report_id BIGINT NOT NULL REFERENCES patient_reports(id) ON DELETE CASCADE,
  possible_disease TEXT NOT NULL,
  confidence NUMERIC(5, 4) NOT NULL,
  risk_level TEXT NOT NULL,
  urgency_level TEXT NOT NULL,
  reasons TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS outbreak_alerts (
  id BIGSERIAL PRIMARY KEY,
  village_id BIGINT REFERENCES villages(id),
  village_name TEXT NOT NULL,
  district TEXT,
  disease TEXT NOT NULL,
  symptoms TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  risk_level TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sms_logs (
  id BIGSERIAL PRIMARY KEY,
  recipient_phone TEXT NOT NULL,
  recipient_type TEXT NOT NULL,
  message TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_message_id TEXT,
  status TEXT NOT NULL,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS daily_visits (
  id BIGSERIAL PRIMARY KEY,
  asha_worker_id BIGINT NOT NULL REFERENCES asha_workers(id) ON DELETE CASCADE,
  village_id BIGINT REFERENCES villages(id),
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  houses_visited INTEGER NOT NULL DEFAULT 0,
  calls_completed INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (asha_worker_id, visit_date)
);

CREATE INDEX IF NOT EXISTS idx_patient_reports_village_created ON patient_reports(village_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_patient_reports_district_created ON patient_reports(district, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transcripts_session ON transcripts(call_session_id, turn_index);
CREATE INDEX IF NOT EXISTS idx_outbreak_alerts_status_created ON outbreak_alerts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON call_sessions(status);
