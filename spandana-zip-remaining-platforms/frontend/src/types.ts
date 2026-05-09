export type Role = 'asha' | 'urban_user' | 'official' | 'pharmacy' | 'doctor' | 'admin';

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
  severity: 'low' | 'moderate' | 'high' | 'critical' | string;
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
  transcription: string;
  symptoms: string[];
  village?: string | null;
  district?: string | null;
  severity: string;
  case_count: number;
  urgency: boolean;
  language: string;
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

export interface MapRegion {
  name: string;
  district: string;
  latitude: number;
  longitude: number;
  risk: 'low' | 'moderate' | 'high' | 'critical';
  confidence: number;
  cases: number;
}

export interface PublicHealthDashboard {
  summary: Summary;
  regions: MapRegion[];
  alerts: Alert[];
  history: Array<{ date: string; reports: number; alerts: number }>;
}
