-- What is needed to find a finished cook again. `plan` is null for an invented example.
ALTER TABLE cooks ADD COLUMN plan TEXT;
ALTER TABLE cooks ADD COLUMN finished_at INTEGER;
