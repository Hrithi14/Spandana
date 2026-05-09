export type Role = 'asha' | 'urban_user' | 'official' | 'pharmacy' | 'doctor' | 'admin';
export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical';

export interface User {
  id: number;
  phone: string;
  role: Role;
  name?: string | null;
  location?: string | null;
  district?: string | null;
  language: string;
  age?: number | null;
  gender?: string | null;
  allergies: string[];
  medications: string[];
  diseases: string[];
  wearable_consent: boolean;
  created_at: string;
}

export interface Summary {
  total_reports_today: number;
  people_reported: number;
  urgent_alerts: number;
  active_alerts: number;
  pharmacy_spike_percent: number;
  health_score: number;
  district_risk: string;
}

export interface Alert {
  id: number;
  type: string;
  title: string;
  severity: RiskLevel | string;
  district?: string | null;
  location?: string | null;
  confidence: number;
  status: string;
  lead_time_days: number;
  source_breakdown: Record<string, unknown>;
  recommended_actions: string[];
  created_at: string;
}

export interface AshaReport {
  id: number;
  asha_worker_id?: number | null;
  transcription: string;
  symptoms: string[];
  village?: string | null;
  district?: string | null;
  severity: RiskLevel | string;
  case_count: number;
  urgency: boolean;
  language: string;
  audio_url?: string | null;
  photo_path?: string | null;
  photo_analysis?: Record<string, unknown> | null;
  mental_health_risk: number;
  latitude?: number | null;
  longitude?: number | null;
  verified_status: string;
  created_at: string;
}

export interface PharmacyReport {
  id: number;
  pharmacy_id?: number | null;
  medicine_category: string;
  quantity: number;
  location: string;
  district?: string | null;
  source: string;
  created_at: string;
}

export interface CarePlan {
  id: number;
  user_id: number;
  recommendations: string[];
  reminders: Array<Record<string, unknown>>;
  family_alert: boolean;
  created_at: string;
}

export interface SymptomLog {
  id: number;
  user_id?: number | null;
  symptoms: string[];
  severity: RiskLevel | string;
  notes?: string | null;
  created_at: string;
}

export interface MapRegion {
  name: string;
  district: string;
  latitude: number;
  longitude: number;
  risk: RiskLevel;
  confidence: number;
  cases: number;
  population?: number;
  officer?: string;
  beds_available?: number;
  testing_teams?: number;
}

export interface PublicHealthDashboard {
  summary: Summary;
  regions: MapRegion[];
  alerts: Alert[];
  history: Array<{ date: string; reports: number; alerts: number }>;
}

export interface Village {
  name: string;
  district: string;
  latitude: number;
  longitude: number;
  risk: RiskLevel | string;
  cases: number;
  last_report: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  channel: string;
  district?: string | null;
  severity: RiskLevel | string;
  read: boolean;
  created_at: string;
}

export interface DistrictAnalytics {
  regions: MapRegion[];
  timeline: Array<{ date: string; reports: number; alerts: number; pharmacy: number; wearable: number; prediction: number }>;
  diseases: Array<{ name: string; cases: number; confidence: number }>;
  response: Array<{ metric: string; value: number }>;
}

export interface AiPredictions {
  forecasts: Array<{
    district: string;
    location: string;
    disease: string;
    probability: number;
    lead_time_days: number;
    drivers: string[];
  }>;
  model_outputs: {
    symptom_extraction: Record<string, unknown>;
    risk_scoring: Record<string, unknown>;
    mental_health: Record<string, unknown>;
    hrv_anomaly: Record<string, unknown>;
  };
  lead_time: Array<{ date: string; prediction: number; reports: number; alerts: number }>;
}

export interface WearableTrends {
  trend: Array<{ date: string; reports: number; alerts: number; pharmacy: number; wearable: number; prediction: number }>;
  risk: { risk_score: number; level: string; reasons: string[]; hrv_drop_percent?: number };
  metrics: Array<{ label: string; value: number; change: string }>;
}

export interface ResourceRequest {
  id: number;
  request_type: string;
  district: string;
  location?: string | null;
  quantity: number;
  priority: string;
  status: string;
  notes?: string | null;
  created_at: string;
}

export interface AdminSystem {
  total_users: number;
  total_reports: number;
  active_alerts: number;
  api_health: number;
  server_status: string;
  database: string;
  uptime: string;
  queue_depth: number;
}

export interface ApiMonitoring {
  timeline: Array<{ date: string; reports: number; alerts: number; pharmacy: number; wearable: number; prediction: number }>;
  endpoints: Array<{ path: string; response_ms: number; uptime: number; status: string }>;
}

export interface DataSource {
  name: string;
  type: string;
  health: number;
  last_sync: string;
  records_today: number;
}

export interface AuditLog {
  id: number;
  actor_id?: number | null;
  action: string;
  entity: string;
  entity_id?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Integration {
  name: string;
  status: string;
  latency_ms: number;
  purpose: string;
}
