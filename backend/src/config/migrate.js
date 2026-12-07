import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const candidates = [
  path.resolve(here, '../../../database/migrations'),
  path.resolve(here, '../../migrations')
];

async function getMigrationDirectory() {
  for (const directory of candidates) {
    try { await fs.access(directory); return directory; } catch {}
  }
  throw new Error('Database migration directory was not found.');
}

export async function runMigrations(pool) {
  const directory = await getMigrationDirectory();
  const files = (await fs.readdir(directory)).filter((name) => name.endsWith('.sql')).sort();
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');

  for (const filename of files) {
    const { rowCount } = await pool.query('SELECT filename FROM schema_migrations WHERE filename = $1', [filename]);
    if (rowCount) continue;
    const sql = await fs.readFile(path.join(directory, filename), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(filename) VALUES ($1)', [filename]);
      await client.query('COMMIT');
      console.log(`Applied database migration ${filename}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
