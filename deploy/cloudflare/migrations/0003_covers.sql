CREATE TABLE images (id TEXT PRIMARY KEY NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, jpeg BLOB NOT NULL CHECK(length(jpeg) BETWEEN 1 AND 524288));
ALTER TABLE posts ADD COLUMN cover_id TEXT REFERENCES images(id);
ALTER TABLE posts ADD COLUMN cover_alt TEXT NOT NULL DEFAULT '';
CREATE INDEX posts_public_cover ON posts(cover_id) WHERE status='published';
