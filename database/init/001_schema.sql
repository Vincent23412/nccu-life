CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS games (
 id UUID PRIMARY KEY, player_name TEXT NOT NULL, major TEXT NOT NULL DEFAULT '未選擇', status TEXT NOT NULL DEFAULT 'active', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS characters (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE, name TEXT NOT NULL, major TEXT NOT NULL DEFAULT '未選擇', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS game_states (
 game_id UUID PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE, money INTEGER NOT NULL DEFAULT 5000, energy INTEGER NOT NULL DEFAULT 80, stress INTEGER NOT NULL DEFAULT 20, happiness INTEGER NOT NULL DEFAULT 65, academic INTEGER NOT NULL DEFAULT 50, social INTEGER NOT NULL DEFAULT 40, credits INTEGER NOT NULL DEFAULT 0, semester TEXT NOT NULL DEFAULT '大一上', week INTEGER NOT NULL DEFAULT 1, day INTEGER NOT NULL DEFAULT 1, period TEXT NOT NULL DEFAULT '早晨', location TEXT NOT NULL DEFAULT '指南宮校門', updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS game_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE, event_type TEXT NOT NULL DEFAULT 'story', title TEXT NOT NULL, description TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS game_actions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), game_id UUID REFERENCES games(id) ON DELETE CASCADE, action_key TEXT NOT NULL, label TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_documents (
 id TEXT PRIMARY KEY, category TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, metadata JSONB NOT NULL DEFAULT '{}', source_type TEXT NOT NULL, source_url TEXT, verified BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS knowledge_chunks (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), document_id TEXT NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE, chunk_index INTEGER NOT NULL, content TEXT NOT NULL, embedding_1024 vector(1024), metadata JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(document_id, chunk_index)
);
CREATE INDEX IF NOT EXISTS idx_games_updated ON games(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_events_game_created ON game_events(game_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_category ON knowledge_documents(category);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding_1024 ON knowledge_chunks USING hnsw (embedding_1024 vector_cosine_ops) WHERE embedding_1024 IS NOT NULL;
