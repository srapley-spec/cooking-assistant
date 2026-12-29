-- The copy now holds cook records too. Forgetting which commit it matches makes the next read bring
-- them in, and the files already here stay in use if GitHub cannot be reached.
UPDATE data_head SET commit_id = '', checked_at = 0;
