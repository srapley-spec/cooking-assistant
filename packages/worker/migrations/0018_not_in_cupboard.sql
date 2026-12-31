-- Lines of a meal's shopping that somebody looked for in the cupboard and did not find enough of,
-- so that they are to be bought and nobody is sent to look again. Goes with the meal.
CREATE TABLE plan_not_in_cupboard (
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  PRIMARY KEY (plan_id, line_id)
);
