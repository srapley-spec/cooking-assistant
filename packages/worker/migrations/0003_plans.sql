-- Everything here is private and never leaves the Worker except to a signed-in device.

-- One row per meal. `coming` says who, by id, and is kept out of the plan itself.
CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  date TEXT NOT NULL,
  body TEXT NOT NULL,
  coming TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX plans_date ON plans(date);

-- Shopping lines someone already has. The list itself is worked out from the plan each time.
CREATE TABLE plan_shopping (
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  PRIMARY KEY (plan_id, line_id)
);

-- Steps for the day before or that morning that someone has done or skipped. Timed steps are marked
-- on the running cook instead.
CREATE TABLE plan_marks (
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  mark TEXT NOT NULL,
  marked_at TEXT NOT NULL,
  marked_by TEXT NOT NULL,
  PRIMARY KEY (plan_id, step_id)
);

-- Documents there is one of: the kitchen list and the household.
CREATE TABLE private_documents (
  name TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  body TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
