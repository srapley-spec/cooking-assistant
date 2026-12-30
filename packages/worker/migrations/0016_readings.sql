-- One row for each recipe being read from a photo, a link or words, and for each that has a
-- draft waiting. The same thing sent again is then led to that draft and not read a second time.
-- `key` is a hash of what was sent. `draft` is null until the reading has finished, and until
-- then `started_at` is when the reading last said it was still going.
CREATE TABLE readings (
  key TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL,
  draft TEXT
);
