-- Renamed and merged player names, one set for each account.
CREATE TABLE player_links (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  data TEXT NOT NULL
);
