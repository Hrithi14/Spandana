export type Role = 'asha' | 'phc_admin';

export interface User {
  id: number;
  phone: string;
  name: string;
  role: Role;
  district?: string | null;
  language?: string | null;
  village_id?: number | null;
  village_name?: string | null;
}

export interface RuntimeConfig {
  common_health_number: string;
  voice_provider: string;
  twilio_incoming_webhook: string;
  exotel_recording_webhook: string;
  bhashini_configured: boolean;
  sms_configured: boolean;
}

export interface Report {
  id: number;
  village_name?: string | null;
  district?: string | null;
  patient_age?: number | null;
  symptoms: string[];
  duration_days?: number | null;
  transcript_text: string;
  risk_level: string;
  urgency_level: string;
  possible_disease?: string | null;
  confidence?: number | null;
  reasons?: string[] | null;
  created_at: string;
}

export interface DiseasePrediction {
  id: number;
  patient_report_id: number;
  possible_disease: string;
  confidence: number;
  risk_level: string;
  urgency_level: string;
  reasons: string[];
  created_at: string;
}

export interface ManualReportResponse {
  report: Report;
  prediction: DiseasePrediction;
  outbreakAlert?: Alert | null;
}

export interface Alert {
  id: number;
  village_name: string;
  district?: string | null;
  disease: string;
  symptoms: string[];
  risk_level: string;
  message: string;
  status: string;
  created_at: string;
}

export interface AshaDashboard {
  profile: User;
  metrics: {
    houses_visited_today: number;
    calls_completed_today: number;
    active_alerts: number;
    high_risk_cases: number;
  };
  reports: Report[];
  alerts: Alert[];
}

export interface PhcDashboard {
  metrics: {
    reports_today: number;
    total_reports_30d: number;
    active_alerts: number;
    high_risk_cases: number;
  };
  reports: Report[];
  alerts: Alert[];
  trends: Array<{ day: string; reports: number; high_risk: number }>;
  villages: Array<{
    village_name: string;
    district: string;
    reports: number;
    high_risk: number;
    risk_level: string;
    latitude: number;
    longitude: number;
    last_report: string;
  }>;
}
