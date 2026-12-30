-- A small copy of a photo, for lists. Apart from the photo itself, so that reading one never reads
-- the other. A photo saved before this has none.
CREATE TABLE small_photos (
  photo TEXT PRIMARY KEY,
  image BLOB NOT NULL
);

-- Finds the photos of every dish without reading a picture.
CREATE INDEX photos_target ON photos(level, target, created_at, id);
