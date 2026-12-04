-- Add per-match and career defense counts for players.
-- Run this in the Neon console before deploying the application changes.

ALTER TABLE player_match_stats
  ADD COLUMN IF NOT EXISTS defenses INTEGER NOT NULL DEFAULT 0;

ALTER TABLE players
  ADD COLUMN IF NOT EXISTS defenses INTEGER NOT NULL DEFAULT 0;
