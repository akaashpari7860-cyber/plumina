-- Plumina reusable Adsterra ad slots (banner & native)
-- Empty code = slot renders nothing; only Admin may edit slots

CREATE TABLE IF NOT EXISTS ad_slots (
  slot_key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  ad_type TEXT NOT NULL CHECK (ad_type IN ('banner', 'native')),
  format TEXT NOT NULL CHECK (format IN ('leaderboard', 'rectangle', 'native')),
  code TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT OR IGNORE INTO ad_slots (slot_key, label, ad_type, format, code, enabled) VALUES
  ('home_banner', 'Home — Below Featured Banner (728x90 / 320x50)', 'banner', 'leaderboard', '', 1),
  ('sidebar_rect', 'Home Sidebar — Banner / Rectangle (300x250)', 'banner', 'rectangle', '', 1),
  ('article_top_banner', 'Article — Above Body Banner (728x90 / 320x50)', 'banner', 'leaderboard', '', 1),
  ('article_bottom_native', 'Article — End of Post Native Banner', 'native', 'native', '', 1),
  ('archive_banner', 'Category, Author & Search — Top Banner', 'banner', 'leaderboard', '', 1);
