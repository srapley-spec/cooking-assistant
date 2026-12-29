-- What has been sent to the shopping list for each meal, so that sending again adds only what is new.
-- `quantity` is how much was sent in the unit the line's id names, or null when it has no number.
CREATE TABLE plan_shopping_sent (
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  quantity REAL,
  PRIMARY KEY (plan_id, line_id)
);
