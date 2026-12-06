CREATE TABLE comments (
  id TEXT PRIMARY KEY NOT NULL, post_id TEXT NOT NULL REFERENCES posts(id),
  display_name TEXT NOT NULL CHECK(length(display_name)<=70),
  body TEXT NOT NULL CHECK(length(body)<=1500),
  status TEXT NOT NULL CHECK(status IN ('pending','approved','spam','deleted')),
  created_at TEXT NOT NULL, day TEXT NOT NULL
);
CREATE INDEX comments_post_status_created ON comments(post_id,status,created_at);
CREATE INDEX comments_status_created ON comments(status,created_at);
CREATE INDEX comments_submitted_day ON comments(day);
