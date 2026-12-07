import { pool } from '../config/clients.js';
import { cacheService } from '../services/cacheService.js';
export async function healthController(_req,res) {
  const checks = { database: false, redis: false };
  try { await pool.query('SELECT 1'); checks.database = true; } catch {}
  try { checks.redis = await cacheService.health(); } catch {}
  const healthy = checks.database && checks.redis;
  res.status(healthy ? 200 : 503).json({ success: healthy, data: { status: healthy ? 'ok' : 'degraded', checks } });
}
