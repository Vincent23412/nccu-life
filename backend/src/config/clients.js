import pg from 'pg';
import { createClient } from 'redis';
import { config } from './index.js';
const { Pool } = pg;
export const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
export const redis = createClient({ url: config.redisUrl });
redis.on('error', (error) => console.error('Redis connection error:', error.message));
export async function connectClients() {
  await redis.connect();
  await pool.query('SELECT 1');
}
