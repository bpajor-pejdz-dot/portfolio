CREATE TABLE project_copy (
  path TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
  summary TEXT NOT NULL CHECK(length(summary) BETWEEN 1 AND 480)
);
