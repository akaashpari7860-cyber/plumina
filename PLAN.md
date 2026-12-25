# Plumina — Architecture & Implementation Plan

> **Plumina** is an auto-assisted publishing and blogging platform built to run 100% on free tiers without requiring a credit card.

## 1. Brand & Product Guardrails

- **Brand Name:** **Plumina** everywhere — site header, custom SVG wordmark/emblem, `<title>` tags, Open Graph & Twitter metadata, JSON-LD structured data, RSS feed, sitemap, and footer.
- **Legacy Cleanup:** Zero references to "Lumina" anywhere in source code, config, tests, or docs. (This repository was initialized cleanly from scratch; any future imported snippets must be audited and renamed to `Plumina` / `plumina`.)
- **No Reddit:** No Reddit API integrations, no Reddit scraping or content sourcing, and no Reddit share buttons. Share actions use Copy Link, X, LinkedIn, Bluesky, and Email only.
- **Strict Zero-Card Free Tier:** Cloudflare Workers (Free), Cloudflare D1 (Free), Cloudflare Cron Triggers (Free), Google Sign-In / OAuth 2.0 (Free), and Google Gemini API via AI Studio (Free tier).

---

## 2. Pages & Routes

### Public Reader Experience (Milestone 1)

| Route | Purpose | Key Features |
|---|---|---|
| `/` | Home & Editorial Feed | Featured hero post, category filter bar, responsive article cards, reading time, tags, pagination, Plumina brand footer |
| `/articles/:slug` | Article Reader | Breadcrumbs, cover artwork, reading time, clickable tags, auto-generated Table of Contents (H2/H3 anchors, mobile collapsible + desktop sticky scrollspy), Markdown content, share buttons (Copy Link, X, LinkedIn, Bluesky, Email), author card, related posts |
| `/categories` | Category Directory | All categories with descriptions, accent colors, and published post counts |
| `/categories/:slug` | Category Archive | Filtered articles for a single category, quick-switch pills, SEO metadata |
| `/authors` | Author Directory | All Plumina writers with bio, role, avatar, and publication metrics |
| `/authors/:slug` | Author Profile | Author header, bio, total articles & reading minutes, published posts grid |
| `/search` | Search & Tag Explorer | Full-text query (`?q=`), category filter (`?category=`), tag filter (`?tag=`), sort (`newest`, `oldest`, `reading_time`), suggested topics on empty results |
| `/tags/:slug` | Tag Archive | Dedicated canonical archive for a single tag (links seamlessly with `/search?tag=:slug`) |
| `/about` | About Plumina | Mission, calm futuristic design philosophy, editorial moderation & AI-assisted transparency |
| `/contact` | Contact Plumina | Sanitized, honeypot-protected, IP rate-limited contact form stored in D1 `contact_messages` |
| `/privacy` | Privacy Policy | Google Sign-In minimal scopes, `HttpOnly` cookie, zero-tracker stance, data deletion |
| `/terms` | Terms of Service | Content ownership, pending moderation policy, community conduct, AI-assisted disclaimer |
| `/sitemap.xml` | XML Sitemap | Dynamic `<urlset>` for home, directories, articles, categories, authors, and tags |
| `/rss.xml` | RSS 2.0 Feed | Valid RSS 2.0 + Atom self-link feed of latest published Plumina articles |
| `/robots.txt` | Crawler Policy | Allow indexing + link to `/sitemap.xml` |
| `/favicon.svg` | Brand Favicon | Plumina geometric prism-quill SVG icon |
| `/og/:slug.svg` | Dynamic Social Card | Clean SVG Open Graph artwork per article/page (zero R2/billing needed) |

### Authenticated Editorial & Auto-Assist Studio (Milestones 2–4)

| Route | Milestone | Purpose |
|---|---|---|
| `/auth/google` | Milestone 2 | Starts Google OAuth 2.0 PKCE + state redirect flow |
| `/auth/google/callback` | Milestone 2 | Exchanges code, verifies Google ID token, upserts user, issues signed `HttpOnly` session cookie |
| `/auth/logout` | Milestone 2 | Clears session row in D1 and expires cookie |
| `/studio` | Milestone 2 | Protected editorial dashboard (drafts, scheduled posts, published posts, stats) |
| `/studio/posts/new` & `/studio/posts/:id` | Milestone 2 | Markdown editor with live preview, metadata, tags, category, publish/schedule controls |
| `/api/ai/assist` | Milestone 3 | Gemini API endpoint for outline generation, draft expansion, SEO title/meta suggestions, tag suggestions, and summary generation |
| `scheduled()` Cron Handler | Milestone 4 | Publishes due `scheduled` posts, cleans expired sessions, runs daily/weekly Gemini topic-idea generation into `ai_generations` |

---

## 3. Database Schema (Cloudflare D1 / SQLite)

Designed for all 4 milestones from Day 1, with indexes covering every hot query so D1 stays well below the 5M rows-read/day free tier limit.

```sql
-- Authors & authenticated users (Milestone 1 readers + Milestone 2 Google Sign-In)
CREATE TABLE authors (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  google_sub TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'writer', -- 'admin' | 'editor' | 'writer'
  title TEXT NOT NULL DEFAULT 'Contributor',
  bio TEXT NOT NULL DEFAULT '',
  avatar_color TEXT NOT NULL DEFAULT '#06b6d4',
  website_url TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Editorial categories
CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  accent_color TEXT NOT NULL DEFAULT '#6366f1',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Articles (supports draft, scheduled, published, archived)
CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  content_md TEXT NOT NULL,
  cover_theme TEXT NOT NULL DEFAULT 'prism-cyan',
  cover_image_url TEXT,
  cover_image_credit TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'pending' | 'scheduled' | 'published' | 'rejected' | 'archived'
  featured INTEGER NOT NULL DEFAULT 0,
  reading_time_minutes INTEGER NOT NULL DEFAULT 1,
  word_count INTEGER NOT NULL DEFAULT 0,
  seo_title TEXT,
  seo_description TEXT,
  author_id TEXT NOT NULL REFERENCES authors(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  published_at TEXT,
  scheduled_for TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Tags & many-to-many join
CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE post_tags (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

-- Sessions for Google Sign-In (Milestone 2)
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Gemini AI assist logs & generated topic ideas (Milestones 3 & 4)
CREATE TABLE ai_generations (
  id TEXT PRIMARY KEY,
  author_id TEXT REFERENCES authors(id) ON DELETE SET NULL,
  post_id TEXT REFERENCES posts(id) ON DELETE SET NULL,
  kind TEXT NOT NULL, -- 'outline' | 'draft' | 'seo' | 'summary' | 'topic_idea'
  model TEXT NOT NULL,
  prompt_summary TEXT NOT NULL,
  output_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed', -- 'completed' | 'failed'
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Cron Trigger run audit trail (Milestone 4)
CREATE TABLE cron_runs (
  id TEXT PRIMARY KEY,
  job_name TEXT NOT NULL,
  status TEXT NOT NULL, -- 'ok' | 'error'
  details TEXT NOT NULL DEFAULT '{}',
  ran_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
```

### Key Indexes
- `idx_posts_status_published ON posts(status, published_at DESC)` — powers home feed, RSS, sitemap
- `idx_posts_category_status ON posts(category_id, status, published_at DESC)` — powers category pages
- `idx_posts_author_status ON posts(author_id, status, published_at DESC)` — powers author pages
- `idx_posts_scheduled ON posts(status, scheduled_for)` — powers Milestone 4 scheduled publishing cron
- `idx_post_tags_tag ON post_tags(tag_id, post_id)` — powers tag archives and related-post scoring
- `idx_sessions_expires ON sessions(expires_at)` — powers Milestone 4 expired-session cleanup

---

## 4. Folder Structure

```text
plumina/
├── PLAN.md                         # Master product, schema, route, and milestone plan
├── AGENTS.md                       # AI coding agent rules, commands, and guardrails
├── package.json                    # Scripts & dependencies (Hono, Wrangler, Vitest)
├── tsconfig.json                   # Strict TypeScript config (JSX via hono/jsx)
├── wrangler.jsonc                  # Cloudflare Workers, D1, Cron, observability config
├── worker-configuration.d.ts       # Generated via `wrangler types` (never hand-edited)
├── .gitignore
├── migrations/
│   ├── 0001_initial.sql            # Full D1 schema + indexes
│   └── 0002_seed_sample_posts.sql  # Realistic sample authors, categories, tags & posts
├── src/
│   ├── index.ts                    # Worker entrypoint (`fetch` + `scheduled` handlers)
│   ├── app.ts                      # Hono app wiring routes, middleware, and error handlers
│   ├── config/
│   │   └── site.ts                 # Canonical Plumina brand constants & defaults
│   ├── db/
│   │   ├── types.ts                # Domain models (Post, Author, Category, Tag, SearchParams)
│   │   └── repository.ts           # Parameterized D1 queries & related-post ranking
│   ├── lib/
│   │   ├── markdown.ts             # Safe Markdown -> HTML renderer + H2/H3 TOC extractor
│   │   ├── reading-time.ts         # Word count & reading time estimator
│   │   ├── seo.ts                  # Meta tags, Open Graph, Twitter Card & JSON-LD builders
│   │   ├── feeds.ts                # XML Sitemap, RSS 2.0, and robots.txt generators
│   │   ├── share.ts                # Share URL builders (Copy, X, LinkedIn, Bluesky, Email — NO Reddit)
│   │   └── artwork.ts              # Deterministic futuristic SVG cover & OG artwork generator
│   ├── styles/
│   │   └── theme.ts                # Mobile-first CSS (dark/light tokens, typography, layout)
│   ├── components/
│   │   ├── Layout.tsx              # Base HTML shell, SEO head, flash-free theme init, header, footer
│   │   ├── Logo.tsx                # Plumina SVG emblem + wordmark
│   │   ├── PostCard.tsx            # Reusable article card component
│   │   ├── TableOfContents.tsx     # Collapsible mobile + sticky desktop TOC
│   │   ├── ShareBar.tsx            # Accessible share buttons + copy-link control
│   │   └── CoverArt.tsx            # Inline futuristic geometric SVG cover art
│   ├── routes/
│   │   ├── home.tsx                # `/` Home page
│   │   ├── article.tsx             # `/articles/:slug` Article detail page
│   │   ├── category.tsx            # `/categories` & `/categories/:slug`
│   │   ├── author.tsx              # `/authors` & `/authors/:slug`
│   │   ├── search.tsx              # `/search` & `/tags/:slug`
│   │   ├── feeds.ts                # `/sitemap.xml`, `/rss.xml`, `/robots.txt`, `/favicon.svg`, `/og/:slug.svg`
│   │   └── not-found.tsx           # Styled Plumina 404 page
│   └── client/
│       └── scripts.ts              # Minimal progressive-enhancement JS (theme toggle, mobile nav, TOC scrollspy, copy link)
└── tests/
    ├── helpers/
    │   └── test-db.ts              # Local SQLite D1-compatible test adapter loading migrations
    ├── markdown.test.ts            # Unit tests for Markdown, XSS safety, TOC & reading time
    ├── feeds.test.ts               # Unit tests for sitemap.xml, rss.xml, robots.txt & share links
    └── routes.test.ts              # End-to-end HTTP route tests across all Milestone 1 pages
```

---

## 5. Milestones

### Milestone 1 — Public Reader, Futuristic Editorial Design, SEO, Sitemap & RSS *(Current)*
- Scaffold Cloudflare Workers + Hono + D1 project (`wrangler.jsonc` with observability & `nodejs_compat`).
- Apply D1 schema (`0001_initial.sql`) and seed 6 rich sample posts (`0002_seed_sample_posts.sql`) spanning multiple categories, authors, and overlapping tags.
- Build mobile-first futuristic yet highly readable UI with instant dark/light mode toggle (`localStorage` + `prefers-color-scheme`).
- Implement Home (`/`), Article (`/articles/:slug`), Category (`/categories`, `/categories/:slug`), Author (`/authors`, `/authors/:slug`), Tag (`/tags/:slug`), and Search (`/search`) pages.
- Include reading time, auto-extracted Table of Contents with desktop scrollspy, tags, related posts, share buttons (no Reddit), full SEO/OG/Twitter/JSON-LD tags, `/sitemap.xml`, `/rss.xml`, `/robots.txt`, and dynamic SVG covers/OG cards.
- Verify with automated Vitest suite and live local preview via Wrangler.

### Milestone 2 — Google Sign-In, Profiles, Studio Editor, Moderation & Community *(Completed)*
- Configured Google OAuth 2.0 PKCE + state sign-in (`/login`, `/auth/google`, `/auth/google/callback`, `/auth/logout`) backed by D1 `sessions` with `HttpOnly; SameSite=Lax` cookies, per-session CSRF tokens, and `ADMIN_EMAIL` server-side admin assignment.
- Added user profile settings (`/profile/settings`) and enhanced public profiles (`/authors/:slug`) with avatar, bio, location, social links, follower/following counts, and follow toggles.
- Built Writing Studio (`/studio`, `/studio/posts/new`, `/studio/posts/:id`) with split-pane Markdown editor, formatting toolbar, debounced autosave (`/api/posts/autosave`), and server-sanitized live preview (`/api/markdown/preview`).
- Enforced pending moderation workflow: user-submitted posts go to `pending`; only the configured admin can view `/admin/moderation` and approve (`/api/admin/posts/:id/approve`) or reject (`/api/admin/posts/:id/reject`).
- Added sanitized comments, likes, bookmarks, follows, `/bookmarks` reading & following feed, and atomic D1-backed rate limiting (`rate_limits` table — zero KV/DO/card needed).

### Milestone 3 — Daily Cron Curator & Gemini API Original Drafting *(Completed)*
- Configured daily Cloudflare Cron Trigger (`"0 7 * * *"`) in `wrangler.jsonc` running `runDailyCurator()` via `scheduled(controller, env, ctx)`.
- Built topic discovery fetchers (`src/lib/sources.ts`) with bounded response streams for **Hacker News**, **GitHub**, and admin-approved **RSS/Atom feeds** (`approved_feeds` D1 table; strictly blocks Reddit domains).
- Added URL canonicalization, title fingerprinting, Jaccard similarity deduplication (`ingested_topics` ledger), and diverse 2-topic daily selection (`src/lib/dedupe.ts`).
- Integrated Google Gemini API (`src/lib/gemini.ts`) using `GEMINI_API_KEY` stored strictly in Cloudflare Secrets (`x-goog-api-key` header), enforcing anti-copy n-gram overlap checks, verified-URL-only link filtering, and mandatory `## Sources & Further Reading` links.
- Labeled every drafted article `"AI-assisted"` (`posts.ai_assisted = 1`) and saved strictly as `status = 'pending'` for admin review in `/admin/moderation`, alongside an on-demand Admin curator trigger, Approved RSS Feeds manager, and `cron_runs` log view.

### Milestone 4 — Cron Triggers Automation & Production Hardening
- Wire Cloudflare Cron Triggers in `wrangler.jsonc` (e.g. `*/15 * * * *` or hourly — staying well under 5 triggers/account and 100k invocations/day):
  - Auto-publish `scheduled` posts whose `scheduled_for <= now`.
  - Prune expired rows from `sessions`.
  - Optional daily/weekly Gemini topic-brief generator saving draft ideas into `ai_generations` (never auto-publishing unreviewed AI text unless explicitly enabled by an admin).
- Record every run in `cron_runs` and expose status inside `/studio`.
- Add HTTP cache headers (`Cache-Control` / `ETag`) for public pages, RSS, and sitemap to minimize D1 reads and stay well inside the 10 ms CPU free-tier budget.

---

## 6. Payment, Credit Card & Free-Tier Flags

Everything in Plumina's core architecture runs on **$0 free tiers with no credit card required**. Below are every service boundary and optional upgrade that **would** require payment or a credit card:

| Area | Free Tier (No Card) | Flagged: Requires Payment or Credit Card |
|---|---|---|
| **Cloudflare Workers** | 100,000 req/day, 10 ms CPU time/request, 3 MiB bundle, free `*.workers.dev` URL | **Workers Paid (\$5/mo + card)** if traffic exceeds 100k req/day, requests exceed 10 ms CPU, or you need >5 Cron Triggers. |
| **Cloudflare D1** | 5M rows read/day, 100k rows written/day, 5 GB account storage (500 MB/DB), 10 DBs | **Workers Paid (\$5/mo + card)** if daily reads/writes or DB size exceed free quotas (on Free tier, queries fail once daily quota is hit). |
| **Cloudflare Cron Triggers** | Up to 5 Cron Triggers/account; runs count toward 100k daily Worker invocations | **Workers Paid (\$5/mo + card)** for >5 triggers or long-running (>10 ms CPU) cron workloads. |
| **Cloudflare R2 (Media Storage)** | *Not usable without a card* | **FLAGGED — Requires a payment method/credit card** even to activate R2's 10 GB free tier. **Mitigation:** Plumina avoids R2 completely and uses deterministic SVG cover/OG graphics + external image URLs. |
| **Custom Domain (e.g. `plumina.com`)** | Free `*.workers.dev` subdomain | **FLAGGED — Requires payment/card** to register a custom domain with a registrar (DNS hosting on Cloudflare Free is free once you own a domain). |
| **Google Sign-In (OAuth 2.0)** | Free, no credit card needed for Google Cloud project + OAuth Client ID | Only paid Google Cloud APIs require billing. Keep OAuth scopes minimal (`openid email profile`) to avoid paid security assessments. |
| **Google Gemini API (AI Studio)** | Permanently free tier for Flash / Flash-Lite models, no card required | **FLAGGED:** (1) Higher RPM/RPD limits, Pro/flagship models, Batch API, and **no-training data privacy** require linking a paid billing account (card or prepaid credits). (2) In certain EEA/UK/Switzerland regions, Google AI Studio may require a billing account to access the API. |
| **Transactional Email (Newsletters)** | Not included in core stack (use RSS `/rss.xml` instead) | Most email providers require paid plans past small daily caps and a custom domain for SPF/DKIM/DMARC. |
