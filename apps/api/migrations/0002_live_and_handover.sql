ALTER TABLE matches ADD COLUMN is_public INTEGER NOT NULL DEFAULT 1;
-- 'live' or 'done'
ALTER TABLE matches ADD COLUMN status TEXT NOT NULL DEFAULT 'live';
-- What the Live and Results lists show. NULL until the phone next uploads the match.
ALTER TABLE matches ADD COLUMN summary TEXT;
-- Who may add balls. NULL means the owner.
ALTER TABLE matches ADD COLUMN scorer_id TEXT;
-- Server time of the last upload, so that a wrong phone clock does not matter.
ALTER TABLE matches ADD COLUMN seen_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE matches ADD COLUMN handover_code TEXT;
ALTER TABLE matches ADD COLUMN handover_expires INTEGER;
CREATE INDEX matches_public ON matches (is_public, status, seen_at);
CREATE INDEX matches_by_code ON matches (handover_code);
