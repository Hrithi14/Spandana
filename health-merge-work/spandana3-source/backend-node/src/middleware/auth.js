import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db/pool.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      role: user.role,
      phone: user.phone
    },
    config.jwtSecret,
    { expiresIn: '12h' }
  );
}

export async function authRequired(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Missing bearer token' });

    const payload = jwt.verify(token, config.jwtSecret);
    let result;
    if (payload.role === 'phc_admin') {
      result = await query('SELECT id, phone, name, district, $1::text AS role FROM phc_officers WHERE id = $2', [
        'phc_admin',
        payload.sub
      ]);
    } else {
      result = await query(
        `SELECT aw.id, aw.phone, aw.name, aw.district, aw.language, aw.village_id, v.name AS village_name, $1::text AS role
         FROM asha_workers aw
         LEFT JOIN villages v ON v.id = aw.village_id
         WHERE aw.id = $2`,
        ['asha', payload.sub]
      );
    }
    if (!result.rowCount) return res.status(401).json({ error: 'User no longer exists' });
    req.user = result.rows[0];
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}
