import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..', '..');
const isPostgres = /^postgres(?:ql)?:\/\//i.test(config.databaseUrl);

let postgresPool = null;
let sqliteDb = null;

async function getPostgresPool() {
  if (!postgresPool) {
    const pg = await import('pg');
    const { Pool } = pg.default;
    postgresPool = new Pool({
      connectionString: config.databaseUrl,
      ssl: config.databaseUrl.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined
    });
  }
  return postgresPool;
}

function sqlitePath() {
  const raw = config.databaseUrl.replace(/^sqlite:\/\//i, '') || './data/spandana.sqlite';
  return path.isAbsolute(raw) ? raw : path.resolve(projectRoot, raw);
}

async function getSqliteDb() {
  if (sqliteDb) return sqliteDb;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const file = sqlitePath();
    await fs.mkdir(path.dirname(file), { recursive: true });
    sqliteDb = new DatabaseSync(file);
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
    return sqliteDb;
  } catch (error) {
    throw new Error(
      `Local SQLite database could not start. Use Node.js 22.5+ or set DATABASE_URL to PostgreSQL. Details: ${error.message}`
    );
  }
}

function sqliteSchema() {
  return `
CREATE TABLE IF NOT EXISTS villages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  district TEXT NOT NULL,
  latitude REAL,
  longitude REAL,
  population INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (name, district)
);

CREATE TABLE IF NOT EXISTS asha_workers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  village_id INTEGER REFERENCES villages(id),
  district TEXT,
  language TEXT NOT NULL DEFAULT 'kn',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS phc_officers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  district TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  role TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS call_sessions (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  provider TEXT NOT NULL,
  call_sid TEXT,
  from_phone TEXT NOT NULL,
  asha_worker_id INTEGER REFERENCES asha_workers(id),
  status TEXT NOT NULL DEFAULT 'started',
  language TEXT NOT NULL DEFAULT 'kn',
  collected TEXT NOT NULL DEFAULT '{}',
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TEXT
);

CREATE TABLE IF NOT EXISTS patient_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asha_worker_id INTEGER REFERENCES asha_workers(id),
  village_id INTEGER REFERENCES villages(id),
  village_name TEXT,
  district TEXT,
  patient_age INTEGER,
  symptoms TEXT NOT NULL DEFAULT '[]',
  duration_days INTEGER,
  transcript_text TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  urgency_level TEXT NOT NULL,
  source_call_sid TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transcripts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  call_session_id TEXT REFERENCES call_sessions(id) ON DELETE SET NULL,
  provider_recording_url TEXT,
  language TEXT NOT NULL,
  transcript_text TEXT NOT NULL,
  turn_index INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS disease_predictions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_report_id INTEGER NOT NULL REFERENCES patient_reports(id) ON DELETE CASCADE,
  possible_disease TEXT NOT NULL,
  confidence REAL NOT NULL,
  risk_level TEXT NOT NULL,
  urgency_level TEXT NOT NULL,
  reasons TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS outbreak_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  village_id INTEGER REFERENCES villages(id),
  village_name TEXT NOT NULL,
  district TEXT,
  disease TEXT NOT NULL,
  symptoms TEXT NOT NULL DEFAULT '[]',
  risk_level TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sms_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient_phone TEXT NOT NULL,
  recipient_type TEXT NOT NULL,
  message TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_message_id TEXT,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS daily_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asha_worker_id INTEGER NOT NULL REFERENCES asha_workers(id) ON DELETE CASCADE,
  village_id INTEGER REFERENCES villages(id),
  visit_date TEXT NOT NULL DEFAULT (CURRENT_DATE),
  houses_visited INTEGER NOT NULL DEFAULT 0,
  calls_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (asha_worker_id, visit_date)
);

CREATE INDEX IF NOT EXISTS idx_patient_reports_village_created ON patient_reports(village_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_patient_reports_district_created ON patient_reports(district, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transcripts_session ON transcripts(call_session_id, turn_index);
CREATE INDEX IF NOT EXISTS idx_outbreak_alerts_status_created ON outbreak_alerts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON call_sessions(status);
`;
}

function encodeParam(value) {
  if (Array.isArray(value)) return JSON.stringify(value);
  if (value && typeof value === 'object' && !Buffer.isBuffer(value) && !(value instanceof Date)) {
    return JSON.stringify(value);
  }
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value ?? null;
}

function parseJsonField(row, field) {
  if (typeof row[field] !== 'string') return;
  try {
    row[field] = JSON.parse(row[field]);
  } catch {
    row[field] = field === 'collected' ? {} : [];
  }
}

function hydrateRows(rows) {
  return rows.map((source) => {
    const row = { ...source };
    parseJsonField(row, 'symptoms');
    parseJsonField(row, 'reasons');
    parseJsonField(row, 'collected');
    return row;
  });
}

function compileSqliteQuery(text, params) {
  let sql = text
    .trim()
    .replace(/now\(\)\s*\+\s*\(\$(\d+)\s*\|\|\s*' minutes'\)::interval/gi, (_, index) => {
      return `datetime('now', '+' || $${index} || ' minutes')`;
    })
    .replace(/now\(\)\s*-\s*interval\s*'(\d+)\s+days?'/gi, (_, days) => `datetime('now', '-${days} days')`)
    .replace(/now\(\)\s*-\s*interval\s*'(\d+)\s+hours?'/gi, (_, hours) => `datetime('now', '-${hours} hours')`)
    .replace(/date_trunc\('day',\s*([^)]+)\)::date/gi, 'date($1)')
    .replace(/\bnow\(\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/\bGREATEST\s*\(/gi, 'max(')
    .replace(/::[a-zA-Z_][a-zA-Z0-9_]*(?:\[\])?/g, '');

  const values = [];
  sql = sql.replace(/\$(\d+)/g, (_, index) => {
    values.push(encodeParam(params[Number(index) - 1]));
    return '?';
  });
  return { sql, values };
}

async function sqliteQuery(text, params = []) {
  const db = await getSqliteDb();
  const { sql, values } = compileSqliteQuery(text, params);
  const lowered = sql.trim().toLowerCase();
  const returnsRows = lowered.startsWith('select') || /\breturning\b/i.test(sql);

  try {
    const statement = db.prepare(sql);
    if (returnsRows) {
      const rows = hydrateRows(statement.all(...values));
      return { rows, rowCount: rows.length };
    }
    const result = statement.run(...values);
    return { rows: [], rowCount: result.changes || 0 };
  } catch (error) {
    error.message = `${error.message}\nSQL: ${sql}`;
    throw error;
  }
}

export const pool = {
  async query(text, params = []) {
    if (isPostgres) return (await getPostgresPool()).query(text, params);
    return sqliteQuery(text, params);
  },
  async connect() {
    if (isPostgres) return (await getPostgresPool()).connect();
    return {
      query: sqliteQuery,
      release() {}
    };
  },
  async end() {
    if (postgresPool) await postgresPool.end();
    if (sqliteDb) {
      sqliteDb.close();
      sqliteDb = null;
    }
  }
};

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function migrate() {
  if (isPostgres) {
    const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
    await (await getPostgresPool()).query(schema);
    return;
  }
  const db = await getSqliteDb();
  db.exec(sqliteSchema());
}
