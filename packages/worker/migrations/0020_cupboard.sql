-- What the household has changed about the cupboard since the public list was made. Private.
-- `body` is null while a thing is still as the list has it. One that has gone is kept with why, so
-- that it can be put back once it is bought again.
CREATE TABLE cupboard_things (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  body TEXT,
  gone TEXT,
  updated_at INTEGER NOT NULL
);
