CREATE TABLE new_projects (
  slug TEXT PRIMARY KEY NOT NULL CHECK(length(slug) BETWEEN 1 AND 70),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
  summary TEXT NOT NULL CHECK(length(summary) BETWEEN 1 AND 480),
  source_url TEXT NOT NULL DEFAULT '' CHECK(length(source_url)<=400),
  status TEXT NOT NULL CHECK(status IN ('draft','published','archived')),
  revision TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX new_projects_public ON new_projects(status,updated_at,slug);
