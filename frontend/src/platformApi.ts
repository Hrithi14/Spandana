import axios from 'axios';
import type {
  AdminSystem,
  AiPredictions,
  Alert,
  ApiMonitoring,
  AshaReport,
  AuditLog,
  CarePlan,
  DataSource,
  DistrictAnalytics,
  Integration,
  MapRegion,
  NotificationItem,
  PharmacyReport,
  PublicHealthDashboard,
  ResourceRequest,
  Role,
  Summary,
  SymptomLog,
  User,
  Village,
  WearableTrends
} from './platformTypes';

const API_URL = import.meta.env.VITE_API_URL || '/api';
const PLATFORM_ROLE_KEY = 'spandana_platform_role';

interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export const http = axios.create({
  baseURL: API_URL
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('spandana_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

async function unwrap<T>(promise: Promise<{ data: T }>): Promise<T> {
  const response = await promise;
  return response.data;
}

function platformUser(user: User): User {
  const storedRole = localStorage.getItem(PLATFORM_ROLE_KEY) as Role | null;
  if (storedRole && (user.role as string) === 'phc_admin') {
    return { ...user, role: storedRole };
  }
  return user;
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
    const response = await unwrap<{ message: string; dev_otp?: string }>(
      http.post('/auth/request-otp', { phone, role: 'phc_admin' })
    );
    return { message: response.message, demo_otp: response.dev_otp };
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
    const response = await unwrap<TokenResponse>(
      http.post('/auth/verify-otp', {
        ...payload,
        role: 'phc_admin'
      })
    );
    localStorage.setItem(PLATFORM_ROLE_KEY, payload.role);
    return {
      ...response,
      user: {
        ...response.user,
        role: payload.role,
        name: payload.name || response.user.name,
        location: payload.location || response.user.location,
        district: payload.district || response.user.district,
        language: payload.language || response.user.language
      }
    };
  },
  async me() {
    return platformUser(await unwrap<User>(http.get('/auth/me')));
  },
  summary() {
    return unwrap<Summary>(http.get('/dashboard/summary'));
  },
  publicHealth() {
    return unwrap<PublicHealthDashboard>(http.get('/dashboard/public-health'));
  },
  alerts() {
    return unwrap<Alert[]>(http.get('/alerts'));
  },
  actionAlert(id: number, action: string, notes?: string) {
    return unwrap<Alert>(http.post(`/alerts/${id}/action`, { action, notes }));
  },
  ashaReports() {
    return unwrap<AshaReport[]>(http.get('/asha-reports'));
  },
  createAshaReport(payload: {
    transcription: string;
    village?: string;
    district?: string;
    language?: string;
    latitude?: number;
    longitude?: number;
  }) {
    return unwrap<AshaReport>(http.post('/asha-reports', payload));
  },
  verifyAshaReport(id: number, status = 'verified') {
    return unwrap<AshaReport>(http.post(`/asha-reports/${id}/verify`, null, { params: { status } }));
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
    return unwrap<AshaReport>(http.post('/asha-reports/upload-photo', formData));
  },
  pharmacyReports() {
    return unwrap<PharmacyReport[]>(http.get('/pharmacy/reports'));
  },
  createPharmacyReport(payload: { medicine_category: string; quantity: number; location: string; district?: string }) {
    return unwrap<PharmacyReport>(http.post('/pharmacy/reports', payload));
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
    return unwrap(http.post('/wearables/sync', payload));
  },
  cardiacRisk(userId: number) {
    return unwrap<{ risk_score: number; level: string; reasons: string[]; hrv_drop_percent?: number }>(http.get(`/wearables/risk/${userId}`));
  },
  generateCarePlan(payload: { user_id: number; symptoms: string[]; diseases?: string[]; medications?: string[] }) {
    return unwrap<CarePlan>(http.post('/care-plans/generate', payload));
  },
  carePlans(userId: number) {
    return unwrap<CarePlan[]>(http.get(`/care-plans/${userId}`));
  },
  logSymptoms(payload: { user_id?: number; symptoms: string[]; severity: string; notes?: string }) {
    return unwrap<SymptomLog>(http.post('/symptoms', payload));
  },
  symptomLogs() {
    return unwrap<SymptomLog[]>(http.get('/symptoms'));
  },
  users() {
    return unwrap<User[]>(http.get('/users'));
  },
  updateUserRole(userId: number, role: Role) {
    return unwrap<User>(http.patch(`/users/${userId}/role`, { role }));
  },
  villages() {
    return unwrap<Village[]>(http.get('/villages'));
  },
  districtMap() {
    return unwrap<MapRegion[]>(http.get('/maps/districts'));
  },
  districtAnalytics() {
    return unwrap<DistrictAnalytics>(http.get('/analytics/districts'));
  },
  aiPredictions() {
    return unwrap<AiPredictions>(http.get('/ai/predictions'));
  },
  wearableTrends() {
    return unwrap<WearableTrends>(http.get('/wearables/trends'));
  },
  notifications() {
    return unwrap<NotificationItem[]>(http.get('/notifications'));
  },
  createNotification(payload: { title: string; message: string; channel?: string; district?: string; severity?: string }) {
    return unwrap<NotificationItem>(http.post('/notifications', payload));
  },
  resourceRequests() {
    return unwrap<ResourceRequest[]>(http.get('/resource-requests'));
  },
  createResourceRequest(payload: { request_type: string; district: string; location?: string; quantity: number; priority: string; notes?: string }) {
    return unwrap<ResourceRequest>(http.post('/resource-requests', payload));
  },
  adminSystem() {
    return unwrap<AdminSystem>(http.get('/admin/system'));
  },
  apiMonitoring() {
    return unwrap<ApiMonitoring>(http.get('/admin/api-monitoring'));
  },
  dataSources() {
    return unwrap<DataSource[]>(http.get('/admin/data-sources'));
  },
  auditLogs() {
    return unwrap<AuditLog[]>(http.get('/admin/audit-logs'));
  },
  integrations() {
    return unwrap<Integration[]>(http.get('/admin/integrations'));
  }
};
