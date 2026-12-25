-- Plumina editorial cover image URL & credit support (optional, rights-verified URLs with tasteful fallback)

ALTER TABLE posts ADD COLUMN cover_image_url TEXT;
ALTER TABLE posts ADD COLUMN cover_image_credit TEXT NOT NULL DEFAULT '';
