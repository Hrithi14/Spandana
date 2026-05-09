import {
  Activity,
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CloudSun,
  HeartPulse,
  Home,
  Hospital,
  MapPin,
  MessageSquareText,
  Moon,
  Pill,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Siren,
  Smartphone,
  Stethoscope,
  Store,
  Users,
  WifiOff
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from './api';
import { demoAlerts, demoCarePlans, demoPharmacyReports, demoPublicHealth, demoReports, demoSummary, demoUser } from './demoData';
import type { Alert, AshaReport, CarePlan, MapRegion, PharmacyReport, PublicHealthDashboard, Role, Summary, User } from './types';

type View = 'urban' | 'official' | 'pharmacy';

const demoProfiles: Record<View, { phone: string; role: Role; name: string; location: string; district: string; language: string }> = {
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
  pharmacy: {
    phone: '+919900000004',
    role: 'pharmacy',
    name: 'Hoskote Medicals',
    location: 'Hoskote',
    district: 'Kolar',
    language: 'en'
  }
};

const emptySummary: Summary = {
  total_reports_today: 0,
  people_reported: 0,
  urgent_alerts: 0,
  active_alerts: 0,
  pharmacy_spike_percent: 0,
  health_score: 82,
  district_risk: 'Low'
};

function classNames(...values: Array<string | false | undefined>) {
  return values.filter(Boolean).join(' ');
}

export function App() {
  const [view, setView] = useState<View>('official');
  const [user, setUser] = useState<User | null>(null);
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [reports, setReports] = useState<AshaReport[]>([]);
  const [pharmacyReports, setPharmacyReports] = useState<PharmacyReport[]>([]);
  const [carePlans, setCarePlans] = useState<CarePlan[]>([]);
  const [publicHealth, setPublicHealth] = useState<PublicHealthDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('Connecting to Spandana API...');
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
  }, [darkMode]);

  useEffect(() => {
    void loginAs(view);
  }, [view]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshData(user);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const socket = new WebSocket(api.websocketUrl());
    socket.onopen = () => setNotice(`Live alert stream connected for ${user.name || user.phone}`);
    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as { type?: string; message?: string };
        if (payload.type === 'alert_created' || payload.type === 'report_created') {
          void refreshData(user);
        }
        if (payload.message) {
          setNotice(payload.message);
        }
      } catch {
        setNotice('Live alert stream received an update');
      }
    };
    socket.onerror = () => setNotice('Live stream unavailable; polling fallback is active');
    return () => socket.close();
  }, [user]);

  async function loginAs(nextView: View) {
    setLoading(true);
    setNotice('Signing in with local OTP demo...');
    try {
      const profile = demoProfiles[nextView];
      const otp = await api.requestOtp(profile.phone);
      const auth = await api.verifyOtp({
        ...profile,
        code: otp.demo_otp || '123456'
      });
      localStorage.setItem('spandana_token', auth.access_token);
      setUser(auth.user);
      setNotice(`Connected as ${auth.user.name || auth.user.phone}`);
      await refreshData(auth.user);
    } catch (error) {
      const offlineUser = demoUser(demoProfiles[nextView]);
      localStorage.removeItem('spandana_token');
      setUser(offlineUser);
      setSummary(demoSummary);
      setAlerts(demoAlerts);
      setReports(demoReports);
      setPharmacyReports(demoPharmacyReports);
      setCarePlans(demoCarePlans);
      setPublicHealth(demoPublicHealth);
      setNotice(`Offline demo mode active. Start backend for live APIs.`);
    } finally {
      setLoading(false);
    }
  }

  async function refreshData(activeUser = user) {
    if (!localStorage.getItem('spandana_token')) return;
    try {
      const [summaryData, alertData, reportData, pharmacyData, publicData] = await Promise.all([
        api.summary(),
        api.alerts(),
        api.ashaReports(),
        api.pharmacyReports(),
        api.publicHealth()
      ]);
      setSummary(summaryData);
      setAlerts(alertData);
      setReports(reportData);
      setPharmacyReports(pharmacyData);
      setPublicHealth(publicData);
      if (activeUser?.id) {
        try {
          const plans = await api.carePlans(activeUser.id);
          setCarePlans(plans);
        } catch {
          setCarePlans([]);
        }
      }
    } catch (error) {
      setNotice(`Live refresh failed; showing cached dashboard data.`);
    }
  }

  const activeAlerts = alerts.filter((alert) => ['open', 'acknowledged', 'actioned'].includes(alert.status));

  return (
    <div className="app-shell">
      <TopBar
        view={view}
        setView={setView}
        user={user}
        notice={notice}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        loading={loading}
      />
      <main className="workspace">
        {view === 'urban' && (
          <UrbanDashboard
            user={user}
            summary={summary}
            alerts={activeAlerts}
            carePlans={carePlans}
            refresh={() => refreshData(user)}
          />
        )}
        {view === 'official' && (
          <OfficialDashboard
            user={user}
            summary={summary}
            publicHealth={publicHealth}
            alerts={activeAlerts}
            reports={reports}
            pharmacyReports={pharmacyReports}
            refresh={() => refreshData(user)}
          />
        )}
        {view === 'pharmacy' && (
          <PharmacyDashboard
            user={user}
            reports={pharmacyReports}
            alerts={activeAlerts}
            refresh={() => refreshData(user)}
          />
        )}
      </main>
    </div>
  );
}

function TopBar({
  view,
  setView,
  user,
  notice,
  darkMode,
  setDarkMode,
  loading
}: {
  view: View;
  setView: (view: View) => void;
  user: User | null;
  notice: string;
  darkMode: boolean;
  setDarkMode: (value: boolean) => void;
  loading: boolean;
}) {
  const tabs: Array<{ id: View; label: string; icon: typeof Home }> = [
    { id: 'urban', label: 'Urban User', icon: HeartPulse },
    { id: 'official', label: 'Health Officer', icon: ShieldCheck },
    { id: 'pharmacy', label: 'Pharmacy', icon: Store }
  ];

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">
          <HeartPulse size={26} />
        </div>
        <div>
          <h1>Spandana</h1>
          <span>AI-powered health intelligence</span>
        </div>
      </div>
      <nav className="role-switcher" aria-label="Dashboard role">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button key={tab.id} className={classNames('role-tab', view === tab.id && 'active')} onClick={() => setView(tab.id)}>
              <Icon size={17} />
              {tab.label}
            </button>
          );
        })}
      </nav>
      <div className="top-actions">
        <span className={classNames('connection-pill', loading && 'loading')}>
          <CloudSun size={16} />
          {notice}
        </span>
        <button className="icon-button" onClick={() => setDarkMode(!darkMode)} aria-label="Toggle dark mode">
          {darkMode ? <Moon size={18} /> : <CloudSun size={18} />}
        </button>
        <div className="avatar" title={user?.role}>
          {(user?.name || 'S').slice(0, 1)}
        </div>
      </div>
    </header>
  );
}

function Sidebar({ tone, items, activeIndex = 0, onTabChange }: { tone: 'green' | 'blue' | 'purple' | 'orange'; items: Array<{ label: string; icon: typeof Home; badge?: number }>; activeIndex?: number; onTabChange?: (index: number) => void }) {
  return (
    <aside className={classNames('sidebar', tone)}>
      <div className="mini-brand">
        <HeartPulse size={28} />
        <div>
          <strong>Spandana</strong>
          <span>Health Companion</span>
        </div>
      </div>
      <div className="nav-list">
        {items.map((item, index) => {
          const Icon = item.icon;
          return (
            <button className={classNames('nav-item', index === activeIndex && 'active')} key={item.label} onClick={() => onTabChange?.(index)}>
              <Icon size={18} />
              <span>{item.label}</span>
              {item.badge ? <b>{item.badge}</b> : null}
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function StatCard({
  title,
  value,
  detail,
  icon: Icon,
  tone
}: {
  title: string;
  value: string | number;
  detail: string;
  icon: typeof Home;
  tone: string;
}) {
  return (
    <div className={classNames('stat-card', tone)}>
      <div>
        <span>{title}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
      <Icon size={30} />
    </div>
  );
}

function UrbanDashboard({
  user,
  summary,
  alerts,
  carePlans,
  refresh
}: {
  user: User | null;
  summary: Summary;
  alerts: Alert[];
  carePlans: CarePlan[];
  refresh: () => void;
}) {
  const [activeTab, setActiveTab] = useState(0);
  const [symptoms, setSymptoms] = useState('fatigue, headache');
  const [risk, setRisk] = useState<{ risk_score: number; level: string; reasons: string[]; hrv_drop_percent?: number } | null>(null);

  async function syncWearable() {
    if (!user) return;
    await api.syncWearable({
      user_id: user.id,
      hrv: 44,
      sleep_hours: 6.4,
      heart_rate: 84,
      activity_steps: 7245,
      stress: 0.46,
      source: 'Google Fit demo'
    });
    const nextRisk = await api.cardiacRisk(user.id);
    setRisk(nextRisk);
    refresh();
  }

  async function logSymptoms() {
    if (!user) return;
    const symptomList = symptoms.split(',').map((item) => item.trim()).filter(Boolean);
    await api.logSymptoms({ user_id: user.id, symptoms: symptomList, severity: 'moderate' });
    await api.generateCarePlan({ user_id: user.id, symptoms: symptomList, diseases: user.diseases, medications: user.medications });
    refresh();
  }

  return (
    <DashboardFrame
      sidebar={<Sidebar tone="blue" items={[
        { label: 'Dashboard', icon: Home },
        { label: 'Health Overview', icon: HeartPulse },
        { label: 'Symptoms', icon: ClipboardList },
        { label: 'Medications', icon: Pill },
        { label: 'Wellness Plan', icon: Activity },
        { label: 'Alerts', icon: Bell, badge: alerts.length },
        { label: 'Doctor Connect', icon: Stethoscope },
        { label: 'Settings', icon: Settings }
      ]} activeIndex={activeTab} onTabChange={setActiveTab} />}
    >
      <SectionHeader eyebrow="Urban dashboard" title={`Hello, ${user?.name || 'User'}`} subtitle={user?.location || 'Bengaluru, Karnataka'} />
      {activeTab === 0 && (
        <>
          <div className="stats-grid three">
            <StatCard title="Health Score" value={`${summary.health_score}/100`} detail="Good" icon={HeartPulse} tone="blue" />
            <StatCard title="Active Alerts" value={alerts.length} detail="View alerts" icon={Bell} tone="orange" />
            <StatCard title="Medications" value={carePlans[0]?.reminders?.length || 3} detail="Due today" icon={Pill} tone="purple" />
          </div>
          <section className="panel">
            <PanelTitle icon={Activity} title="Health overview" />
            <div className="metric-grid">
              <Metric label="Steps" value="7,245" detail="Today" icon={Activity} />
              <Metric label="Heart Rate" value="72 bpm" detail="Normal" icon={HeartPulse} />
              <Metric label="Sleep" value="7.2 hrs" detail="Good" icon={Moon} />
              <Metric label="HRV" value={risk?.hrv_drop_percent ? `${risk.hrv_drop_percent}% drop` : '48 ms'} detail={risk?.level || 'Normal'} icon={Activity} />
            </div>
          </section>
          <div className="content-grid two">
            <section className="panel">
              <PanelTitle icon={Smartphone} title="Wearable sync" />
              <button className="primary blue" onClick={syncWearable}>
                <Activity size={17} />
                Sync Demo Wearable
              </button>
              {risk ? (
                <div className={classNames('risk-box', risk.level)}>
                  <strong>Cardiac risk: {Math.round(risk.risk_score * 100)}%</strong>
                  <span>{risk.reasons.join(', ')}</span>
                </div>
              ) : (
                <p className="muted">Apple HealthKit, Google Fit, Fitbit, and Samsung Health are adapter-ready through the backend.</p>
              )}
            </section>
            <section className="panel">
              <PanelTitle icon={ClipboardList} title="Symptoms and wellness plan" />
              <input value={symptoms} onChange={(event) => setSymptoms(event.target.value)} placeholder="fever, cough" />
              <button className="secondary" onClick={logSymptoms}>
                <Plus size={17} />
                Log Symptoms
              </button>
              <div className="plan-row">
                {(carePlans[0]?.recommendations || ['30 min walk', 'Drink water', 'Take medicine']).slice(0, 3).map((item) => (
                  <span key={item}>
                    <CheckCircle2 size={16} />
                    {item}
                  </span>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
      {activeTab === 1 && (
        <section className="panel">
          <PanelTitle icon={HeartPulse} title="Health Overview" />
          <div className="metric-grid">
            <Metric label="Heart Rate" value="72 bpm" detail="Normal" icon={HeartPulse} />
            <Metric label="Blood Pressure" value="120/80" detail="Normal" icon={Activity} />
            <Metric label="Sleep" value="7.2 hrs" detail="Good" icon={Moon} />
            <Metric label="Activity" value="7,245 steps" detail="Today" icon={Activity} />
          </div>
        </section>
      )}
      {activeTab === 2 && (
        <section className="panel">
          <PanelTitle icon={ClipboardList} title="Log Symptoms" />
          <input value={symptoms} onChange={(event) => setSymptoms(event.target.value)} placeholder="fever, cough, fatigue" />
          <button className="primary blue" onClick={logSymptoms}>
            <Plus size={17} />
            Log Symptoms
          </button>
        </section>
      )}
      {activeTab === 3 && (
        <section className="panel">
          <PanelTitle icon={Pill} title="Current Medications" />
          <div className="mini-list">
            {user?.medications?.map((med) => (
              <div className="mini-row" key={med}>
                <span><Pill size={16} /></span>
                <b>{med}</b>
                <em>Daily</em>
              </div>
            )) || <p>No medications recorded</p>}
          </div>
        </section>
      )}
      {activeTab === 4 && (
        <section className="panel">
          <PanelTitle icon={Activity} title="Wellness Plan" />
          <div className="plan-row">
            {(carePlans[0]?.recommendations || ['30 min walk', 'Drink 8 glasses of water', 'Take medicine as scheduled', 'Get 8 hours sleep']).map((item) => (
              <span key={item}>
                <CheckCircle2 size={16} />
                {item}
              </span>
            ))}
          </div>
        </section>
      )}
      {activeTab === 5 && (
        <section className="panel">
          <PanelTitle icon={Bell} title="Alerts & Notifications" />
          <div className="alert-list">
            {alerts.map((alert) => (
              <div className="alert-row" key={alert.id}>
                <span className={classNames('dot', alert.severity)} />
                <div>
                  <strong>{alert.title}</strong>
                  <small>{Math.round(alert.confidence * 100)}% confidence</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {activeTab === 6 && (
        <section className="panel">
          <PanelTitle icon={Stethoscope} title="Doctor Connect" />
          <p>Telemedicine consultations available</p>
          <button className="primary blue">Schedule Appointment</button>
        </section>
      )}
      {activeTab === 7 && (
        <section className="panel">
          <PanelTitle icon={Settings} title="Settings" />
          <div className="settings-form">
            <p>Name: {user?.name}</p>
            <p>Location: {user?.location}</p>
            <p>Language: {user?.language}</p>
            <p>Wearable Consent: {user?.wearable_consent ? 'Yes' : 'No'}</p>
          </div>
        </section>
      )}
    </DashboardFrame>
  );
}

function OfficialDashboard({
  user,
  summary,
  publicHealth,
  alerts,
  reports,
  pharmacyReports,
  refresh
}: {
  user: User | null;
  summary: Summary;
  publicHealth: PublicHealthDashboard | null;
  alerts: Alert[];
  reports: AshaReport[];
  pharmacyReports: PharmacyReport[];
  refresh: () => void;
}) {
  const [activeTab, setActiveTab] = useState(0);
  async function act(alert: Alert, action: string) {
    await api.actionAlert(alert.id, action);
    refresh();
  }

  return (
    <DashboardFrame
      sidebar={<Sidebar tone="purple" items={[
        { label: 'Dashboard', icon: Home },
        { label: 'Live Map', icon: MapPin },
        { label: 'Reports', icon: ClipboardList },
        { label: 'Alerts', icon: Bell, badge: alerts.length },
        { label: 'Pharmacy Data', icon: Store },
        { label: 'ASHA Reports', icon: Users },
        { label: 'Analytics', icon: Activity },
        { label: 'Settings', icon: Settings }
      ]} activeIndex={activeTab} onTabChange={setActiveTab} />}
    >
      <div className="official-header">
        <SectionHeader eyebrow="District health officer dashboard" title={`Welcome, ${user?.name || 'Officer'}`} subtitle={`${user?.district || 'Kolar'} District, Karnataka`} />
        <button className="date-pill">
          <CalendarDays size={17} />
          May 8, 2026
        </button>
      </div>
      {activeTab === 0 && (
        <>
          <div className="stats-grid five">
            <StatCard title="Risk Level" value={summary.district_risk} detail="District" icon={Siren} tone="red" />
            <StatCard title="Predicted Outbreaks" value={publicHealth?.regions.filter((r) => r.risk === 'high' || r.risk === 'critical').length || 3} detail="High risk" icon={AlertTriangle} tone="red" />
            <StatCard title="Active Alerts" value={summary.active_alerts} detail="Critical" icon={Bell} tone="orange" />
            <StatCard title="ASHA Reports" value={summary.total_reports_today || reports.length} detail="Today" icon={Users} tone="blue" />
            <StatCard title="Pharmacy Spike" value={`${Math.round(summary.pharmacy_spike_percent)}%`} detail="7 days" icon={Store} tone="purple" />
          </div>
          <div className="content-grid official-grid">
            <section className="panel map-panel">
              <PanelTitle icon={MapPin} title="Disease risk map" />
              <RiskMap regions={publicHealth?.regions || []} />
            </section>
            <section className="panel">
              <PanelTitle icon={Bell} title="Top alerts" />
              <div className="alert-list">
                {alerts.slice(0, 4).map((alert) => (
                  <div className="alert-row" key={alert.id}>
                    <span className={classNames('dot', alert.severity)} />
                    <div>
                      <strong>{alert.title}</strong>
                      <small>{Math.round(alert.confidence * 100)}% confidence, {alert.lead_time_days} day lead</small>
                    </div>
                    <button onClick={() => act(alert, 'acknowledge')}>Ack</button>
                  </div>
                ))}
              </div>
            </section>
            <section className="panel">
              <PanelTitle icon={Send} title="Quick actions" />
              <div className="quick-grid">
                {[
                  ['Deploy testing', Users, 'deploy_testing'],
                  ['Public alert', Send, 'send_public_sms'],
                  ['Request fogging', CloudSun, 'request_fogging'],
                  ['Medicine stock', Hospital, 'request_stock']
                ].map(([label, Icon, action]) => (
                  <button key={label as string} className="quick-action" onClick={() => alerts[0] && act(alerts[0], action as string)}>
                    {typeof Icon !== 'string' ? <Icon size={22} /> : null}
                    {label as string}
                  </button>
                ))}
              </div>
            </section>
          </div>
          <section className="panel">
            <PanelTitle icon={Activity} title="Historical analytics" />
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={publicHealth?.history || []}>
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="reports" stroke="#2563eb" strokeWidth={3} dot={false} />
                  <Line type="monotone" dataKey="alerts" stroke="#dc2626" strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}
      {activeTab === 1 && (
        <section className="panel map-panel">
          <PanelTitle icon={MapPin} title="Live Disease Risk Map" />
          <RiskMap regions={publicHealth?.regions || []} />
        </section>
      )}
      {activeTab === 2 && (
        <section className="panel">
          <PanelTitle icon={ClipboardList} title="ASHA & Lab Reports" />
          <div className="mini-list">
            {reports.map((report) => (
              <div className="mini-row" key={report.id}>
                <span>{report.village || report.district}</span>
                <b>{report.symptoms.join(', ') || 'review'}</b>
                <em>{report.case_count} cases</em>
              </div>
            ))}
          </div>
        </section>
      )}
      {activeTab === 3 && (
        <section className="panel">
          <PanelTitle icon={Bell} title="All Alerts" />
          <div className="alert-list">
            {alerts.map((alert) => (
              <div className="alert-row" key={alert.id}>
                <span className={classNames('dot', alert.severity)} />
                <div>
                  <strong>{alert.title}</strong>
                  <small>{alert.location} - {Math.round(alert.confidence * 100)}% confidence</small>
                </div>
                <button onClick={() => act(alert, 'acknowledge')}>Ack</button>
              </div>
            ))}
          </div>
        </section>
      )}
      {activeTab === 4 && (
        <section className="panel">
          <PanelTitle icon={Store} title="Pharmacy Sales Signals" />
          <div className="content-grid two">
            <div>
              <h3>Recent Spikes</h3>
              <div className="mini-list">
                {pharmacyReports.slice(0, 5).map((report) => (
                  <div className="mini-row" key={report.id}>
                    <span>{report.location}</span>
                    <b>{report.medicine_category}</b>
                    <em>{report.quantity} units</em>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
      {activeTab === 5 && (
        <section className="panel">
          <PanelTitle icon={Users} title="ASHA Worker Reports" />
          <div className="mini-list">
            {reports.map((report) => (
              <div className="mini-row" key={report.id}>
                <span>{report.village || 'Unknown'}</span>
                <b>{report.transcription}</b>
                <em>{report.severity}</em>
              </div>
            ))}
          </div>
        </section>
      )}
      {activeTab === 6 && (
        <section className="panel">
          <PanelTitle icon={Activity} title="Analytics & Trends" />
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={publicHealth?.history || []}>
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis yAxisId="left" tick={{ fontSize: 12 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} />
                <Tooltip />
                <Line yAxisId="left" type="monotone" dataKey="reports" stroke="#2563eb" strokeWidth={3} dot={false} name="Reports" />
                <Line yAxisId="right" type="monotone" dataKey="alerts" stroke="#dc2626" strokeWidth={3} dot={false} name="Alerts" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
      {activeTab === 7 && (
        <section className="panel">
          <PanelTitle icon={Settings} title="Settings & Configuration" />
          <div className="settings-form">
            <p>District: {user?.district || 'Kolar'}</p>
            <p>Role: Health Officer</p>
            <p>Last Updated: May 8, 2026</p>
          </div>
        </section>
      )}
    </DashboardFrame>
  );
}

function PharmacyDashboard({
  user,
  reports,
  alerts,
  refresh
}: {
  user: User | null;
  reports: PharmacyReport[];
  alerts: Alert[];
  refresh: () => void;
}) {
  const [activeTab, setActiveTab] = useState(0);
  const [category, setCategory] = useState('fever');
  const [quantity, setQuantity] = useState(20);
  const [location, setLocation] = useState('Hoskote');

  async function submit() {
    await api.createPharmacyReport({ medicine_category: category, quantity, location, district: user?.district || 'Kolar' });
    refresh();
  }

  return (
    <DashboardFrame
      sidebar={<Sidebar tone="orange" items={[
        { label: 'Dashboard', icon: Home },
        { label: 'Sales Input', icon: Store },
        { label: 'SMS Format', icon: MessageSquareText },
        { label: 'Outbreak Signals', icon: AlertTriangle, badge: alerts.length },
        { label: 'Settings', icon: Settings }
      ]} activeIndex={activeTab} onTabChange={setActiveTab} />}
    >
      <SectionHeader eyebrow="Pharmacy surveillance" title={user?.name || 'Pharmacy Dashboard'} subtitle="Anonymous medicine category tracking only" />
      {activeTab === 0 && (
        <div className="content-grid two">
          <section className="panel">
            <PanelTitle icon={Store} title="Submit medicine category spike" />
            <div className="field-row">
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="fever">Fever</option>
                <option value="cough">Cough</option>
                <option value="ors">ORS</option>
                <option value="antibiotic">Antibiotic</option>
              </select>
              <input type="number" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
              <input value={location} onChange={(event) => setLocation(event.target.value)} />
            </div>
            <button className="primary orange" onClick={submit}>
              <Send size={17} />
              Submit Spike
            </button>
            <CareStrip tone="orange" text="SMS option: FEVER 20 HOSKOTE. No patient names or identifiers are collected." />
          </section>
          <section className="panel">
            <PanelTitle icon={AlertTriangle} title="Detected pharmacy signals" />
            <div className="mini-list">
              {reports.slice(0, 8).map((report) => (
                <div className="mini-row" key={report.id}>
                  <span>{report.location}</span>
                  <b>{report.medicine_category}</b>
                  <em>{report.quantity}</em>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      {activeTab === 1 && (
        <section className="panel">
          <PanelTitle icon={Store} title="Sales Input Form" />
          <div className="field-row">
            <label>Medicine Category</label>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="fever">Fever</option>
              <option value="cough">Cough</option>
              <option value="ors">ORS</option>
              <option value="antibiotic">Antibiotic</option>
              <option value="antidiarrheal">Antidiarrheal</option>
            </select>
            <label>Quantity Sold</label>
            <input type="number" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} placeholder="Units sold today" />
            <label>Location</label>
            <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Pharmacy location" />
          </div>
          <button className="primary orange" onClick={submit}>
            <Send size={17} />
            Submit Sales Data
          </button>
        </section>
      )}
      {activeTab === 2 && (
        <section className="panel">
          <PanelTitle icon={MessageSquareText} title="SMS Reporting Format" />
          <p><strong>Format:</strong> CATEGORY QUANTITY LOCATION</p>
          <p><strong>Example:</strong> FEVER 20 HOSKOTE</p>
          <p><strong>Send to:</strong> +91-XXXX-XXXXX</p>
          <p>All reports are anonymous and confidential</p>
        </section>
      )}
      {activeTab === 3 && (
        <section className="panel">
          <PanelTitle icon={AlertTriangle} title="Outbreak Signals Detected" />
          <div className="mini-list">
            {reports.map((report) => (
              <div className="mini-row" key={report.id}>
                <span>{report.location}</span>
                <b>{report.medicine_category}</b>
                <em>{report.quantity} units</em>
              </div>
            ))}
          </div>
          <div className="alert-list">
            {alerts.map((alert) => (
              <div className="alert-row" key={alert.id}>
                <span className={classNames('dot', alert.severity)} />
                <div>
                  <strong>{alert.title}</strong>
                  <small>{Math.round(alert.confidence * 100)}% confidence</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {activeTab === 4 && (
        <section className="panel">
          <PanelTitle icon={Settings} title="Settings" />
          <div className="settings-form">
            <p>Pharmacy Name: {user?.name}</p>
            <p>Location: {user?.location}</p>
            <p>District: {user?.district}</p>
            <p>Reporting Status: Active</p>
          </div>
        </section>
      )}
    </DashboardFrame>
  );
}

function DashboardFrame({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <div className="dashboard-frame">
      {sidebar}
      <section className="dashboard-content">{children}</section>
    </div>
  );
}

function SectionHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  return (
    <div className="section-header">
      <span>{eyebrow}</span>
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
  );
}

function PanelTitle({ icon: Icon, title }: { icon: typeof Home; title: string }) {
  return (
    <div className="panel-title">
      <Icon size={19} />
      <h3>{title}</h3>
    </div>
  );
}

function Metric({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Home }) {
  return (
    <div className="metric">
      <Icon size={23} />
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function CareStrip({ tone, text }: { tone: string; text: string }) {
  return (
    <div className={classNames('care-strip', tone)}>
      <MessageSquareText size={17} />
      {text}
    </div>
  );
}

function RiskMap({ regions }: { regions: MapRegion[] }) {
  const googleKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const sorted = useMemo(() => regions.slice().sort((a, b) => b.confidence - a.confidence), [regions]);

  if (googleKey) {
    return (
      <iframe
        className="google-map"
        title="Google Maps risk view"
        src={`https://www.google.com/maps/embed/v1/view?key=${googleKey}&center=13.0707,77.7981&zoom=9&maptype=roadmap`}
      />
    );
  }

  return (
    <div className="fallback-map">
      <div className="map-canvas">
        {sorted.map((region, index) => (
          <div
            key={`${region.name}-${region.risk}`}
            className={classNames('map-region', region.risk)}
            style={{
              left: `${18 + (index % 4) * 18}%`,
              top: `${18 + Math.floor(index / 4) * 24}%`,
              width: `${90 + Math.min(region.cases, 40) * 1.6}px`
            }}
          >
            <strong>{region.name}</strong>
            <span>{Math.round(region.confidence * 100)}%</span>
          </div>
        ))}
      </div>
      <div className="legend">
        {['critical', 'high', 'moderate', 'low'].map((risk) => (
          <span key={risk}>
            <i className={risk} />
            {risk}
          </span>
        ))}
      </div>
    </div>
  );
}
