import { redis } from '../config/clients.js';
export const cacheService = {
  async get(key) { const value = await redis.get(key); return value === null ? null : JSON.parse(value); },
  async set(key, value, ttlSeconds = 300) { await redis.set(key, JSON.stringify(value), { EX: ttlSeconds }); },
  async delete(key) { return redis.del(key); },
  async health() { return (await redis.ping()) === 'PONG'; }
};
