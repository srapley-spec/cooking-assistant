-- What is in the freezer. Private, like the other lists of the household.
-- A thing that has gone is kept with why, so that saying so can be taken back.
CREATE TABLE freezer_things (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  body TEXT NOT NULL,
  gone TEXT,
  updated_at INTEGER NOT NULL
);
