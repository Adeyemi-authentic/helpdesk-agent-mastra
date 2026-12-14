import type { MiddlewareHandler } from '@mastra/core/server';

// Public demo guard: cap LLM-calling POSTs per IP so a shared link can't drain the API keys.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = Number(process.env.RATE_LIMIT_PER_HOUR || 30);
const hits = new Map<string, number[]>();

export const rateLimit: MiddlewareHandler = async (c, next) => {
  if (c.req.method !== 'POST') return next();
  const ip = (c.req.header('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    return c.json({ error: 'Demo limit reached. Please try again in an hour.' }, 429);
  }
  recent.push(now);
  hits.set(ip, recent);
  return next();
};
