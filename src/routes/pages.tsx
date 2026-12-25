import { SITE, resolveSiteUrl } from '../config/site';
import { PluminaRepository } from '../db/repository';
import { Layout } from '../components/Layout';
import { enforceRateLimit, getClientIp } from '../lib/rate-limit';
import { sanitizeMultilineText, sanitizePlainText } from '../lib/sanitize';
import type { AppContext } from '../types/app';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function aboutPageHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const [categories, authors, pendingCount] = await Promise.all([
    repo.listCategories(),
    repo.listAuthors(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const seo = {
    title: `About | ${SITE.name}`,
    description: `Learn about ${SITE.name}, our calm futuristic design philosophy, editorial moderation, and AI-assisted transparency.`,
    canonicalUrl: `${siteUrl}/about`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: `About ${SITE.name}`,
        url: `${siteUrl}/about`,
      },
    ],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/about"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">About</span>
      </nav>

      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>About {SITE.name}</span>
        </div>
        <h1 class="page-title">Signal-first publishing at the edge.</h1>
        <p class="page-subtitle">
          {SITE.name} is an independent, auto-assisted publication built to keep long-form reading fast, legible, and free of tracking clutter.
        </p>
      </section>

      <article class="prose" style="max-width:72ch;">
        <h2>Our Editorial Philosophy</h2>
        <p>
          Modern technical publishing too often swings between sluggish, tracker-heavy platforms and unattended AI content farms.{' '}
          <strong>{SITE.name}</strong> takes a third path: server-rendered pages running globally on Cloudflare Workers &amp; D1, paired with calm futuristic typography in both dark and light mode.
        </p>

        <h2>Human Review &amp; AI-Assisted Transparency</h2>
        <p>
          Every community essay and every daily AI-assisted draft enters our editorial queue as <strong>pending</strong> until reviewed and approved by the {SITE.name} administrator.
        </p>
        <ul>
          <li>
            <strong>Original synthesis only:</strong> AI-assisted drafts summarize verified metadata from Hacker News, GitHub, and admin-approved RSS feeds without copying source prose or inventing facts.
          </li>
          <li>
            <strong>Clear labeling:</strong> Any article drafted with Gemini assistance carries a visible <strong>AI-assisted</strong> badge and links directly to its primary source.
          </li>
          <li>
            <strong>Open distribution:</strong> Every published post appears automatically in our <a href="/rss.xml">RSS 2.0 feed</a> and <a href="/sitemap.xml">XML sitemap</a>.
          </li>
        </ul>

        <h2>Editorial Masthead</h2>
        <p>
          {SITE.name} currently features {authors.length} contributor profiles across {categories.length} core tracks. Explore all writers on our{' '}
          <a href="/authors">Authors directory</a>, or <a href={user ? '/studio/posts/new' : '/login'}>sign in with Google</a> to draft your own essay for review.
        </p>
      </article>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function contactGetHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const [categories, pendingCount] = await Promise.all([
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const sent = c.req.query('sent') === '1';
  const error = c.req.query('error') ?? '';

  const seo = {
    title: `Contact | ${SITE.name}`,
    description: `Reach the ${SITE.name} editorial team for corrections, RSS feed suggestions, or privacy inquiries.`,
    canonicalUrl: `${siteUrl}/contact`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: `Contact ${SITE.name}`,
        url: `${siteUrl}/contact`,
      },
    ],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/contact"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Contact</span>
      </nav>

      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Get in Touch</span>
        </div>
        <h1 class="page-title">Contact {SITE.name}</h1>
        <p class="page-subtitle">
          Have a factual correction, an RSS feed recommendation, or a privacy request? Send a direct note to the {SITE.name} editorial desk.
        </p>
      </section>

      {sent && (
        <div class="alert-box alert-success" role="status">
          Thank you — your message has been received by the {SITE.name} editorial desk.
        </div>
      )}

      {error && (
        <div class="alert-box alert-error" role="alert">
          {error}
        </div>
      )}

      <section class="panel-card" style="max-width:680px;">
        <form method="post" action="/contact" class="stack-form">
          {/* Honeypot field to deter automated spam without CAPTCHA */}
          <div style="position:absolute; left:-9999px; opacity:0;" aria-hidden="true">
            <label>
              Leave this empty
              <input type="text" name="website_trap" tabindex={-1} autocomplete="off" />
            </label>
          </div>

          <div class="form-row-2">
            <label class="field-group">
              <span class="field-label">Your Name</span>
              <input
                type="text"
                name="name"
                value={user?.name ?? ''}
                required
                minlength={2}
                maxlength={80}
                placeholder="Alex Rivera"
                class="input-field"
              />
            </label>

            <label class="field-group">
              <span class="field-label">Email Address</span>
              <input
                type="email"
                name="email"
                value={user?.email ?? ''}
                required
                maxlength={160}
                placeholder="you@example.com"
                class="input-field"
              />
            </label>
          </div>

          <label class="field-group">
            <span class="field-label">Subject</span>
            <input
              type="text"
              name="subject"
              required
              minlength={3}
              maxlength={140}
              placeholder="Correction, RSS feed suggestion, or general inquiry"
              class="input-field"
            />
          </label>

          <label class="field-group">
            <span class="field-label">Message</span>
            <textarea
              name="message"
              rows={6}
              required
              minlength={10}
              maxlength={3000}
              placeholder="Write your note here..."
              class="textarea-field"
            />
          </label>

          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0.75rem;">
            <span class="meta-row">Rate-limited &amp; sanitized. Never shared with third parties.</span>
            <button type="submit" class="primary-btn">
              Send Message
            </button>
          </div>
        </form>
      </section>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function contactPostHandler(c: AppContext) {
  const clientIp = getClientIp(c);
  const limited = await enforceRateLimit(c, 'contact', `ip:${clientIp}`);
  if (limited) return limited;

  const form = await c.req.parseBody();
  // Silently accept honeypot triggers without writing to D1
  if (typeof form.website_trap === 'string' && form.website_trap.trim().length > 0) {
    return c.redirect('/contact?sent=1');
  }

  const name = sanitizePlainText(form.name, 80);
  const email = sanitizePlainText(form.email, 160);
  const subject = sanitizePlainText(form.subject, 140);
  const message = sanitizeMultilineText(form.message, 3000);

  if (name.length < 2 || !EMAIL_RE.test(email) || subject.length < 3 || message.length < 10) {
    return c.redirect(
      `/contact?error=${encodeURIComponent('Please provide a valid name, email address, subject (3+ chars), and message (10+ chars).')}`
    );
  }

  const repo = new PluminaRepository(c.env.DB);
  await repo.saveContactMessage({
    name,
    email,
    subject,
    message,
    senderIp: clientIp,
  });

  return c.redirect('/contact?sent=1');
}

export async function privacyPageHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const [categories, pendingCount] = await Promise.all([
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const seo = {
    title: `Privacy Policy | ${SITE.name}`,
    description: `How ${SITE.name} handles Google Sign-In data, cookies, comments, and reader privacy.`,
    canonicalUrl: `${siteUrl}/privacy`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/privacy"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Privacy Policy</span>
      </nav>

      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Legal</span>
        </div>
        <h1 class="page-title">Privacy Policy</h1>
        <p class="page-subtitle">Last updated: December 25, 2026</p>
      </section>

      <article class="prose" style="max-width:72ch;">
        <h2>1. Reading Without Tracking</h2>
        <p>
          You can read articles, browse categories and authors, search the archive, and subscribe via RSS on <strong>{SITE.name}</strong> without creating an account. We do not run third-party advertising pixels, behavioral trackers, or cross-site share widgets.
        </p>

        <h2>2. Data Collected When You Sign In</h2>
        <p>
          When you choose to sign in with Google, {SITE.name} requests only the minimal OAuth scopes (<code>openid email profile</code>). We store your Google subject identifier, verified email address, display name, and optional profile details you provide in Cloudflare D1.
        </p>

        <h2>3. Cookies &amp; Local Storage</h2>
        <ul>
          <li>
            <strong>Session cookie (<code>plumina_session</code>):</strong> Strictly necessary <code>HttpOnly; SameSite=Lax</code> cookie used solely to keep you signed in. Session tokens are stored as SHA-256 hashes in D1.
          </li>
          <li>
            <strong>Theme &amp; draft backup (<code>localStorage</code>):</strong> Stores your chosen dark/light theme preference and local editor draft backups in your browser only.
          </li>
        </ul>

        <h2>4. Community Content &amp; Rate Limiting</h2>
        <p>
          Articles, comments, likes, bookmarks, and follows you create are stored in our Cloudflare D1 database. Temporary rate-limit counters (using your account ID or request IP address) protect {SITE.name} against spam and abuse.
        </p>

        <h2>5. Contact &amp; Data Deletion</h2>
        <p>
          You can delete your own comments or draft posts directly from {SITE.name}. To request full account or contact-message removal, reach out via our <a href="/contact">Contact page</a>.
        </p>
      </article>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}

export async function termsPageHandler(c: AppContext) {
  const user = c.get('user');
  const repo = new PluminaRepository(c.env.DB);
  const [categories, pendingCount] = await Promise.all([
    repo.listCategories(),
    user?.role === 'admin' ? repo.countPendingPosts() : Promise.resolve(0),
  ]);

  const siteUrl = resolveSiteUrl(c.env.SITE_URL, c.req.url);
  const seo = {
    title: `Terms of Service | ${SITE.name}`,
    description: `Terms governing reading, writing, commenting, and editorial moderation on ${SITE.name}.`,
    canonicalUrl: `${siteUrl}/terms`,
    ogType: 'website' as const,
    ogImage: `${siteUrl}/og/default.svg`,
    jsonLd: [],
  };

  const page = (
    <Layout
      seo={seo}
      currentPath="/terms"
      categories={categories}
      user={user}
      csrfToken={c.get('csrfToken')}
      pendingCount={pendingCount}
    >
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="/">{SITE.name}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Terms of Service</span>
      </nav>

      <section class="hero-intro">
        <div class="eyebrow">
          <span class="eyebrow-dot" aria-hidden="true" />
          <span>Legal</span>
        </div>
        <h1 class="page-title">Terms of Service</h1>
        <p class="page-subtitle">Last updated: December 25, 2026</p>
      </section>

      <article class="prose" style="max-width:72ch;">
        <h2>1. Acceptance of Terms</h2>
        <p>
          By accessing or contributing to <strong>{SITE.name}</strong>, you agree to these Terms of Service and our <a href="/privacy">Privacy Policy</a>.
        </p>

        <h2>2. Submissions &amp; Editorial Moderation</h2>
        <p>
          Community articles submitted through the {SITE.name} Writing Studio enter our review queue with <strong>pending</strong> status. Only the {SITE.name} administrator may approve, publish, or reject submissions. Submitting an article does not guarantee publication.
        </p>

        <h2>3. Content Ownership &amp; Originality</h2>
        <p>
          You retain ownership of original writing you submit to {SITE.name}, and grant {SITE.name} a non-exclusive license to publish, format, and syndicate approved posts via our website and RSS feed. You warrant that your submissions do not infringe third-party copyrights, plagiarize source text, or include malicious links.
        </p>

        <h2>4. Community Conduct</h2>
        <ul>
          <li>No harassment, spam, impersonation, or automated scraping that bypasses rate limits.</li>
          <li>No attempts to exploit XSS, CSRF, or unauthorized admin endpoints.</li>
          <li>The {SITE.name} administrator may remove comments or content that violate these terms.</li>
        </ul>

        <h2>5. AI-Assisted Content Disclaimer</h2>
        <p>
          Articles marked <strong>AI-assisted</strong> are original editorial syntheses drafted with Gemini assistance and reviewed by a human editor before publication, with links to primary sources for reader verification. Content on {SITE.name} is provided &ldquo;as is&rdquo; for informational purposes.
        </p>

        <h2>6. Questions</h2>
        <p>
          Questions regarding these terms may be submitted through our <a href="/contact">Contact page</a>.
        </p>
      </article>
    </Layout>
  );

  return c.html(`<!doctype html>\n${String(page)}`);
}
