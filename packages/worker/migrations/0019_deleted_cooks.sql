-- When somebody deleted a cook. It is left out of everything from then on, and can be put back.
ALTER TABLE cooks ADD COLUMN deleted_at INTEGER;
