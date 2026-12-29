-- The photos a draft was read from, one to a row because a row can hold only two megabytes. They
-- are deleted with the draft.
CREATE TABLE draft_photos (
  draft TEXT NOT NULL,
  -- Reading order, from 0.
  position INTEGER NOT NULL,
  type TEXT NOT NULL,
  -- Base64.
  image TEXT NOT NULL,
  PRIMARY KEY (draft, position)
);

-- The two columns stay, empty, so that the version before this one still runs.
INSERT INTO draft_photos (draft, position, type, image)
  SELECT id, 0, image_type, image FROM drafts WHERE image IS NOT NULL AND image_type IS NOT NULL;
UPDATE drafts SET image_type = NULL, image = NULL;
