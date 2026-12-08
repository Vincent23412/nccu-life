-- Keep any existing vector(1536) data intact; the NCCU MyAI embedding endpoint
-- returns Voyage vectors with 1024 dimensions, so RAG uses a separate column.
ALTER TABLE knowledge_chunks
  ADD COLUMN IF NOT EXISTS embedding_1024 vector(1024);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding_1024
  ON knowledge_chunks USING hnsw (embedding_1024 vector_cosine_ops)
  WHERE embedding_1024 IS NOT NULL;
