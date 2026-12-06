CREATE TABLE posts (
  id TEXT PRIMARY KEY NOT NULL, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, excerpt TEXT NOT NULL,
  markdown TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','published','archived')),
  seo_title TEXT NOT NULL, seo_description TEXT NOT NULL, tags TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, published_at TEXT
);
CREATE INDEX posts_public ON posts(status, published_at DESC, slug);
CREATE TABLE sessions (hash TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL);
