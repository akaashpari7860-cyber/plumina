-- Plumina Milestone 1 sample seed data
-- Idempotent inserts so local testing and re-seeding stay safe

INSERT OR IGNORE INTO authors (id, slug, name, email, role, title, bio, avatar_color, website_url, created_at, updated_at) VALUES
  (
    'auth_aria',
    'aria-chen',
    'Aria Chen',
    'aria@plumina.dev',
    'admin',
    'Principal Systems Editor',
    'Distributed systems engineer writing about Cloudflare Workers, edge SQLite databases, and fast zero-cost publishing infrastructure on Plumina.',
    '#06b6d4',
    'https://plumina.workers.dev/authors/aria-chen',
    '2026-01-10T09:00:00Z',
    '2026-01-10T09:00:00Z'
  ),
  (
    'auth_marcus',
    'marcus-okafor',
    'Marcus Okafor',
    'marcus@plumina.dev',
    'editor',
    'Design & Typography Lead',
    'Interface designer obsessed with calm futuristic aesthetics, accessible contrast systems, and long-form reading ergonomics across mobile and desktop.',
    '#8b5cf6',
    'https://plumina.workers.dev/authors/marcus-okafor',
    '2026-01-12T11:30:00Z',
    '2026-01-12T11:30:00Z'
  ),
  (
    'auth_elena',
    'elena-vasquez',
    'Elena Vasquez',
    'elena@plumina.dev',
    'writer',
    'Editorial Workflow Strategist',
    'Explores human-in-the-loop AI writing workflows, open web syndication through RSS, and sustainable independent publishing.',
    '#10b981',
    'https://plumina.workers.dev/authors/elena-vasquez',
    '2026-01-15T14:00:00Z',
    '2026-01-15T14:00:00Z'
  );

INSERT OR IGNORE INTO categories (id, slug, name, description, accent_color, sort_order) VALUES
  ('cat_design', 'design-craft', 'Design Craft', 'Futuristic yet calm reading interfaces, typography scales, color tokens, and mobile-first ergonomics.', '#8b5cf6', 1),
  ('cat_edge', 'edge-engineering', 'Edge Engineering', 'Serverless Cloudflare Workers patterns, D1 SQLite indexing, and sub-50ms server-rendered pages.', '#06b6d4', 2),
  ('cat_ai', 'ai-systems', 'AI & Systems', 'Practical human-in-the-loop editorial tools powered by Gemini API without losing author voice.', '#f59e0b', 3),
  ('cat_openweb', 'open-web', 'Open Web', 'RSS syndication, structured SEO metadata, XML sitemaps, and durable independent publishing.', '#10b981', 4);

INSERT OR IGNORE INTO tags (id, slug, name) VALUES
  ('tag_workers', 'cloudflare-workers', 'Cloudflare Workers'),
  ('tag_d1', 'd1-sqlite', 'D1 SQLite'),
  ('tag_gemini', 'gemini-api', 'Gemini API'),
  ('tag_design', 'design-systems', 'Design Systems'),
  ('tag_typo', 'typography', 'Typography'),
  ('tag_a11y', 'accessibility', 'Accessibility'),
  ('tag_rss', 'rss', 'RSS'),
  ('tag_seo', 'seo', 'SEO'),
  ('tag_ssr', 'edge-ssr', 'Edge SSR'),
  ('tag_editorial', 'editorial-ai', 'Editorial AI');

INSERT OR IGNORE INTO posts (
  id, slug, title, excerpt, content_md, cover_theme, status, featured,
  reading_time_minutes, word_count, seo_title, seo_description,
  author_id, category_id, published_at, created_at, updated_at
) VALUES
  (
    'post_01',
    'designing-futuristic-interfaces-that-stay-readable',
    'Designing Futuristic Interfaces That Stay Effortlessly Readable',
    'How Plumina pairs crisp geometric precision, subtle luminous accents, and strict editorial typography so long-form essays never strain your eyes.',
    '## Why Most Futuristic UIs Fail Readers

Too many "futuristic" websites trade legibility for neon glare. Thin low-contrast fonts, jittery background shaders, and over-saturated borders look dramatic in a three-second screenshot, yet become exhausting after two paragraphs.

At **Plumina**, our design premise is simple: the chrome can feel ahead of its time while the reading canvas stays calm, structured, and effortless.

> Futuristic design should feel like precision optics—clear glass, deliberate contrast, and zero visual noise around the words.

### Measure, Rhythm, and Vertical Cadence

Long-form reading thrives when line length stays between `62ch` and `72ch`. Wider lines force your eyes to hunt for the start of the next line; narrower lines break sentence rhythm.

- Set body text to `1.0625rem`–`1.125rem` with a relaxed `1.75` line-height.
- Reserve luminous cyan and violet gradients for hairline borders, focus rings, and interactive cues—never behind body copy.
- Use tabular numerals for dates, reading time, and table-of-contents counters so metadata aligns cleanly.

## Balancing Dark and Light Polarity

True dual-theme support is more than inverting `#000` and `#fff`. Pure black backgrounds with pure white text cause halation for readers with astigmatism, while overly bright light modes feel clinical.

### Calibrated Surface Layers

```css
:root[data-theme="dark"] {
  --bg-canvas: #070b14;
  --bg-surface: #0f1626;
  --text-primary: #eef2ff;
  --accent-primary: #38bdf8;
}

:root[data-theme="light"] {
  --bg-canvas: #f8fafc;
  --bg-surface: #ffffff;
  --text-primary: #0f172a;
  --accent-primary: #4f46e5;
}
```

By stepping surface elevation gently instead of relying on heavy drop shadows, cards remain distinct on both OLED phones and daylight laptops.

## Mobile-First Structural Discipline

Every Plumina page begins at `360px` width before scaling upward. Navigation collapses cleanly, tap targets stay at least `44px` tall, and the article Table of Contents folds into a zero-JavaScript `<details>` panel on phones before expanding into a sticky scrollspy rail on wide screens.

### Designing for Zero Layout Shift

When you initialize the saved color theme inline before the stylesheet paints, visitors never experience a bright white flash in dark mode. Combine that with inline SVG cover art and server-rendered HTML, and first paint feels instantaneous.',
    'prism-violet',
    'published',
    1,
    3,
    365,
    'Designing Futuristic Interfaces That Stay Readable | Plumina',
    'Learn how Plumina balances geometric futuristic UI details with calm, accessible long-form typography in both dark and light mode.',
    'auth_marcus',
    'cat_design',
    '2026-12-20T10:00:00Z',
    '2026-12-20T09:00:00Z',
    '2026-12-21T08:30:00Z'
  ),
  (
    'post_02',
    'building-zero-cost-publishing-on-cloudflare-workers-and-d1',
    'Building Zero-Cost Publishing on Cloudflare Workers and D1',
    'A practical architectural blueprint for running a fast, database-backed publication entirely within Cloudflare free-tier limits—no credit card required.',
    '## The Free-Tier Edge Architecture

Running an independent publication should not require a monthly server bill before your first thousand readers arrive. Cloudflare Workers paired with D1 gives you globally routed compute and serverless SQLite at `$0/month`.

### What Fits Comfortably Inside Free Quotas

With careful engineering, a modern blog uses a tiny fraction of the daily allowances:

1. **100,000 Worker requests/day** easily handles editorial traffic plus periodic Cron Triggers.
2. **5 million D1 rows read/day** is generous—provided every hot query uses an index instead of a full table scan.
3. **10 ms CPU time per request** rewards lightweight server-side HTML rendering over bloated client bundles.

## Keeping Bundle Size and CPU Time Tiny

Instead of shipping megabytes of hydration JavaScript to render static paragraphs, Plumina renders semantic HTML directly inside a Hono Worker.

```ts
app.get("/articles/:slug", async (c) => {
  const post = await repo.getPublishedPostBySlug(c.req.param("slug"));
  if (!post) return c.notFound();
  return c.html(<ArticlePage post={post} />);
});
```

### Avoiding Card-Gated Services

One subtle trap on free tiers is object storage: services like R2 require attaching a payment method even when usage stays within the free tier. By generating crisp deterministic SVG covers and Open Graph cards directly in the Worker, Plumina remains 100% zero-card while delivering razor-sharp visuals at any pixel density.

## Observability From Day One

Even a free-tier Worker deserves production telemetry. Enabling structured JSON logging and Workers observability in `wrangler.jsonc` lets you trace slow queries and diagnose edge errors without bolting on paid monitoring tools.',
    'prism-cyan',
    'published',
    0,
    3,
    290,
    'Zero-Cost Publishing on Cloudflare Workers & D1 | Plumina',
    'How to architect an edge-rendered blog with Hono, Cloudflare Workers, and D1 SQLite completely on free tiers with no credit card.',
    'auth_aria',
    'cat_edge',
    '2026-12-18T14:30:00Z',
    '2026-12-18T13:00:00Z',
    '2026-12-18T14:30:00Z'
  ),
  (
    'post_03',
    'human-in-the-loop-editorial-workflows-with-gemini',
    'Human-in-the-Loop Editorial Workflows with the Gemini API',
    'Auto-assisted publishing works best when AI accelerates outlines, structure, and metadata while humans keep final judgment over every published claim.',
    '## Auto-Assisted Does Not Mean Auto-Slop

The internet does not need another unattended content farm. Readers subscribe to publications because there is a real perspective, verified experience, and editorial taste behind every article.

Plumina treats the **Gemini API** as a precision drafting assistant rather than a ghostwriter on autopilot.

### Where AI Saves Real Editorial Hours

- **Outline scaffolding:** Turning scattered bullet points into a logical H2/H3 progression that powers the reader Table of Contents.
- **SEO & excerpt polish:** Drafting concise meta descriptions under 155 characters without diluting the headline.
- **Tag consistency:** Suggesting existing taxonomy tags from your D1 database so related-post links stay accurate.

## Staying Inside Gemini Free-Tier Quotas

Google AI Studio offers a permanently free Gemini tier with no credit card required, governed by per-minute and per-day rate limits.

### Guardrails for Predictable API Usage

```ts
// Always cap prompt length and handle 429 gracefully
if (response.status === 429) {
  return { ok: false, retryAfterSeconds: 60, reason: "rate_limited" };
}
```

By logging every assist call in Plumina''s `ai_generations` table and storing outputs alongside drafts, editors can compare iterations and never burn duplicate tokens on accidental retries.

## Scheduled Review Over Blind Auto-Publishing

When Cron Triggers arrive in Milestone 4, scheduled jobs can prepare weekly topic briefs and publish posts that an author explicitly approved and stamped with a `scheduled_for` timestamp—combining automation with accountability.',
    'prism-amber',
    'published',
    0,
    2,
    265,
    'Human-in-the-Loop Editorial Workflows with Gemini | Plumina',
    'Design responsible auto-assisted blogging workflows with the Gemini API free tier, structured outlines, and author-approved scheduling.',
    'auth_elena',
    'cat_ai',
    '2026-12-15T11:00:00Z',
    '2026-12-15T10:00:00Z',
    '2026-12-15T11:00:00Z'
  ),
  (
    'post_04',
    'why-rss-sitemaps-and-semantic-html-still-win-distribution',
    'Why RSS, Sitemaps, and Semantic HTML Still Win Distribution',
    'Social algorithms shift every quarter, but clean RSS 2.0 feeds, XML sitemaps, and structured JSON-LD compound reader trust for years.',
    '## Own Your Distribution Rails

Relying solely on closed social platforms turns your audience into rented reach. Open protocols—RSS feeds, clean canonical URLs, and well-formed sitemaps—work reliably across search engines, feed readers, and personal archives.

### Anatomy of a Healthy RSS 2.0 Feed

Every Plumina feed item includes a stable `<guid>`, RFC-2822 `<pubDate>`, author attribution, category tags, and clean summaries so subscribers can read on their own terms.

```xml
<link rel="alternate" type="application/rss+xml" title="Plumina RSS Feed" href="/rss.xml" />
```

## Structured Data That Search Engines Understand

Beyond `<title>` and `<meta name="description">`, embedding JSON-LD `BlogPosting` and `BreadcrumbList` schemas clarifies authorship, publish dates, and topical hierarchy without cluttering the visible page.

### Technical SEO Checklist for Every Article

1. Unique canonical URL matching the live origin.
2. Explicit Open Graph and Twitter summary cards for crisp link previews.
3. Descriptive heading hierarchy (`h1` once, followed by ordered `h2` and `h3` sections).
4. Automatic `/sitemap.xml` updates the moment an article transitions to `published`.

## Respectful Sharing Without Tracking Bloat

Third-party share widgets often inject trackers and slow down page loads. Plumina uses lightweight static share links—Copy Link, X, LinkedIn, Bluesky, and Email—zero external scripts, zero tracking pixels, and instant interaction.',
    'prism-emerald',
    'published',
    0,
    2,
    245,
    'Why RSS, Sitemaps & Semantic HTML Win Distribution | Plumina',
    'Build durable blog distribution with valid RSS 2.0 feeds, dynamic XML sitemaps, JSON-LD metadata, and zero-tracker share buttons.',
    'auth_elena',
    'cat_openweb',
    '2026-12-12T16:15:00Z',
    '2026-12-12T15:00:00Z',
    '2026-12-12T16:15:00Z'
  ),
  (
    'post_05',
    'indexing-sqlite-at-the-edge-staying-fast-under-free-quotas',
    'Indexing SQLite at the Edge: Staying Fast Under Free Quotas',
    'D1 measures rows scanned rather than rows returned. Here is how composite indexes keep Plumina search, feeds, and related posts razor sharp.',
    '## Rows Scanned vs. Rows Returned

A common surprise when deploying to Cloudflare D1 is discovering that a query returning ten articles can scan ten thousand rows if it lacks the right index.

### Designing Composite Indexes Around Access Patterns

Plumina''s schema aligns each index directly with a public route:

- `idx_posts_status_published(status, published_at DESC)` serves the home feed, sitemap, and RSS feed in index order.
- `idx_posts_category_status(category_id, status, published_at DESC)` powers category archives without extra sorting.
- `idx_post_tags_tag(tag_id, post_id)` resolves tag filters and related-post overlap rapidly.

## Scoring Related Posts Without Heavy Joins

```sql
SELECT p.id, COUNT(pt.tag_id) AS shared_tags
FROM posts p
JOIN post_tags pt ON pt.post_id = p.id
WHERE p.status = ''published''
  AND p.id != ?
  AND pt.tag_id IN (SELECT tag_id FROM post_tags WHERE post_id = ?)
GROUP BY p.id
ORDER BY shared_tags DESC, p.published_at DESC
LIMIT 3;
```

### Fallback Blending by Category

When a brand-new post shares fewer than three tagged neighbors, Plumina gracefully backfills from the same category so the related-reading shelf is never sparse.

## Parameterized Queries Everywhere

Every lookup uses bound parameters (`.bind(...)`) rather than string interpolation, preventing SQL injection and keeping query plans clean across edge isolates.',
    'prism-cyan',
    'published',
    0,
    2,
    235,
    'Indexing Cloudflare D1 SQLite Under Free Quotas | Plumina',
    'Optimize Cloudflare D1 SQLite queries with composite indexes, related-post scoring, and parameterized SQL for edge blogs.',
    'auth_aria',
    'cat_edge',
    '2026-12-08T09:45:00Z',
    '2026-12-08T09:00:00Z',
    '2026-12-08T09:45:00Z'
  ),
  (
    'post_06',
    'adaptive-dark-and-light-color-tokens-for-long-form-reading',
    'Adaptive Dark and Light Color Tokens for Long-Form Reading',
    'How semantic CSS custom properties, APCA-inspired contrast pairing, and flash-free theme hydration create a refined reading room in any light.',
    '## Semantic Tokens Beat Raw Hex Values

Hardcoding colors into individual components makes dark mode brittle. Instead, Plumina organizes styles around three semantic layers: **canvas**, **elevated surface**, and **interactive accent**.

### Why Surface Hierarchy Matters

1. `--bg-canvas` anchors the full viewport without visual fatigue.
2. `--bg-surface` frames cards, code blocks, and the Table of Contents rail.
3. `--border-subtle` uses translucent tinting so panels stay crisp without harsh boxes.

## Preventing the Theme Flash on Navigation

If theme state is only applied after external scripts load, dark-mode readers get blasted by a white flash on every page click. Plumina inlines a tiny six-line theme script in `<head>` that reads `localStorage` and falls back to `prefers-color-scheme` before the browser paints the first pixel.

```js
const saved = localStorage.getItem("plumina-theme");
const preferred = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
document.documentElement.dataset.theme = saved || preferred;
```

### Respecting Reduced Motion Preferences

Subtle hover elevations and focus glows feel tactile, yet every transition in Plumina respects `@media (prefers-reduced-motion: reduce)` so sensitive readers get instant, calm state changes.',
    'prism-violet',
    'published',
    0,
    2,
    220,
    'Adaptive Dark & Light Color Tokens for Reading | Plumina',
    'Architect accessible dark and light themes using semantic CSS variables, flash-free hydration, and reduced-motion support.',
    'auth_marcus',
    'cat_design',
    '2026-12-04T13:20:00Z',
    '2026-12-04T12:00:00Z',
    '2026-12-04T13:20:00Z'
  );

INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES
  ('post_01', 'tag_design'),
  ('post_01', 'tag_typo'),
  ('post_01', 'tag_a11y'),
  ('post_02', 'tag_workers'),
  ('post_02', 'tag_d1'),
  ('post_02', 'tag_ssr'),
  ('post_03', 'tag_gemini'),
  ('post_03', 'tag_editorial'),
  ('post_03', 'tag_seo'),
  ('post_04', 'tag_rss'),
  ('post_04', 'tag_seo'),
  ('post_04', 'tag_a11y'),
  ('post_05', 'tag_d1'),
  ('post_05', 'tag_workers'),
  ('post_05', 'tag_ssr'),
  ('post_06', 'tag_design'),
  ('post_06', 'tag_a11y'),
  ('post_06', 'tag_typo');
