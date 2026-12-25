-- Plumina Milestone 2 migration:
-- Google Sign-In profiles, post moderation ('pending' / 'rejected'), comments, likes, bookmarks, follows, and D1 rate limits

PRAGMA defer_foreign_keys = ON;

-- 1. Extend authors with public profile fields
ALTER TABLE authors ADD COLUMN avatar_url TEXT;
ALTER TABLE authors ADD COLUMN location TEXT NOT NULL DEFAULT '';
ALTER TABLE authors ADD COLUMN x_handle TEXT NOT NULL DEFAULT '';
ALTER TABLE authors ADD COLUMN github_handle TEXT NOT NULL DEFAULT '';

-- 2. Rebuild posts table to add 'pending' and 'rejected' statuses plus moderation audit fields
-- Preserve post_tags rows because DROP TABLE posts triggers ON DELETE CASCADE when foreign_keys=ON
CREATE TABLE post_tags_backup AS SELECT post_id, tag_id FROM post_tags;

CREATE TABLE posts_v2 (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  content_md TEXT NOT NULL,
  cover_theme TEXT NOT NULL DEFAULT 'prism-cyan',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'published', 'rejected', 'scheduled', 'archived')),
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  reading_time_minutes INTEGER NOT NULL DEFAULT 1,
  word_count INTEGER NOT NULL DEFAULT 0,
  seo_title TEXT,
  seo_description TEXT,
  moderation_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT REFERENCES authors(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  author_id TEXT NOT NULL REFERENCES authors(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  published_at TEXT,
  scheduled_for TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO posts_v2 (
  id, slug, title, excerpt, content_md, cover_theme, status, featured,
  reading_time_minutes, word_count, seo_title, seo_description,
  author_id, category_id, published_at, scheduled_for, created_at, updated_at
)
SELECT
  id, slug, title, excerpt, content_md, cover_theme, status, featured,
  reading_time_minutes, word_count, seo_title, seo_description,
  author_id, category_id, published_at, scheduled_for, created_at, updated_at
FROM posts;

DROP TABLE posts;
ALTER TABLE posts_v2 RENAME TO posts;

INSERT OR IGNORE INTO post_tags (post_id, tag_id) SELECT post_id, tag_id FROM post_tags_backup;
DROP TABLE post_tags_backup;

CREATE INDEX IF NOT EXISTS idx_posts_status_published ON posts(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_category_status ON posts(category_id, status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author_status ON posts(author_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_featured_status ON posts(featured, status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_scheduled ON posts(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_posts_pending_updated ON posts(status, updated_at DESC);

-- 3. Extend sessions with CSRF secret token per session
ALTER TABLE sessions ADD COLUMN csrf_token TEXT NOT NULL DEFAULT '';

-- 4. Comments table
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  body_md TEXT NOT NULL,
  body_html TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON comments(post_id, status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comments_author ON comments(author_id, created_at DESC);

-- 5. Likes table
CREATE TABLE IF NOT EXISTS post_likes (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_post_likes_user ON post_likes(user_id, created_at DESC);

-- 6. Bookmarks table
CREATE TABLE IF NOT EXISTS post_bookmarks (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_post_bookmarks_user ON post_bookmarks(user_id, created_at DESC);

-- 7. Author follows table
CREATE TABLE IF NOT EXISTS author_follows (
  follower_id TEXT NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  following_id TEXT NOT NULL REFERENCES authors(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id != following_id)
);
CREATE INDEX IF NOT EXISTS idx_author_follows_following ON author_follows(following_id, created_at DESC);

-- 8. D1-backed rate limiting table (100% free tier, no KV/DO needed)
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  reset_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_reset ON rate_limits(reset_at);
