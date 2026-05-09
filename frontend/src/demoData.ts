import type { Alert, AshaReport, CarePlan, PharmacyReport, PublicHealthDashboard, Role, Summary, User } from './platformTypes';

export const demoSummary: Summary = {
  total_reports_today: 5,
  people_reported: 15,
  urgent_alerts: 1,
  active_alerts: 7,
  pharmacy_spike_percent: 230,
  health_score: 82,
  district_risk: 'High'
};

export const demoAlerts: Alert[] = [
  {
    id: 1,
    type: 'outbreak_prediction',
    title: 'Dengue outbreak predicted in Hoskote Block',
    severity: 'high',
    district: 'Kolar',
    location: 'Hoskote',
    confidence: 0.84,
    status: 'open',
    lead_time_days: 6,
    source_breakdown: { asha_reports: 15, pharmacy_sales: 230, wearable_anomalies: 4 },
    recommended_actions: ['Deploy testing team', 'Request fogging', 'Send public SMS alert'],
    created_at: new Date().toISOString()
  },
  {
    id: 2,
    type: 'pharmacy_spike',
    title: 'Fever cases rising in Mulbagal Block',
    severity: 'moderate',
    district: 'Kolar',
    location: 'Mulbagal',
    confidence: 0.66,
    status: 'open',
    lead_time_days: 5,
    source_breakdown: { pharmacy_sales: 124 },
    recommended_actions: ['Verify ASHA reports', 'Prepare medicine stock'],
    created_at: new Date().toISOString()
  },
  {
    id: 3,
    type: 'symptom_cluster',
    title: 'Diarrhea cases rising in Bangarapet Block',
    severity: 'low',
    district: 'Kolar',
    location: 'Bangarapet',
    confidence: 0.43,
    status: 'open',
    lead_time_days: 4,
    source_breakdown: { asha_reports: 6 },
    recommended_actions: ['Monitor next 48 hours'],
    created_at: new Date().toISOString()
  }
];

export const demoReports: AshaReport[] = [
  {
    id: 1,
    transcription: 'I visited 5 homes. Three people have fever and cough in Hoskote village.',
    symptoms: ['fever', 'cough'],
    village: 'Hoskote',
    district: 'Kolar',
    severity: 'high',
    case_count: 3,
    urgency: true,
    language: 'en',
    photo_path: null,
    photo_analysis: null,
    mental_health_risk: 0.18,
    latitude: 13.0707,
    longitude: 77.7981,
    verified_status: 'pending',
    created_at: new Date().toISOString()
  },
  {
    id: 2,
    transcription: 'Two children have diarrhea and weakness in Bangarapet block.',
    symptoms: ['diarrhea', 'fatigue'],
    village: 'Bangarapet',
    district: 'Kolar',
    severity: 'moderate',
    case_count: 2,
    urgency: false,
    language: 'en',
    photo_path: null,
    photo_analysis: null,
    mental_health_risk: 0.21,
    latitude: 12.9912,
    longitude: 78.178,
    verified_status: 'pending',
    created_at: new Date().toISOString()
  }
];

export const demoPharmacyReports: PharmacyReport[] = [
  { id: 1, medicine_category: 'fever', quantity: 42, location: 'Hoskote', district: 'Kolar', source: 'dashboard', created_at: new Date().toISOString() },
  { id: 2, medicine_category: 'cough', quantity: 24, location: 'Mulbagal', district: 'Kolar', source: 'sms', created_at: new Date().toISOString() },
  { id: 3, medicine_category: 'ors', quantity: 14, location: 'Bangarapet', district: 'Kolar', source: 'api', created_at: new Date().toISOString() }
];

export const demoCarePlans: CarePlan[] = [
  {
    id: 1,
    user_id: 2,
    recommendations: ['30 min walk', 'Drink 8 glasses of water', 'Take medicines on schedule'],
    reminders: [{ title: 'Take medicine', time: '20:00', channel: 'app' }],
    family_alert: false,
    created_at: new Date().toISOString()
  }
];

export const demoPublicHealth: PublicHealthDashboard = {
  summary: demoSummary,
  regions: [
    { name: 'Hoskote', district: 'Kolar', latitude: 13.0707, longitude: 77.7981, risk: 'high', confidence: 0.84, cases: 24 },
    { name: 'Mulbagal', district: 'Kolar', latitude: 13.1635, longitude: 78.3935, risk: 'moderate', confidence: 0.62, cases: 12 },
    { name: 'Bangarapet', district: 'Kolar', latitude: 12.9912, longitude: 78.178, risk: 'low', confidence: 0.38, cases: 5 }
  ],
  alerts: demoAlerts,
  history: [
    { date: 'May 2', reports: 16, alerts: 3 },
    { date: 'May 3', reports: 18, alerts: 3 },
    { date: 'May 4', reports: 22, alerts: 5 },
    { date: 'May 5', reports: 25, alerts: 5 },
    { date: 'May 6', reports: 28, alerts: 6 },
    { date: 'May 7', reports: 31, alerts: 7 },
    { date: 'May 8', reports: 35, alerts: 7 }
  ]
};

export function demoUser(profile: { phone: string; role: Role; name: string; location: string; district: string; language: string }): User {
  return {
    id: profile.role === 'asha' ? 1 : profile.role === 'urban_user' ? 2 : profile.role === 'official' ? 3 : 4,
    phone: profile.phone,
    role: profile.role,
    name: profile.name,
    location: profile.location,
    district: profile.district,
    language: profile.language,
    age: null,
    gender: null,
    allergies: [],
    medications: ['Metformin'],
    diseases: [],
    wearable_consent: profile.role === 'urban_user',
    created_at: new Date().toISOString()
  };
}
