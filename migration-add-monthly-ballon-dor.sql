-- Store one admin-selected Ballon d'Or winner per league month.
-- Run this in the Neon console before using the monthly winner controls.

CREATE TABLE IF NOT EXISTS monthly_ballon_dor (
  month TEXT PRIMARY KEY CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  award_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE monthly_ballon_dor
  ADD COLUMN IF NOT EXISTS award_name TEXT;
