import { pool } from '../config/clients.js';
import { aiService } from './aiService.js';
import { config } from '../config/index.js';
export const ragService = {
  async retrieve(query, topK = 5) {
    const embedding = await aiService.generateEmbedding(query);
    if (embedding.length !== config.embeddingDimensions || config.embeddingDimensions !== 1536) throw Object.assign(new Error('Embedding dimensions must match database vector(1536); update schema and HNSW index before changing dimensions.'), { code: 'EMBEDDING_DIMENSION_MISMATCH' });
    const { rows } = await pool.query('SELECT d.id, d.category, d.title, c.content, d.verified, d.source_type, d.source_url, d.metadata AS document_metadata, c.metadata AS chunk_metadata, 1 - (c.embedding <=> $1::vector) AS similarity FROM knowledge_chunks c JOIN knowledge_documents d ON d.id = c.document_id WHERE c.embedding IS NOT NULL ORDER BY c.embedding <=> $1::vector LIMIT $2', [`[${embedding.join(',')}]`, topK]);
    return rows;
  }
};
