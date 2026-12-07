import express from 'express';
import { config } from './config/index.js';
import { connectClients, pool, redis } from './config/clients.js';
import { runMigrations } from './config/migrate.js';
import routes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`));
  next();
});
app.use('/api', routes);
app.use(notFoundHandler);
app.use(errorHandler);

await connectClients();
await runMigrations(pool);
const server = app.listen(config.port, () => console.log(`Backend listening on ${config.port}`));

async function shutdown() {
  server.close();
  await redis.quit().catch(() => {});
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
