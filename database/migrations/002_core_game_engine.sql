ALTER TABLE characters
  ADD COLUMN IF NOT EXISTS academic_year INTEGER NOT NULL DEFAULT 1;

ALTER TABLE games
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 0;

ALTER TABLE game_states
  ALTER COLUMN money SET DEFAULT 10000,
  ALTER COLUMN energy SET DEFAULT 100,
  ALTER COLUMN happiness SET DEFAULT 70,
  ALTER COLUMN social SET DEFAULT 30,
  ALTER COLUMN semester SET DEFAULT '第一學期',
  ALTER COLUMN period SET DEFAULT 'Morning';

UPDATE game_states SET period = CASE period
  WHEN '早晨' THEN 'Morning'
  WHEN '下午' THEN 'Afternoon'
  WHEN '傍晚' THEN 'Evening'
  WHEN '夜晚' THEN 'Night'
  ELSE period END;
UPDATE game_states SET semester = CASE
  WHEN semester LIKE '%下%' OR semester = '第二學期' THEN '第二學期'
  ELSE '第一學期' END;

DO $$ BEGIN
  ALTER TABLE game_states ADD CONSTRAINT game_states_stat_range_check
    CHECK (energy BETWEEN 0 AND 100 AND stress BETWEEN 0 AND 100 AND happiness BETWEEN 0 AND 100 AND academic BETWEEN 0 AND 100 AND social BETWEEN 0 AND 100);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE game_states ADD CONSTRAINT game_states_money_nonnegative_check CHECK (money >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE game_events
  ADD COLUMN IF NOT EXISTS event_key TEXT,
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'campus_life',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'resolved',
  ADD COLUMN IF NOT EXISTS choices JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS choice_id TEXT,
  ADD COLUMN IF NOT EXISTS effects JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS action_id TEXT,
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS game_action_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  action_name TEXT NOT NULL,
  period_before TEXT NOT NULL,
  period_after TEXT NOT NULL,
  state_before JSONB NOT NULL,
  state_after JSONB NOT NULL,
  effects JSONB NOT NULL DEFAULT '{}'::jsonb,
  request_id TEXT,
  result_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_action_history_request_id
  ON game_action_history(game_id, request_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_action_history_game_created
  ON game_action_history(game_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_events_pending
  ON game_events(game_id, created_at DESC) WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS idx_game_events_once_key
  ON game_events(game_id, event_key) WHERE event_key IS NOT NULL;
