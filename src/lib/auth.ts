import type { MiddlewareHandler } from 'hono';
import type { AppBindings, AppContext, AppVariables, SessionUser } from '../types/app';
import { randomToken, sha256Base64Url, signHmac, timingSafeEqualString, verifyHmac } from './crypto';

export const SESSION_COOKIE_NAME = 'plumina_session';
export const OAUTH_COOKIE_NAME = 'plumina_oauth';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days
export const OAUTH_TTL_SECONDS = 60 * 10; // 10 minutes

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function isSecureRequest(requestUrl: string): boolean {
  try {
    return new URL(requestUrl).protocol === 'https:';
  } catch {
    return true;
  }
}

export function serializeCookie(
  name: string,
  value: string,
  options: { maxAge: number; secure: boolean; httpOnly?: boolean; sameSite?: 'Lax' | 'Strict'; path?: string }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path ?? '/'}`,
    `Max-Age=${options.maxAge}`,
    `SameSite=${options.sameSite ?? 'Lax'}`,
  ];
  if (options.httpOnly !== false) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function getSessionSecret(env: AppBindings): string {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 16) {
    return env.SESSION_SECRET;
  }
  // Safe deterministic fallback ONLY for local/dev without secrets; production should always set SESSION_SECRET via wrangler secret put
  return `plumina-dev-fallback-${env.SITE_URL}`;
}

export async function isAdminEmail(email: string | null | undefined, configuredAdminEmails?: string): Promise<boolean> {
  if (!email || !configuredAdminEmails) return false;
  const normalized = email.trim().toLowerCase();
  const allowedList = configuredAdminEmails
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  for (const candidate of allowedList) {
    if (await timingSafeEqualString(normalized, candidate)) {
      return true;
    }
  }
  return false;
}

export interface OAuthStatePayload {
  state: string;
  codeVerifier: string;
  returnTo: string;
  exp: number;
}

export async function encodeOAuthCookie(secret: string, payload: OAuthStatePayload): Promise<string> {
  const json = JSON.stringify(payload);
  const encoded = btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sig = await signHmac(secret, encoded);
  return `${encoded}.${sig}`;
}

export async function decodeOAuthCookie(secret: string, cookieVal: string | undefined): Promise<OAuthStatePayload | null> {
  if (!cookieVal) return null;
  const parts = cookieVal.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const valid = await verifyHmac(secret, encoded, sig);
  if (!valid) return null;

  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded)) as OAuthStatePayload;
    if (!parsed.state || !parsed.codeVerifier || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function createSession(
  db: D1Database,
  authorId: string
): Promise<{ sessionId: string; rawToken: string; csrfToken: string; expiresAt: string }> {
  const sessionId = `sess_${crypto.randomUUID()}`;
  const rawToken = randomToken(32);
  const tokenHash = await sha256Base64Url(rawToken);
  const csrfToken = randomToken(24);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  await db
    .prepare(
      `INSERT INTO sessions (id, author_id, token_hash, csrf_token, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(sessionId, authorId, tokenHash, csrfToken, expiresAt)
    .run();

  return { sessionId, rawToken, csrfToken, expiresAt };
}

export async function deleteSessionById(db: D1Database, sessionId: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
}

interface SessionLookupRow {
  session_id: string;
  csrf_token: string;
  expires_at: string;
  id: string;
  slug: string;
  name: string;
  email: string | null;
  role: 'admin' | 'editor' | 'writer';
  title: string;
  bio: string;
  avatar_color: string;
  avatar_url: string | null;
  location: string;
  website_url: string | null;
  x_handle: string;
  github_handle: string;
}

export const sessionMiddleware: MiddlewareHandler<{ Bindings: AppBindings; Variables: AppVariables }> = async (
  c,
  next
) => {
  c.set('user', null);
  c.set('csrfToken', null);
  c.set('sessionId', null);

  const cookies = parseCookies(c.req.header('cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];

  if (rawToken) {
    try {
      const tokenHash = await sha256Base64Url(rawToken);
      const row = await c.env.DB.prepare(
        `SELECT
           s.id AS session_id, s.csrf_token, s.expires_at,
           a.id, a.slug, a.name, a.email, a.role, a.title, a.bio,
           a.avatar_color, a.avatar_url, a.location, a.website_url,
           a.x_handle, a.github_handle
         FROM sessions s
         JOIN authors a ON a.id = s.author_id
         WHERE s.token_hash = ?
         LIMIT 1`
      )
        .bind(tokenHash)
        .first<SessionLookupRow>();

      if (row) {
        if (Date.parse(row.expires_at) > Date.now()) {
          const user: SessionUser = {
            id: row.id,
            slug: row.slug,
            name: row.name,
            email: row.email,
            role: row.role,
            title: row.title,
            bio: row.bio,
            avatar_color: row.avatar_color,
            avatar_url: row.avatar_url,
            location: row.location ?? '',
            website_url: row.website_url,
            x_handle: row.x_handle ?? '',
            github_handle: row.github_handle ?? '',
          };
          c.set('user', user);
          c.set('csrfToken', row.csrf_token);
          c.set('sessionId', row.session_id);
        } else {
          // Prune expired session opportunistically
          await deleteSessionById(c.env.DB, row.session_id);
        }
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: 'error',
          service: 'Plumina',
          message: 'session_lookup_failed',
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }

  await next();
};

export async function verifyCsrf(c: AppContext, formToken?: string): Promise<boolean> {
  const sessionCsrf = c.get('csrfToken');
  if (!sessionCsrf) return false;

  // Verify Origin header matches host when present
  const origin = c.req.header('origin');
  if (origin) {
    try {
      const expectedOrigin = new URL(c.req.url).origin;
      if (origin !== expectedOrigin) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const provided = c.req.header('x-csrf-token') ?? formToken ?? '';
  if (!provided) return false;
  return timingSafeEqualString(sessionCsrf, provided);
}

export function requireAuthApi(c: AppContext): SessionUser | Response {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'unauthorized', message: 'Please sign in with Google to continue.' }, 401);
  }
  return user;
}

export function requireAdminApi(c: AppContext): SessionUser | Response {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'unauthorized', message: 'Authentication required.' }, 401);
  }
  if (user.role !== 'admin') {
    return c.json({ error: 'forbidden', message: 'Only the Plumina admin can perform this action.' }, 403);
  }
  return user;
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export async function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeVerifier: string;
}): Promise<string> {
  const codeChallenge = await sha256Base64Url(params.codeVerifier);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

export async function exchangeGoogleCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<{ access_token: string }> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: params.codeVerifier,
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Google token exchange failed (${res.status})`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Google token response missing access_token');
  }
  return { access_token: data.access_token };
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new Error(`Google userinfo request failed (${res.status})`);
  }

  const info = (await res.json()) as Partial<GoogleUserInfo>;
  if (!info.sub || !info.email) {
    throw new Error('Google userinfo missing required sub or email');
  }

  return {
    sub: info.sub,
    email: info.email,
    email_verified: info.email_verified,
    name: info.name,
    picture: info.picture,
  };
}
