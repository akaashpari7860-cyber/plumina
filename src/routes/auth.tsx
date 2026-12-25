import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import {
  OAUTH_COOKIE_NAME,
  OAUTH_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  buildGoogleAuthUrl,
  createSession,
  decodeOAuthCookie,
  deleteSessionById,
  encodeOAuthCookie,
  exchangeGoogleCode,
  fetchGoogleUserInfo,
  getSessionSecret,
  isAdminEmail,
  isSecureRequest,
  parseCookies,
  serializeCookie,
  verifyCsrf,
} from '../lib/auth';
import { randomToken, timingSafeEqualString } from '../lib/crypto';
import { enforceRateLimit, getClientIp } from '../lib/rate-limit';
import { sanitizeReturnPath } from '../lib/sanitize';
import type { AppContext } from '../types/app';

function isLocalDevTestLoginEnabled(c: AppContext): boolean {
  if (c.env.DEV_TEST_LOGIN !== 'true') return false;
  try {
    const host = new URL(c.req.url).hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

export async function loginPageHandler(c: AppContext) {
  const user = c.get('user');
  const returnTo = sanitizeReturnPath(c.req.query('next'), '/studio');
  if (user) {
    return c.redirect(returnTo);
  }

  const repo = new PluminaRepository(c.env.DB);
  const categories = await repo.listCategories();
  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const errorCode = c.req.query('error') ?? '';
  const oauthConfigured = Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET);
  const devTestEnabled = isLocalDevTestLoginEnabled(c);

  const errorMessages: Record<string, string> = {
    oauth_not_configured:
      'Google Sign-In credentials are not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .dev.vars (local) or Wrangler secrets (production).',
    state_mismatch: 'Sign-in verification expired or did not match. Please try signing in again.',
    email_unverified: 'Your Google account email must be verified to sign in to Plumina.',
    oauth_failed: 'Google Sign-In could not be completed. Please try again.',
  };

  const seo = {
    title: `Sign In | ${SITE.name}`,
    description: `Sign in to ${SITE.name} with Google to write essays, bookmark stories, comment, and follow authors.`,
    canonicalUrl: `${siteUrl}/login`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    robots: 'noindex, follow',
    jsonLd: [],
  };

  const page = (
    <Layout seo={seo} currentPath="/login" categories={categories} user={null} csrfToken={null}>
      <section class="auth-card">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>{SITE.name} Accounts</span>
        </div>
        <h1 class="page-title" style="font-size:clamp(1.7rem, 3.5vw, 2.3rem);">
          Sign in to {SITE.name}
        </h1>
        <p class="page-subtitle" style="margin-bottom:1.5rem;">
          Draft essays in the Markdown Studio, submit articles for editorial review, bookmark stories, comment, and follow your favorite writers.
        </p>

        {errorCode && errorMessages[errorCode] && (
          <div class="alert-box alert-error" role="alert">
            {errorMessages[errorCode]}
          </div>
        )}

        <a
          href={`/auth/google?next=${encodeURIComponent(returnTo)}`}
          class="primary-btn"
          style="width:100%; justify-content:center;"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M21.35 11.1H12v2.92h5.36c-.24 1.38-1.44 4.04-5.36 4.04-3.22 0-5.85-2.67-5.85-5.96s2.63-5.96 5.85-5.96c1.84 0 3.07.78 3.77 1.46l2.57-2.48C16.7 3.58 14.56 2.65 12 2.65 6.84 2.65 2.65 6.84 2.65 12S6.84 21.35 12 21.35c6.93 0 9.6-4.86 9.6-7.38 0-.5-.05-.88-.12-1.26l-.13-1.61z" />
          </svg>
          <span>Continue with Google</span>
        </a>

        {devTestEnabled && (
          <div class="alert-box alert-info" style="margin-top:1.25rem;">
            <strong style="display:block; margin-bottom:0.6rem;">Local Browser Test Sign-In (localhost only)</strong>
            <div style="display:flex; flex-wrap:wrap; gap:0.55rem;">
              <form method="post" action="/auth/dev-login" style="margin:0;">
                <input type="hidden" name="persona" value="writer" />
                <input type="hidden" name="next" value={returnTo} />
                <button type="submit" class="icon-btn" style="padding-inline:0.95rem;">
                  Sign in as Test Writer
                </button>
              </form>
              <form method="post" action="/auth/dev-login" style="margin:0;">
                <input type="hidden" name="persona" value="admin" />
                <input type="hidden" name="next" value={returnTo} />
                <button type="submit" class="icon-btn btn-admin-publish" style="padding-inline:0.95rem;">
                  Sign in as Test Admin
                </button>
              </form>
            </div>
          </div>
        )}

        {!oauthConfigured && !devTestEnabled && (
          <div class="alert-box alert-info" style="margin-top:1.25rem;">
            <strong>Local setup tip:</strong> Copy <code>.dev.vars.example</code> to <code>.dev.vars</code> and set{' '}
            <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>, <code>SESSION_SECRET</code>, and{' '}
            <code>ADMIN_EMAIL</code>. Google OAuth 2.0 Web Client credentials are free (no credit card required).
          </div>
        )}

        <p class="meta-row" style="margin-top:1.25rem;">
          Minimal OAuth scopes only (<code>openid email profile</code>). All submitted community posts enter moderation as{' '}
          <strong>pending</strong> until approved by the Plumina admin.
        </p>
      </section>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function googleAuthStartHandler(c: AppContext) {
  const limited = await enforceRateLimit(c, 'auth', `ip:${getClientIp(c)}`);
  if (limited) return limited;

  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return c.redirect('/login?error=oauth_not_configured');
  }

  const returnTo = sanitizeReturnPath(c.req.query('next'), '/studio');
  const state = randomToken(24);
  const codeVerifier = randomToken(32);
  const secret = getSessionSecret(c.env);
  const cookieVal = await encodeOAuthCookie(secret, {
    state,
    codeVerifier,
    returnTo,
    exp: Date.now() + OAUTH_TTL_SECONDS * 1000,
  });

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const redirectUri = `${siteUrl}/auth/google/callback`;
  const authUrl = await buildGoogleAuthUrl({
    clientId,
    redirectUri,
    state,
    codeVerifier,
  });

  c.header(
    'Set-Cookie',
    serializeCookie(OAUTH_COOKIE_NAME, cookieVal, {
      maxAge: OAUTH_TTL_SECONDS,
      secure: isSecureRequest(c.req.url),
      httpOnly: true,
      sameSite: 'Lax',
    })
  );

  return c.redirect(authUrl);
}

export async function googleAuthCallbackHandler(c: AppContext) {
  const limited = await enforceRateLimit(c, 'auth', `ip:${getClientIp(c)}`);
  if (limited) return limited;

  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return c.redirect('/login?error=oauth_not_configured');
  }

  const code = c.req.query('code') ?? '';
  const state = c.req.query('state') ?? '';
  const cookies = parseCookies(c.req.header('cookie'));
  const secret = getSessionSecret(c.env);
  const stored = await decodeOAuthCookie(secret, cookies[OAUTH_COOKIE_NAME]);

  // Clear OAuth state cookie immediately
  const secure = isSecureRequest(c.req.url);
  const clearOAuth = serializeCookie(OAUTH_COOKIE_NAME, '', { maxAge: 0, secure, httpOnly: true, sameSite: 'Lax' });

  if (!code || !state || !stored || !(await timingSafeEqualString(state, stored.state))) {
    c.header('Set-Cookie', clearOAuth);
    return c.redirect('/login?error=state_mismatch');
  }

  try {
    const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
    const redirectUri = `${siteUrl}/auth/google/callback`;
    const tokens = await exchangeGoogleCode({
      code,
      clientId,
      clientSecret,
      redirectUri,
      codeVerifier: stored.codeVerifier,
    });
    const googleUser = await fetchGoogleUserInfo(tokens.access_token);

    if (googleUser.email_verified === false) {
      c.header('Set-Cookie', clearOAuth);
      return c.redirect('/login?error=email_unverified');
    }

    const admin = await isAdminEmail(googleUser.email, c.env.ADMIN_EMAIL);
    const repo = new PluminaRepository(c.env.DB);
    const user = await repo.upsertGoogleUser({
      sub: googleUser.sub,
      email: googleUser.email,
      name: googleUser.name ?? googleUser.email.split('@')[0] ?? 'Plumina Writer',
      picture: googleUser.picture,
      isAdmin: admin,
    });

    const session = await createSession(c.env.DB, user.id);
    const sessionCookie = serializeCookie(SESSION_COOKIE_NAME, session.rawToken, {
      maxAge: SESSION_TTL_SECONDS,
      secure,
      httpOnly: true,
      sameSite: 'Lax',
    });

    c.header('Set-Cookie', clearOAuth, { append: true });
    c.header('Set-Cookie', sessionCookie, { append: true });

    console.log(
      JSON.stringify({
        level: 'info',
        service: SITE.name,
        message: 'google_signin_success',
        authorId: user.id,
        role: user.role,
      })
    );

    return c.redirect(sanitizeReturnPath(stored.returnTo, '/studio'));
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        service: SITE.name,
        message: 'google_signin_failed',
        error: err instanceof Error ? err.message : String(err),
      })
    );
    c.header('Set-Cookie', clearOAuth);
    return c.redirect('/login?error=oauth_failed');
  }
}

export async function logoutHandler(c: AppContext) {
  const user = c.get('user');
  const sessionId = c.get('sessionId');
  const form = await c.req.parseBody().catch(() => ({} as Record<string, string>));
  const formToken = typeof form._csrf === 'string' ? form._csrf : undefined;

  if (user && !(await verifyCsrf(c, formToken))) {
    return c.text('Invalid CSRF token.', 403);
  }

  if (sessionId) {
    await deleteSessionById(c.env.DB, sessionId);
  }

  c.header(
    'Set-Cookie',
    serializeCookie(SESSION_COOKIE_NAME, '', {
      maxAge: 0,
      secure: isSecureRequest(c.req.url),
      httpOnly: true,
      sameSite: 'Lax',
    })
  );
  return c.redirect('/');
}

/**
 * Strictly localhost-only, opt-in dev test sign-in for local browser QA.
 * Disabled (404) unless DEV_TEST_LOGIN === 'true' AND hostname is localhost / 127.0.0.1.
 */
export async function devTestLoginHandler(c: AppContext) {
  if (!isLocalDevTestLoginEnabled(c)) {
    return c.notFound();
  }
  const form = await c.req.parseBody();
  const persona = form.persona === 'admin' ? 'admin' : 'writer';
  const returnTo = sanitizeReturnPath(typeof form.next === 'string' ? form.next : undefined, '/studio');

  const repo = new PluminaRepository(c.env.DB);
  const user = await repo.upsertGoogleUser(
    persona === 'admin'
      ? {
          sub: 'local-dev-admin',
          email: (c.env.ADMIN_EMAIL || 'admin@plumina.dev').split(',')[0]!.trim(),
          name: 'Plumina Admin',
          isAdmin: true,
        }
      : {
          sub: 'local-dev-writer',
          email: 'writer@local.plumina.dev',
          name: 'Maya Writer',
          isAdmin: false,
        }
  );

  const session = await createSession(c.env.DB, user.id);
  c.header(
    'Set-Cookie',
    serializeCookie(SESSION_COOKIE_NAME, session.rawToken, {
      maxAge: SESSION_TTL_SECONDS,
      secure: false,
      httpOnly: true,
      sameSite: 'Lax',
    })
  );
  return c.redirect(returnTo);
}
