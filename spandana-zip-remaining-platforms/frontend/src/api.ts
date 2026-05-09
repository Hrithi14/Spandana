import type {
  Alert,
  AshaReport,
  CarePlan,
  PharmacyReport,
  PublicHealthDashboard,
  Role,
  Summary,
  User
} from './types';

const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('spandana_token');
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || response.statusText);
  }
  return response.json() as Promise<T>;
}

export const api = {
  apiUrl: API_URL,
  websocketUrl() {
    const explicit = import.meta.env.VITE_WS_URL;
    if (explicit) return explicit;
    const base = API_URL.startsWith('http')
      ? API_URL.replace(/^http/, 'ws')
      : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}${API_URL}`;
    return `${base}/ws/alerts`;
  },
  async requestOtp(phone: string) {
    return request<{ message: string; demo_otp?: string }>('/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, channel: 'demo' })
    });
  },
  async verifyOtp(payload: {
    phone: string;
    code: string;
    role: Role;
    name?: string;
    location?: string;
    district?: string;
    language?: string;
  }) {
    return request<TokenResponse>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  me() {
    return request<User>('/auth/me');
  },
  summary() {
    return request<Summary>('/dashboard/summary');
  },
  publicHealth() {
    return request<PublicHealthDashboard>('/dashboard/public-health');
  },
  alerts() {
    return request<Alert[]>('/alerts');
  },
  actionAlert(id: number, action: string) {
    return request<Alert>(`/alerts/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ action })
    });
  },
  ashaReports() {
    return request<AshaReport[]>('/asha-reports');
  },
  createAshaReport(payload: {
    transcription: string;
    village?: string;
    district?: string;
    language?: string;
    latitude?: number;
    longitude?: number;
  }) {
    return request<AshaReport>('/asha-reports', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  uploadAshaPhoto(payload: {
    file: File;
    transcription: string;
    village?: string;
    district?: string;
    language?: string;
  }) {
    const formData = new FormData();
    formData.set('file', payload.file);
    formData.set('transcription', payload.transcription);
    if (payload.village) formData.set('village', payload.village);
    if (payload.district) formData.set('district', payload.district);
    if (payload.language) formData.set('language', payload.language);
    return request<AshaReport>('/asha-reports/upload-photo', {
      method: 'POST',
      body: formData
    });
  },
  pharmacyReports() {
    return request<PharmacyReport[]>('/pharmacy/reports');
  },
  createPharmacyReport(payload: { medicine_category: string; quantity: number; location: string; district?: string }) {
    return request<PharmacyReport>('/pharmacy/reports', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  syncWearable(payload: {
    user_id: number;
    hrv?: number;
    sleep_hours?: number;
    heart_rate?: number;
    activity_steps?: number;
    stress?: number;
    source?: string;
  }) {
    return request('/wearables/sync', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  cardiacRisk(userId: number) {
    return request<{ risk_score: number; level: string; reasons: string[]; hrv_drop_percent?: number }>(`/wearables/risk/${userId}`);
  },
  generateCarePlan(payload: { user_id: number; symptoms: string[]; diseases?: string[]; medications?: string[] }) {
    return request<CarePlan>('/care-plans/generate', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },
  carePlans(userId: number) {
    return request<CarePlan[]>(`/care-plans/${userId}`);
  },
  logSymptoms(payload: { user_id?: number; symptoms: string[]; severity: string; notes?: string }) {
    return request<{ id: number; message: string }>('/symptoms', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }
};
