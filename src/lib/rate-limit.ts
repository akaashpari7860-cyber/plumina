import type { AppContext } from '../types/app';

export interface RateLimitPolicy {
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMITS = {
  auth: { limit: 20, windowSeconds: 600 },
  post_create: { limit: 10, windowSeconds: 3600 },
  post_autosave: { limit: 60, windowSeconds: 600 },
  preview: { limit: 60, windowSeconds: 600 },
  comment: { limit: 15, windowSeconds: 600 },
  reaction: { limit: 60, windowSeconds: 300 },
  profile_update: { limit: 15, windowSeconds: 600 },
  moderation: { limit: 60, windowSeconds: 600 },
  contact: { limit: 5, windowSeconds: 600 },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitScope = keyof typeof RATE_LIMITS;

export interface RateLimitOutcome {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
}

export function getClientIp(c: AppContext): string {
  const cfIp = c.req.header('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'local';
  return 'local';
}

/**
 * Atomic single-statement D1 fixed-window rate limiter (100% free tier — no KV or Durable Objects required).
 */
export async function checkRateLimit(
  db: D1Database,
  scope: RateLimitScope,
  actorKey: string,
  policyOverride?: RateLimitPolicy,
  nowMs: number = Date.now()
): Promise<RateLimitOutcome> {
  const policy = policyOverride ?? RATE_LIMITS[scope];
  const nowSec = Math.floor(nowMs / 1000);
  const nextReset = nowSec + policy.windowSeconds;
  const key = `${scope}:${actorKey}`;

  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, count, reset_at)
       VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
         reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END
       RETURNING count, reset_at`
    )
    .bind(key, nextReset, nowSec, nowSec, nextReset)
    .first<{ count: number; reset_at: number }>();

  const count = Number(row?.count ?? 1);
  const resetAt = Number(row?.reset_at ?? nextReset);
  const allowed = count <= policy.limit;
  const remaining = Math.max(0, policy.limit - count);
  const retryAfterSeconds = Math.max(1, resetAt - nowSec);

  return {
    allowed,
    count,
    limit: policy.limit,
    remaining,
    retryAfterSeconds,
    resetAt,
  };
}

export async function enforceRateLimit(
  c: AppContext,
  scope: RateLimitScope,
  actorKey: string,
  policyOverride?: RateLimitPolicy
): Promise<Response | null> {
  const outcome = await checkRateLimit(c.env.DB, scope, actorKey, policyOverride);
  c.header('X-RateLimit-Limit', String(outcome.limit));
  c.header('X-RateLimit-Remaining', String(outcome.remaining));
  c.header('X-RateLimit-Reset', String(outcome.resetAt));

  if (!outcome.allowed) {
    c.header('Retry-After', String(outcome.retryAfterSeconds));
    const wantsJson =
      c.req.path.startsWith('/api/') || (c.req.header('accept') ?? '').includes('application/json');
    if (wantsJson) {
      return c.json(
        {
          error: 'rate_limit_exceeded',
          message: `Too many requests. Please retry in ${outcome.retryAfterSeconds}s.`,
          retryAfterSeconds: outcome.retryAfterSeconds,
        },
        429
      );
    }
    return c.text(`Rate limit exceeded. Please try again in ${outcome.retryAfterSeconds} seconds.`, 429);
  }

  return null;
}
