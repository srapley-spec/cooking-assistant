-- A copy of the data repository's recipes, menus and config, so that reading them needs no request
-- to GitHub. It can be emptied at any time and fills itself again.
CREATE TABLE data_files (
  path TEXT PRIMARY KEY,
  -- Git's name for this content.
  blob TEXT NOT NULL,
  -- A commit at which the file had this content.
  commit_id TEXT NOT NULL,
  content TEXT NOT NULL
);

-- One row: the commit the copy matches, and when that was last checked.
CREATE TABLE data_head (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  commit_id TEXT NOT NULL,
  checked_at INTEGER NOT NULL
);

-- Recipes read from a page, photo or description, waiting for a person to check them. What they
-- were read from is deleted once they are settled.
CREATE TABLE drafts (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  example INTEGER NOT NULL,
  content TEXT NOT NULL,
  link TEXT,
  text TEXT,
  image_type TEXT,
  image TEXT
);

-- Changes suggested by an assistant. Nothing changes until a person accepts one.
CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  kind TEXT NOT NULL,
  origin TEXT NOT NULL,
  example INTEGER NOT NULL,
  plan TEXT,
  cook TEXT,
  content TEXT NOT NULL
);
CREATE INDEX proposals_status ON proposals(status, created_at);

CREATE TABLE hearts (
  person TEXT NOT NULL,
  level TEXT NOT NULL,
  target TEXT NOT NULL,
  PRIMARY KEY (person, level, target)
);

-- What people said about a cook. Private unless they tick it when the cook is published.
CREATE TABLE feedback (
  id TEXT PRIMARY KEY,
  cook TEXT NOT NULL,
  person TEXT NOT NULL,
  -- Both null for a note about the cook as a whole.
  level TEXT,
  target TEXT,
  text TEXT NOT NULL,
  verdict TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX feedback_cook ON feedback(cook);
CREATE INDEX feedback_target ON feedback(level, target);

CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  cook TEXT,
  level TEXT NOT NULL,
  target TEXT NOT NULL,
  caption TEXT,
  image BLOB NOT NULL,
  created_at INTEGER NOT NULL
);

-- The cooks whose record has been published, and the commit it is in.
CREATE TABLE published_cooks (
  cook TEXT PRIMARY KEY,
  commit_id TEXT NOT NULL
);

-- Every request to a model. A request is entered at the most it could cost before it is sent.
CREATE TABLE model_usage (
  id TEXT PRIMARY KEY,
  month TEXT NOT NULL,
  job TEXT NOT NULL,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cost_micros INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX model_usage_month ON model_usage(month);
