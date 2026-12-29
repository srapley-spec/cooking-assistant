-- Food in the house that no meal needs, by the id of the shopping line it was bought for.
-- `quantity` is in `unit`, or null when nobody measured it.
CREATE TABLE spare_food (
  line_id TEXT PRIMARY KEY,
  item TEXT NOT NULL,
  unit TEXT,
  quantity REAL
);

-- What a meal has taken of it. Goes back when the meal turns out not to have it.
CREATE TABLE plan_shopping_held (
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  item TEXT NOT NULL,
  unit TEXT,
  quantity REAL,
  PRIMARY KEY (plan_id, line_id)
);
