import { Router } from 'express';
import { query } from '../db/pool.js';
import { authRequired, requireRole } from '../middleware/auth.js';
import { createReportFromTranscript } from '../services/reports.js';

export const reportsRouter = Router();

reportsRouter.get('/', authRequired, async (req, res, next) => {
  try {
    const params = [];
    let where = '';
    if (req.user.role === 'asha') {
      params.push(req.user.id);
      where = 'WHERE pr.asha_worker_id = $1';
    }
    const result = await query(
      `SELECT pr.*, dp.possible_disease, dp.confidence, dp.reasons
       FROM patient_reports pr
       LEFT JOIN disease_predictions dp ON dp.patient_report_id = pr.id
       ${where}
       ORDER BY pr.created_at DESC
       LIMIT 100`,
      params
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

reportsRouter.post('/manual', authRequired, requireRole('asha'), async (req, res, next) => {
  try {
    const transcript = String(req.body.transcript || '').trim();
    if (!transcript) return res.status(400).json({ error: 'transcript is required' });
    const result = await createReportFromTranscript({
      ashaWorker: req.user,
      transcript,
      explicitVillage: req.body.village_name,
      explicitDistrict: req.body.district
    });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

reportsRouter.get('/alerts', authRequired, async (req, res, next) => {
  try {
    const params = [];
    let where = "WHERE oa.status = 'open'";
    if (req.user.role === 'asha' && req.user.district) {
      params.push(req.user.district);
      where += ` AND oa.district = $${params.length}`;
    }
    const result = await query(
      `SELECT * FROM outbreak_alerts oa
       ${where}
       ORDER BY oa.created_at DESC
       LIMIT 50`,
      params
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

reportsRouter.post('/daily-visits', authRequired, requireRole('asha'), async (req, res, next) => {
  try {
    const housesVisited = Number(req.body.houses_visited || 0);
    const result = await query(
      `INSERT INTO daily_visits(asha_worker_id, village_id, houses_visited)
       VALUES ($1, $2, $3)
       ON CONFLICT (asha_worker_id, visit_date)
       DO UPDATE SET houses_visited = EXCLUDED.houses_visited
       RETURNING *`,
      [req.user.id, req.user.village_id || null, housesVisited]
    );
    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});
