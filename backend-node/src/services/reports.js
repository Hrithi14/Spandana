import { config } from '../config.js';
import { query, withTransaction } from '../db/pool.js';
import { emitRealtime } from '../realtime.js';
import { analyzeReport, NO_WORRY_DISEASE } from './aiClient.js';
import { resolveCoordinates } from './geo.js';
import { sendSms } from './sms.js';

async function upsertVillage(client, name, district) {
  if (!name) return null;
  const coordinates = resolveCoordinates({ name, district });
  const result = await client.query(
    `INSERT INTO villages(name, district, latitude, longitude)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (name, district) DO UPDATE SET
       name = EXCLUDED.name,
       latitude = COALESCE(villages.latitude, EXCLUDED.latitude),
       longitude = COALESCE(villages.longitude, EXCLUDED.longitude)
     RETURNING *`,
    [name, district || 'Unknown', coordinates.latitude, coordinates.longitude]
  );
  return result.rows[0];
}

async function historicalReportsFor(villageName, district) {
  const result = await query(
    `SELECT pr.symptoms, pr.duration_days, pr.risk_level, pr.created_at, dp.possible_disease
     FROM patient_reports pr
     LEFT JOIN disease_predictions dp ON dp.patient_report_id = pr.id
     WHERE pr.created_at >= now() - interval '7 days'
       AND (($1::text IS NOT NULL AND lower(pr.village_name) = lower($1))
         OR ($2::text IS NOT NULL AND lower(pr.district) = lower($2)))
     ORDER BY pr.created_at DESC
     LIMIT 100`,
    [villageName || null, district || null]
  );
  return result.rows;
}

async function maybeCreateOutbreakAlert(client, { report, prediction }) {
  if (prediction.possible_disease === NO_WORRY_DISEASE) return null;

  const threshold = config.outbreakThreshold;
  const cluster = await client.query(
    `SELECT COUNT(*)::int AS count
     FROM patient_reports pr
     JOIN disease_predictions dp ON dp.patient_report_id = pr.id
     WHERE pr.created_at >= now() - interval '7 days'
       AND lower(coalesce(pr.village_name, '')) = lower(coalesce($1, ''))
       AND lower(dp.possible_disease) = lower($2)`,
    [report.village_name, prediction.possible_disease]
  );
  const count = cluster.rows[0]?.count || 0;
  if (count < threshold && prediction.risk_level !== 'critical') return null;

  const existing = await client.query(
    `SELECT * FROM outbreak_alerts
     WHERE status = 'open'
       AND lower(village_name) = lower($1)
       AND lower(disease) = lower($2)
       AND created_at >= now() - interval '24 hours'
     ORDER BY created_at DESC
     LIMIT 1`,
    [report.village_name, prediction.possible_disease]
  );
  if (existing.rowCount) return existing.rows[0];

  const message = `Possible ${prediction.possible_disease} cluster in ${report.village_name || report.district}. ${count} similar reports in 7 days. PHC follow-up recommended.`;
  const created = await client.query(
    `INSERT INTO outbreak_alerts(village_id, village_name, district, disease, symptoms, risk_level, message)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      report.village_id,
      report.village_name || 'Unknown village',
      report.district,
      prediction.possible_disease,
      report.symptoms,
      prediction.risk_level,
      message
    ]
  );
  return created.rows[0];
}

export async function createReportFromTranscript({
  ashaWorker,
  transcript,
  sourceCallSid = null,
  explicitVillage = null,
  explicitDistrict = null
}) {
  const district = explicitDistrict || ashaWorker?.district || null;
  const firstPass = await analyzeReport({
    transcript,
    village: explicitVillage,
    district,
    historicalReports: await historicalReportsFor(explicitVillage, district)
  });
  const villageName = explicitVillage || ashaWorker?.village_name || firstPass.village || null;
  const historicalReports = await historicalReportsFor(villageName, district);
  const analysis = await analyzeReport({ transcript, village: villageName, district, historicalReports });

  const result = await withTransaction(async (client) => {
    const village = await upsertVillage(client, analysis.village || villageName, analysis.district || district);
    const reportResult = await client.query(
      `INSERT INTO patient_reports(
        asha_worker_id, village_id, village_name, district, patient_age, symptoms,
        duration_days, transcript_text, risk_level, urgency_level, source_call_sid
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *`,
      [
        ashaWorker?.id || null,
        village?.id || null,
        village?.name || analysis.village || villageName,
        village?.district || analysis.district || district,
        analysis.patient_age || null,
        analysis.symptoms || [],
        analysis.duration_days || null,
        transcript,
        analysis.risk_level,
        analysis.urgency_level,
        sourceCallSid
      ]
    );
    const report = reportResult.rows[0];

    const predictionResult = await client.query(
      `INSERT INTO disease_predictions(patient_report_id, possible_disease, confidence, risk_level, urgency_level, reasons)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        report.id,
        analysis.possible_disease,
        analysis.confidence,
        analysis.risk_level,
        analysis.urgency_level,
        analysis.reasons || []
      ]
    );
    const prediction = predictionResult.rows[0];

    if (ashaWorker?.id) {
      await client.query(
        `INSERT INTO daily_visits(asha_worker_id, village_id, calls_completed, houses_visited)
         VALUES ($1, $2, 1, $3)
         ON CONFLICT (asha_worker_id, visit_date)
         DO UPDATE SET
           calls_completed = daily_visits.calls_completed + 1,
           houses_visited = GREATEST(daily_visits.houses_visited, EXCLUDED.houses_visited)`,
        [ashaWorker.id, village?.id || ashaWorker.village_id || null, analysis.houses_visited || 0]
      );
    }

    const outbreakAlert = await maybeCreateOutbreakAlert(client, { report, prediction });
    return { report, prediction, outbreakAlert, analysis };
  });

  const ashaSms = `Spandana: ${result.prediction.possible_disease} risk ${result.prediction.risk_level}. Urgency ${result.prediction.urgency_level}. Follow PHC protocol; not a final diagnosis.`;
  const phcSms = `Spandana alert: ${result.prediction.possible_disease} risk ${result.prediction.risk_level} reported from ${result.report.village_name || result.report.district}.`;

  const smsJobs = [];
  if (ashaWorker?.phone) smsJobs.push(sendSms(ashaWorker.phone, ashaSms, 'asha_worker'));
  if (config.phcOfficerPhone && ['high', 'critical'].includes(result.prediction.risk_level)) {
    smsJobs.push(sendSms(config.phcOfficerPhone, phcSms, 'phc_officer'));
  }
  await Promise.allSettled(smsJobs);

  emitRealtime('report:new', result);
  if (result.outbreakAlert) emitRealtime('alert:new', result.outbreakAlert);

  return result;
}
