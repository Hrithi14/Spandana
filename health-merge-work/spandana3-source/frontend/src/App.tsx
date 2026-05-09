import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import axios from 'axios';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardList,
  Download,
  HeartPulse,
  Languages,
  Loader2,
  LogOut,
  MapPin,
  Mic,
  MicOff,
  Radio,
  Send,
  ShieldCheck,
  Siren,
  Stethoscope,
  Users
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api, SOCKET_URL } from './api';
import type { Alert, AshaDashboard, ManualReportResponse, PhcDashboard, Report, Role, RuntimeConfig, User } from './types';

type LiveEvent = { type: string; message: string; at: string };

type BrowserSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

declare global {
  interface Window {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  }
}

const emptyConfig: RuntimeConfig = {
  common_health_number: '',
  voice_provider: 'twilio',
  twilio_incoming_webhook: '',
  exotel_recording_webhook: '',
  bhashini_configured: false,
  sms_configured: false
};

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

function relative(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'just now';
  const minutes = Math.max(1, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

function friendlyError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.error || error.response?.data?.detail;
    if (detail) return detail;
    if (error.response?.status === 404) return 'API route not found. Start the Node backend on port 4100 and reload the page.';
    if (error.response?.status === 500) return 'Backend error. Make sure the Node backend is running on port 4100 and the database is ready.';
    if (error.code === 'ERR_NETWORK') return 'Backend is not reachable. Start backend-node on port 4100, then retry.';
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}

const NO_WORRY_DISEASE = 'no worrying disease pattern detected';

function generatedReportMessage(result: ManualReportResponse) {
  const prediction = result.prediction;
  const confidence = Math.round(Number(prediction.confidence || 0) * 100);
  if (prediction.possible_disease === NO_WORRY_DISEASE) {
    return 'Report generated: No worrying disease pattern matched. Not to worry much; routine observation is recommended.';
  }
  return `Report generated: ${prediction.possible_disease}. Risk ${prediction.risk_level}, urgency ${prediction.urgency_level}, confidence ${confidence}%.`;
}

function formatReportDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value || 'Unknown time';
  return date.toLocaleString();
}

function safeFilePart(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'report';
}

function summaryReportText(report: Report) {
  const symptoms = report.symptoms?.length ? report.symptoms.join(', ') : 'None detected';
  const confidence = report.confidence == null ? 'Not available' : `${Math.round(Number(report.confidence) * 100)}%`;
  const reasons = report.reasons?.length ? report.reasons.map((reason) => `- ${reason}`).join('\n') : '- No analysis reasons stored';

  return [
    'Spandana Summary Report',
    '',
    `Report ID: ${report.id}`,
    `Generated at: ${formatReportDate(new Date().toISOString())}`,
    `Report time: ${formatReportDate(report.created_at)}`,
    `Village: ${report.village_name || 'Not available'}`,
    `District: ${report.district || 'Not available'}`,
    `Patient age: ${report.patient_age ?? 'Not available'}`,
    `Symptoms: ${symptoms}`,
    `Duration: ${report.duration_days ? `${report.duration_days} day${report.duration_days === 1 ? '' : 's'}` : 'Not available'}`,
    '',
    `Possible disease: ${report.possible_disease || 'Review needed'}`,
    `Risk level: ${report.risk_level || 'Not available'}`,
    `Urgency: ${report.urgency_level || 'Not available'}`,
    `Confidence: ${confidence}`,
    '',
    'Analysis reasons:',
    reasons,
    '',
    'Transcript:',
    report.transcript_text || 'Not available',
    '',
    'Note: This report is an AI-assisted risk summary, not a final medical diagnosis. Follow PHC protocol for clinical decisions.'
  ].join('\n');
}

function downloadSummaryReport(report: Report) {
  const blob = new Blob([summaryReportText(report)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const place = report.village_name || report.district || 'spandana';
  link.href = url;
  link.download = `spandana-summary-${report.id}-${safeFilePart(place)}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function App() {
  const [token, setToken] = useState(() => localStorage.getItem('spandana_token'));
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<RuntimeConfig>(emptyConfig);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const runtime = await api.config();
        if (!cancelled) setConfig(runtime);
        if (token) {
          const me = await api.me();
          if (!cancelled) setUser(me);
        }
      } catch {
        localStorage.removeItem('spandana_token');
        if (!cancelled) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [token]);

  function onLogin(accessToken: string, profile: User) {
    localStorage.setItem('spandana_token', accessToken);
    setToken(accessToken);
    setUser(profile);
  }

  function logout() {
    localStorage.removeItem('spandana_token');
    setToken(null);
    setUser(null);
  }

  if (loading) return <Splash />;
  if (!token || !user) return <LoginPage config={config} onLogin={onLogin} />;
  return <OperationsConsole user={user} config={config} onLogout={logout} />;
}

function Splash() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 text-white">
      <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/10 px-5 py-4">
        <Loader2 className="animate-spin" size={24} />
        <span>Starting Spandana speech dashboard</span>
      </div>
    </main>
  );
}

function LoginPage({ config, onLogin }: { config: RuntimeConfig; onLogin: (token: string, user: User) => void }) {
  const [role, setRole] = useState<Role>('asha');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [language, setLanguage] = useState('kn');
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function requestOtp() {
    setBusy(true);
    setMessage('');
    try {
      const result = await api.requestOtp({ phone, role });
      setDevOtp(result.dev_otp || '');
      if (result.dev_otp) setCode(result.dev_otp);
      setMessage(result.dev_otp ? `Development OTP: ${result.dev_otp}` : 'OTP sent by SMS');
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    setBusy(true);
    setMessage('');
    try {
      const result = await api.verifyOtp({ phone, role, code, name, district, village_name: village, language });
      onLogin(result.access_token, result.user);
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <section className="mx-auto grid min-h-screen max-w-6xl content-center gap-8 px-5 py-8 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="grid content-center gap-6">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-100">
            <Radio size={16} />
            Direct AI speech reports
          </div>
          <div>
            <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Spandana Rural Health Surveillance</h1>
            <p className="mt-4 max-w-xl text-lg text-slate-300">
              ASHA workers speak patient updates in the website. Spandana converts speech to text, analyzes risk, and updates PHC dashboards in real time.
            </p>
          </div>
          <div className="grid gap-3 rounded-lg border border-white/10 bg-white/10 p-5">
            <span className="text-sm uppercase tracking-wide text-slate-400">Website speech workflow</span>
            <strong className="flex items-center gap-3 text-3xl">
              <Mic className="text-emerald-300" />
              Browser microphone
            </strong>
            <div className="grid gap-2 text-sm text-slate-300">
              <span>Database: local SQLite for demo, PostgreSQL optional</span>
              <span>Analysis: local fallback available</span>
              <span>SMS: {config.sms_configured ? 'configured' : 'optional for alerts'}</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-white p-5 text-slate-950 shadow-2xl">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-black">Login</h2>
              <p className="text-sm text-slate-500">Register once to submit speech reports and view the dashboard.</p>
            </div>
            <HeartPulse className="text-emerald-600" />
          </div>
          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button className={cx('rounded-md px-3 py-2 font-bold', role === 'asha' && 'bg-white shadow')} onClick={() => setRole('asha')}>
                ASHA Worker
              </button>
              <button className={cx('rounded-md px-3 py-2 font-bold', role === 'phc_admin' && 'bg-white shadow')} onClick={() => setRole('phc_admin')}>
                PHC Admin
              </button>
            </div>
            <input className="input" placeholder="8296521233 or +918296521233" value={phone} onChange={(event) => setPhone(event.target.value)} />
            <input className="input" placeholder="Name" value={name} onChange={(event) => setName(event.target.value)} />
            <div className="grid gap-3 sm:grid-cols-2">
              <input className="input" placeholder="District" value={district} onChange={(event) => setDistrict(event.target.value)} />
              {role === 'asha' ? (
                <input className="input" placeholder="Village" value={village} onChange={(event) => setVillage(event.target.value)} />
              ) : (
                <select className="input" value={language} onChange={(event) => setLanguage(event.target.value)}>
                  <option value="en">English</option>
                  <option value="kn">Kannada</option>
                  <option value="hi">Hindi</option>
                </select>
              )}
            </div>
            {role === 'asha' && (
              <select className="input" value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="kn">Kannada</option>
                <option value="hi">Hindi</option>
                <option value="en">English</option>
              </select>
            )}
            <button className="btn-secondary" disabled={busy || !phone} onClick={requestOtp}>
              {busy ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
              Send OTP
            </button>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <input className="input" placeholder={devOtp || 'Enter OTP'} value={code} onChange={(event) => setCode(event.target.value)} />
              <button className="btn-primary" disabled={busy || !code} onClick={verifyOtp}>
                <ShieldCheck size={18} />
                Login
              </button>
            </div>
            {message && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{message}</p>}
          </div>
        </div>
      </section>
    </main>
  );
}

function OperationsConsole({ user, config, onLogout }: { user: User; config: RuntimeConfig; onLogout: () => void }) {
  const [asha, setAsha] = useState<AshaDashboard | null>(null);
  const [phc, setPhc] = useState<PhcDashboard | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [socketStatus, setSocketStatus] = useState('connecting');

  const refresh = useCallback(async () => {
    if (user.role === 'asha') setAsha(await api.ashaDashboard());
    if (user.role === 'phc_admin') setPhc(await api.phcDashboard());
  }, [user.role]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const socket = io(SOCKET_URL, { transports: ['websocket'] });
    socket.on('connect', () => setSocketStatus('live'));
    socket.on('disconnect', () => setSocketStatus('offline'));
    socket.on('call:status', (payload) => {
      setEvents((items) => [{ type: 'voice', message: `Voice session ${payload.status}`, at: new Date().toISOString() }, ...items].slice(0, 20));
    });
    socket.on('transcript:new', (payload) => {
      setEvents((items) => [{ type: 'transcript', message: payload.transcript, at: new Date().toISOString() }, ...items].slice(0, 20));
    });
    socket.on('report:new', () => {
      setEvents((items) => [{ type: 'report', message: 'New patient report saved', at: new Date().toISOString() }, ...items].slice(0, 20));
      void refresh();
    });
    socket.on('alert:new', (payload) => {
      setEvents((items) => [{ type: 'alert', message: payload.message, at: new Date().toISOString() }, ...items].slice(0, 20));
      void refresh();
    });
    return () => {
      socket.close();
    };
  }, [refresh]);

  const reports = user.role === 'asha' ? asha?.reports || [] : phc?.reports || [];
  const alerts = user.role === 'asha' ? asha?.alerts || [] : phc?.alerts || [];

  return (
    <main className="min-h-screen bg-slate-100 text-slate-950">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
              <Stethoscope />
            </div>
            <div>
              <strong className="block text-lg">Spandana Speech Reports</strong>
              <span className="text-sm text-slate-500">{user.name} - {user.role === 'asha' ? 'ASHA Worker' : 'PHC Admin'}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={cx('rounded-full px-3 py-2 text-sm font-bold', socketStatus === 'live' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}>
              Socket.IO {socketStatus}
            </span>
            <button className="btn-ghost" onClick={onLogout}>
              <LogOut size={18} />
              Logout
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-5 px-5 py-6">
        <SpeechModeCard config={config} />
        {user.role === 'asha' ? <AshaView dashboard={asha} refresh={refresh} user={user} /> : <PhcView dashboard={phc} />}
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <ReportsTable reports={reports} />
          <LiveFeed events={events} alerts={alerts} />
        </div>
      </section>
    </main>
  );
}

function SpeechModeCard({ config }: { config: RuntimeConfig }) {
  return (
    <section className="grid gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-[1fr_1fr_1fr]">
      <div>
        <p className="label">Report Input</p>
        <strong className="mt-2 flex items-center gap-3 text-3xl">
          <Mic className="text-emerald-600" />
          Website speech
        </strong>
      </div>
      <div>
        <p className="label">Analysis Mode</p>
        <code className="mt-2 block rounded-md bg-slate-100 p-3 text-sm">AI service with local fallback</code>
      </div>
      <div className="grid content-center gap-2">
        <Status ok label="Browser speech-to-text" />
        <Status ok={config.sms_configured} label="SMS alerts optional" />
      </div>
    </section>
  );
}

function Status({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-bold', ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}>
      {ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
      {label}
    </span>
  );
}

function AshaView({ dashboard, refresh, user }: { dashboard: AshaDashboard | null; refresh: () => Promise<void>; user: User }) {
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechLanguage, setSpeechLanguage] = useState(user.language === 'hi' ? 'hi-IN' : user.language === 'en' ? 'en-IN' : 'kn-IN');
  const [listening, setListening] = useState(false);
  const [reportMessage, setReportMessage] = useState('');
  const [houses, setHouses] = useState('');
  const [busy, setBusy] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const metrics = dashboard?.metrics;
  const speechSupported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  function startListening() {
    setReportMessage('');
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setReportMessage('Speech recognition is not available in this browser. Use Chrome or Edge, or type the report.');
      return;
    }
    recognitionRef.current?.abort();
    const recognition = new Recognition();
    recognition.lang = speechLanguage;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const phrase = event.results[index][0].transcript.trim();
        if (!phrase) continue;
        if (event.results[index].isFinal) finalText += `${phrase} `;
        else interimText += phrase;
      }
      if (finalText) {
        setTranscript((current) => `${current}${current.trim() ? ' ' : ''}${finalText.trim()}`.trim());
      }
      setInterimTranscript(interimText);
    };
    recognition.onerror = (event) => {
      setListening(false);
      setReportMessage(event.error === 'not-allowed' ? 'Microphone permission was blocked.' : 'Speech capture stopped. You can try again.');
    };
    recognition.onend = () => {
      setListening(false);
      setInterimTranscript('');
    };
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setListening(false);
    setInterimTranscript('');
  }

  async function submitManualReport() {
    setBusy(true);
    setReportMessage('');
    try {
      const result = await api.createManualReport({ transcript });
      setTranscript('');
      setReportMessage(generatedReportMessage(result));
      await refresh();
    } catch (error) {
      setReportMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }

  async function saveVisits() {
    await api.updateDailyVisits(Number(houses || 0));
    setHouses('');
    await refresh();
  }

  return (
    <div className="grid gap-5">
      <MetricGrid
        items={[
          ['Houses visited today', metrics?.houses_visited_today ?? 0, Users],
          ['Reports today', metrics?.calls_completed_today ?? 0, ClipboardList],
          ['Active alerts', metrics?.active_alerts ?? 0, Bell],
          ['High-risk cases', metrics?.high_risk_cases ?? 0, Siren]
        ]}
      />
      <section className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="panel">
          <h2 className="panel-title">Daily visits</h2>
          <input className="input" type="number" min="0" placeholder="Houses visited today" value={houses} onChange={(event) => setHouses(event.target.value)} />
          <button className="btn-primary" onClick={saveVisits} disabled={!houses}>Save visits</button>
        </div>
        <div className="panel">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="panel-title mb-0">Speech report</h2>
            <div className="flex items-center gap-2">
              <Languages size={18} className="text-slate-500" />
              <select className="input min-h-10 w-36" value={speechLanguage} onChange={(event) => setSpeechLanguage(event.target.value)} disabled={listening}>
                <option value="kn-IN">Kannada</option>
                <option value="hi-IN">Hindi</option>
                <option value="en-IN">English</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3">
            <div className="flex flex-wrap gap-2">
              <button className={cx('btn-primary', listening && 'bg-emerald-600 hover:bg-emerald-700')} onClick={listening ? stopListening : startListening} disabled={!speechSupported}>
                {listening ? <MicOff size={18} /> : <Mic size={18} />}
                {listening ? 'Stop' : 'Start mic'}
              </button>
              <button className="btn-secondary" onClick={() => setTranscript('')} disabled={busy || (!transcript && !interimTranscript)}>
                Clear
              </button>
            </div>
            <textarea
              className="input min-h-36 py-3"
              placeholder="Speak or type the patient report here."
              value={interimTranscript ? `${transcript}${transcript ? ' ' : ''}${interimTranscript}` : transcript}
              onChange={(event) => setTranscript(event.target.value)}
            />
            <button className="btn-primary w-fit" disabled={busy || !transcript.trim()} onClick={submitManualReport}>
              {busy ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />}
              Analyze and save
            </button>
            {reportMessage && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{reportMessage}</p>}
          </div>
        </div>
      </section>
    </div>
  );
}

function PhcView({ dashboard }: { dashboard: PhcDashboard | null }) {
  const metrics = dashboard?.metrics;
  return (
    <div className="grid gap-5">
      <MetricGrid
        items={[
          ['Reports today', metrics?.reports_today ?? 0, ClipboardList],
          ['Reports in 30 days', metrics?.total_reports_30d ?? 0, Activity],
          ['Active outbreak alerts', metrics?.active_alerts ?? 0, Siren],
          ['High-risk cases', metrics?.high_risk_cases ?? 0, AlertTriangle]
        ]}
      />
      <section className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="panel">
          <h2 className="panel-title">Village risk heatmap</h2>
          <div className="grid gap-3">
            {(dashboard?.villages || []).map((village) => (
              <div key={`${village.village_name}-${village.district}`} className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <strong className="flex items-center gap-2"><MapPin size={16} />{village.village_name || 'Unknown village'}</strong>
                  <RiskBadge level={village.high_risk > 3 ? 'high' : village.high_risk > 0 ? 'moderate' : 'low'} />
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full bg-emerald-600" style={{ width: `${Math.min(100, village.reports * 10)}%` }} />
                </div>
                <span className="text-sm text-slate-500">{village.reports} reports - {village.high_risk} high risk</span>
              </div>
            ))}
            {!dashboard?.villages?.length && <Empty text="No village reports yet." />}
          </div>
        </div>
        <div className="panel">
          <h2 className="panel-title">14-day trend</h2>
          <div className="grid gap-3">
            {(dashboard?.trends || []).map((day) => (
              <div key={day.day} className="grid grid-cols-[110px_1fr_auto] items-center gap-3">
                <span className="text-sm text-slate-500">{new Date(day.day).toLocaleDateString()}</span>
                <div className="h-3 overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full bg-blue-600" style={{ width: `${Math.min(100, day.reports * 8)}%` }} />
                </div>
                <strong>{day.reports}</strong>
              </div>
            ))}
            {!dashboard?.trends?.length && <Empty text="No trend data yet." />}
          </div>
        </div>
      </section>
    </div>
  );
}

function MetricGrid({ items }: { items: Array<[string, string | number, LucideIcon]> }) {
  return (
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {items.map(([label, value, Icon]) => (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm" key={label}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="label">{label}</p>
              <strong className="mt-2 block text-3xl">{value}</strong>
            </div>
            <Icon className="text-emerald-600" />
          </div>
        </div>
      ))}
    </section>
  );
}

function ReportsTable({ reports }: { reports: Report[] }) {
  return (
    <section className="panel overflow-hidden">
      <h2 className="panel-title">Live patient reports</h2>
      <div className="overflow-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-3">Time</th>
              <th className="px-3 py-3">Village</th>
              <th className="px-3 py-3">Symptoms</th>
              <th className="px-3 py-3">Possible disease</th>
              <th className="px-3 py-3">Risk</th>
              <th className="px-3 py-3">Urgency</th>
              <th className="px-3 py-3">Report</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((report) => (
              <tr className="border-t border-slate-100" key={report.id}>
                <td className="px-3 py-3">{relative(report.created_at)}</td>
                <td className="px-3 py-3">{report.village_name || report.district || '-'}</td>
                <td className="px-3 py-3">{report.symptoms?.join(', ') || '-'}</td>
                <td className="px-3 py-3">{report.possible_disease || 'review'}</td>
                <td className="px-3 py-3"><RiskBadge level={report.risk_level} /></td>
                <td className="px-3 py-3">{report.urgency_level}</td>
                <td className="px-3 py-3">
                  <button
                    className="btn-ghost min-h-9 px-2 text-xs"
                    title="Download summary report"
                    aria-label={`Download summary report ${report.id}`}
                    onClick={() => downloadSummaryReport(report)}
                  >
                    <Download size={16} />
                    Download
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!reports.length && <Empty text="No reports yet. Speech reports will appear here." />}
      </div>
    </section>
  );
}

function LiveFeed({ events, alerts }: { events: LiveEvent[]; alerts: Alert[] }) {
  return (
    <section className="grid gap-5">
      <div className="panel">
        <h2 className="panel-title">Realtime event feed</h2>
        <div className="grid gap-3">
          {events.map((event, index) => (
            <div className="rounded-lg bg-slate-50 p-3" key={`${event.at}-${index}`}>
              <div className="flex items-center justify-between gap-3">
                <strong className="capitalize">{event.type}</strong>
                <span className="text-xs text-slate-500">{relative(event.at)}</span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{event.message}</p>
            </div>
          ))}
          {!events.length && <Empty text="Realtime report events will stream here." />}
        </div>
      </div>
      <div className="panel">
        <h2 className="panel-title">Outbreak alerts</h2>
        <div className="grid gap-3">
          {alerts.map((alert) => (
            <div className="rounded-lg border border-orange-200 bg-orange-50 p-3" key={alert.id}>
              <div className="flex items-center justify-between gap-3">
                <strong>{alert.disease}</strong>
                <RiskBadge level={alert.risk_level} />
              </div>
              <p className="mt-1 text-sm text-orange-900">{alert.message}</p>
            </div>
          ))}
          {!alerts.length && <Empty text="No active outbreak alerts." />}
        </div>
      </div>
    </section>
  );
}

function RiskBadge({ level }: { level?: string | null }) {
  const tone = level || 'low';
  return <span className={cx('rounded-full px-2.5 py-1 text-xs font-black uppercase', tone === 'critical' && 'bg-red-100 text-red-700', tone === 'high' && 'bg-orange-100 text-orange-700', tone === 'moderate' && 'bg-amber-100 text-amber-700', (!tone || tone === 'low') && 'bg-emerald-100 text-emerald-700')}>{tone}</span>;
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-sm text-slate-500">{text}</p>;
}
