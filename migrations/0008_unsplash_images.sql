-- Plumina Migration 0008: Unsplash cover image metadata (alt text, photographer attribution, tracking)
ALTER TABLE posts ADD COLUMN cover_image_alt TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN cover_image_author_name TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN cover_image_author_url TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN cover_image_unsplash_id TEXT NOT NULL DEFAULT '';
ALTER TABLE posts ADD COLUMN cover_image_download_location TEXT NOT NULL DEFAULT '';
