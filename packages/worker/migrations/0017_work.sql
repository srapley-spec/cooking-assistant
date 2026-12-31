-- Something asked of the assistant that takes minutes, such as writing or reading a recipe. It is
-- done away from the request that asked, so the person can leave the page, and what came of it
-- waits here. `reply` and `problem` are JSON, and both are null while it is being done.
CREATE TABLE work (
  id TEXT PRIMARY KEY,
  job TEXT NOT NULL,
  asked TEXT NOT NULL,
  by TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  reply TEXT,
  problem TEXT
);
