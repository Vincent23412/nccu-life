ALTER TABLE characters ADD COLUMN IF NOT EXISTS skills INTEGER NOT NULL DEFAULT 35;
ALTER TABLE characters ADD COLUMN IF NOT EXISTS experience INTEGER NOT NULL DEFAULT 0;

ALTER TABLE game_states ADD COLUMN IF NOT EXISTS skills INTEGER NOT NULL DEFAULT 35;
ALTER TABLE game_states ADD COLUMN IF NOT EXISTS experience INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_states ADD COLUMN IF NOT EXISTS main_events_completed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_states ADD COLUMN IF NOT EXISTS main_events_total INTEGER NOT NULL DEFAULT 20;
ALTER TABLE game_states ADD COLUMN IF NOT EXISTS advanced_events_completed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_states ADD COLUMN IF NOT EXISTS random_events_completed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE game_states ADD COLUMN IF NOT EXISTS game_status TEXT NOT NULL DEFAULT 'in_progress';
ALTER TABLE game_states ADD COLUMN IF NOT EXISTS graduation_result JSONB;

-- Money is now an abstract 0–200 resource. Convert the old currency-like scale
-- for existing saves and use the new scale for future games.
UPDATE game_states SET money=LEAST(200, GREATEST(0, ROUND(money / 100.0)::INTEGER));
ALTER TABLE game_states ALTER COLUMN money SET DEFAULT 100;
ALTER TABLE game_states DROP CONSTRAINT IF EXISTS game_states_stat_range_check;

ALTER TABLE games ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in_progress';
UPDATE games SET status='in_progress' WHERE status='active';
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS semester_number INTEGER;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS event_index INTEGER;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS outcome TEXT;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS stats_before JSONB;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS stats_after JSONB;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS event_tags JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS unlocked_at TIMESTAMPTZ;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS triggered_at TIMESTAMPTZ;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS successful BOOLEAN;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS definition JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS request_id TEXT;
ALTER TABLE game_events ADD COLUMN IF NOT EXISTS result_json JSONB;
CREATE UNIQUE INDEX IF NOT EXISTS idx_game_events_idempotency ON game_events(game_id,request_id) WHERE request_id IS NOT NULL;

ALTER TABLE game_action_history ADD COLUMN IF NOT EXISTS event_id UUID;
ALTER TABLE game_action_history ADD COLUMN IF NOT EXISTS event_type TEXT;
ALTER TABLE game_action_history ADD COLUMN IF NOT EXISTS semester_number INTEGER;
ALTER TABLE game_action_history ADD COLUMN IF NOT EXISTS choice_id TEXT;
ALTER TABLE game_action_history ADD COLUMN IF NOT EXISTS outcome TEXT;
ALTER TABLE game_action_history ADD COLUMN IF NOT EXISTS stats_before JSONB;
ALTER TABLE game_action_history ADD COLUMN IF NOT EXISTS stats_after JSONB;

DO $$ BEGIN
  ALTER TABLE game_states ADD CONSTRAINT game_states_core_stat_range_check
    CHECK (academic BETWEEN 0 AND 200 AND skills BETWEEN 0 AND 200 AND social BETWEEN 0 AND 200 AND stress BETWEEN 0 AND 200 AND money BETWEEN 0 AND 200 AND experience BETWEEN 0 AND 200 AND energy BETWEEN 0 AND 100 AND happiness BETWEEN 0 AND 100);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE game_states ADD CONSTRAINT game_states_progress_check
    CHECK (main_events_completed BETWEEN 0 AND main_events_total AND main_events_total = 20 AND advanced_events_completed >= 0 AND random_events_completed >= 0 AND game_status IN ('in_progress','graduated'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE INDEX IF NOT EXISTS idx_game_events_game_status_order ON game_events(game_id, status, semester_number, event_index);
