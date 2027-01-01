-- Only public game accounts can receive these grants. No admin, VIP or Reader roles.
CREATE TABLE game_grants (
  user_id TEXT NOT NULL REFERENCES game_accounts(id) ON DELETE CASCADE,
  service TEXT NOT NULL CHECK (service IN ('miniworld', 'figur')),
  granted_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, service)
);
