# AGENTS.md — Plumina Engineering & Agent Guide

This file defines mandatory conventions, constraints, and workflows for any human or AI agent working on **Plumina**.

## 1. Non-Negotiable Product & Brand Rules

1. **Brand Name is Always `Plumina`:**
   - Use `Plumina` in the site name, SVG logo/wordmark, `<title>` tags, Open Graph / Twitter metadata, JSON-LD, RSS feed, sitemap, UI copy, and footer.
   - Never use or leave behind `Lumina` (or `lumina`) anywhere in code, assets, config, database seeds, or documentation.
2. **No Reddit Anywhere:**
   - Do not integrate Reddit APIs, Reddit scrapers, Reddit topic sources, or Reddit share buttons.
   - Allowed share targets: Copy Link, X, LinkedIn, Bluesky, and Email.
3. **Free-Tier Only (Zero Credit Card):**
   - Core stack: **Cloudflare Workers**, **Cloudflare D1**, **Cloudflare Cron Triggers**, **Google Sign-In (OAuth 2.0)**, and **Google Gemini API (AI Studio Free Tier)**.
   - **Do NOT add Cloudflare R2**, KV paid features, Durable Objects paid features, Queues, or paid third-party SaaS dependencies without explicit user approval, because R2 and paid Workers features require a payment method/card.
   - Keep Worker CPU time minimal (< 10 ms CPU per request on Free tier) and index all D1 queries so row scans stay minimal (< 5M rows read/day).

## 2. Cloudflare Workers Engineering Standards

- **Config format:** Use `wrangler.jsonc` with a current `compatibility_date` and `"compatibility_flags": ["nodejs_compat"]`.
- **Observability:** Keep `observability.enabled = true`, `observability.logs.enabled = true`, and `observability.traces.enabled = true`. Emit structured JSON logs (`console.log(JSON.stringify({...}))`, `console.error(JSON.stringify({...}))`).
- **Types:** Never hand-write `interface Env` duplicating Wrangler bindings. Run `npm run cf-typegen` (`wrangler types`) after changing bindings in `wrangler.jsonc`, and export the Worker using `satisfies ExportedHandler<Env>`.
- **Secrets:** Never commit API keys, OAuth secrets, or session signing keys to `wrangler.jsonc` or source code. Copy `.dev.vars.example` to `.dev.vars` locally (gitignored) and use `wrangler secret put` in production (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `GEMINI_API_KEY`, and optional `GITHUB_TOKEN`). Set `ADMIN_EMAIL` to the sole admin Google account email.
- **Permissions & Moderation:** Enforce auth, ownership, CSRF, rate limits (`src/lib/rate-limit.ts`), and content sanitization (`src/lib/sanitize.ts`) strictly on the server. Non-admin post submissions must always enter `pending` status; only `role === 'admin'` may publish directly or approve/reject posts.
- **Runtime Safety:**
  - Never use `Math.random()` for tokens, session IDs, or OAuth state — use `crypto.randomUUID()` or `crypto.getRandomValues()`.
  - Never compare secrets with `===`; use constant-time Web Crypto comparisons.
  - Never store mutable per-request state in module-level variables.
  - Always sanitize or escape untrusted HTML/Markdown before rendering.

## 3. Architecture Overview

- **Runtime:** Cloudflare Workers + [Hono](https://hono.dev/) (SSR JSX via `hono/jsx`).
- **Database:** Cloudflare D1 (`DB` binding), SQL migrations under `migrations/`.
- **Styling:** Mobile-first CSS in `src/styles/theme.ts` with semantic CSS custom properties for Dark and Light mode (`[data-theme="dark"]` / `[data-theme="light"]`), initialized before first paint to prevent theme flash.
- **Content Pipeline:** Articles are stored as Markdown in `posts.content_md`, rendered safely via `src/lib/markdown.ts` which also extracts H2/H3 Table of Contents anchors and calculates reading time via `src/lib/reading-time.ts`.
- **SEO & Syndication:** `src/lib/seo.ts` generates canonical, Open Graph, Twitter Card, and JSON-LD markup. `src/lib/feeds.ts` serves `/sitemap.xml`, `/rss.xml`, and `/robots.txt`.

## 4. Development & Verification Commands

```powershell
# Install dependencies
npm install

# Generate Cloudflare Worker Env types from wrangler.jsonc
npm run cf-typegen

# Apply D1 migrations locally (includes sample seed posts)
npm run db:migrate:local

# Run unit & integration test suite
npm test

# Type-check TypeScript
npm run typecheck

# Start local Cloudflare Workers dev server with local D1
npm run dev
```

## 5. Quality Checklist Before Completing Any Task

- [ ] Brand check: no stray `Lumina` or `Reddit` references in app code/templates.
- [ ] Type-check passes (`npm run typecheck`).
- [ ] All unit & route tests pass (`npm test`).
- [ ] New D1 queries use parameterized `.bind(...)` calls and covered indexes.
- [ ] Pages remain accessible (semantic landmarks, heading hierarchy, contrast in both dark and light mode, keyboard-navigable controls, mobile-first layout).
- [ ] Any new paid/card-gated dependency or limit caveat is explicitly flagged to the user.
