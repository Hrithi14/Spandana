import http from 'node:http';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { Server as SocketIOServer } from 'socket.io';
import { config, requireProductionSecrets } from './config.js';
import { migrate, pool } from './db/pool.js';
import { setRealtime } from './realtime.js';
import { authRouter } from './routes/auth.js';
import { dashboardRouter } from './routes/dashboard.js';
import { reportsRouter } from './routes/reports.js';
import { ttsRouter } from './routes/tts.js';
import { voiceRouter } from './routes/voice.js';

requireProductionSecrets();

const app = express();
const server = http.createServer(app);
const corsOrigin = config.nodeEnv === 'production' ? config.frontendOrigin : true;
const io = new SocketIOServer(server, {
  cors: { origin: corsOrigin, credentials: true }
});
setRealtime(io);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'spandana-health-surveillance',
    database: config.databaseUrl.startsWith('sqlite:') ? 'sqlite' : 'postgresql',
    common_health_number: config.commonHealthNumber
  });
});

app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/tts', ttsRouter);
app.use('/api/voice', voiceRouter);

io.on('connection', (socket) => {
  socket.emit('connected', { ok: true, at: new Date().toISOString() });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({
    error: error.message || 'Internal server error'
  });
});

async function start() {
  await migrate();
  server.listen(config.port, () => {
    console.log(`Spandana speech-report backend listening on ${config.port}`);
    console.log(`Common health number: ${config.commonHealthNumber || 'not configured'}`);
  });
}

process.on('SIGTERM', async () => {
  await pool.end();
  server.close(() => process.exit(0));
});

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
