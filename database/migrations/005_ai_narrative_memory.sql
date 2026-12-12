ALTER TABLE game_events
  ADD COLUMN IF NOT EXISTS narrative_json JSONB;
