CREATE TABLE game_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE game_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL,
  world_hash TEXT UNIQUE
);
CREATE INDEX game_expiry ON game_sessions(expires);
CREATE TABLE game_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  until_at INTEGER NOT NULL,
  hits INTEGER NOT NULL
);
CREATE INDEX game_limit_expiry ON game_limits(until_at);
