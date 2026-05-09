import axios from 'axios';
import type { AshaDashboard, ManualReportResponse, PhcDashboard, RuntimeConfig, Role, User } from './ruralTypes';

function defaultApiUrl() {
  if (typeof window === 'undefined') return '/api';
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') return 'http://127.0.0.1:4100/api';
  return '/api';
}

const API_URL = import.meta.env.VITE_API_URL || defaultApiUrl();
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || (API_URL.startsWith('http') ? API_URL.replace(/\/api$/, '') : window.location.origin);

interface TokenResponse {
  access_token: string;
  token_type: 'bearer';
  user: User;
}

const http = axios.create({ baseURL: API_URL });

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('spandana_rural_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

async function unwrap<T>(promise: Promise<{ data: T }>): Promise<T> {
  const response = await promise;
  return response.data;
}

export const api = {
  requestOtp(payload: { phone: string; role: Role }) {
    return unwrap<{ message: string; dev_otp?: string }>(http.post('/auth/request-otp', payload));
  },
  verifyOtp(payload: {
    phone: string;
    role: Role;
    code: string;
    name: string;
    district?: string;
    village_name?: string;
    language?: string;
  }) {
    return unwrap<TokenResponse>(http.post('/auth/verify-otp', payload));
  },
  me() {
    return unwrap<User>(http.get('/auth/me'));
  },
  config() {
    return unwrap<RuntimeConfig>(http.get('/dashboard/config'));
  },
  ashaDashboard() {
    return unwrap<AshaDashboard>(http.get('/dashboard/asha'));
  },
  phcDashboard() {
    return unwrap<PhcDashboard>(http.get('/dashboard/phc'));
  },
  createManualReport(payload: { transcript: string; village_name?: string; district?: string }) {
    return unwrap<ManualReportResponse>(http.post('/reports/manual', payload));
  },
  synthesizeSpeech(payload: { text: string; language: string }) {
    return unwrap<Blob>(http.post('/tts/report', payload, { responseType: 'blob' }));
  },
  updateDailyVisits(houses_visited: number) {
    return unwrap(http.post('/reports/daily-visits', { houses_visited }));
  }
};
