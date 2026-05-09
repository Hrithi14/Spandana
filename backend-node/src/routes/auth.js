import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { config } from '../config.js';
import { query, withTransaction } from '../db/pool.js';
import { authRequired, signToken } from '../middleware/auth.js';
import { resolveCoordinates } from '../services/geo.js';
import { normalizePhone } from '../services/phone.js';
import { sendSms } from '../services/sms.js';

export const authRouter = Router();

function cleanPhone(phone) {
  return normalizePhone(phone);
}

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function upsertVillage(client, villageName, district) {
  if (!villageName) return null;
  const coordinates = resolveCoordinates({ village_name: villageName, district });
  const result = await client.query(
    `INSERT INTO villages(name, district, latitude, longitude)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (name, district) DO UPDATE SET
       name = EXCLUDED.name,
       latitude = COALESCE(villages.latitude, EXCLUDED.latitude),
       longitude = COALESCE(villages.longitude, EXCLUDED.longitude)
     RETURNING *`,
    [villageName, district || 'Unknown', coordinates.latitude, coordinates.longitude]
  );
  return result.rows[0];
}

authRouter.post('/request-otp', async (req, res, next) => {
  try {
    const phone = cleanPhone(req.body.phone);
    const role = req.body.role === 'phc_admin' ? 'phc_admin' : 'asha';
    if (!phone) return res.status(400).json({ error: 'phone is required' });

    const otp = config.nodeEnv === 'production' ? generateOtp() : '123456';
    const codeHash = await bcrypt.hash(otp, 10);
    await query(
      `INSERT INTO otp_codes(phone, role, code_hash, expires_at)
       VALUES ($1, $2, $3, now() + ($4 || ' minutes')::interval)`,
      [phone, role, codeHash, config.otpTtlMinutes]
    );
    await sendSms(phone, `Spandana OTP: ${otp}. It expires in ${config.otpTtlMinutes} minutes.`, role);

    res.json({
      message: 'OTP sent',
      dev_otp: config.nodeEnv === 'production' ? undefined : otp
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/verify-otp', async (req, res, next) => {
  try {
    const phone = cleanPhone(req.body.phone);
    const role = req.body.role === 'phc_admin' ? 'phc_admin' : 'asha';
    const code = String(req.body.code || '').trim();
    if (!phone || !code) return res.status(400).json({ error: 'phone and code are required' });

    const otpResult = await query(
      `SELECT * FROM otp_codes
       WHERE phone = $1 AND role = $2 AND consumed = false AND expires_at > now()
       ORDER BY created_at DESC
       LIMIT 1`,
      [phone, role]
    );
    const localBypass = config.nodeEnv !== 'production' && code === '123456';
    if (!otpResult.rowCount && !localBypass) return res.status(401).json({ error: 'OTP expired or not found' });
    const valid = localBypass || (await bcrypt.compare(code, otpResult.rows[0].code_hash));
    if (!valid) return res.status(401).json({ error: 'Invalid OTP' });

    const user = await withTransaction(async (client) => {
      if (otpResult.rowCount) {
        await client.query('UPDATE otp_codes SET consumed = true WHERE id = $1', [otpResult.rows[0].id]);
      }
      if (role === 'phc_admin') {
        const officer = await client.query(
          `INSERT INTO phc_officers(phone, name, district)
           VALUES ($1, $2, $3)
           ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name, district = EXCLUDED.district
           RETURNING id, phone, name, district, 'phc_admin'::text AS role`,
          [phone, req.body.name || 'PHC Officer', req.body.district || null]
        );
        return officer.rows[0];
      }

      const village = await upsertVillage(client, req.body.village_name || req.body.village, req.body.district);
      const worker = await client.query(
        `INSERT INTO asha_workers(phone, name, village_id, district, language)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (phone) DO UPDATE SET
           name = EXCLUDED.name,
           village_id = COALESCE(EXCLUDED.village_id, asha_workers.village_id),
           district = COALESCE(EXCLUDED.district, asha_workers.district),
           language = EXCLUDED.language,
           is_active = true
         RETURNING id, phone, name, district, language, village_id, 'asha'::text AS role`,
        [
          phone,
          req.body.name || 'ASHA Worker',
          village?.id || null,
          req.body.district || village?.district || null,
          req.body.language || config.voiceDefaultLanguage
        ]
      );
      return { ...worker.rows[0], village_name: village?.name || req.body.village_name || null };
    });

    res.json({ access_token: signToken(user), token_type: 'bearer', user });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', authRequired, (req, res) => {
  res.json(req.user);
});
