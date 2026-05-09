import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bell,
  Brain,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Database,
  Download,
  FlaskConical,
  HeartPulse,
  Home,
  Hospital,
  Layers,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  Network,
  Phone,
  Pill,
  Plus,
  Radar,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Siren,
  Smartphone,
  Sparkles,
  Stethoscope,
  Store,
  Sun,
  TestTube2,
  Upload,
  UserCog,
  Users,
  Wifi
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import L from 'leaflet';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, Route, BrowserRouter as Router, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis
} from 'recharts';
import { create } from 'zustand';
import { api } from './api';
import { demoAlerts, demoCarePlans, demoPharmacyReports, demoPublicHealth, demoReports, demoSummary } from './demoData';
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
  RiskLevel,
  Role,
  Summary,
  SymptomLog,
  User,
  Village,
  WearableTrends
} from './types';

const roleHome: Record<Role, string> = {
  asha: '/asha/home',
  urban_user: '/urban/dashboard',
  official: '/officer/dashboard',
  pharmacy: '/officer/pharmacy-data',
  doctor: '/urban/doctor-connect',
  admin: '/admin/system-overview'
};

const demoProfiles: Record<'asha' | 'urban' | 'official' | 'admin', { phone: string; role: Role; name: string; location: string; district: string; language: string }> = {
  asha: {
    phone: '+919900000001',
    role: 'asha',
    name: 'Sunita',
    location: 'Hoskote Village',
    district: 'Kolar',
    language: 'kn'
  },
  urban: {
    phone: '+919900000002',
    role: 'urban_user',
    name: 'Vikram',
    location: 'Bengaluru',
    district: 'Bengaluru Urban',
    language: 'en'
  },
  official: {
    phone: '+919900000003',
    role: 'official',
    name: 'Dr. Nandini',
    location: 'Kolar District',
    district: 'Kolar',
    language: 'en'
  },
  admin: {
    phone: '+919900000005',
    role: 'admin',
    name: 'Ananya Rao',
    location: 'Command Center',
    district: 'Karnataka',
    language: 'en'
  }
};

const fallbackVillages: Village[] = [
  { name: 'Hoskote', district: 'Kolar', latitude: 13.0707, longitude: 77.7981, risk: 'high', cases: 24, last_report: new Date().toISOString() },
  { name: 'Mulbagal', district: 'Kolar', latitude: 13.1635, longitude: 78.3935, risk: 'moderate', cases: 12, last_report: new Date().toISOString() },
  { name: 'Bangarapet', district: 'Kolar', latitude: 12.9912, longitude: 78.178, risk: 'low', cases: 5, last_report: new Date().toISOString() },
  { name: 'Malur', district: 'Kolar', latitude: 13.0035, longitude: 77.9389, risk: 'low', cases: 4, last_report: new Date().toISOString() }
];

const fallbackAnalytics: DistrictAnalytics = {
  regions: demoPublicHealth.regions,
  timeline: [
    { date: 'Apr 29', reports: 18, alerts: 2, pharmacy: 42, wearable: 21, prediction: 0.25 },
    { date: 'Apr 30', reports: 22, alerts: 3, pharmacy: 51, wearable: 24, prediction: 0.34 },
    { date: 'May 1', reports: 28, alerts: 4, pharmacy: 64, wearable: 29, prediction: 0.46 },
    { date: 'May 2', reports: 31, alerts: 5, pharmacy: 78, wearable: 32, prediction: 0.57 },
    { date: 'May 3', reports: 35, alerts: 7, pharmacy: 92, wearable: 38, prediction: 0.68 },
    { date: 'May 4', reports: 41, alerts: 8, pharmacy: 116, wearable: 41, prediction: 0.76 },
    { date: 'May 5', reports: 44, alerts: 9, pharmacy: 128, wearable: 47, prediction: 0.82 }
  ],
  diseases: [
    { name: 'Dengue-like fever', cases: 42, confidence: 0.84 },
    { name: 'Respiratory infection', cases: 28, confidence: 0.67 },
    { name: 'Acute diarrheal disease', cases: 19, confidence: 0.61 }
  ],
  response: [
    { metric: 'Testing teams deployed', value: 7 },
    { metric: 'SMS alerts sent', value: 12480 },
    { metric: 'Medicine kits moved', value: 420 }
  ]
};

const fallbackPredictions: AiPredictions = {
  forecasts: [
    { district: 'Kolar', location: 'Hoskote', disease: 'Dengue-like fever', probability: 0.84, lead_time_days: 6, drivers: ['Fever clusters', 'Pharmacy spike', 'HRV anomalies'] },
    { district: 'Kolar', location: 'Mulbagal', disease: 'Seasonal fever', probability: 0.62, lead_time_days: 5, drivers: ['Cough medicine sales', 'School absenteeism'] },
    { district: 'Kolar', location: 'Bangarapet', disease: 'Diarrheal disease', probability: 0.48, lead_time_days: 4, drivers: ['ORS movement', 'ASHA reports'] }
  ],
  model_outputs: {
    symptom_extraction: { precision: 0.91, recall: 0.88, latest_terms: ['fever', 'cough', 'rash'] },
    risk_scoring: { score: 0.78, level: 'high', confidence: 0.84 },
    mental_health: { risk: 0.31, signals: ['stress tone', 'sleep disruption'] },
    hrv_anomaly: { drop_percent: 18.4, affected_users: 128 }
  },
  lead_time: fallbackAnalytics.timeline
};

const fallbackWearables: WearableTrends = {
  trend: fallbackAnalytics.timeline,
  risk: { risk_score: 0.42, level: 'moderate', reasons: ['HRV drop across cohort', 'sleep disruption'], hrv_drop_percent: 12.4 },
  metrics: [
    { label: 'HRV anomalies', value: 128, change: '+18%' },
    { label: 'Sleep disruptions', value: 342, change: '+11%' },
    { label: 'Stress index', value: 61, change: '+7%' }
  ]
};

const fallbackAdminSystem: AdminSystem = {
  total_users: 5,
  total_reports: 156,
  active_alerts: 7,
  api_health: 99.96,
  server_status: 'healthy',
  database: 'PostgreSQL-ready SQLAlchemy',
  uptime: '18d 04h',
  queue_depth: 3
};

const fallbackApiMonitoring: ApiMonitoring = {
  timeline: fallbackAnalytics.timeline,
  endpoints: [
    { path: '/auth/verify-otp', response_ms: 72, uptime: 99.9, status: 'operational' },
    { path: '/dashboard/public-health', response_ms: 128, uptime: 99.7, status: 'operational' },
    { path: '/asha-reports', response_ms: 164, uptime: 99.8, status: 'operational' },
    { path: '/alerts', response_ms: 48, uptime: 100, status: 'operational' }
  ]
};

const fallbackDataSources: DataSource[] = [
  { name: 'ASHA voice and web reports', type: 'field', health: 98, last_sync: '2 min ago', records_today: 156 },
  { name: 'Pharmacy category feeds', type: 'pharmacy', health: 94, last_sync: '5 min ago', records_today: 284 },
  { name: 'Wearable trend feeds', type: 'wearable', health: 91, last_sync: '8 min ago', records_today: 1248 },
  { name: 'Bhashini speech adapter', type: 'integration', health: 96, last_sync: '12 min ago', records_today: 43 }
];

const fallbackIntegrations: Integration[] = [
  { name: 'Twilio / Exotel', status: 'configured', latency_ms: 82, purpose: 'SMS and voice alerts' },
  { name: 'Bhashini', status: 'ready', latency_ms: 180, purpose: 'Speech-to-text and translation' },
  { name: 'ABDM / EHR APIs', status: 'sandbox', latency_ms: 240, purpose: 'Hospital records' },
  { name: 'Map services', status: 'openstreetmap', latency_ms: 96, purpose: 'District risk mapping' }
];

const fallbackNotifications: NotificationItem[] = [
  { id: 1, title: 'Dengue watch active', message: 'Hoskote is under 7-day fever surveillance.', channel: 'push', district: 'Kolar', severity: 'high', read: false, created_at: new Date().toISOString() },
  { id: 2, title: 'Follow-up reminders', message: 'Five family visits are due before 5 PM.', channel: 'sms', district: 'Kolar', severity: 'moderate', read: false, created_at: new Date().toISOString() }
];

const fallbackRequests: ResourceRequest[] = [
  { id: 1, request_type: 'Testing team', district: 'Kolar', location: 'Hoskote', quantity: 2, priority: 'high', status: 'approved', notes: 'Fever cluster verification', created_at: new Date().toISOString() },
  { id: 2, request_type: 'Medicine stock', district: 'Kolar', location: 'Mulbagal', quantity: 120, priority: 'medium', status: 'pending', notes: 'ORS and fever medicines', created_at: new Date().toISOString() }
];

interface AuthStore {
  user: User | null;
  token: string | null;
  hydrated: boolean;
  setAuth: (token: string, user: User) => void;
  setUser: (user: User | null) => void;
  setHydrated: (hydrated: boolean) => void;
  clearAuth: () => void;
}

const useAuth = create<AuthStore>((set) => ({
  user: null,
  token: localStorage.getItem('spandana_token'),
  hydrated: false,
  setAuth: (token, user) => {
    localStorage.setItem('spandana_token', token);
    set({ token, user, hydrated: true });
  },
  setUser: (user) => set({ user }),
  setHydrated: (hydrated) => set({ hydrated }),
  clearAuth: () => {
    localStorage.removeItem('spandana_token');
    set({ token: null, user: null, hydrated: true });
  }
}));

interface DataStore {
  summary: Summary;
  alerts: Alert[];
  reports: AshaReport[];
  pharmacyReports: PharmacyReport[];
  carePlans: CarePlan[];
  symptomLogs: SymptomLog[];
  publicHealth: PublicHealthDashboard;
  villages: Village[];
  regions: MapRegion[];
  analytics: DistrictAnalytics;
  predictions: AiPredictions;
  wearables: WearableTrends;
  notifications: NotificationItem[];
  users: User[];
  resourceRequests: ResourceRequest[];
  adminSystem: AdminSystem;
  apiMonitoring: ApiMonitoring;
  dataSources: DataSource[];
  auditLogs: AuditLog[];
  integrations: Integration[];
  loading: boolean;
  liveMessage: string;
  refresh: () => Promise<void>;
  setLiveMessage: (message: string) => void;
  setNotifications: (items: NotificationItem[]) => void;
  setSymptomLogs: (items: SymptomLog[]) => void;
}

const DataContext = createContext<DataStore | null>(null);

function useData() {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within DataProvider');
  return context;
}

function classNames(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

async function safe<T>(loader: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await loader();
  } catch {
    return fallback;
  }
}

function riskTone(value?: string | null): RiskLevel {
  if (value === 'critical' || value === 'high' || value === 'moderate' || value === 'low') return value;
  return 'low';
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function relativeTime(value: string) {
  const normalized = /(?:z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return 'just now';
  const minutes = Math.max(1, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return `${hours}h ago`;
}

export function App() {
  const token = useAuth((state) => state.token);
  const setUser = useAuth((state) => state.setUser);
  const setHydrated = useAuth((state) => state.setHydrated);
  const clearAuth = useAuth((state) => state.clearAuth);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!token) {
        setHydrated(true);
        return;
      }
      try {
        const user = await api.me();
        if (!cancelled) setUser(user);
      } catch {
        clearAuth();
      } finally {
        if (!cancelled) setHydrated(true);
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, [clearAuth, setHydrated, setUser, token]);

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<RootRedirect />} />
        <Route
          element={
            <Protected roles={['asha']}>
              <DataProvider>
                <DashboardLayout />
              </DataProvider>
            </Protected>
          }
        >
          <Route path="/asha/home" element={<AshaHome />} />
          <Route path="/asha/voice-report" element={<AshaVoiceReport />} />
          <Route path="/asha/symptom-reports" element={<AshaSymptomReports />} />
          <Route path="/asha/villages" element={<AshaVillages />} />
          <Route path="/asha/emergency-alerts" element={<AshaEmergencyAlerts />} />
          <Route path="/asha/follow-ups" element={<AshaFollowUps />} />
          <Route path="/asha/mental-health" element={<AshaMentalHealth />} />
          <Route path="/asha/notifications" element={<NotificationsPage audience="asha" />} />
          <Route path="/asha/settings" element={<SettingsPage role="asha" />} />
        </Route>

        <Route
          element={
            <Protected roles={['urban_user']}>
              <DataProvider>
                <DashboardLayout />
              </DataProvider>
            </Protected>
          }
        >
          <Route path="/urban/dashboard" element={<UrbanDashboard />} />
          <Route path="/urban/health-overview" element={<UrbanHealthOverview />} />
          <Route path="/urban/symptoms" element={<UrbanSymptoms />} />
          <Route path="/urban/medications" element={<UrbanMedications />} />
          <Route path="/urban/wellness-plan" element={<UrbanWellnessPlan />} />
          <Route path="/urban/alerts" element={<UrbanAlerts />} />
          <Route path="/urban/doctor-connect" element={<UrbanDoctorConnect />} />
          <Route path="/urban/settings" element={<SettingsPage role="urban_user" />} />
        </Route>

        <Route
          element={
            <Protected roles={['official']}>
              <DataProvider>
                <DashboardLayout />
              </DataProvider>
            </Protected>
          }
        >
          <Route path="/officer/dashboard" element={<OfficerOverview />} />
          <Route path="/officer/live-map" element={<OfficerLiveMap />} />
          <Route path="/officer/reports" element={<OfficerReports />} />
          <Route path="/officer/alerts" element={<OfficerAlertsCenter />} />
          <Route path="/officer/pharmacy-data" element={<OfficerPharmacySurveillance />} />
          <Route path="/officer/asha-reports" element={<OfficerAshaReports />} />
          <Route path="/officer/analytics" element={<OfficerDistrictAnalytics />} />
          <Route path="/officer/settings" element={<SettingsPage role="official" />} />
          <Route path="/officer/overview" element={<Navigate to="/officer/dashboard" replace />} />
          <Route path="/officer/outbreak-monitor" element={<OfficerOutbreakMonitor />} />
          <Route path="/officer/live-risk-map" element={<Navigate to="/officer/live-map" replace />} />
          <Route path="/officer/pharmacy-surveillance" element={<Navigate to="/officer/pharmacy-data" replace />} />
          <Route path="/officer/wearable-trends" element={<OfficerWearableTrends />} />
          <Route path="/officer/ai-predictions" element={<OfficerAiPredictions />} />
          <Route path="/officer/district-analytics" element={<Navigate to="/officer/analytics" replace />} />
          <Route path="/officer/alerts-center" element={<Navigate to="/officer/alerts" replace />} />
          <Route path="/officer/resource-requests" element={<OfficerResourceRequests />} />
        </Route>

        <Route
          element={
            <Protected roles={['admin']}>
              <DataProvider>
                <DashboardLayout />
              </DataProvider>
            </Protected>
          }
        >
          <Route path="/admin/system-overview" element={<AdminSystemOverview />} />
          <Route path="/admin/user-management" element={<AdminUserManagement />} />
          <Route path="/admin/district-control" element={<AdminDistrictControl />} />
          <Route path="/admin/integrations" element={<AdminIntegrations />} />
          <Route path="/admin/settings" element={<SettingsPage role="admin" />} />
          <Route path="/admin/ai-models" element={<AdminAiModels />} />
          <Route path="/admin/api-monitoring" element={<AdminApiMonitoring />} />
          <Route path="/admin/data-sources" element={<AdminDataSources />} />
          <Route path="/admin/audit-logs" element={<AdminAuditLogs />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

function RootRedirect() {
  const user = useAuth((state) => state.user);
  const token = useAuth((state) => state.token);
  const hydrated = useAuth((state) => state.hydrated);
  if (!hydrated) return <Splash text="Restoring secure Spandana session" />;
  if (!token || !user) return <Navigate to="/login" replace />;
  return <Navigate to={roleHome[user.role] || '/login'} replace />;
}

function Protected({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const user = useAuth((state) => state.user);
  const token = useAuth((state) => state.token);
  const hydrated = useAuth((state) => state.hydrated);
  if (!hydrated) return <Splash text="Checking JWT access and role" />;
  if (!token || !user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={roleHome[user.role] || '/login'} replace />;
  return children;
}

function DataProvider({ children }: { children: ReactNode }) {
  const user = useAuth((state) => state.user);
  const [summary, setSummary] = useState<Summary>(demoSummary);
  const [alerts, setAlerts] = useState<Alert[]>(demoAlerts);
  const [reports, setReports] = useState<AshaReport[]>(demoReports);
  const [pharmacyReports, setPharmacyReports] = useState<PharmacyReport[]>(demoPharmacyReports);
  const [carePlans, setCarePlans] = useState<CarePlan[]>(demoCarePlans);
  const [symptomLogs, setSymptomLogs] = useState<SymptomLog[]>([]);
  const [publicHealth, setPublicHealth] = useState<PublicHealthDashboard>(demoPublicHealth);
  const [villages, setVillages] = useState<Village[]>(fallbackVillages);
  const [regions, setRegions] = useState<MapRegion[]>(demoPublicHealth.regions);
  const [analytics, setAnalytics] = useState<DistrictAnalytics>(fallbackAnalytics);
  const [predictions, setPredictions] = useState<AiPredictions>(fallbackPredictions);
  const [wearables, setWearables] = useState<WearableTrends>(fallbackWearables);
  const [notifications, setNotifications] = useState<NotificationItem[]>(fallbackNotifications);
  const [users, setUsers] = useState<User[]>([]);
  const [resourceRequests, setResourceRequests] = useState<ResourceRequest[]>(fallbackRequests);
  const [adminSystem, setAdminSystem] = useState<AdminSystem>(fallbackAdminSystem);
  const [apiMonitoring, setApiMonitoring] = useState<ApiMonitoring>(fallbackApiMonitoring);
  const [dataSources, setDataSources] = useState<DataSource[]>(fallbackDataSources);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>(fallbackIntegrations);
  const [loading, setLoading] = useState(true);
  const [liveMessage, setLiveMessage] = useState('Connecting to live mock APIs...');

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [
      nextSummary,
      nextAlerts,
      nextReports,
      nextPharmacy,
      nextPublicHealth,
      nextVillages,
      nextRegions,
      nextAnalytics,
      nextPredictions,
      nextWearables,
      nextNotifications,
      nextPlans,
      nextSymptomLogs
    ] = await Promise.all([
      safe(api.summary, demoSummary),
      safe(api.alerts, demoAlerts),
      safe(api.ashaReports, demoReports),
      safe(api.pharmacyReports, demoPharmacyReports),
      safe(api.publicHealth, demoPublicHealth),
      safe(api.villages, fallbackVillages),
      safe(api.districtMap, demoPublicHealth.regions),
      safe(api.districtAnalytics, fallbackAnalytics),
      safe(api.aiPredictions, fallbackPredictions),
      safe(api.wearableTrends, fallbackWearables),
      safe(api.notifications, fallbackNotifications),
      safe(() => api.carePlans(user.id), demoCarePlans),
      safe(api.symptomLogs, [])
    ]);
    setSummary(nextSummary);
    setAlerts(nextAlerts);
    setReports(nextReports);
    setPharmacyReports(nextPharmacy);
    setPublicHealth(nextPublicHealth);
    setVillages(nextVillages);
    setRegions(nextRegions.length ? nextRegions : nextPublicHealth.regions);
    setAnalytics(nextAnalytics);
    setPredictions(nextPredictions);
    setWearables(nextWearables);
    setNotifications(nextNotifications);
    setCarePlans(nextPlans);
    setSymptomLogs(nextSymptomLogs);

    if (user.role === 'admin' || user.role === 'official') {
      const [nextUsers, nextRequests] = await Promise.all([safe(api.users, []), safe(api.resourceRequests, fallbackRequests)]);
      setUsers(nextUsers);
      setResourceRequests(nextRequests);
    }
    if (user.role === 'admin') {
      const [system, monitoring, sources, logs, ints] = await Promise.all([
        safe(api.adminSystem, fallbackAdminSystem),
        safe(api.apiMonitoring, fallbackApiMonitoring),
        safe(api.dataSources, fallbackDataSources),
        safe(api.auditLogs, []),
        safe(api.integrations, fallbackIntegrations)
      ]);
      setAdminSystem(system);
      setApiMonitoring(monitoring);
      setDataSources(sources);
      setAuditLogs(logs);
      setIntegrations(ints);
    }
    setLiveMessage(`Live APIs refreshed for ${user.name || user.phone}`);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const socket = new WebSocket(api.websocketUrl());
    socket.onopen = () => setLiveMessage('WebSocket alert stream connected');
    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { message?: string; type?: string };
        setLiveMessage(payload.message || 'Realtime dashboard update received');
        void refresh();
      } catch {
        setLiveMessage('Realtime dashboard update received');
      }
    };
    socket.onerror = () => setLiveMessage('WebSocket unavailable; polling refresh is active');
    return () => socket.close();
  }, [refresh, user]);

  const value = useMemo(
    () => ({
      summary,
      alerts,
      reports,
      pharmacyReports,
      carePlans,
      symptomLogs,
      publicHealth,
      villages,
      regions,
      analytics,
      predictions,
      wearables,
      notifications,
      users,
      resourceRequests,
      adminSystem,
      apiMonitoring,
      dataSources,
      auditLogs,
      integrations,
      loading,
      liveMessage,
      refresh,
      setLiveMessage,
      setNotifications,
      setSymptomLogs
    }),
    [
      adminSystem,
      alerts,
      analytics,
      apiMonitoring,
      auditLogs,
      carePlans,
      symptomLogs,
      dataSources,
      integrations,
      liveMessage,
      loading,
      notifications,
      pharmacyReports,
      predictions,
      publicHealth,
      refresh,
      regions,
      reports,
      resourceRequests,
      summary,
      users,
      villages,
      wearables
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

function LoginPage() {
  const navigate = useNavigate();
  const setAuth = useAuth((state) => state.setAuth);
  const [selected, setSelected] = useState<'asha' | 'urban' | 'official' | 'admin'>('official');
  const [phone, setPhone] = useState(demoProfiles.official.phone);
  const [code, setCode] = useState('123456');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Use a demo role or request OTP for a live JWT session.');

  const profile = demoProfiles[selected];

  useEffect(() => {
    setPhone(profile.phone);
  }, [profile.phone]);

  async function requestOtp() {
    setBusy(true);
    try {
      const result = await api.requestOtp(phone);
      setCode(result.demo_otp || '');
      setStep('otp');
      setMessage(`OTP sent to ${phone}. Local demo OTP is ${result.demo_otp || 'sent by provider'}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to request OTP. Start the FastAPI backend and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    setBusy(true);
    try {
      const result = await api.verifyOtp({ ...profile, phone, code });
      setAuth(result.access_token, result.user);
      navigate(roleHome[result.user.role], { replace: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'OTP verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function quickLogin(key: 'asha' | 'urban' | 'official' | 'admin') {
    setSelected(key);
    setPhone(demoProfiles[key].phone);
    setBusy(true);
    try {
      const otp = await api.requestOtp(demoProfiles[key].phone);
      const result = await api.verifyOtp({ ...demoProfiles[key], code: otp.demo_otp || '123456' });
      setAuth(result.access_token, result.user);
      navigate(roleHome[result.user.role], { replace: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Demo login failed. Check backend status.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <motion.section className="login-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <div className="login-brand">
          <HeartPulse size={38} />
          <div>
            <h1>Spandana</h1>
            <p>Healthcare intelligence web platform for India</p>
          </div>
        </div>
        <div className="role-login-grid">
          {Object.entries(demoProfiles).map(([key, item]) => (
            <button key={key} className={classNames('role-login', selected === key && 'active')} onClick={() => setSelected(key as 'asha' | 'urban' | 'official' | 'admin')}>
              {key === 'asha' ? <Mic size={20} /> : key === 'urban' ? <HeartPulse size={20} /> : key === 'admin' ? <ShieldCheck size={20} /> : <Radar size={20} />}
              <span>{key === 'asha' ? 'ASHA Worker' : key === 'urban' ? 'Urban User' : key === 'admin' ? 'Admin' : 'Health Officer'}</span>
              <small>{item.name}</small>
            </button>
          ))}
        </div>
        <div className="login-form">
          <label>
            Phone number
            <input value={phone} onChange={(event) => setPhone(event.target.value)} />
          </label>
          {step === 'otp' && (
            <label>
              OTP
              <input value={code} onChange={(event) => setCode(event.target.value)} />
            </label>
          )}
          <div className="button-row">
            <button className="button secondary" onClick={requestOtp} disabled={busy || !phone}>
              <Phone size={16} />
              Request OTP
            </button>
            <button className="button primary" onClick={step === 'otp' ? verifyOtp : () => quickLogin(selected)} disabled={busy}>
              <Lock size={16} />
              {step === 'otp' ? 'Verify JWT Login' : 'Demo Login'}
            </button>
          </div>
        </div>
        <div className="demo-shortcuts">
          <button onClick={() => quickLogin('asha')} disabled={busy}>Open ASHA Dashboard</button>
          <button onClick={() => quickLogin('urban')} disabled={busy}>Open Urban Dashboard</button>
          <button onClick={() => quickLogin('official')} disabled={busy}>Open Officer Dashboard</button>
          <button onClick={() => quickLogin('admin')} disabled={busy}>Open Admin Dashboard</button>
        </div>
        <p className="login-message">{message}</p>
      </motion.section>
    </main>
  );
}

function DashboardLayout() {
  const user = useAuth((state) => state.user);
  const clearAuth = useAuth((state) => state.clearAuth);
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const { notifications, liveMessage, loading, refresh } = useData();
  const [dark, setDark] = useState(() => localStorage.getItem('spandana_theme') === 'dark');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('spandana_theme', dark ? 'dark' : 'light');
  }, [dark]);

  if (!user) return <Splash text="Loading dashboard" />;
  const items = sidebarItems(user.role);

  function logout() {
    clearAuth();
    navigate('/login', { replace: true });
  }

  return (
    <div className="app-shell">
      <aside className={classNames('sidebar', sidebarOpen && 'open', user.role)}>
        <div className="brand-block">
          <span className="brand-mark"><HeartPulse size={28} /></span>
          <div>
            <strong>Spandana</strong>
            <small>{user.role === 'asha' ? 'Rural health companion' : user.role === 'admin' ? 'Platform command' : 'Health intelligence'}</small>
          </div>
        </div>
        <nav className="side-nav">
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => classNames('side-link', isActive && 'active')} onClick={() => setSidebarOpen(false)}>
              <item.icon size={18} />
              <span>{item.label}</span>
              {item.badge ? <b>{item.badge}</b> : null}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="status-chip">
            <Wifi size={15} />
            Live mock API
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button className="icon-button mobile-only" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <Menu size={19} />
          </button>
          <div className="search-box">
            <Search size={17} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search districts, alerts, reports..." />
            {query && <GlobalSearch query={query} />}
          </div>
          <div className="top-actions">
            <button className="live-pill" onClick={() => void refresh()}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
              {liveMessage}
            </button>
            <button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle dark mode">
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="icon-button notification-button" onClick={() => setNoticeOpen(!noticeOpen)} aria-label="Notifications">
              <Bell size={18} />
              <span>{notifications.filter((item) => !item.read).length}</span>
            </button>
            <div className="profile-menu">
              <button className="profile-trigger">
                <span>{(user.name || user.phone).slice(0, 1)}</span>
                <ChevronDown size={15} />
              </button>
              <div className="profile-popover">
                <strong>{user.name || user.phone}</strong>
                <small>{user.role.replace('_', ' ')} - {user.district || 'Karnataka'}</small>
                <button onClick={logout}>
                  <LogOut size={15} />
                  Logout
                </button>
              </div>
            </div>
          </div>
          <AnimatePresence>
            {noticeOpen && (
              <motion.div className="notification-panel" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                <PanelTitle icon={Bell} title="Notifications" />
                {notifications.slice(0, 5).map((item) => (
                  <div className="notification-row" key={item.id}>
                    <Badge tone={riskTone(item.severity)}>{item.channel}</Badge>
                    <div>
                      <strong>{item.title}</strong>
                      <small>{item.message}</small>
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </header>
        <main className="content-area">
          <AnimatePresence mode="wait">
            <motion.div key={routerLocation.pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

function sidebarItems(role: Role): Array<{ label: string; to: string; icon: LucideIcon; badge?: number }> {
  if (role === 'asha') {
    return [
      { label: 'Home', to: '/asha/home', icon: Home },
      { label: 'Submit Voice Report', to: '/asha/voice-report', icon: Mic },
      { label: 'Symptom Reports', to: '/asha/symptom-reports', icon: ClipboardList },
      { label: 'Villages', to: '/asha/villages', icon: MapPin },
      { label: 'Emergency Alerts', to: '/asha/emergency-alerts', icon: Siren, badge: 2 },
      { label: 'Follow-ups', to: '/asha/follow-ups', icon: CalendarClock },
      { label: 'Mental Health Risks', to: '/asha/mental-health', icon: Brain },
      { label: 'Notifications', to: '/asha/notifications', icon: Bell },
      { label: 'Settings', to: '/asha/settings', icon: Settings }
    ];
  }
  if (role === 'urban_user') {
    return [
      { label: 'Dashboard', to: '/urban/dashboard', icon: Home },
      { label: 'Health Overview', to: '/urban/health-overview', icon: HeartPulse },
      { label: 'Symptoms', to: '/urban/symptoms', icon: ClipboardList },
      { label: 'Medications', to: '/urban/medications', icon: Pill },
      { label: 'Wellness Plan', to: '/urban/wellness-plan', icon: Activity },
      { label: 'Alerts', to: '/urban/alerts', icon: Bell, badge: 1 },
      { label: 'Doctor Connect', to: '/urban/doctor-connect', icon: Stethoscope },
      { label: 'Settings', to: '/urban/settings', icon: Settings }
    ];
  }
  if (role === 'admin') {
    return [
      { label: 'System Overview', to: '/admin/system-overview', icon: Activity },
      { label: 'User Management', to: '/admin/user-management', icon: UserCog },
      { label: 'District Control', to: '/admin/district-control', icon: MapPin },
      { label: 'AI Models', to: '/admin/ai-models', icon: Brain },
      { label: 'API Monitoring', to: '/admin/api-monitoring', icon: Network },
      { label: 'Data Sources', to: '/admin/data-sources', icon: Database },
      { label: 'Audit Logs', to: '/admin/audit-logs', icon: ClipboardList },
      { label: 'Integrations', to: '/admin/integrations', icon: Layers },
      { label: 'Settings', to: '/admin/settings', icon: Settings }
    ];
  }
  return [
    { label: 'Dashboard', to: '/officer/dashboard', icon: Home },
    { label: 'Live Map', to: '/officer/live-map', icon: MapPin },
    { label: 'Reports', to: '/officer/reports', icon: ClipboardList },
    { label: 'Alerts', to: '/officer/alerts', icon: Bell, badge: 3 },
    { label: 'Pharmacy Data', to: '/officer/pharmacy-data', icon: Store },
    { label: 'ASHA Reports', to: '/officer/asha-reports', icon: Users },
    { label: 'Analytics', to: '/officer/analytics', icon: BarChart3 },
    { label: 'Settings', to: '/officer/settings', icon: Settings }
  ];
}

function GlobalSearch({ query }: { query: string }) {
  const { alerts, reports, villages } = useData();
  const results = [
    ...alerts.filter((item) => item.title.toLowerCase().includes(query.toLowerCase())).map((item) => ({ title: item.title, meta: item.location || item.district || 'Alert' })),
    ...reports.filter((item) => item.transcription.toLowerCase().includes(query.toLowerCase())).map((item) => ({ title: item.transcription.slice(0, 70), meta: item.village || 'Report' })),
    ...villages.filter((item) => item.name.toLowerCase().includes(query.toLowerCase())).map((item) => ({ title: item.name, meta: `${item.cases} cases` }))
  ].slice(0, 5);
  return (
    <div className="search-results">
      {results.length ? results.map((item) => (
        <div key={`${item.title}-${item.meta}`}>
          <strong>{item.title}</strong>
          <small>{item.meta}</small>
        </div>
      )) : <small>No matching records yet</small>}
    </div>
  );
}

function AshaHome() {
  const navigate = useNavigate();
  const { summary, alerts, reports, villages, regions, predictions } = useData();
  return (
    <Page
      eyebrow="ASHA worker dashboard"
      title="Hello, Sunita"
      subtitle="Hoskote Village, Kolar Block"
      actions={<button className="button primary" onClick={() => navigate('/asha/voice-report')}><Mic size={16} />New voice report</button>}
    >
      <div className="stats-grid three">
        <StatCard title="Daily report count" value={summary.total_reports_today || reports.length} detail="families reached today" icon={ClipboardList} tone="green" />
        <StatCard title="High-risk villages" value={villages.filter((v) => ['high', 'critical'].includes(String(v.risk))).length} detail="need officer review" icon={MapPin} tone="red" />
        <StatCard title="Active alerts" value={summary.active_alerts || alerts.length} detail="streaming from WebSocket" icon={Siren} tone="orange" />
      </div>
      <div className="grid two-one">
        <Panel>
          <PanelTitle icon={Sparkles} title="AI recommendations" />
          <div className="recommendation-list">
            {predictions.forecasts.slice(0, 3).map((item) => (
              <div className="recommendation-card" key={`${item.location}-${item.disease}`}>
                <Badge tone={item.probability > 0.75 ? 'high' : 'moderate'}>{formatPercent(item.probability)}</Badge>
                <div>
                  <strong>{item.location}: {item.disease}</strong>
                  <small>{item.lead_time_days} day lead time - {item.drivers.join(', ')}</small>
                </div>
              </div>
            ))}
          </div>
          <div className="quick-actions">
            <button onClick={() => navigate('/asha/voice-report')}><Mic size={18} />Report symptoms</button>
            <button onClick={() => navigate('/asha/follow-ups')}><CalendarClock size={18} />Follow-up patients</button>
            <button onClick={() => navigate('/asha/emergency-alerts')}><Send size={18} />Escalate alert</button>
          </div>
        </Panel>
        <Panel className="map-panel">
          <PanelTitle icon={MapPin} title="Mini outbreak map" />
          <RiskMap regions={regions.length ? regions : villages.map(villageToRegion)} compact />
        </Panel>
      </div>
      <Panel>
        <PanelTitle icon={ClipboardList} title="Latest symptom reports" />
        <ReportTable reports={reports.slice(0, 5)} />
      </Panel>
    </Page>
  );
}

function AshaVoiceReport() {
  const { refresh, setLiveMessage } = useData();
  const [recording, setRecording] = useState(false);
  const [transcription, setTranscription] = useState('I visited 5 homes. Three people have fever, cough and rash in Hoskote village.');
  const [village, setVillage] = useState('Hoskote');
  const [district, setDistrict] = useState('Kolar');
  const [language, setLanguage] = useState('en');
  const [audioName, setAudioName] = useState('');
  const [busy, setBusy] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const analysis = useMemo(() => extractSymptoms(transcription), [transcription]);

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      setLiveMessage('Recording stopped and ready for symptom extraction');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => chunksRef.current.push(event.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setAudioName('asha-voice-report.webm');
        if (!transcription.trim()) setTranscription('Recorded voice note: fever, cough and headache cluster reported in Hoskote.');
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      setLiveMessage('Microphone recording started');
    } catch {
      setRecording(true);
      window.setTimeout(() => setRecording(false), 1200);
      setTranscription('Voice capture fallback: three fever cases with cough and rash in Hoskote.');
      setAudioName('browser-recording-fallback.webm');
      setLiveMessage('Browser microphone permission unavailable; mock transcript generated');
    }
  }

  async function submit() {
    setBusy(true);
    try {
      await api.createAshaReport({ transcription, village, district, language });
      setLiveMessage('Voice report submitted. AI triage and alert checks completed.');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page eyebrow="Voice first reporting" title="Submit Voice Report" subtitle="Record, upload, transcribe, extract symptoms, and score severity">
      <div className="grid voice-grid">
        <Panel className="recorder-panel">
          <PanelTitle icon={Mic} title="Microphone recording" />
          <button className={classNames('record-button', recording && 'recording')} onClick={toggleRecording}>
            <Mic size={34} />
            <span>{recording ? 'Stop recording' : 'Start recording'}</span>
          </button>
          <label className="upload-box">
            <Upload size={24} />
            <span>{audioName || 'Upload audio report (.mp3, .wav, .webm)'}</span>
            <input
              type="file"
              accept="audio/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setAudioName(file.name);
                setTranscription(`Uploaded audio "${file.name}" transcribed: fever, cough and fatigue cases reported near ${village}.`);
              }}
            />
          </label>
          <div className="field-row">
            <input value={village} onChange={(event) => setVillage(event.target.value)} placeholder="Village" />
            <input value={district} onChange={(event) => setDistrict(event.target.value)} placeholder="District" />
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="en">English</option>
              <option value="kn">Kannada</option>
              <option value="hi">Hindi</option>
            </select>
          </div>
        </Panel>
        <Panel>
          <PanelTitle icon={MessageSquareText} title="Transcription panel" />
          <textarea value={transcription} onChange={(event) => setTranscription(event.target.value)} rows={8} />
          <button className="button primary" onClick={submit} disabled={busy || !transcription.trim()}>
            <Send size={16} />
            Submit to live API
          </button>
        </Panel>
        <Panel>
          <PanelTitle icon={Brain} title="Extracted symptoms" />
          <div className="chip-list">
            {analysis.symptoms.map((symptom) => <span key={symptom}>{symptom}</span>)}
          </div>
          <div className="severity-meter">
            <span>Severity score</span>
            <strong>{analysis.score}/100</strong>
            <i style={{ width: `${analysis.score}%` }} />
          </div>
          <Badge tone={analysis.level}>{analysis.level}</Badge>
        </Panel>
        <Panel>
          <PanelTitle icon={Sparkles} title="AI insights" />
          <div className="insight-list">
            {analysis.insights.map((item) => (
              <div key={item}>
                <CheckCircle2 size={16} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </Page>
  );
}

function AshaSymptomReports() {
  const { reports } = useData();
  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState('all');
  const filtered = reports.filter((report) => {
    const matchesQuery = `${report.transcription} ${report.village} ${report.symptoms.join(' ')}`.toLowerCase().includes(query.toLowerCase());
    const matchesSeverity = severity === 'all' || report.severity === severity;
    return matchesQuery && matchesSeverity;
  });
  const grouped = filtered.reduce<Record<string, number>>((acc, report) => {
    const key = report.village || 'Unknown';
    acc[key] = (acc[key] || 0) + report.case_count;
    return acc;
  }, {});
  return (
    <Page eyebrow="Field intelligence" title="Symptom Reports" subtitle="Search, filter, and group ASHA reports by village and severity">
      <Panel>
        <div className="toolbar">
          <div className="search-inline"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search symptoms, village, text" /></div>
          <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="moderate">Moderate</option>
            <option value="low">Low</option>
          </select>
        </div>
        <ReportTable reports={filtered} />
      </Panel>
      <Panel>
        <PanelTitle icon={BarChart3} title="Village-wise grouping" />
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={Object.entries(grouped).map(([name, cases]) => ({ name, cases }))}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="name" />
            <YAxis />
            <ChartTooltip />
            <Bar dataKey="cases" fill="#159447" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Panel>
    </Page>
  );
}

function AshaVillages() {
  const { villages } = useData();
  const regions = villages.map(villageToRegion);
  return (
    <Page eyebrow="Village surveillance" title="Villages" subtitle="Live village markers with risk-coded popup analytics">
      <div className="grid map-and-list">
        <Panel className="map-panel tall">
          <RiskMap regions={regions} />
        </Panel>
        <Panel>
          <PanelTitle icon={MapPin} title="Village risk cards" />
          <div className="card-list">
            {villages.map((village) => (
              <div className="village-card" key={village.name}>
                <Badge tone={riskTone(village.risk)}>{village.risk}</Badge>
                <div>
                  <strong>{village.name}</strong>
                  <small>{village.cases} active cases - last report {relativeTime(village.last_report)}</small>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </Page>
  );
}

function AshaEmergencyAlerts() {
  const { alerts, refresh, setLiveMessage } = useData();
  async function escalate(alert: Alert, channel: string) {
    await api.createNotification({
      title: `Escalation: ${alert.title}`,
      message: `${channel} escalation triggered for ${alert.location || alert.district}`,
      channel,
      district: alert.district || undefined,
      severity: alert.severity
    });
    setLiveMessage(`${channel.toUpperCase()} escalation sent for ${alert.location || alert.district}`);
    await refresh();
  }
  return (
    <Page eyebrow="Urgent care" title="Emergency Alerts" subtitle="Critical cases, escalation actions, and SMS delivery status">
      <Panel>
        <PanelTitle icon={Siren} title="Critical case queue" />
        <div className="alert-list">
          {alerts.map((alert) => (
            <div className="alert-card" key={alert.id}>
              <Badge tone={riskTone(alert.severity)}>{alert.severity}</Badge>
              <div>
                <strong>{alert.title}</strong>
                <small>{alert.location || alert.district} - {formatPercent(alert.confidence)} confidence - status {alert.status}</small>
              </div>
              <div className="row-actions">
                <button onClick={() => escalate(alert, 'sms')}><MessageSquareText size={15} />SMS</button>
                <button onClick={() => escalate(alert, 'push')}><Bell size={15} />Push</button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </Page>
  );
}

function AshaFollowUps() {
  const { reports, carePlans } = useData();
  const [completed, setCompleted] = useState<number[]>([]);
  const followUps = reports.slice(0, 6).map((report, index) => ({
    id: report.id,
    patient: `Family ${index + 1}`,
    village: report.village || 'Unknown',
    status: completed.includes(report.id) ? 'completed' : index % 2 ? 'due today' : 'pending',
    notes: report.transcription
  }));
  return (
    <Page eyebrow="Continuity of care" title="Follow-ups" subtitle="Pending cards, reminders, and patient status timeline">
      <div className="grid two">
        <Panel>
          <PanelTitle icon={CalendarClock} title="Pending follow-ups" />
          <div className="card-list">
            {followUps.map((item) => (
              <div className="follow-card" key={item.id}>
                <Badge tone={item.status === 'completed' ? 'low' : 'moderate'}>{item.status}</Badge>
                <div>
                  <strong>{item.patient} - {item.village}</strong>
                  <small>{item.notes.slice(0, 88)}</small>
                </div>
                <button onClick={() => setCompleted((ids) => [...new Set([...ids, item.id])])}>Mark done</button>
              </div>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelTitle icon={ClipboardList} title="Patient status timeline" />
          <div className="timeline">
            {(carePlans[0]?.recommendations || ['Hydration reminder sent', 'Fever check scheduled', 'Officer review completed']).map((item, index) => (
              <div key={item}>
                <i>{index + 1}</i>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </Page>
  );
}

function AshaMentalHealth() {
  const { reports } = useData();
  const data = reports.map((report) => ({
    village: report.village || 'Unknown',
    stress: Math.round((report.mental_health_risk || 0.2) * 100),
    depression: Math.round(((report.mental_health_risk || 0.2) + 0.12) * 72),
    voice: Math.round(((report.mental_health_risk || 0.2) + 0.08) * 80)
  }));
  return (
    <Page eyebrow="Voice biomarker support" title="Mental Health Risks" subtitle="Stress risk cards, depression indicators, and voice biomarker charts">
      <div className="stats-grid three">
        <StatCard title="Stress risk" value={`${Math.max(...data.map((d) => d.stress), 0)}%`} detail="highest detected signal" icon={Brain} tone="purple" />
        <StatCard title="Depression indicators" value={data.filter((d) => d.depression > 35).length} detail="follow-up suggested" icon={HeartPulse} tone="orange" />
        <StatCard title="Voice biomarkers" value="Live" detail="tone and sleep keywords" icon={Activity} tone="blue" />
      </div>
      <Panel>
        <PanelTitle icon={BarChart3} title="Mental health biomarker trend" />
        <ResponsiveContainer width="100%" height={320}>
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="village" />
            <YAxis />
            <ChartTooltip />
            <Area dataKey="stress" stroke="#6d28d9" fill="#ede9fe" />
            <Area dataKey="depression" stroke="#ea580c" fill="#ffedd5" />
            <Area dataKey="voice" stroke="#2563eb" fill="#dbeafe" />
          </AreaChart>
        </ResponsiveContainer>
      </Panel>
    </Page>
  );
}

function UrbanDashboard() {
  const navigate = useNavigate();
  const user = useAuth((state) => state.user);
  const { summary, alerts, carePlans, wearables } = useData();
  const activeAlerts = alerts.filter((alert) => ['open', 'acknowledged', 'actioned'].includes(alert.status));
  const medications = user?.medications?.length ? user.medications : ['Metformin', 'Vitamin D', 'Evening hydration salts'];
  const planItems = carePlans[0]?.recommendations?.length
    ? carePlans[0].recommendations
    : ['30 min walk', 'Drink 8 glasses of water', 'Take medicines on schedule'];

  return (
    <Page
      eyebrow="Urban user dashboard"
      title={`Hello, ${user?.name || 'Vikram'}`}
      subtitle={`${user?.location || 'Bengaluru'}, ${user?.district || 'Karnataka'}`}
      actions={<button className="button primary" onClick={() => navigate('/urban/symptoms')}><Plus size={16} />Log symptoms</button>}
    >
      <div className="stats-grid four">
        <StatCard title="Health score" value={`${summary.health_score}/100`} detail={wearables.risk.level || 'Good'} icon={HeartPulse} tone="blue" />
        <StatCard title="Active alerts" value={activeAlerts.length} detail="personal and locality alerts" icon={Bell} tone="orange" />
        <StatCard title="Medications" value={medications.length} detail="active reminders" icon={Pill} tone="purple" />
        <StatCard title="Wellness tasks" value={planItems.length} detail="due today" icon={CheckCircle2} tone="green" />
      </div>
      <div className="grid two-one">
        <Panel>
          <PanelTitle icon={HeartPulse} title="Health overview" />
          <SimpleRows rows={[
            ['Steps', '7,245', 'Today', 'On target'],
            ['Heart rate', '72 bpm', 'Normal', 'Synced'],
            ['Sleep', '7.2 hrs', 'Good', 'Last night'],
            ['HRV', `${Math.round((1 - wearables.risk.risk_score) * 82)} ms`, riskTone(wearables.risk.level), 'Wearable trend']
          ]} />
        </Panel>
        <Panel>
          <PanelTitle icon={Activity} title="Today's plan" />
          <div className="timeline">
            {planItems.map((item, index) => (
              <div key={item}>
                <i>{index + 1}</i>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel>
        <PanelTitle icon={Sparkles} title="Quick actions" />
        <div className="quick-actions">
          <button onClick={() => navigate('/urban/health-overview')}><HeartPulse size={18} />Sync wearable</button>
          <button onClick={() => navigate('/urban/medications')}><Pill size={18} />Review medication</button>
          <button onClick={() => navigate('/urban/doctor-connect')}><Stethoscope size={18} />Connect doctor</button>
        </div>
      </Panel>
    </Page>
  );
}

function UrbanHealthOverview() {
  const user = useAuth((state) => state.user);
  const { summary, wearables, refresh, setLiveMessage } = useData();
  const [hrv, setHrv] = useState(48);
  const [sleep, setSleep] = useState(7.2);
  const [heartRate, setHeartRate] = useState(72);
  const [steps, setSteps] = useState(7245);
  const [stress, setStress] = useState(0.34);
  const risk = riskTone(wearables.risk.level);

  async function sync() {
    if (!user) return;
    await api.syncWearable({ user_id: user.id, hrv, sleep_hours: sleep, heart_rate: heartRate, activity_steps: steps, stress, source: 'dashboard' });
    setLiveMessage('Wearable reading synced to the backend and cardiac risk was recalculated');
    await refresh();
  }

  return (
    <Page eyebrow="Connected health" title="Health Overview" subtitle="Wearable sync, HRV risk, sleep, activity, and heart metrics">
      <div className="stats-grid four">
        <StatCard title="Health score" value={`${summary.health_score}/100`} detail="live summary endpoint" icon={HeartPulse} tone="blue" />
        <StatCard title="HRV risk" value={formatPercent(wearables.risk.risk_score)} detail={wearables.risk.level} icon={Activity} tone={risk === 'high' || risk === 'critical' ? 'red' : 'green'} />
        <StatCard title="Steps" value={steps.toLocaleString()} detail="latest manual sync" icon={Smartphone} tone="green" />
        <StatCard title="Sleep" value={`${sleep} hrs`} detail="last night" icon={Moon} tone="purple" />
      </div>
      <div className="grid two">
        <Panel>
          <PanelTitle icon={Smartphone} title="Sync wearable reading" />
          <div className="field-row">
            <label>HRV<input type="number" value={hrv} onChange={(event) => setHrv(Number(event.target.value))} /></label>
            <label>Sleep hours<input type="number" step="0.1" value={sleep} onChange={(event) => setSleep(Number(event.target.value))} /></label>
            <label>Heart rate<input type="number" value={heartRate} onChange={(event) => setHeartRate(Number(event.target.value))} /></label>
            <label>Steps<input type="number" value={steps} onChange={(event) => setSteps(Number(event.target.value))} /></label>
            <label>Stress<input type="number" step="0.01" min="0" max="1" value={stress} onChange={(event) => setStress(Number(event.target.value))} /></label>
            <button className="button primary" onClick={sync}><RefreshCw size={16} />Sync backend</button>
          </div>
        </Panel>
        <Panel>
          <PanelTitle icon={Activity} title="Wearable trend" />
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={wearables.trend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <ChartTooltip />
              <Line dataKey="wearable" stroke="#2563eb" strokeWidth={3} />
              <Line dataKey="prediction" stroke="#dc2626" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </Panel>
      </div>
      <Panel>
        <PanelTitle icon={AlertCircle} title="Risk reasons" />
        <div className="chip-list">
          {(wearables.risk.reasons.length ? wearables.risk.reasons : ['No unusual wearable signals']).map((reason) => <span key={reason}>{reason}</span>)}
        </div>
      </Panel>
    </Page>
  );
}

function UrbanSymptoms() {
  const user = useAuth((state) => state.user);
  const { refresh, setLiveMessage, symptomLogs } = useData();
  const symptomOptions = ['fever', 'cough', 'fatigue', 'headache', 'poor sleep', 'body pain', 'anxiety', 'diarrhea'];
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>(['fatigue']);
  const [severity, setSeverity] = useState<RiskLevel>('low');
  const [notes, setNotes] = useState('Mild tiredness after work and interrupted sleep last night.');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: RiskLevel; message: string } | null>(null);
  const triage = useMemo(() => extractSymptoms(`${selectedSymptoms.join(' ')} ${notes}`), [notes, selectedSymptoms]);
  const visibleLogs = symptomLogs.slice(0, 5);

  function toggle(symptom: string) {
    setSelectedSymptoms((items) => items.includes(symptom) ? items.filter((item) => item !== symptom) : [...items, symptom]);
  }

  async function submit() {
    if (!selectedSymptoms.length) return;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await api.logSymptoms({ user_id: user?.id, symptoms: selectedSymptoms, severity, notes });
      setFeedback({ tone: 'low', message: `Submitted successfully. Symptom log #${result.id} is saved.` });
      setLiveMessage('Symptoms logged to backend and available for care-plan generation');
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to submit symptoms.';
      setFeedback({ tone: 'critical', message });
      setLiveMessage('Symptom submission failed. Check backend connection and login session.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page eyebrow="Personal triage" title="Symptoms" subtitle="Log symptoms, severity, and notes through the backend symptom API">
      <div className="grid two">
        <Panel>
          <PanelTitle icon={ClipboardList} title="Symptom logger" />
          <div className="chip-list">
            {symptomOptions.map((symptom) => (
              <button key={symptom} className={classNames('button', selectedSymptoms.includes(symptom) && 'primary')} onClick={() => toggle(symptom)}>
                {symptom}
              </button>
            ))}
          </div>
          <select value={severity} onChange={(event) => setSeverity(event.target.value as RiskLevel)}>
            <option value="low">low</option>
            <option value="moderate">moderate</option>
            <option value="high">high</option>
            <option value="critical">critical</option>
          </select>
          <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={6} />
          {feedback && (
            <div className={classNames('form-status', feedback.tone)}>
              <Badge tone={feedback.tone}>{feedback.tone === 'low' ? 'saved' : 'error'}</Badge>
              <span>{feedback.message}</span>
            </div>
          )}
          <button className="button primary" onClick={submit} disabled={busy || !selectedSymptoms.length}>
            {busy ? <RefreshCw size={16} className="spin" /> : <Send size={16} />}
            {busy ? 'Submitting...' : 'Submit symptoms'}
          </button>
        </Panel>
        <Panel>
          <PanelTitle icon={Brain} title="AI triage preview" />
          <div className="severity-meter">
            <span>Severity score</span>
            <strong>{triage.score}/100</strong>
            <i style={{ width: `${triage.score}%` }} />
          </div>
          <Badge tone={triage.level}>{triage.level}</Badge>
          <SimpleRows rows={triage.insights.map((item) => [item])} />
        </Panel>
      </div>
      <Panel>
        <PanelTitle icon={ClipboardList} title="Recent symptom submissions" />
        {visibleLogs.length ? (
          <SimpleRows rows={visibleLogs.map((log) => [
            relativeTime(log.created_at),
            log.symptoms.join(', ') || 'No symptoms',
            <Badge tone={riskTone(log.severity)}>{log.severity}</Badge>,
            log.notes || '-'
          ])} />
        ) : (
          <p>No symptom logs submitted yet.</p>
        )}
      </Panel>
    </Page>
  );
}

function UrbanMedications() {
  const user = useAuth((state) => state.user);
  const { carePlans, refresh, setLiveMessage } = useData();
  const medications = user?.medications?.length ? user.medications : ['Metformin', 'Vitamin D'];
  const [taken, setTaken] = useState<string[]>([]);
  const [reviewMedication, setReviewMedication] = useState(medications[0] || 'Metformin');
  const reminders = carePlans.flatMap((plan) => plan.reminders.length ? plan.reminders : [{ title: 'Take medicine', time: '20:00', channel: 'app' }]);

  async function refreshPlan() {
    if (!user) return;
    await api.generateCarePlan({
      user_id: user.id,
      symptoms: ['medication adherence review'],
      diseases: user.diseases || [],
      medications: [...new Set([...medications, reviewMedication].filter(Boolean))]
    });
    setLiveMessage('Medication-aware wellness plan generated by backend');
    await refresh();
  }

  return (
    <Page eyebrow="Medication safety" title="Medications" subtitle="Medication list, reminders, due-today tracking, and plan generation">
      <div className="grid two">
        <Panel>
          <PanelTitle icon={Pill} title="Due today" />
          <div className="card-list">
            {medications.map((medication) => (
              <div className="follow-card" key={medication}>
                <Badge tone={taken.includes(medication) ? 'low' : 'moderate'}>{taken.includes(medication) ? 'taken' : 'due'}</Badge>
                <div>
                  <strong>{medication}</strong>
                  <small>Reminder active through current care plan</small>
                </div>
                <button onClick={() => setTaken((items) => [...new Set([...items, medication])])}>Mark taken</button>
              </div>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelTitle icon={CalendarClock} title="Reminder schedule" />
          <SimpleRows rows={reminders.map((reminder) => [
            String(reminder.title || 'Medicine reminder'),
            String(reminder.time || '20:00'),
            String(reminder.channel || 'app')
          ])} />
          <div className="field-row">
            <input value={reviewMedication} onChange={(event) => setReviewMedication(event.target.value)} />
            <button className="button primary" onClick={refreshPlan}><Sparkles size={16} />Generate plan</button>
          </div>
        </Panel>
      </div>
    </Page>
  );
}

function UrbanWellnessPlan() {
  const user = useAuth((state) => state.user);
  const { carePlans, refresh, setLiveMessage } = useData();
  const [symptoms, setSymptoms] = useState('fatigue, poor sleep');
  const latestPlan = carePlans[0];
  const recommendations = latestPlan?.recommendations?.length
    ? latestPlan.recommendations
    : ['30 min walk', 'Drink 8 glasses of water', 'Take medicines on schedule'];

  async function generatePlan() {
    if (!user) return;
    await api.generateCarePlan({
      user_id: user.id,
      symptoms: symptoms.split(',').map((item) => item.trim()).filter(Boolean),
      diseases: user.diseases || [],
      medications: user.medications || []
    });
    setLiveMessage('Personalized wellness plan generated by backend');
    await refresh();
  }

  return (
    <Page eyebrow="Care planning" title="Wellness Plan" subtitle="Personalized recommendations, reminders, and family-alert rules">
      <div className="grid two-one">
        <Panel>
          <PanelTitle icon={CheckCircle2} title="Current plan" />
          <div className="timeline">
            {recommendations.map((item, index) => (
              <div key={item}>
                <i>{index + 1}</i>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelTitle icon={Sparkles} title="Generate new plan" />
          <textarea value={symptoms} onChange={(event) => setSymptoms(event.target.value)} rows={5} />
          <SimpleRows rows={[
            ['Diseases', user?.diseases?.join(', ') || 'No chronic condition set'],
            ['Medications', user?.medications?.join(', ') || 'No medication set'],
            ['Family alert', latestPlan?.family_alert ? 'enabled' : 'not needed']
          ]} />
          <button className="button primary" onClick={generatePlan}><Brain size={16} />Generate backend plan</button>
        </Panel>
      </div>
    </Page>
  );
}

function UrbanAlerts() {
  const user = useAuth((state) => state.user);
  const { alerts, refresh, setLiveMessage } = useData();
  const [acknowledged, setAcknowledged] = useState<number[]>([]);
  const relevantAlerts = alerts.filter((alert) => !user?.district || alert.district === user.district || alert.location === user.location || alert.type === 'cardiac_risk');

  async function requestSupport(alert: Alert) {
    await api.createNotification({
      title: `User support requested: ${alert.title}`,
      message: `${user?.name || 'Urban user'} requested help for ${alert.location || alert.district || 'their area'}`,
      channel: 'doctor',
      district: user?.district || alert.district || undefined,
      severity: alert.severity
    });
    setLiveMessage('Support request sent through backend notifications');
    await refresh();
  }

  return (
    <Page eyebrow="Safety notices" title="Alerts" subtitle="Personal health, locality, and public-health notifications">
      <Panel>
        <PanelTitle icon={Bell} title="Active alerts" />
        <div className="alert-list">
          {(relevantAlerts.length ? relevantAlerts : alerts).map((alert) => (
            <div className="alert-card" key={alert.id}>
              <Badge tone={riskTone(alert.severity)}>{alert.severity}</Badge>
              <div>
                <strong>{alert.title}</strong>
                <small>{alert.location || alert.district || 'Personal'} - {formatPercent(alert.confidence)} confidence - {alert.status}</small>
              </div>
              <div className="row-actions">
                <button onClick={() => setAcknowledged((items) => [...new Set([...items, alert.id])])}>{acknowledged.includes(alert.id) ? 'Seen' : 'Mark seen'}</button>
                <button onClick={() => requestSupport(alert)}><Stethoscope size={15} />Help</button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </Page>
  );
}

function UrbanDoctorConnect() {
  const user = useAuth((state) => state.user);
  const { refresh, setLiveMessage } = useData();
  const [concern, setConcern] = useState('I want to discuss fatigue and sleep changes with a doctor.');
  const doctors = [
    ['Dr. Meera Iyer', 'Family medicine', 'Available today'],
    ['Dr. Arvind Rao', 'Cardiology review', 'Next slot 6 PM'],
    ['Dr. Nandini', 'Public health follow-up', 'Escalation ready']
  ];

  async function requestConsult() {
    await api.createNotification({
      title: 'Doctor connect request',
      message: `${user?.name || user?.phone || 'User'} requested consult: ${concern}`,
      channel: 'doctor',
      district: user?.district || undefined,
      severity: 'moderate'
    });
    setLiveMessage('Doctor connect request sent to backend notification channel');
    await refresh();
  }

  return (
    <Page eyebrow="Care access" title="Doctor Connect" subtitle="Request consultation, share symptoms, and route support alerts">
      <div className="grid two">
        <Panel>
          <PanelTitle icon={Stethoscope} title="Available doctors" />
          <SimpleRows rows={doctors} />
        </Panel>
        <Panel>
          <PanelTitle icon={MessageSquareText} title="Consult request" />
          <textarea value={concern} onChange={(event) => setConcern(event.target.value)} rows={7} />
          <button className="button primary" onClick={requestConsult} disabled={!concern.trim()}><Send size={16} />Request consult</button>
        </Panel>
      </div>
    </Page>
  );
}

function OfficerOverview() {
  const { summary, publicHealth, alerts, reports, regions } = useData();
  return (
    <Page eyebrow="Public health officer dashboard" title="District health intelligence" subtitle="Alerts, outbreak probability, affected districts, and response metrics">
      <div className="stats-grid five">
        <StatCard title="Total active alerts" value={summary.active_alerts || alerts.length} detail="district command center" icon={Bell} tone="orange" />
        <StatCard title="Outbreak probability" value={`${Math.round(Math.max(...regions.map((r) => r.confidence), 0.64) * 100)}%`} detail="AI locality agent" icon={Radar} tone="red" />
        <StatCard title="Affected districts" value={new Set(regions.map((r) => r.district)).size} detail="green/yellow/red zones" icon={MapPin} tone="purple" />
        <StatCard title="Emergency response" value="86%" detail="actions within SLA" icon={ShieldCheck} tone="green" />
        <StatCard title="ASHA reports" value={reports.length} detail="last 24 hours" icon={Users} tone="blue" />
      </div>
      <div className="grid two-one">
        <Panel className="map-panel">
          <PanelTitle icon={MapPin} title="Disease risk map" />
          <RiskMap regions={regions} compact />
        </Panel>
        <Panel>
          <PanelTitle icon={Bell} title="Top alerts" />
          <AlertList alerts={publicHealth.alerts.length ? publicHealth.alerts : alerts} actionable />
        </Panel>
      </div>
      <Panel>
        <PanelTitle icon={Activity} title="Emergency response metrics" />
        <TrendLines data={publicHealth.history} />
      </Panel>
    </Page>
  );
}

function OfficerReports() {
  const { reports, analytics } = useData();
  const [query, setQuery] = useState('');
  const [severity, setSeverity] = useState('all');
  const filtered = reports.filter((report) => {
    const text = `${report.transcription} ${report.village} ${report.district} ${report.symptoms.join(' ')}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (severity === 'all' || report.severity === severity);
  });
  const highRiskCount = filtered.filter((report) => ['high', 'critical'].includes(String(report.severity))).length;

  return (
    <Page eyebrow="Report intelligence" title="Reports" subtitle="Search, filter, chart, and review field reports from the backend">
      <div className="stats-grid three">
        <StatCard title="Reports visible" value={filtered.length} detail="matching current filters" icon={ClipboardList} tone="blue" />
        <StatCard title="High risk" value={highRiskCount} detail="needs officer review" icon={AlertTriangle} tone="red" />
        <StatCard title="Districts covered" value={new Set(filtered.map((report) => report.district || report.village)).size} detail="from ASHA reports" icon={MapPin} tone="green" />
      </div>
      <Panel>
        <div className="toolbar">
          <div className="search-inline"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search village, symptom, report text" /></div>
          <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="moderate">Moderate</option>
            <option value="low">Low</option>
          </select>
        </div>
        <ReportTable reports={filtered} />
      </Panel>
      <Panel>
        <PanelTitle icon={BarChart3} title="Report timeline" />
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={analytics.timeline}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <ChartTooltip />
            <Area dataKey="reports" stroke="#2563eb" fill="#dbeafe" />
            <Area dataKey="alerts" stroke="#dc2626" fill="#fee2e2" />
          </AreaChart>
        </ResponsiveContainer>
      </Panel>
    </Page>
  );
}

function OfficerAshaReports() {
  const { reports, refresh, setLiveMessage } = useData();
  const [busyId, setBusyId] = useState<number | null>(null);
  const pending = reports.filter((report) => report.verified_status !== 'verified');

  async function verify(report: AshaReport, status: string) {
    setBusyId(report.id);
    try {
      await api.verifyAshaReport(report.id, status);
      setLiveMessage(`ASHA report ${report.id} marked ${status}`);
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Page eyebrow="ASHA field review" title="ASHA Reports" subtitle="Verify reports, inspect symptoms, and trigger officer follow-up">
      <div className="stats-grid three">
        <StatCard title="Pending review" value={pending.length} detail="awaiting verification" icon={ClipboardList} tone="orange" />
        <StatCard title="Families reported" value={reports.reduce((total, report) => total + report.case_count, 0)} detail="from latest reports" icon={Users} tone="blue" />
        <StatCard title="Urgent reports" value={reports.filter((report) => report.urgency).length} detail="clinical escalation" icon={Siren} tone="red" />
      </div>
      <Panel>
        <PanelTitle icon={ShieldCheck} title="Verification queue" />
        <div className="alert-list">
          {reports.map((report) => (
            <div className="alert-card" key={report.id}>
              <Badge tone={riskTone(report.severity)}>{report.severity}</Badge>
              <div>
                <strong>{report.village || report.district || 'Unknown area'} - {report.case_count} cases</strong>
                <small>{report.symptoms.join(', ') || 'No extracted symptoms'} - {report.verified_status} - {relativeTime(report.created_at)}</small>
              </div>
              <div className="row-actions">
                <button onClick={() => verify(report, 'verified')} disabled={busyId === report.id}>Verify</button>
                <button onClick={() => verify(report, 'needs_follow_up')} disabled={busyId === report.id}>Follow-up</button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel>
        <PanelTitle icon={ClipboardList} title="Full report table" />
        <ReportTable reports={reports} />
      </Panel>
    </Page>
  );
}

function OfficerOutbreakMonitor() {
  const { predictions, publicHealth } = useData();
  return (
    <Page eyebrow="Outbreak monitor" title="Outbreak Monitor" subtitle="Forecast cards, trends, confidence scores, and AI summaries">
      <div className="forecast-grid">
        {predictions.forecasts.map((forecast) => (
          <Panel key={`${forecast.location}-${forecast.disease}`}>
            <div className="forecast-head">
              <Badge tone={forecast.probability > 0.75 ? 'high' : 'moderate'}>{formatPercent(forecast.probability)}</Badge>
              <small>{forecast.lead_time_days} day lead</small>
            </div>
            <h3>{forecast.location}</h3>
            <p>{forecast.disease}</p>
            <div className="chip-list">{forecast.drivers.map((driver) => <span key={driver}>{driver}</span>)}</div>
          </Panel>
        ))}
      </div>
      <Panel>
        <PanelTitle icon={Activity} title="Trend graph" />
        <TrendLines data={publicHealth.history} />
      </Panel>
    </Page>
  );
}

function OfficerLiveMap() {
  const { regions } = useData();
  return (
    <Page eyebrow="Live risk map" title="Fullscreen Interactive Map" subtitle="District heatmap, outbreak pulses, risk colors, zoom, and popup stats">
      <Panel className="map-panel fullscreen-map">
        <RiskMap regions={regions} pulse />
      </Panel>
    </Page>
  );
}

function OfficerPharmacySurveillance() {
  const { pharmacyReports, analytics, refresh, setLiveMessage } = useData();
  const [district, setDistrict] = useState('all');
  const [category, setCategory] = useState('fever');
  const [quantity, setQuantity] = useState(28);
  const filtered = pharmacyReports.filter((report) => district === 'all' || report.district === district);

  async function submitSpike() {
    await api.createPharmacyReport({ medicine_category: category, quantity, location: district === 'all' ? 'Hoskote' : district, district: district === 'all' ? 'Kolar' : district });
    setLiveMessage('Pharmacy spike submitted and anomaly detector refreshed');
    await refresh();
  }

  return (
    <Page eyebrow="Pharmacy surveillance" title="Pharmacy Surveillance" subtitle="Medicine spikes, anomaly graphs, and district filters">
      <Panel>
        <div className="toolbar">
          <select value={district} onChange={(event) => setDistrict(event.target.value)}>
            <option value="all">All districts</option>
            <option value="Kolar">Kolar</option>
            <option value="Bengaluru Urban">Bengaluru Urban</option>
          </select>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="fever">Fever</option>
            <option value="cough">Cough</option>
            <option value="ors">ORS</option>
            <option value="antibiotic">Antibiotic</option>
          </select>
          <input type="number" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
          <button className="button primary" onClick={submitSpike}><Plus size={16} />Submit spike</button>
        </div>
      </Panel>
      <div className="grid two">
        <Panel>
          <PanelTitle icon={Store} title="Medicine spike chart" />
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={analytics.timeline}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <ChartTooltip />
              <Bar dataKey="pharmacy" fill="#6d28d9" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel>
          <PanelTitle icon={AlertTriangle} title="Anomaly detection table" />
          <SimpleRows rows={filtered.map((report) => [report.location, report.medicine_category, `${report.quantity} units`, report.source])} />
        </Panel>
      </div>
    </Page>
  );
}

function OfficerWearableTrends() {
  const { wearables } = useData();
  return (
    <Page eyebrow="Wearable intelligence" title="Wearable Trends" subtitle="HRV anomalies, sleep disruptions, and stress index graphs">
      <div className="stats-grid three">
        {wearables.metrics.map((metric) => (
          <StatCard key={metric.label} title={metric.label} value={metric.value} detail={metric.change} icon={Smartphone} tone="blue" />
        ))}
      </div>
      <Panel>
        <PanelTitle icon={HeartPulse} title="HRV and stress anomaly trend" />
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={wearables.trend}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <ChartTooltip />
            <Line dataKey="wearable" stroke="#2563eb" strokeWidth={3} />
            <Line dataKey="prediction" stroke="#dc2626" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer>
      </Panel>
    </Page>
  );
}

function OfficerAiPredictions() {
  const { predictions } = useData();
  const modelRows = Object.entries(predictions.model_outputs).map(([key, value]) => [key.replace(/_/g, ' '), JSON.stringify(value)]);
  return (
    <Page eyebrow="AI predictions" title="AI Predictions" subtitle="Outbreak forecast cards, probability charts, and lead-time analytics">
      <div className="forecast-grid">
        {predictions.forecasts.map((forecast) => (
          <Panel key={`${forecast.location}-${forecast.probability}`}>
            <PanelTitle icon={Sparkles} title={forecast.location} />
            <div className="probability-ring" style={{ '--value': `${forecast.probability * 100}%` } as React.CSSProperties}>
              <span>{formatPercent(forecast.probability)}</span>
            </div>
            <strong>{forecast.disease}</strong>
            <small>{forecast.lead_time_days} day lead time</small>
          </Panel>
        ))}
      </div>
      <div className="grid two">
        <Panel>
          <PanelTitle icon={Activity} title="Lead-time analytics" />
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={predictions.lead_time}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <ChartTooltip />
              <Area dataKey="prediction" stroke="#dc2626" fill="#fee2e2" />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>
        <Panel>
          <PanelTitle icon={Brain} title="Mock AI JSON outputs" />
          <SimpleRows rows={modelRows} />
        </Panel>
      </div>
    </Page>
  );
}

function OfficerDistrictAnalytics() {
  const { analytics } = useData();
  return (
    <Page eyebrow="District analytics" title="District Analytics" subtitle="Charts, tables, and timeline analysis">
      <div className="grid two">
        <Panel>
          <PanelTitle icon={BarChart3} title="Case and alert timeline" />
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={analytics.timeline}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <ChartTooltip />
              <Area dataKey="reports" stroke="#2563eb" fill="#dbeafe" />
              <Area dataKey="alerts" stroke="#dc2626" fill="#fee2e2" />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>
        <Panel>
          <PanelTitle icon={TestTube2} title="Disease mix" />
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={analytics.diseases} dataKey="cases" nameKey="name" outerRadius={105} label>
                {analytics.diseases.map((item, index) => <Cell key={item.name} fill={['#2563eb', '#dc2626', '#f59e0b'][index % 3]} />)}
              </Pie>
              <ChartTooltip />
            </PieChart>
          </ResponsiveContainer>
        </Panel>
      </div>
      <Panel>
        <PanelTitle icon={ShieldCheck} title="Response metrics" />
        <SimpleRows rows={analytics.response.map((item) => [item.metric, item.value.toLocaleString()])} />
      </Panel>
    </Page>
  );
}

function OfficerAlertsCenter() {
  const { alerts, refresh, setLiveMessage } = useData();
  const [message, setMessage] = useState('Boil water, prevent mosquito breeding, and report fever early.');
  const [district, setDistrict] = useState('Kolar');

  async function sendAlert(channel: string) {
    await api.createNotification({ title: 'Public health advisory', message, channel, district, severity: 'high' });
    setLiveMessage(`${channel.toUpperCase()} public alert sent to ${district}`);
    await refresh();
  }

  async function act(alert: Alert, action: string) {
    await api.actionAlert(alert.id, action);
    setLiveMessage(`${action.replace('_', ' ')} action recorded`);
    await refresh();
  }

  return (
    <Page eyebrow="Alerts command" title="Alerts Center" subtitle="Send district alerts, push notifications, and SMS triggers">
      <Panel>
        <PanelTitle icon={Send} title="Send district alert" />
        <div className="field-row">
          <input value={district} onChange={(event) => setDistrict(event.target.value)} />
          <input value={message} onChange={(event) => setMessage(event.target.value)} />
          <div className="button-row">
            <button className="button primary" onClick={() => sendAlert('sms')}><MessageSquareText size={15} />SMS</button>
            <button className="button secondary" onClick={() => sendAlert('push')}><Bell size={15} />Push</button>
          </div>
        </div>
      </Panel>
      <Panel>
        <PanelTitle icon={Bell} title="Alert action queue" />
        <div className="alert-list">
          {alerts.map((alert) => (
            <div className="alert-card" key={alert.id}>
              <Badge tone={riskTone(alert.severity)}>{alert.severity}</Badge>
              <div>
                <strong>{alert.title}</strong>
                <small>{alert.location} - {alert.status}</small>
              </div>
              <div className="row-actions">
                <button onClick={() => act(alert, 'acknowledge')}>Ack</button>
                <button onClick={() => act(alert, 'deploy_testing')}>Testing</button>
                <button onClick={() => act(alert, 'request_fogging')}>Fogging</button>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </Page>
  );
}

function OfficerResourceRequests() {
  const { resourceRequests, refresh, setLiveMessage } = useData();
  const [requestType, setRequestType] = useState('Testing team');
  const [district, setDistrict] = useState('Kolar');
  const [quantity, setQuantity] = useState(2);
  const [priority, setPriority] = useState('high');

  async function submit() {
    await api.createResourceRequest({ request_type: requestType, district, quantity, priority, location: 'Hoskote', notes: 'Generated from dashboard action center' });
    setLiveMessage(`${requestType} request submitted for ${district}`);
    await refresh();
  }

  return (
    <Page eyebrow="Resource coordination" title="Resource Requests" subtitle="Testing teams, medicine stock, and fogging requests">
      <Panel>
        <div className="field-row">
          <select value={requestType} onChange={(event) => setRequestType(event.target.value)}>
            <option>Testing team</option>
            <option>Medicine stock</option>
            <option>Fogging request</option>
          </select>
          <input value={district} onChange={(event) => setDistrict(event.target.value)} />
          <input type="number" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
          <select value={priority} onChange={(event) => setPriority(event.target.value)}>
            <option>high</option>
            <option>medium</option>
            <option>low</option>
          </select>
          <button className="button primary" onClick={submit}><Plus size={16} />Create request</button>
        </div>
      </Panel>
      <Panel>
        <PanelTitle icon={Hospital} title="Open resource requests" />
        <SimpleRows rows={resourceRequests.map((item) => [item.request_type, item.district, `${item.quantity}`, item.priority, item.status])} />
      </Panel>
    </Page>
  );
}

function AdminSystemOverview() {
  const { adminSystem, summary, regions } = useData();
  return (
    <Page eyebrow="Admin dashboard" title="System Overview" subtitle="Total users, API health, server status, and outbreak summary">
      <div className="stats-grid five">
        <StatCard title="Total users" value={adminSystem.total_users} detail="RBAC identities" icon={Users} tone="blue" />
        <StatCard title="API health" value={`${adminSystem.api_health}%`} detail="rolling uptime" icon={Network} tone="green" />
        <StatCard title="Server status" value={adminSystem.server_status} detail={adminSystem.uptime} icon={ShieldCheck} tone="green" />
        <StatCard title="Active alerts" value={adminSystem.active_alerts} detail="needs review" icon={Bell} tone="orange" />
        <StatCard title="Outbreak risk" value={summary.district_risk} detail="statewide summary" icon={Radar} tone="red" />
      </div>
      <div className="grid two">
        <Panel className="map-panel">
          <PanelTitle icon={MapPin} title="Admin outbreak map" />
          <RiskMap regions={regions} compact />
        </Panel>
        <Panel>
          <PanelTitle icon={Database} title="Infrastructure status" />
          <SimpleRows rows={[
            ['Database', adminSystem.database],
            ['Queue depth', adminSystem.queue_depth],
            ['Reports indexed', adminSystem.total_reports],
            ['Realtime channel', 'WebSocket active']
          ]} />
        </Panel>
      </div>
    </Page>
  );
}

function AdminUserManagement() {
  const { users, refresh, setLiveMessage } = useData();
  const [query, setQuery] = useState('');
  const filtered = users.filter((user) => `${user.name} ${user.phone} ${user.role}`.toLowerCase().includes(query.toLowerCase()));

  async function updateRole(userId: number, role: Role) {
    await api.updateUserRole(userId, role);
    setLiveMessage(`User role updated to ${role}`);
    await refresh();
  }

  return (
    <Page eyebrow="Identity and access" title="User Management" subtitle="Search users, edit roles, and review permissions">
      <Panel>
        <div className="toolbar">
          <div className="search-inline"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search users" /></div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Phone</th><th>District</th><th>Role</th><th>Permissions</th></tr></thead>
            <tbody>
              {filtered.map((user) => (
                <tr key={user.id}>
                  <td>{user.name || 'Unnamed'}</td>
                  <td>{user.phone}</td>
                  <td>{user.district || '-'}</td>
                  <td>
                    <select value={user.role} onChange={(event) => updateRole(user.id, event.target.value as Role)}>
                      <option value="asha">asha</option>
                      <option value="official">official</option>
                      <option value="admin">admin</option>
                      <option value="doctor">doctor</option>
                      <option value="pharmacy">pharmacy</option>
                      <option value="urban_user">urban_user</option>
                    </select>
                  </td>
                  <td><Badge tone={user.role === 'admin' ? 'critical' : user.role === 'official' ? 'high' : 'low'}>{user.role}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </Page>
  );
}

function AdminDistrictControl() {
  const { regions } = useData();
  const [selected, setSelected] = useState(regions[0]?.name || 'Kolar');
  const [threshold, setThreshold] = useState(72);
  return (
    <Page eyebrow="District governance" title="District Control" subtitle="Manage districts, assign officers, and tune risk configs">
      <div className="grid map-and-list">
        <Panel className="map-panel tall"><RiskMap regions={regions} /></Panel>
        <Panel>
          <PanelTitle icon={Settings} title="Risk configuration" />
          <select value={selected} onChange={(event) => setSelected(event.target.value)}>
            {regions.map((region) => <option key={region.name}>{region.name}</option>)}
          </select>
          <label className="range-field">
            Outbreak threshold: {threshold}%
            <input type="range" min="30" max="95" value={threshold} onChange={(event) => setThreshold(Number(event.target.value))} />
          </label>
          <SimpleRows rows={regions.map((region) => [region.name, region.district, region.officer || 'Assign officer', `${region.testing_teams || 3} teams`])} />
        </Panel>
      </div>
    </Page>
  );
}

function AdminAiModels() {
  const { predictions } = useData();
  const rows = [
    { model: 'Symptom NLP', accuracy: 91, drift: 4, runs: 128 },
    { model: 'Locality Outbreak', accuracy: 87, drift: 6, runs: 82 },
    { model: 'Mental Health Voice', accuracy: 79, drift: 8, runs: 44 },
    { model: 'HRV Anomaly', accuracy: 84, drift: 5, runs: 96 }
  ];
  return (
    <Page eyebrow="AI operations" title="AI Models" subtitle="Model accuracy charts, training history, and prediction metrics">
      <div className="grid two">
        <Panel>
          <PanelTitle icon={Brain} title="Accuracy by model" />
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={rows}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="model" />
              <YAxis />
              <ChartTooltip />
              <Bar dataKey="accuracy" fill="#6d28d9" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel>
          <PanelTitle icon={Sparkles} title="Prediction metrics" />
          <SimpleRows rows={predictions.forecasts.map((forecast) => [forecast.location, forecast.disease, formatPercent(forecast.probability), `${forecast.lead_time_days} days`])} />
        </Panel>
      </div>
      <Panel>
        <PanelTitle icon={Activity} title="Training history" />
        <SimpleRows rows={rows.map((row) => [row.model, `${row.runs} runs`, `${row.drift}% drift`, 'last trained today'])} />
      </Panel>
    </Page>
  );
}

function AdminApiMonitoring() {
  const { apiMonitoring } = useData();
  return (
    <Page eyebrow="Platform reliability" title="API Monitoring" subtitle="Request graphs, response times, and endpoint status">
      <Panel>
        <PanelTitle icon={Network} title="Request graph" />
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={apiMonitoring.timeline}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <ChartTooltip />
            <Line dataKey="reports" stroke="#2563eb" strokeWidth={3} />
            <Line dataKey="pharmacy" stroke="#6d28d9" strokeWidth={3} />
            <Line dataKey="wearable" stroke="#159447" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer>
      </Panel>
      <Panel>
        <PanelTitle icon={Activity} title="Endpoint status" />
        <SimpleRows rows={apiMonitoring.endpoints.map((endpoint) => [endpoint.path, `${endpoint.response_ms} ms`, `${endpoint.uptime}%`, endpoint.status])} />
      </Panel>
    </Page>
  );
}

function AdminDataSources() {
  const { dataSources } = useData();
  return (
    <Page eyebrow="Data ingestion" title="Data Sources" subtitle="ASHA, pharmacy, wearable feeds, and source health indicators">
      <div className="source-grid">
        {dataSources.map((source) => (
          <Panel key={source.name}>
            <div className="source-head">
              <Badge tone={source.health > 95 ? 'low' : source.health > 90 ? 'moderate' : 'high'}>{source.health}%</Badge>
              <Database size={22} />
            </div>
            <h3>{source.name}</h3>
            <p>{source.type} - {source.records_today.toLocaleString()} records today</p>
            <small>Last sync {source.last_sync}</small>
          </Panel>
        ))}
      </div>
    </Page>
  );
}

function AdminAuditLogs() {
  const { auditLogs } = useData();
  function exportLogs() {
    const blob = new Blob([JSON.stringify(auditLogs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'spandana-audit-logs.json';
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Page eyebrow="Compliance" title="Audit Logs" subtitle="Login history, activity timeline, and export logs" actions={<button className="button primary" onClick={exportLogs}><Download size={16} />Export logs</button>}>
      <Panel>
        <PanelTitle icon={ClipboardList} title="Activity timeline" />
        <SimpleRows rows={(auditLogs.length ? auditLogs : [{ id: 1, action: 'login', entity: 'auth', entity_id: 'demo', metadata: {}, created_at: new Date().toISOString() } as AuditLog]).map((log) => [relativeTime(log.created_at), log.action, log.entity, log.entity_id || '-'])} />
      </Panel>
    </Page>
  );
}

function AdminIntegrations() {
  const { integrations, setLiveMessage } = useData();
  return (
    <Page eyebrow="External systems" title="Integrations" subtitle="Twilio, Bhashini, health APIs, and map services">
      <div className="source-grid">
        {integrations.map((integration) => (
          <Panel key={integration.name}>
            <PanelTitle icon={Layers} title={integration.name} />
            <p>{integration.purpose}</p>
            <SimpleRows rows={[['Status', integration.status], ['Latency', `${integration.latency_ms} ms`]]} />
            <button className="button secondary" onClick={() => setLiveMessage(`${integration.name} health check completed`)}><RefreshCw size={15} />Test connection</button>
          </Panel>
        ))}
      </div>
    </Page>
  );
}

function NotificationsPage({ audience }: { audience: 'asha' }) {
  const { notifications, setNotifications, refresh } = useData();
  function markRead(id: number) {
    setNotifications(notifications.map((item) => item.id === id ? { ...item, read: true } : item));
  }
  return (
    <Page eyebrow="Message center" title="Notifications" subtitle={`${audience.toUpperCase()} SMS, app alerts, and care reminders`}>
      <Panel actions={<button className="button secondary" onClick={() => void refresh()}><RefreshCw size={15} />Refresh</button>}>
        <PanelTitle icon={Bell} title="Notification feed" />
        <div className="card-list">
          {notifications.map((item) => (
            <div className="notification-row wide" key={item.id}>
              <Badge tone={riskTone(item.severity)}>{item.channel}</Badge>
              <div>
                <strong>{item.title}</strong>
                <small>{item.message} - {relativeTime(item.created_at)}</small>
              </div>
              <button onClick={() => markRead(item.id)}>{item.read ? 'Read' : 'Mark read'}</button>
            </div>
          ))}
        </div>
      </Panel>
    </Page>
  );
}

function SettingsPage({ role }: { role: Role }) {
  const user = useAuth((state) => state.user);
  const [language, setLanguage] = useState(user?.language || 'en');
  const [sync, setSync] = useState(true);
  const [sms, setSms] = useState(true);
  return (
    <Page eyebrow="Preferences" title="Settings" subtitle="Profile, role access, notification, and dashboard preferences">
      <div className="grid two">
        <Panel>
          <PanelTitle icon={UserCog} title="Profile" />
          <SimpleRows rows={[
            ['Name', user?.name || '-'],
            ['Phone', user?.phone || '-'],
            ['Role', role],
            ['District', user?.district || '-']
          ]} />
        </Panel>
        <Panel>
          <PanelTitle icon={Settings} title="Dashboard controls" />
          <label className="switch-row">
            <span>Preferred language</span>
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="en">English</option>
              <option value="kn">Kannada</option>
              <option value="hi">Hindi</option>
            </select>
          </label>
          <label className="switch-row">
            <span>Realtime sync</span>
            <input type="checkbox" checked={sync} onChange={(event) => setSync(event.target.checked)} />
          </label>
          <label className="switch-row">
            <span>SMS notifications</span>
            <input type="checkbox" checked={sms} onChange={(event) => setSms(event.target.checked)} />
          </label>
        </Panel>
      </div>
    </Page>
  );
}

function ReportTable({ reports }: { reports: AshaReport[] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Time</th><th>Village</th><th>Symptoms</th><th>Cases</th><th>Severity</th><th>Status</th></tr>
        </thead>
        <tbody>
          {reports.map((report) => (
            <tr key={report.id}>
              <td>{relativeTime(report.created_at)}</td>
              <td>{report.village || report.district || '-'}</td>
              <td>{report.symptoms.join(', ') || 'Review'}</td>
              <td>{report.case_count}</td>
              <td><Badge tone={riskTone(report.severity)}>{report.severity}</Badge></td>
              <td>{report.verified_status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AlertList({ alerts, actionable = false }: { alerts: Alert[]; actionable?: boolean }) {
  const { refresh, setLiveMessage } = useData();
  async function action(alert: Alert) {
    await api.actionAlert(alert.id, 'acknowledge');
    setLiveMessage(`Acknowledged ${alert.title}`);
    await refresh();
  }
  return (
    <div className="alert-list">
      {alerts.slice(0, 5).map((alert) => (
        <div className="alert-card" key={alert.id}>
          <Badge tone={riskTone(alert.severity)}>{alert.severity}</Badge>
          <div>
            <strong>{alert.title}</strong>
            <small>{alert.location || alert.district} - {formatPercent(alert.confidence)} confidence</small>
          </div>
          {actionable && <button onClick={() => action(alert)}>Ack</button>}
        </div>
      ))}
    </div>
  );
}

function RiskMap({ regions, compact = false, pulse = false }: { regions: MapRegion[]; compact?: boolean; pulse?: boolean }) {
  const safeRegions = regions.filter((region) => Number.isFinite(region.latitude) && Number.isFinite(region.longitude));
  const center: [number, number] = safeRegions.length ? [safeRegions[0].latitude, safeRegions[0].longitude] : [13.1367, 78.1292];
  const mapNodeRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const regionKey = useMemo(() => safeRegions.map((region) => `${region.name}:${region.latitude}:${region.longitude}:${region.risk}:${region.cases}`).join('|'), [safeRegions]);

  useEffect(() => {
    if (!mapNodeRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapNodeRef.current, {
      center,
      zoom: compact ? 8 : 7,
      zoomControl: false,
      scrollWheelZoom: true,
      fadeAnimation: false,
      markerZoomAnimation: false,
      zoomAnimation: false
    });
    mapRef.current = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const bounds = L.latLngBounds([]);
    safeRegions.forEach((region) => {
      const tone = riskTone(region.risk);
      const marker = L.circleMarker([region.latitude, region.longitude], {
        radius: compact ? 16 + region.cases / 5 : 20 + region.cases / 4,
        color: riskColor(tone),
        fillColor: riskColor(tone),
        fillOpacity: 0.58,
        weight: 2,
        className: pulse && ['high', 'critical'].includes(tone) ? 'pulse-marker' : undefined
      });
      marker.bindTooltip(`${region.name} - ${tone}`);
      marker.bindPopup(
        `<div class="map-popup"><strong>${region.name}</strong><span>${region.district}</span><span>Risk: ${tone}</span><span>Cases: ${region.cases}</span><span>Confidence: ${formatPercent(region.confidence)}</span></div>`
      );
      marker.addTo(map);
      bounds.extend([region.latitude, region.longitude]);
    });
    if (safeRegions.length > 1) {
      map.fitBounds(bounds.pad(0.24));
    }
    window.setTimeout(() => map.invalidateSize(), 80);

    return () => {
      map.stop();
      map.remove();
      mapRef.current = null;
    };
  }, [center, compact, pulse, regionKey, safeRegions]);

  return (
    <div className={classNames('leaflet-wrap', compact && 'compact')}>
      <div ref={mapNodeRef} className="leaflet-map" />
      <div className="map-legend">
        {(['low', 'moderate', 'high', 'critical'] as RiskLevel[]).map((level) => <span key={level}><i style={{ background: riskColor(level) }} />{level}</span>)}
      </div>
    </div>
  );
}

function TrendLines({ data }: { data: Array<{ date: string; reports: number; alerts: number }> }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" />
        <YAxis />
        <ChartTooltip />
        <Line type="monotone" dataKey="reports" stroke="#2563eb" strokeWidth={3} dot={false} />
        <Line type="monotone" dataKey="alerts" stroke="#dc2626" strokeWidth={3} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

function villageToRegion(village: Village): MapRegion {
  return {
    name: village.name,
    district: village.district,
    latitude: village.latitude,
    longitude: village.longitude,
    risk: riskTone(village.risk),
    confidence: village.risk === 'high' ? 0.78 : village.risk === 'moderate' ? 0.56 : 0.32,
    cases: village.cases
  };
}

function riskColor(level: RiskLevel) {
  return {
    low: '#159447',
    moderate: '#f59e0b',
    high: '#f97316',
    critical: '#dc2626'
  }[level];
}

function extractSymptoms(text: string): { symptoms: string[]; score: number; level: RiskLevel; insights: string[] } {
  const dictionary = ['fever', 'cough', 'rash', 'diarrhea', 'fatigue', 'headache', 'anxiety', 'poor sleep', 'body pain', 'weakness'];
  const lower = text.toLowerCase();
  const symptoms = dictionary.filter((symptom) => lower.includes(symptom));
  const caseCount = Number(lower.match(/\b(\d+)\b/)?.[1] || symptoms.length || 1);
  const score = Math.min(96, 25 + symptoms.length * 13 + caseCount * 5);
  const level: RiskLevel = score > 82 ? 'critical' : score > 68 ? 'high' : score > 44 ? 'moderate' : 'low';
  return {
    symptoms: symptoms.length ? symptoms : ['general review'],
    score,
    level,
    insights: [
      `${caseCount} possible case${caseCount > 1 ? 's' : ''} extracted from report`,
      level === 'high' || level === 'critical' ? 'Officer escalation recommended' : 'Monitor in next follow-up cycle',
      lower.includes('anxiety') || lower.includes('sleep') ? 'Mental health support signal detected' : 'No urgent voice biomarker concern'
    ]
  };
}

function Page({ eyebrow, title, subtitle, actions, children }: { eyebrow: string; title: string; subtitle: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="page">
      <div className="page-header">
        <div>
          <span>{eyebrow}</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

function Panel({ children, className, actions }: { children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={classNames('panel', className)}>
      {actions ? <div className="panel-actions">{actions}</div> : null}
      {children}
    </section>
  );
}

function PanelTitle({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <div className="panel-title">
      <Icon size={18} />
      <h2>{title}</h2>
    </div>
  );
}

function StatCard({ title, value, detail, icon: Icon, tone }: { title: string; value: string | number; detail: string; icon: LucideIcon; tone: string }) {
  return (
    <div className={classNames('stat-card', tone)}>
      <div>
        <span>{title}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
      <Icon size={28} />
    </div>
  );
}

function Badge({ tone, children }: { tone: RiskLevel; children: ReactNode }) {
  return <span className={classNames('badge', tone)}>{children}</span>;
}

function SimpleRows({ rows }: { rows: Array<Array<ReactNode>> }) {
  return (
    <div className="simple-rows">
      {rows.map((row, index) => (
        <div key={index}>
          {row.map((cell, cellIndex) => <span key={cellIndex}>{cell}</span>)}
        </div>
      ))}
    </div>
  );
}

function Splash({ text }: { text: string }) {
  return (
    <div className="splash">
      <HeartPulse size={36} />
      <strong>{text}</strong>
    </div>
  );
}
