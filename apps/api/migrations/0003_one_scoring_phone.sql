-- Which phone may add balls. Two phones can share one account, so the account is not enough.
ALTER TABLE matches ADD COLUMN scorer_device TEXT;
