import { Router } from 'express';
import { config } from '../config.js';
import { query } from '../db/pool.js';
import { authRequired } from '../middleware/auth.js';
import { resolveCoordinates } from '../services/geo.js';

export const dashboardRouter = Router();

dashboardRouter.get('/config', (req, res) => {
  res.json({
    common_health_number: config.commonHealthNumber,
    voice_provider: config.voiceProvider,
    twilio_incoming_webhook: config.publicBaseUrl ? `${config.publicBaseUrl}/api/voice/twilio/incoming` : '/api/voice/twilio/incoming',
    exotel_recording_webhook: config.publicBaseUrl ? `${config.publicBaseUrl}/api/voice/exotel/recording` : '/api/voice/exotel/recording',
    bhashini_configured: Boolean(config.bhashiniApiKey),
    sms_configured: Boolean(config.twilioSmsFrom || config.fast2smsApiKey)
  });
});

dashboardRouter.get('/asha', authRequired, async (req, res, next) => {
  try {
    const reports = await query(
      `SELECT pr.*, dp.possible_disease, dp.confidence, dp.reasons
       FROM patient_reports pr
       LEFT JOIN disease_predictions dp ON dp.patient_report_id = pr.id
       WHERE pr.asha_worker_id = $1
       ORDER BY pr.created_at DESC
       LIMIT 25`,
      [req.user.id]
    );
    const visits = await query(
      `SELECT COALESCE(houses_visited, 0) AS houses_visited, COALESCE(calls_completed, 0) AS calls_completed
       FROM daily_visits
       WHERE asha_worker_id = $1 AND visit_date = CURRENT_DATE`,
      [req.user.id]
    );
    const alerts = await query(
      `SELECT * FROM outbreak_alerts
       WHERE status = 'open'
         AND ($1::text IS NULL OR district = $1)
       ORDER BY created_at DESC
       LIMIT 10`,
      [req.user.district || null]
    );
    const highRisk = reports.rows.filter((row) => ['high', 'critical'].includes(row.risk_level)).length;
    res.json({
      profile: req.user,
      metrics: {
        houses_visited_today: visits.rows[0]?.houses_visited || 0,
        calls_completed_today: visits.rows[0]?.calls_completed || 0,
        active_alerts: alerts.rowCount,
        high_risk_cases: highRisk
      },
      reports: reports.rows,
      alerts: alerts.rows
    });
  } catch (error) {
    next(error);
  }
});

dashboardRouter.get('/phc', authRequired, async (req, res, next) => {
  try {
    const district = req.user.role === 'phc_admin' ? req.user.district : null;
    const districtFilter = district ? 'AND pr.district = $1' : '';
    const params = district ? [district] : [];
    const reports = await query(
      `SELECT pr.*, dp.possible_disease, dp.confidence, dp.reasons
       FROM patient_reports pr
       LEFT JOIN disease_predictions dp ON dp.patient_report_id = pr.id
       WHERE pr.created_at >= now() - interval '30 days' ${districtFilter}
       ORDER BY pr.created_at DESC
       LIMIT 100`,
      params
    );
    const alerts = await query(
      `SELECT * FROM outbreak_alerts
       WHERE status = 'open' ${district ? 'AND district = $1' : ''}
       ORDER BY created_at DESC
       LIMIT 50`,
      params
    );
    const trends = await query(
      `SELECT date_trunc('day', pr.created_at)::date AS day, COUNT(*)::int AS reports,
              COUNT(*) FILTER (WHERE pr.risk_level IN ('high', 'critical'))::int AS high_risk
       FROM patient_reports pr
       WHERE pr.created_at >= now() - interval '14 days' ${districtFilter}
       GROUP BY 1
       ORDER BY 1`,
      params
    );
    const villages = await query(
      `SELECT pr.village_name, pr.district, MAX(v.latitude) AS latitude, MAX(v.longitude) AS longitude,
              COUNT(*)::int AS reports,
              COUNT(*) FILTER (WHERE pr.risk_level IN ('high', 'critical'))::int AS high_risk,
              MAX(pr.created_at) AS last_report
       FROM patient_reports pr
       LEFT JOIN villages v
         ON lower(v.name) = lower(pr.village_name)
        AND lower(v.district) = lower(pr.district)
       WHERE pr.created_at >= now() - interval '7 days' ${districtFilter}
       GROUP BY pr.village_name, pr.district
       ORDER BY high_risk DESC, reports DESC
       LIMIT 25`,
      params
    );
    const mappedVillages = villages.rows.map((village) => {
      const coordinates = resolveCoordinates(village);
      const riskLevel = village.high_risk > 3 ? 'high' : village.high_risk > 0 ? 'moderate' : 'low';
      return {
        ...village,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        risk_level: riskLevel
      };
    });
    res.json({
      metrics: {
        reports_today: reports.rows.filter((row) => new Date(row.created_at).toDateString() === new Date().toDateString()).length,
        total_reports_30d: reports.rowCount,
        active_alerts: alerts.rowCount,
        high_risk_cases: reports.rows.filter((row) => ['high', 'critical'].includes(row.risk_level)).length
      },
      reports: reports.rows,
      alerts: alerts.rows,
      trends: trends.rows,
      villages: mappedVillages
    });
  } catch (error) {
    next(error);
  }
});
