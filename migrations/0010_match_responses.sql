ALTER TABLE matches
  ADD COLUMN IF NOT EXISTS owner_response TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS finder_response TEXT NOT NULL DEFAULT 'pending';

ALTER TABLE matches
  ADD CONSTRAINT matches_owner_response_check CHECK (owner_response IN ('pending','accepted','rejected')),
  ADD CONSTRAINT matches_finder_response_check CHECK (finder_response IN ('pending','accepted','rejected'));
