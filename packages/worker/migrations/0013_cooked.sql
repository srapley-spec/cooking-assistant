-- Which recipes somebody here has cooked. Private, so it is kept here and not in the public recipe.
-- One saved before this has no row until it is marked or saved again, and its own file still says.
CREATE TABLE cooked (
  recipe TEXT PRIMARY KEY,
  is_cooked INTEGER NOT NULL
);
