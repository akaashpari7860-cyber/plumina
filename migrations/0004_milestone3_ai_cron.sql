-- Plumina Milestone 3 migration:
-- Daily auto-assisted curation from Hacker News, GitHub, and approved RSS feeds via Gemini API

-- 1. Label AI-assisted posts and store verified primary source attribution + dedupe hash
ALTER TABLE posts ADD COLUMN ai_assisted INTEGER NOT NULL DEFAULT 0 CHECK (ai_assisted IN (0, 1));
ALTER TABLE posts ADD COLUMN source_url TEXT;
ALTER TABLE posts ADD COLUMN source_name TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN source_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_posts_source_hash
  ON posts(source_hash)
  WHERE source_hash IS NOT NULL;

-- 2. Admin-approved RSS/Atom feeds (strictly non-Reddit, https:// only)
CREATE TABLE IF NOT EXISTS approved_feeds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  feed_url TEXT NOT NULL UNIQUE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Seed starter approved feeds (can be toggled or edited by Admin in /admin/moderation)
INSERT OR IGNORE INTO approved_feeds (id, name, feed_url, category_id, enabled) VALUES
  ('feed_cloudflare', 'Cloudflare Blog', 'https://blog.cloudflare.com/rss/', 'cat_edge', 1),
  ('feed_webdev', 'web.dev', 'https://web.dev/static/blog/feed.xml', 'cat_design', 1),
  ('feed_google_ai', 'Google AI Blog', 'https://blog.google/technology/ai/rss/', 'cat_ai', 1);

-- 3. Persistent deduplication ledger for ingested topics across all runs
CREATE TABLE IF NOT EXISTS ingested_topics (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('hackernews', 'github', 'rss')),
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  canonical_url TEXT NOT NULL UNIQUE,
  title_fingerprint TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  post_id TEXT REFERENCES posts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'drafted' CHECK (status IN ('drafted', 'skipped_duplicate', 'failed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_ingested_topics_created ON ingested_topics(created_at DESC);

-- 4. Dedicated Plumina Editorial Desk author for daily AI-assisted pending drafts
INSERT OR IGNORE INTO authors (
  id, slug, name, email, role, title, bio, avatar_color, created_at, updated_at
) VALUES (
  'auth_plumina_desk',
  'plumina-editorial',
  'Plumina Editorial Desk',
  'desk@plumina.dev',
  'editor',
  'Auto-Assisted Research Desk',
  'Curates daily engineering, design, and open-web topics from Hacker News, GitHub, and approved RSS feeds into AI-assisted drafts for human editorial review.',
  '#0ea5e9',
  strftime('%Y-%m-%dT%H:%M:%SZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
);
