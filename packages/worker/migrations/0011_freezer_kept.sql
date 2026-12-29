-- What a meal is keeping from the freezer, for one line of its shopping. The thing itself is not
-- changed until somebody takes it out. Goes with the meal, which frees it.
-- `quantity` is in `unit`, which is the line's, or null when the meal keeps all of the thing.
CREATE TABLE plan_freezer_kept (
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  thing_id TEXT NOT NULL REFERENCES freezer_things(id),
  quantity REAL,
  unit TEXT,
  PRIMARY KEY (plan_id, line_id, thing_id)
);
